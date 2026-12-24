import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { places } from "@live-memoir/db";
import { PLACE_MAX, groupPlaces, type PlaceInput, type Places } from "@live-memoir/core";
import { getDb } from "./db";

/**
 * 常用場地的資料存取。**這個檔案是唯一碰 `places` 表的地方,每個函式都要 `userId`**(鐵律 1):
 * 讀、加、刪一律帶 `user_id` 條件,拿別人的 id 來刪只會什麼都沒刪到。
 */

export type PlaceRow = { id: string; country: string; city: string; venue: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** 照加入的先後 */
export async function listPlaceRows(userId: string): Promise<PlaceRow[]> {
  return getDb()
    .select({ id: places.id, country: places.country, city: places.city, venue: places.venue })
    .from(places).where(eq(places.userId, userId)).orderBy(asc(places.createdAt), asc(places.id));
}

/** 表單選單用的樣子 */
export async function listPlaces(userId: string): Promise<Places> {
  return groupPlaces(await listPlaceRows(userId));
}

/**
 * 加一個城市,或在城市底下加一個場館(城市還不在清單裡會一起加)。已經有的不會重複。
 * 回傳 "full" 表示清單滿了,沒有加。
 */
export async function addPlace(userId: string, input: PlaceInput): Promise<"ok" | "full"> {
  return getDb().transaction(async (tx) => {
    const rows = [{ userId, country: input.country, city: input.city, venue: "" }];
    if (input.venue !== "") rows.push({ userId, country: input.country, city: input.city, venue: input.venue });
    // 用「最多會多幾筆」來擋(已經有的不會重複加,實際可能更少):寧可早一兩筆說滿,也不要超過
    const counted = await tx.select({ n: sql<number>`count(*)::int` }).from(places).where(eq(places.userId, userId));
    if ((counted[0]?.n ?? 0) + rows.length > PLACE_MAX) return "full";
    await tx.insert(places).values(rows).onConflictDoNothing();
    return "ok";
  });
}

/** 刪一筆。刪的是城市,底下的場館一起刪 */
export async function removePlace(userId: string, id: string): Promise<void> {
  // 表單帶來的 id 是使用者輸入:不是 uuid 就不用問資料庫(問了會丟型別錯誤)
  if (!UUID.test(id)) return;
  await getDb().transaction(async (tx) => {
    const found = await tx.select({ country: places.country, city: places.city, venue: places.venue }).from(places)
      .where(and(eq(places.userId, userId), eq(places.id, id))).limit(1);
    const row = found[0];
    if (!row) return;
    if (row.venue === "") {
      await tx.delete(places).where(and(eq(places.userId, userId), eq(places.country, row.country), eq(places.city, row.city)));
    } else {
      await tx.delete(places).where(and(eq(places.userId, userId), eq(places.id, id)));
    }
  });
}
