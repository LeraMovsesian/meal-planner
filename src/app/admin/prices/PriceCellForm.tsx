"use client";

import { useActionState } from "react";
import { KeepForm } from "@/app/admin/KeepForm";
import { setPriceAction, type PriceFormState } from "./actions";

export default function PriceCellForm(props: {
  packageId: number;
  storeId: number | null;
  /** Explicitly stored price (shown as value). */
  value: number | null;
  /** Price derived from the base price (shown greyed as placeholder). */
  derived: number | null;
  stale: boolean;
}) {
  const [state, action, pending] = useActionState<PriceFormState, FormData>(setPriceAction, {});
  return (
    <KeepForm action={action} state={state} style={{ display: "flex", gap: 2, alignItems: "center" }}>
      <input type="hidden" name="packageId" value={props.packageId} />
      <input type="hidden" name="storeId" value={props.storeId ?? ""} />
      <input
        name="priceSom"
        defaultValue={props.value ?? ""}
        placeholder={props.derived !== null ? String(props.derived) : ""}
        inputMode="numeric"
        size={5}
        aria-label="Цена, сом"
        style={{ background: props.stale ? "#fff3cd" : undefined, width: 64 }}
      />
      <button type="submit" disabled={pending} title="Сохранить">✓</button>
      {state.error && <span role="alert" style={{ color: "crimson", fontSize: 11 }}>{state.error}</span>}
      {state.warning && <span role="alert" style={{ color: "darkorange", fontSize: 11 }}>{state.warning}</span>}
    </KeepForm>
  );
}
