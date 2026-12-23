import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { users } from "@live-memoir/db";
import { getDb } from "./db";
import { verifySession } from "./session";

export const SESSION_COOKIE = "lm_session";

export type CurrentUser = { id: string; email: string; name: string };

/** 包 `cache`:外框和頁面都會問「現在是誰」,同一個請求裡只查一次資料庫 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const userId = verifySession(token);
  if (!userId) return null;

  const rows = await getDb()
    .select({ id: users.id, email: users.email, name: users.name })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  return rows[0] ?? null;
});

/**
 * 未登入則導向 /login;回傳當前使用者。
 *
 * **每個頁面、每個 server action、每個 route handler 都要自己呼叫一次** ——
 * server action 是可以被直接呼叫的端點,「畫面上沒有按鈕」不等於「動作不能被觸發」。
 */
export async function requireUser(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}
