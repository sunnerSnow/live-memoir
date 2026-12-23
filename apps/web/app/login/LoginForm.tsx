"use client";

import { useActionState } from "react";
import { login, type LoginState } from "./actions";

const initial: LoginState = {};

export function LoginForm() {
  const [state, action, pending] = useActionState(login, initial);
  return (
    <form className="form" action={action}>
      <label>
        Email
        <input className="field" type="email" name="email" autoComplete="username" defaultValue={state.email ?? ""} required />
      </label>
      <label>
        密碼
        <input className="field" type="password" name="password" autoComplete="current-password" required aria-describedby={state.error ? "login-error" : undefined} />
      </label>
      {state.error ? <span className="err" id="login-error" role="alert">{state.error}</span> : null}
      <button className="btn solid" disabled={pending}>{pending ? "登入中…" : "登入"}</button>
    </form>
  );
}
