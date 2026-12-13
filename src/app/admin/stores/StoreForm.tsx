"use client";

import { KeepForm } from "@/app/admin/KeepForm";
import { useActionState } from "react";
import { saveStoreAction, type StoreFormState } from "./actions";

type StoreRow = { id: number; code: string; name: string; priceMultiplier: number; sortOrder: number; active: boolean };

const err = { color: "crimson", fontSize: 12, display: "block" } as const;

export default function StoreForm({ store }: { store?: StoreRow }) {
  const [state, action, pending] = useActionState<StoreFormState, FormData>(saveStoreAction, {});
  const e = state.errors ?? {};
  return (
    <KeepForm action={action} state={state} resetOnOk={!store} style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 8, flexWrap: "wrap" }}>
      {store && <input type="hidden" name="id" value={store.id} />}
      <label>
        <span style={{ display: "block", fontSize: 12 }}>Код</span>
        <input name="code" defaultValue={store?.code ?? ""} required readOnly={!!store} size={10} />
        {e.code && <span role="alert" style={err}>{e.code}</span>}
      </label>
      <label>
        <span style={{ display: "block", fontSize: 12 }}>Название</span>
        <input name="name" defaultValue={store?.name ?? ""} required />
        {e.name && <span role="alert" style={err}>{e.name}</span>}
      </label>
      <label>
        <span style={{ display: "block", fontSize: 12 }}>Коэффициент цен</span>
        <input name="priceMultiplier" defaultValue={String(store?.priceMultiplier ?? 1).replace(".", ",")} inputMode="decimal" size={6} />
        {e.priceMultiplier && <span role="alert" style={err}>{e.priceMultiplier}</span>}
      </label>
      <label>
        <span style={{ display: "block", fontSize: 12 }}>Порядок</span>
        <input name="sortOrder" defaultValue={store?.sortOrder ?? 0} inputMode="numeric" size={4} />
        {e.sortOrder && <span role="alert" style={err}>{e.sortOrder}</span>}
      </label>
      <label style={{ alignSelf: "center" }}>
        <input type="checkbox" name="active" defaultChecked={store?.active ?? true} /> Активен
      </label>
      <button type="submit" disabled={pending} style={{ alignSelf: "center" }}>{store ? "Сохранить" : "Добавить"}</button>
      {state.message && (
        <span role={state.ok ? "status" : "alert"} style={{ alignSelf: "center", color: state.ok ? "green" : "crimson" }}>
          {state.message}
        </span>
      )}
    </KeepForm>
  );
}
