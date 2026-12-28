import "server-only";
import { and, eq, gt, lt, sql } from "drizzle-orm";
import { scanUsage } from "@live-memoir/db";
import { usageMonth, scanMonthlyLimit, scansLeft, todayIn } from "@live-memoir/core";
import { getDb } from "./db";
import { APP_TIME_ZONE, env } from "./env";

/**
 * 票券辨識的每月用量(ADR-0010)。**這個檔案是唯一碰 `scan_usage` 表的地方,每個函式都要 `userId`**。
 * 月份用台灣時間的今天算;每個月 1 號從 0 開始(新的月份是新的一列)。
 */

/** 每個人每個月可以辨識幾張 */
export function scanLimit(): number {
  return scanMonthlyLimit(env.SCAN_MONTHLY_LIMIT);
}

const thisMonth = () => usageMonth(todayIn(APP_TIME_ZONE));

/** 這個人這個月還能辨識幾張 */
export async function scansLeftFor(userId: string): Promise<number> {
  const [row] = await getDb().select({ count: scanUsage.count }).from(scanUsage)
    .where(and(eq(scanUsage.userId, userId), eq(scanUsage.month, thisMonth())));
  return scansLeft(scanLimit(), row?.count ?? 0);
}

/** 用掉的那一次記在哪個月、扣完之後這個月還剩幾張 */
export type ScanTaken = { month: string; left: number };

/**
 * 用掉一次。還有額度就記一筆並回傳記在哪個月、還剩幾張;用完了回傳 null,什麼都不記。
 * 「檢查」和「加一」是同一句 SQL:同時送很多張也不會超過上限。
 */
export async function takeScan(userId: string): Promise<ScanTaken | null> {
  const limit = scanLimit();
  if (limit <= 0) return null;
  const month = thisMonth();
  const rows = await getDb().insert(scanUsage)
    .values({ userId, month, count: 1 })
    .onConflictDoUpdate({
      target: [scanUsage.userId, scanUsage.month],
      set: { count: sql`${scanUsage.count} + 1`, updatedAt: new Date() },
      setWhere: lt(scanUsage.count, limit),
    })
    .returning({ count: scanUsage.count });
  const [row] = rows;
  return row ? { month, left: scansLeft(limit, row.count) } : null;
}

/**
 * 把剛剛用掉的一次還回去:辨識服務根本沒有處理這張(金鑰失效、對方的用量上限)時用。
 * 還到當初扣的那個月(`taken.month`),不是現在這個月:月底扣、跨月後才收到回應時才不會還錯。
 */
export async function returnScan(userId: string, taken: ScanTaken): Promise<void> {
  await getDb().update(scanUsage)
    .set({ count: sql`${scanUsage.count} - 1`, updatedAt: new Date() })
    .where(and(eq(scanUsage.userId, userId), eq(scanUsage.month, taken.month), gt(scanUsage.count, 0)));
}
