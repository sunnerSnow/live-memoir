import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { users } from "@live-memoir/db";
import { getDb } from "./db";
import { sessionPredatesPassword } from "@live-memoir/core";
import { readSession, signSession } from "./session";

export const SESSION_COOKIE = "lm_session";

export type CurrentUser = { id: string; email: string; name: string };

/** 包 `cache`:外框和頁面都會問「現在是誰」,同一個請求裡只查一次資料庫 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const session = readSession(token);
  if (!session) return null;

  const rows = await getDb()
    .select({ id: users.id, email: users.email, name: users.name, passwordUpdatedAt: users.passwordUpdatedAt })
    .from(users)
    .where(eq(users.id, session.userId))
    .limit(1);
  const row = rows[0];
  // 改密碼之前發的憑證一律失效(ADR-0004):在別的裝置上的舊登入不能繼續用
  if (!row || sessionPredatesPassword(session.issuedAt, row.passwordUpdatedAt)) return null;
  return { id: row.id, email: row.email, name: row.name };
});

const SESSION_MAX_AGE_SEC = 30 * 24 * 60 * 60;

/** 發一張新的登入憑證放進 cookie。登入與改密碼都走這裡,cookie 的設定只寫一次 */
export async function startSession(userId: string, nowMs: number = Date.now()): Promise<void> {
  (await cookies()).set(SESSION_COOKIE, signSession(userId, nowMs), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE_SEC,
    secure: process.env.NODE_ENV === "production",
  });
}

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
