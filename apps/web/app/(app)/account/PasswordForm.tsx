"use client";

import { useActionState } from "react";
import { PASSWORD_MIN_LENGTH } from "@live-memoir/core";
import { changePassword, type PasswordState } from "./actions";

const initial: PasswordState = {};

export function PasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(changePassword, initial);
  return (
    <form className="form" action={action}>
      {/* 給密碼管理員看的:這組密碼屬於哪個帳號 */}
      <input type="email" name="email" autoComplete="username" value={email} readOnly hidden />
      <label>
        目前的密碼
        <input className="field" type="password" name="current" autoComplete="current-password" required />
      </label>
      <label>
        新密碼（至少 {PASSWORD_MIN_LENGTH} 個字）
        <input className="field" type="password" name="next" autoComplete="new-password" required minLength={PASSWORD_MIN_LENGTH} />
      </label>
      <label>
        再輸入一次新密碼
        <input className="field" type="password" name="confirm" autoComplete="new-password" required />
      </label>
      {state.error ? <span className="err" role="alert">{state.error}</span> : null}
      {state.done ? <p className="notice" role="status">密碼已經改好。其他裝置要用新密碼重新登入。</p> : null}
      <div className="row">
        <button className="btn solid" disabled={pending}>{pending ? "儲存中…" : "更改密碼"}</button>
      </div>
    </form>
  );
}
