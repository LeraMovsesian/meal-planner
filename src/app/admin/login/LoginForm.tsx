"use client";

import { useActionState } from "react";
import { loginAction, type LoginState } from "./actions";

export default function LoginForm() {
  const [state, action, pending] = useActionState<LoginState, FormData>(loginAction, {});
  return (
    <form action={action} style={{ display: "grid", gap: 12, maxWidth: 320 }}>
      <label>
        Пароль
        <input type="password" name="password" required autoFocus style={{ display: "block", width: "100%" }} />
      </label>
      {state.error && <p role="alert" style={{ color: "crimson", margin: 0 }}>{state.error}</p>}
      <button type="submit" disabled={pending}>Войти</button>
    </form>
  );
}
