"use client";

import { KeepForm } from "@/app/admin/KeepForm";
import { useActionState } from "react";
import { ALLERGENS, DEPARTMENTS, DEPARTMENT_LABELS, DISLIKES, LABELS, ORIGINS, ORIGIN_LABELS, UNITS } from "@/db/enums";
import {
  deleteProductAction, savePackageAction, saveProductAction,
  type DeleteState, type FormState,
} from "./actions";

const err = { color: "crimson", fontSize: 12, display: "block" } as const;
const warn = { color: "darkorange", fontSize: 12 } as const;
const cap = { display: "block", fontSize: 12 } as const;
const fmt = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));

type ProductRow = {
  id: number; name: string; department: string; unit: string;
  kcal: number | null; protein: number | null; fat: number | null; carbs: number | null; fiber: number | null;
  gramsPerPiece: number | null; edibleShare: number; origin: string;
  allergens: string[]; dislikeTags: string[];
  containsPork: boolean; containsAlcohol: boolean; pregnancyUnsafe: boolean; isStaple: boolean; nutritionSource: string;
};

export function ProductForm({ product }: { product?: ProductRow }) {
  const [state, action, pending] = useActionState<FormState, FormData>(saveProductAction, {});
  const e = state.errors ?? {};
  const num = (name: string, label: string, value: number | null | undefined, required = false) => (
    <label>
      <span style={cap}>{label}</span>
      <input name={name} defaultValue={fmt(value)} inputMode="decimal" size={7} required={required} />
      {e[name] && <span role="alert" style={err}>{e[name]}</span>}
    </label>
  );
  return (
    <KeepForm action={action} state={state} style={{ display: "grid", gap: 12, maxWidth: 720 }}>
      {product && <input type="hidden" name="id" value={product.id} />}
      <label>
        <span style={cap}>Название</span>
        <input name="name" defaultValue={product?.name ?? ""} required size={40} />
        {e.name && <span role="alert" style={err}>{e.name}</span>}
      </label>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <label>
          <span style={cap}>Отдел</span>
          <select name="department" defaultValue={product?.department ?? "grocery"}>
            {DEPARTMENTS.map((d) => <option key={d} value={d}>{DEPARTMENT_LABELS[d]}</option>)}
          </select>
          {e.department && <span role="alert" style={err}>{e.department}</span>}
        </label>
        <label>
          <span style={cap}>Единица</span>
          <select name="unit" defaultValue={product?.unit ?? "g"}>
            {UNITS.map((u) => <option key={u} value={u}>{LABELS[u]}</option>)}
          </select>
          {e.unit && <span role="alert" style={err}>{e.unit}</span>}
        </label>
        <label>
          <span style={cap}>Происхождение</span>
          <select name="origin" defaultValue={product?.origin ?? "plant"}>
            {ORIGINS.map((o) => <option key={o} value={o}>{ORIGIN_LABELS[o]}</option>)}
          </select>
          {e.origin && <span role="alert" style={err}>{e.origin}</span>}
        </label>
      </div>
      <fieldset>
        <legend>Пищевая ценность на 100 г / 100 мл (можно оставить пустым)</legend>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          {num("kcal", "Ккал", product?.kcal)}
          {num("protein", "Белки", product?.protein)}
          {num("fat", "Жиры", product?.fat)}
          {num("carbs", "Углеводы", product?.carbs)}
          {num("fiber", "Клетчатка", product?.fiber)}
        </div>
      </fieldset>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {num("gramsPerPiece", "Грамм в штуке", product?.gramsPerPiece)}
        {num("edibleShare", "Съедобная доля (0–1)", product?.edibleShare ?? 1, true)}
      </div>
      <fieldset>
        <legend>Аллергены</legend>
        {ALLERGENS.map((a) => (
          <label key={a} style={{ marginRight: 12 }}>
            <input type="checkbox" name="allergens" value={a} defaultChecked={product?.allergens.includes(a)} /> {LABELS[a]}
          </label>
        ))}
      </fieldset>
      <fieldset>
        <legend>«Не люблю»</legend>
        {DISLIKES.map((d) => (
          <label key={d} style={{ marginRight: 12 }}>
            <input type="checkbox" name="dislikeTags" value={d} defaultChecked={product?.dislikeTags.includes(d)} /> {LABELS[d]}
          </label>
        ))}
      </fieldset>
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <label><input type="checkbox" name="containsPork" defaultChecked={product?.containsPork} /> Содержит свинину</label>
        <label><input type="checkbox" name="containsAlcohol" defaultChecked={product?.containsAlcohol} /> Содержит алкоголь</label>
        <label><input type="checkbox" name="pregnancyUnsafe" defaultChecked={product?.pregnancyUnsafe} /> Нельзя при беременности</label>
        <label><input type="checkbox" name="isStaple" defaultChecked={product?.isStaple} /> Базовый запас (есть дома)</label>
      </div>
      <label>
        <span style={cap}>Источник данных о питательности</span>
        <input name="nutritionSource" defaultValue={product?.nutritionSource ?? ""} size={40} />
      </label>
      <div>
        <button type="submit" disabled={pending}>{product ? "Сохранить" : "Создать"}</button>{" "}
        {state.message && <span role={state.ok ? "status" : "alert"} style={{ color: state.ok ? "green" : "crimson" }}>{state.message}</span>}
        {state.warning && <span role="alert" style={warn}>{state.warning}</span>}
      </div>
    </KeepForm>
  );
}

type PackageRow = { id: number; label: string; amount: number; isLoose: boolean; step: number | null };

export function PackageForm({ productId, pkg }: { productId: number; pkg?: PackageRow }) {
  const [state, action, pending] = useActionState<FormState, FormData>(savePackageAction, {});
  const e = state.errors ?? {};
  return (
    <KeepForm action={action} state={state} resetOnOk={!pkg} style={{ display: "flex", gap: 8, alignItems: "flex-start", marginBottom: 8, flexWrap: "wrap" }}>
      {pkg && <input type="hidden" name="id" value={pkg.id} />}
      <input type="hidden" name="productId" value={productId} />
      <label>
        <span style={cap}>Название</span>
        <input name="label" defaultValue={pkg?.label ?? ""} required size={14} />
        {e.label && <span role="alert" style={err}>{e.label}</span>}
      </label>
      <label>
        <span style={cap}>Количество (г/мл/шт)</span>
        <input name="amount" defaultValue={fmt(pkg?.amount)} inputMode="decimal" required size={8} />
        {e.amount && <span role="alert" style={err}>{e.amount}</span>}
      </label>
      <label>
        <span style={cap}>Шаг (для весового)</span>
        <input name="step" defaultValue={fmt(pkg?.step)} inputMode="decimal" size={6} />
        {e.step && <span role="alert" style={err}>{e.step}</span>}
      </label>
      <label style={{ alignSelf: "center" }}>
        <input type="checkbox" name="isLoose" defaultChecked={pkg?.isLoose} /> Весовой
      </label>
      <button type="submit" disabled={pending} style={{ alignSelf: "center" }}>{pkg ? "Сохранить" : "Добавить"}</button>
      {state.message && (
        <span role={state.ok ? "status" : "alert"} style={{ alignSelf: "center", color: state.ok ? "green" : "crimson" }}>{state.message}</span>
      )}
      {state.warning && <span role="alert" style={{ ...warn, alignSelf: "center" }}>{state.warning}</span>}
    </KeepForm>
  );
}

export function DeleteProductForm({ id }: { id: number }) {
  const [state, action, pending] = useActionState<DeleteState, FormData>(deleteProductAction, {});
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <button type="submit" disabled={pending}>Удалить продукт</button>
      {state.message && <p role="alert" style={{ color: "crimson" }}>{state.message}</p>}
    </form>
  );
}
