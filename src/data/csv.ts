export interface CsvRow {
  fields: string[];
  /** 1-based line number where the row starts. */
  line: number;
}

/** Minimal CSV parser: comma separator, "..." quoting, "" as an escaped quote. Blank lines are skipped. */
export function parseCsvRows(text: string): CsvRow[] {
  const rows: CsvRow[] = [];
  let fields: string[] = [];
  let field = "";
  let inQuotes = false;
  let line = 1;
  let rowLine = 1;
  let touched = false; // anything seen on the current row

  const endRow = () => {
    if (touched || field !== "" || fields.length > 0) {
      fields.push(field);
      rows.push({ fields, line: rowLine });
    }
    fields = [];
    field = "";
    touched = false;
  };

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else {
        if (ch === "\n") line++;
        field += ch;
      }
      continue;
    }
    if (ch === '"') { inQuotes = true; touched = true; }
    else if (ch === ",") { fields.push(field); field = ""; touched = true; }
    else if (ch === "\r") { /* ignore, handled with \n */ }
    else if (ch === "\n") { endRow(); line++; rowLine = line; }
    else { field += ch; touched = true; }
  }
  endRow();
  return rows;
}

export function parseCsv(text: string): string[][] {
  return parseCsvRows(text).map((r) => r.fields);
}

/** Quote a field only when it contains a comma, a quote or a newline. */
export function csvField(value: string): string {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function csvLine(fields: string[]): string {
  return fields.map(csvField).join(",") + "\n";
}
