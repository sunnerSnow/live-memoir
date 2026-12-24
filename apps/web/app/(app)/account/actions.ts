"use server";

import { and, eq } from "drizzle-orm";
import { users } from "@live-memoir/db";
import { hashPassword, verifyPassword } from "@live-memoir/auth";
import { checkPasswordChange } from "@live-memoir/core";
import { requireUser, startSession } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { beginLoginAttempt, clearLoginAttempts, clientIp } from "@/lib/login-throttle";

export type PasswordState = { error?: string; done?: boolean };

/**
 * 改自己的密碼。要先輸入目前的密碼:有人拿到一台沒登出的裝置,也不能直接把密碼換掉。
 *
 * 猜「目前的密碼」和登入猜密碼是同一件事,所以共用同一套次數限制(鐵律 3)——
 * 不然這裡就成了繞過登入次數限制的後門。
 */
export async function changePassword(_prev: PasswordState, formData: FormData): Promise<PasswordState> {
  const user = await requireUser();
  const current = String(formData.get("current") ?? "");
  const next = String(formData.get("next") ?? "");
  const confirm = String(formData.get("confirm") ?? "");

  const check = checkPasswordChange({ current, next, confirm });
  if (!check.ok) return { error: check.error };

  const throttle = await beginLoginAttempt(user.email, await clientIp());
  if (!throttle.allowed) {
    const minutes = Math.max(1, Math.ceil(throttle.retryAfterMs / 60_000));
    return { error: `密碼輸入錯誤太多次，請 ${minutes} 分鐘後再試` };
  }

  const db = getDb();
  const rows = await db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, user.id)).limit(1);
  const stored = rows[0]?.passwordHash;
  if (!stored || !(await verifyPassword(current, stored))) return { error: "目前的密碼不正確" };

  // 先算好雜湊(要幾十毫秒)再取時間:時間越貼近寫入,用舊密碼搶在這中間登入的空隙越小(ADR-0004)
  const passwordHash = await hashPassword(next);
  const now = new Date();
  // 條件帶上剛剛比對過的那份雜湊:這中間密碼若已經被別的裝置或管理者改掉,這次就不算數
  const updated = await db
    .update(users)
    .set({ passwordHash, passwordUpdatedAt: now })
    .where(and(eq(users.id, user.id), eq(users.passwordHash, stored)))
    .returning({ id: users.id });
  if (updated.length === 0) return { error: "密碼剛剛在別的地方被改過了，請重新登入後再試" };
  await clearLoginAttempts(user.email);
  // 其他裝置上的舊登入從這一刻起失效(ADR-0004);這台裝置換一張同一刻發的新憑證,不用重新登入
  await startSession(user.id, now.getTime());
  return { done: true };
}
