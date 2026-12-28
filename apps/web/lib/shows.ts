import "server-only";
import { cache } from "react";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { shows } from "@live-memoir/db";
import type { Show, ShowInput } from "@live-memoir/core";
import { getDb } from "./db";

/**
 * 場次的資料存取。**這個檔案是唯一碰 `shows` 表的地方,每個函式都要 `userId`**(鐵律 1):
 * 讀、改、刪一律帶 `user_id` 條件,所以拿別人的 id 來試只會得到「找不到」。
 */

const columns = {
  id: shows.id, date: shows.date, artists: shows.artists, title: shows.title, venue: shows.venue, city: shows.city, country: shows.country,
  seat: shows.seat, note: shows.note, doorTime: shows.doorTime, startTime: shows.startTime, price: shows.price,
  setlist: shows.setlist, merch: shows.merch, status: shows.status, saleDate: shows.saleDate, photoKey: shows.photoKey,
};

/** 資料庫裡的一場:core 的 Show 加上照片的物件名稱(沒有照片是 null) */
export type StoredShow = Show & { photoKey: string | null };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * 由舊到新;同一天的先依開演時間(日場在夜場前),沒填時間的排在有填的後面,再依建立順序。
 * 最後用 id 定序:批次匯入的列建立時間相同,沒有它順序會飄
 */
export async function listShows(userId: string): Promise<StoredShow[]> {
  return getDb().select(columns).from(shows).where(eq(shows.userId, userId)).orderBy(asc(shows.date), sql`${shows.startTime} = ''`, asc(shows.startTime), asc(shows.createdAt), asc(shows.id));
}

// 同一次請求裡,分頁標題和頁面本身都會問同一場:cache 讓它只查一次(只在這一次請求內有效,鍵包含 userId)
export const getShow = cache(async (userId: string, id: string): Promise<StoredShow | null> => {
  // 網址上的 id 是使用者輸入:不是 uuid 就不用問資料庫(問了會丟型別錯誤)
  if (!UUID.test(id)) return null;
  const rows = await getDb().select(columns).from(shows).where(and(eq(shows.userId, userId), eq(shows.id, id))).limit(1);
  return rows[0] ?? null;
});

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

/**
 * 換掉(或拿掉,`key` 給 null)一場的照片。只改資料庫裡記的物件名稱,檔案本身由呼叫端處理。
 * `expected` 是呼叫端剛讀到的舊名稱:同時有兩個請求在換照片時,後到的那個改不到,
 * 才不會有一張照片的名稱被蓋掉卻沒人去刪。
 *
 * @returns 有沒有改到(false = 不存在、不是這個人的,或照片剛被別的請求換過)
 */
export async function setShowPhoto(userId: string, id: string, key: string | null, expected: string | null): Promise<boolean> {
  if (!UUID.test(id)) return false;
  const rows = await getDb()
    .update(shows)
    .set({ photoKey: key, updatedAt: new Date() })
    .where(and(eq(shows.userId, userId), eq(shows.id, id), expected === null ? isNull(shows.photoKey) : eq(shows.photoKey, expected)))
    .returning({ id: shows.id });
  return rows.length > 0;
}

/** @returns 刪掉的那一場的照片名稱(沒有照片是 null);沒刪到(不存在或不是這個人的)回 false */
export async function deleteShow(userId: string, id: string): Promise<{ photoKey: string | null } | false> {
  if (!UUID.test(id)) return false;
  const rows = await getDb().delete(shows).where(and(eq(shows.userId, userId), eq(shows.id, id))).returning({ photoKey: shows.photoKey });
  return rows[0] ?? false;
}
