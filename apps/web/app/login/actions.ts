"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { users } from "@live-memoir/db";
import { burnPasswordTime, verifyPassword } from "@live-memoir/auth";
import { getDb } from "@/lib/db";
import { SESSION_COOKIE, startSession } from "@/lib/auth";
import { beginLoginAttempt, clearLoginAttempts, clientIp } from "@/lib/login-throttle";

/**
 * 登入失敗一律回同一句話(鐵律 3):不分辨「email 不存在」與「密碼錯誤」,
 * 帳號不存在時也跑一次假雜湊比對,回應時間才不會洩漏帳號存在與否。
 */
const GENERIC_ERROR = "email 或密碼不正確";

export type LoginState = { error?: string; email?: string };

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (email === "" || password === "") return { error: "請輸入 email 與密碼", email };

  // 在比對密碼之前登記並檢查次數;被擋下時連密碼都不比對
  const throttle = await beginLoginAttempt(email, await clientIp());
  if (!throttle.allowed) {
    const minutes = Math.max(1, Math.ceil(throttle.retryAfterMs / 60_000));
    return { error: `登入失敗太多次，請 ${minutes} 分鐘後再試`, email };
  }

  // 憑證的簽發時間取在讀密碼之前:如果這次登入比對的是剛好被改掉的舊密碼,
  // 發出去的憑證會早於改密碼的時間,照樣失效(ADR-0004)
  const startedAt = Date.now();
  const rows = await getDb()
    .select({ id: users.id, passwordHash: users.passwordHash })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  const user = rows[0];

  if (!user || user.passwordHash === null) {
    await burnPasswordTime(password);
    return { error: GENERIC_ERROR, email };
  }
  if (!(await verifyPassword(password, user.passwordHash))) return { error: GENERIC_ERROR, email };

  await clearLoginAttempts(email);

  await startSession(user.id, startedAt);
  redirect("/");
}

export async function logout(): Promise<void> {
  (await cookies()).delete(SESSION_COOKIE);
  redirect("/login");
}
