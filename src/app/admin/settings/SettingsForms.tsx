"use client";

import { KeepForm } from "@/app/admin/KeepForm";
import { useActionState } from "react";
import { saveCoefficientsAction, savePromoAction, type SettingsFormState } from "./actions";

const err = { color: "crimson", fontSize: 12, display: "block" } as const;
const field = { display: "block", width: "100%", maxWidth: 480 } as const;

function Status({ state }: { state: SettingsFormState }) {
  if (!state.message) return null;
  return <span role={state.ok ? "status" : "alert"} style={{ color: state.ok ? "green" : "crimson" }}>{state.message}</span>;
}

export function PromoForm({ value }: { value: { enabled: boolean; badge: string; title: string; text: string } }) {
  const [state, action, pending] = useActionState<SettingsFormState, FormData>(savePromoAction, {});
  const e = state.errors ?? {};
  return (
    <KeepForm action={action} state={state} style={{ display: "grid", gap: 12, maxWidth: 480 }}>
      <label><input type="checkbox" name="enabled" defaultChecked={value.enabled} /> Показывать баннер</label>
      <label>Бейдж
        <input name="badge" defaultValue={value.badge} style={field} />
        {e.badge && <span role="alert" style={err}>{e.badge}</span>}
      </label>
      <label>Заголовок
        <input name="title" defaultValue={value.title} style={field} />
        {e.title && <span role="alert" style={err}>{e.title}</span>}
      </label>
      <label>Текст
        <textarea name="text" defaultValue={value.text} rows={3} style={field} />
        {e.text && <span role="alert" style={err}>{e.text}</span>}
      </label>
      <div><button type="submit" disabled={pending}>Сохранить</button> <Status state={state} /></div>
    </KeepForm>
  );
}

export function CoefficientsForm({ value }: { value: Record<string, number> }) {
  const [state, action, pending] = useActionState<SettingsFormState, FormData>(saveCoefficientsAction, {});
  const e = state.errors ?? {};
  return (
    <KeepForm action={action} state={state} style={{ display: "grid", gap: 12, maxWidth: 320 }}>
      {Object.entries(value).map(([age, v]) => (
        <label key={age}>Возраст {age}
          <input name={age} defaultValue={String(v).replace(".", ",")} inputMode="decimal" style={field} />
          {e[age] && <span role="alert" style={err}>{e[age]}</span>}
        </label>
      ))}
      <div><button type="submit" disabled={pending}>Сохранить</button> <Status state={state} /></div>
    </KeepForm>
  );
}
