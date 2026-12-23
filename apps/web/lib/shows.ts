import "server-only";
import { and, asc, eq, sql } from "drizzle-orm";
import { shows } from "@live-memoir/db";
import type { Show, ShowInput } from "@live-memoir/core";
import { getDb } from "./db";

/**
 * 場次的資料存取。**這個檔案是唯一碰 `shows` 表的地方,每個函式都要 `userId`**(鐵律 1):
 * 讀、改、刪一律帶 `user_id` 條件,所以拿別人的 id 來試只會得到「找不到」。
 */

const columns = {
  id: shows.id, date: shows.date, artists: shows.artists, title: shows.title, venue: shows.venue, city: shows.city,
  seat: shows.seat, note: shows.note, doorTime: shows.doorTime, startTime: shows.startTime, price: shows.price,
  setlist: shows.setlist, merch: shows.merch, status: shows.status, saleDate: shows.saleDate,
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 由舊到新;同一天的先依開演時間(日場在夜場前),沒填時間的排在有填的後面,再依建立順序。
 * 最後用 id 定序:批次匯入的列建立時間相同,沒有它順序會飄
 */
export async function listShows(userId: string): Promise<Show[]> {
  return getDb().select(columns).from(shows).where(eq(shows.userId, userId)).orderBy(asc(shows.date), sql`${shows.startTime} = ''`, asc(shows.startTime), asc(shows.createdAt), asc(shows.id));
}

export async function getShow(userId: string, id: string): Promise<Show | null> {
  // 網址上的 id 是使用者輸入:不是 uuid 就不用問資料庫(問了會丟型別錯誤)
  if (!UUID.test(id)) return null;
  const rows = await getDb().select(columns).from(shows).where(and(eq(shows.userId, userId), eq(shows.id, id))).limit(1);
  return rows[0] ?? null;
}

export async function createShows(userId: string, inputs: readonly ShowInput[]): Promise<string[]> {
  if (inputs.length === 0) return [];
  // 包交易:匯入到一半失敗就整批不算,不留下半份資料
  return getDb().transaction(async (tx) => {
    const ids: string[] = [];
    // 分批:一次塞太多列會超過 Postgres 的參數上限
    for (let i = 0; i < inputs.length; i += 200) {
      const rows = await tx
        .insert(shows)
        .values(inputs.slice(i, i + 200).map((input) => ({ ...input, userId })))
        .returning({ id: shows.id });
      ids.push(...rows.map((r) => r.id));
    }
    return ids;
  });
}

/** @returns 有沒有改到(false = 不存在或不是這個人的) */
export async function updateShow(userId: string, id: string, input: ShowInput): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const rows = await getDb()
    .update(shows)
    .set({ ...input, updatedAt: new Date() })
    .where(and(eq(shows.userId, userId), eq(shows.id, id)))
    .returning({ id: shows.id });
  return rows.length > 0;
}

export async function deleteShow(userId: string, id: string): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const rows = await getDb().delete(shows).where(and(eq(shows.userId, userId), eq(shows.id, id))).returning({ id: shows.id });
  return rows.length > 0;
}
