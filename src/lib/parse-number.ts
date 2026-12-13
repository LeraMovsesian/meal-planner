/** Parses a user-typed number: "1,5" -> 1.5, "1 250" -> 1250. Invalid -> null. */
export function parseNumber(input: string): number | null {
  const cleaned = input.replace(/[\s  ]/g, "").replace(",", ".");
  if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : null;
}
