"use client";

import { KeepForm } from "@/app/admin/KeepForm";
import { useActionState, useState } from "react";
import { EQUIPMENT, LABELS, MEAL_TYPES } from "@/db/enums";
import { saveRecipeAction, type RecipeFormState } from "./actions";

const err = { color: "crimson", fontSize: 12, display: "block" } as const;
const cap = { display: "block", fontSize: 12 } as const;
const fmt = (n: number | null | undefined) => (n === null || n === undefined ? "" : String(n).replace(".", ","));

export type RecipeFormData = {
  id: number; name: string; cuisine: string; mealTypes: string[]; servings: number; cookedYieldGrams: number;
  activeMinutes: number; totalMinutes: number; equipmentAll: string[]; equipmentAny: string[];
  kidFriendly: boolean; kidMinAge: number | null; fridgeDays: number; freezable: boolean; reheat: string;
  photoUrl: string | null; sourceUrl: string; enabled: boolean;
  ingredients: { productId: number; gramsPerServing: number; optional: boolean; note: string }[];
  steps: string[];
};

type Ing = { key: number; productId: string; grams: string; optional: boolean; note: string };

export function RecipeForm({ recipe, products }: { recipe?: RecipeFormData; products: { id: number; name: string }[] }) {
  const [state, action, pending] = useActionState<RecipeFormState, FormData>(saveRecipeAction, {});
  const e = state.errors ?? {};
  const [nextKey, setNextKey] = useState(1000);
  const [ings, setIngs] = useState<Ing[]>(
    (recipe?.ingredients ?? []).map((i, k) => ({ key: k, productId: String(i.productId), grams: fmt(i.gramsPerServing), optional: i.optional, note: i.note })),
  );
  const [steps, setSteps] = useState<{ key: number; text: string }[]>(
    (recipe?.steps ?? []).map((text, k) => ({ key: k, text })),
  );
  const patchIng = (key: number, p: Partial<Ing>) => setIngs((xs) => xs.map((x) => (x.key === key ? { ...x, ...p } : x)));
  const checks = (name: string, values: readonly string[], selected: string[] | undefined) => (
    <fieldset>
      <legend>{name === "mealTypes" ? "Приёмы пищи" : name === "equipmentAll" ? "Нужна вся техника" : "Достаточно любой из техники"}</legend>
      {values.map((v) => (
        <label key={v} style={{ marginRight: 12 }}>
          <input type="checkbox" name={name} value={v} defaultChecked={selected?.includes(v)} /> {LABELS[v]}
        </label>
      ))}
    </fieldset>
  );
  const num = (name: string, label: string, value: number | null | undefined, extra: { required?: boolean } = {}) => (
    <label>
      <span style={cap}>{label}</span>
      <input name={name} defaultValue={fmt(value)} inputMode="decimal" size={7} {...extra} />
      {e[name] && <span role="alert" style={err}>{e[name]}</span>}
    </label>
  );
  return (
    <KeepForm action={action} state={state} style={{ display: "grid", gap: 12 }}>
      {recipe && <input type="hidden" name="id" value={recipe.id} />}
      <label>
        <span style={cap}>Название</span>
        <input name="name" defaultValue={recipe?.name ?? ""} required size={40} />
        {e.name && <span role="alert" style={err}>{e.name}</span>}
      </label>
      <label>
        <span style={cap}>Кухня</span>
        <input name="cuisine" defaultValue={recipe?.cuisine ?? ""} />
      </label>
      {checks("mealTypes", MEAL_TYPES, recipe?.mealTypes)}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        {num("servings", "Порций", recipe?.servings ?? 1, { required: true })}
        {num("cookedYieldGrams", "Выход готового, г", recipe?.cookedYieldGrams ?? 0, { required: true })}
        {num("activeMinutes", "Активно, мин", recipe?.activeMinutes ?? 0, { required: true })}
        {num("totalMinutes", "Всего, мин", recipe?.totalMinutes ?? 0, { required: true })}
        {num("fridgeDays", "Хранение в холодильнике, дней", recipe?.fridgeDays ?? 0, { required: true })}
      </div>
      {checks("equipmentAll", EQUIPMENT, recipe?.equipmentAll)}
      {checks("equipmentAny", EQUIPMENT, recipe?.equipmentAny)}
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
        <label><input type="checkbox" name="kidFriendly" defaultChecked={recipe?.kidFriendly} /> Подходит детям</label>
        {num("kidMinAge", "Детям от, лет", recipe?.kidMinAge)}
        <label><input type="checkbox" name="freezable" defaultChecked={recipe?.freezable} /> Можно замораживать</label>
        <label><input type="checkbox" name="enabled" defaultChecked={recipe?.enabled ?? true} /> Включён</label>
      </div>
      <label>
        <span style={cap}>Как разогревать</span>
        <input name="reheat" defaultValue={recipe?.reheat ?? ""} size={40} />
      </label>
      <label>
        <span style={cap}>Фото (URL)</span>
        <input name="photoUrl" defaultValue={recipe?.photoUrl ?? ""} size={40} />
      </label>
      <label>
        <span style={cap}>Источник (URL)</span>
        <input name="sourceUrl" defaultValue={recipe?.sourceUrl ?? ""} size={40} />
      </label>

      <fieldset>
        <legend>Ингредиенты (граммы сырого съедобного веса на 1 порцию)</legend>
        {e.ingredients && <span role="alert" style={err}>{e.ingredients}</span>}
        {ings.map((i, idx) => (
          <div key={i.key} style={{ display: "flex", gap: 8, marginBottom: 6, alignItems: "center", flexWrap: "wrap" }}>
            <span>{idx + 1}.</span>
            <select name="ing_productId" value={i.productId} onChange={(ev) => patchIng(i.key, { productId: ev.target.value })} aria-label="Продукт">
              <option value="">— продукт —</option>
              {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <input name="ing_grams" value={i.grams} onChange={(ev) => patchIng(i.key, { grams: ev.target.value })} placeholder="г" size={6} inputMode="decimal" aria-label="Граммы на порцию" />
            <label>
              <input type="checkbox" name="ing_optional" value={idx} checked={i.optional} onChange={(ev) => patchIng(i.key, { optional: ev.target.checked })} /> необязательный
            </label>
            <input name="ing_note" value={i.note} onChange={(ev) => patchIng(i.key, { note: ev.target.value })} placeholder="примечание" aria-label="Примечание" />
            <button type="button" disabled={idx === 0} onClick={() => setIngs((xs) => { const c = [...xs]; [c[idx - 1], c[idx]] = [c[idx], c[idx - 1]]; return c; })}>↑</button>
            <button type="button" disabled={idx === ings.length - 1} onClick={() => setIngs((xs) => { const c = [...xs]; [c[idx + 1], c[idx]] = [c[idx], c[idx + 1]]; return c; })}>↓</button>
            <button type="button" onClick={() => setIngs((xs) => xs.filter((x) => x.key !== i.key))}>Убрать</button>
          </div>
        ))}
        <button type="button" onClick={() => { setIngs((xs) => [...xs, { key: nextKey, productId: "", grams: "", optional: false, note: "" }]); setNextKey(nextKey + 1); }}>
          + Ингредиент
        </button>
      </fieldset>

      <fieldset>
        <legend>Шаги</legend>
        {steps.map((s, idx) => (
          <div key={s.key} style={{ display: "flex", gap: 8, marginBottom: 6, alignItems: "start" }}>
            <span>{idx + 1}.</span>
            <textarea name="step" value={s.text} rows={2} cols={60} aria-label={`Шаг ${idx + 1}`}
              onChange={(ev) => setSteps((xs) => xs.map((x) => (x.key === s.key ? { ...x, text: ev.target.value } : x)))} />
            <button type="button" onClick={() => setSteps((xs) => xs.filter((x) => x.key !== s.key))}>Убрать</button>
          </div>
        ))}
        <button type="button" onClick={() => { setSteps((xs) => [...xs, { key: nextKey, text: "" }]); setNextKey(nextKey + 1); }}>
          + Шаг
        </button>
      </fieldset>

      <div>
        <button type="submit" disabled={pending}>Сохранить</button>
        {state.message && <span role="status" style={{ marginLeft: 12, color: state.ok ? "green" : "crimson" }}>{state.message}</span>}
      </div>
    </KeepForm>
  );
}
