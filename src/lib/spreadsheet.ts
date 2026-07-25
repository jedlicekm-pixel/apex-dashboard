import Papa from "papaparse";
import { Lead, LeadStatus, Priority } from "@/types";
import { LEAD_STATUSES, PRIORITIES } from "@/lib/lead-meta";

/** Normalises arbitrary header strings to our lead fields. */
const HEADER_MAP: Record<string, keyof Lead> = {
  company: "company",
  name: "company",
  "company name": "company",
  firma: "company",
  "název": "company",
  "název firmy": "company",
  nazev: "company",
  "název účtu": "company",
  website: "website",
  web: "website",
  url: "website",
  "webová stránka": "website",
  stranka: "website",
  "stránka": "website",
  phone: "phone",
  telefon: "phone",
  tel: "phone",
  mobile: "phone",
  mobil: "phone",
  cislo: "phone",
  "číslo": "phone",
  email: "email",
  "e-mail": "email",
  mail: "email",
  status: "status",
  stav: "status",
  priority: "priority",
  priorita: "priority",
  notes: "notes",
  note: "notes",
  poznamka: "notes",
  "poznámka": "notes",
  "poznámky": "notes",
  owner: "owner",
  "vlastník": "owner",
  vlastnik: "owner",
  obchodnik: "owner",
  "obchodník": "owner",
  "last contact": "lastContact",
  lastcontact: "lastContact",
  "poslední kontakt": "lastContact",
  "next follow-up": "nextFollowUp",
  "next followup": "nextFollowUp",
  followup: "nextFollowUp",
  "follow-up": "nextFollowUp",
  "další kontakt": "nextFollowUp",
  "další follow-up": "nextFollowUp",
};

/** Columns the parser will fill positionally when no header matches. */
const POSITIONAL_FALLBACK: (keyof Lead)[] = [
  "company",
  "website",
  "phone",
  "email",
  "notes",
  "owner",
];

function coerceStatus(v: string): LeadStatus {
  const m = LEAD_STATUSES.find((s) => s.toLowerCase() === v.toLowerCase());
  return m ?? "New";
}
function coercePriority(v: string): Priority {
  const m = PRIORITIES.find((p) => p.toLowerCase() === v.toLowerCase());
  return m ?? "Medium";
}

function setKey(lead: Partial<Lead>, key: keyof Lead, val: string) {
  if (!val) return;
  if (key === "status") lead.status = coerceStatus(val);
  else if (key === "priority") lead.priority = coercePriority(val);
  else if (key === "lastContact" || key === "nextFollowUp")
    (lead as any)[key] = val || null;
  else if (key === "notes")
    lead.notes = lead.notes ? `${lead.notes}\n${val}` : val;
  else (lead as any)[key] = val;
}

function rowsToLeads(rows: Record<string, any>[]): Partial<Lead>[] {
  if (!rows.length) return [];

  const headerKeys = Object.keys(rows[0]);
  const mapped = new Map<string, keyof Lead>();
  for (const h of headerKeys) {
    const norm = h.trim().toLowerCase();
    if (HEADER_MAP[norm]) mapped.set(h, HEADER_MAP[norm]);
  }
  const usePositional = mapped.size === 0;

  const out: Partial<Lead>[] = [];

  rows.forEach((row, idx) => {
    const cells = headerKeys.map((h) => String(row[h] ?? "").trim());
    if (cells.every((c) => !c)) return; // truly empty row

    const lead: Partial<Lead> = {};
    const leftovers: string[] = [];

    headerKeys.forEach((h, i) => {
      const val = cells[i];
      if (!val) return;
      if (usePositional) {
        const key = POSITIONAL_FALLBACK[i];
        if (key) setKey(lead, key, val);
        else leftovers.push(val);
      } else {
        const key = mapped.get(h);
        if (key) setKey(lead, key, val);
        else leftovers.push(`${h}: ${val}`);
      }
    });

    if (leftovers.length) {
      const extra = leftovers.join(" · ");
      lead.notes = lead.notes ? `${lead.notes}\n${extra}` : extra;
    }

    // Make sure every row is identifiable even if no recognized column had a value.
    if (!lead.company) {
      const first = cells.find((c) => c);
      lead.company = first || `Lead ${idx + 1}`;
    }

    out.push(lead);
  });

  return out;
}

/** Detects if a row looks like raw data rather than column headers. */
function looksLikeData(cells: any[]): boolean {
  return cells.some((c) => {
    const s = String(c ?? "").trim();
    if (!s) return false;
    if (/^\d/.test(s)) return true; // starts with digit (phone, number, date)
    if (/@/.test(s)) return true; // email
    if (/^https?:\/\//i.test(s)) return true; // URL
    if (/^www\./i.test(s)) return true; // URL
    if (/^\+?\d[\d\s\-()]{6,}$/.test(s)) return true; // phone-like
    return false;
  });
}

/** Convert an array-of-arrays (raw cells) into row objects.
 *  - If first row looks like data, treat all rows as data with positional column names.
 *  - Otherwise use first row as headers (empty cells get `Col N` placeholders).
 */
function aoaToObjects(aoa: any[][]): Record<string, any>[] {
  if (!aoa.length) return [];
  const width = Math.max(...aoa.map((r) => r.length));
  if (!width) return [];

  const firstLooksLikeData = looksLikeData(aoa[0]);
  const dataStart = firstLooksLikeData || aoa.length === 1 ? 0 : 1;
  const headers = Array.from({ length: width }, (_, i) => {
    if (firstLooksLikeData || aoa.length === 1) return `Col ${i + 1}`;
    const h = String(aoa[0][i] ?? "").trim();
    return h || `Col ${i + 1}`;
  });

  return aoa.slice(dataStart).map((row) => {
    const obj: Record<string, any> = {};
    headers.forEach((h, i) => {
      obj[h] = row[i] ?? "";
    });
    return obj;
  });
}

export function parseCsv(file: File): Promise<Partial<Lead>[]> {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: false,
      skipEmptyLines: true,
      complete: (res) => {
        const aoa = (res.data as any[][]).filter(
          (r) => Array.isArray(r) && r.some((c) => String(c ?? "").trim() !== ""),
        );
        resolve(rowsToLeads(aoaToObjects(aoa)));
      },
      error: reject,
    });
  });
}

/** Same as parseCsv but takes a CSV string (e.g. from fetch). */
export function parseCsvText(text: string): Partial<Lead>[] {
  const res = Papa.parse<any[]>(text, {
    header: false,
    skipEmptyLines: true,
  });
  const aoa = (res.data as any[][]).filter(
    (r) => Array.isArray(r) && r.some((c) => String(c ?? "").trim() !== ""),
  );
  return rowsToLeads(aoaToObjects(aoa));
}

export async function parseXlsx(file: File): Promise<Partial<Lead>[]> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const aoa = XLSX.utils.sheet_to_json<any[]>(ws, {
    header: 1,
    defval: "",
    blankrows: false,
  }) as any[][];
  return rowsToLeads(aoaToObjects(aoa));
}

/** Pull a Partial<Lead> out of one line of free-flowing text. */
function extractLeadFromLine(line: string): Partial<Lead> | null {
  if (!line.trim()) return null;
  const lead: Partial<Lead> = {};
  let rest = line;

  const email = rest.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/i);
  if (email) {
    lead.email = email[0];
    rest = rest.replace(email[0], " ");
  }

  const url = rest.match(/(https?:\/\/[^\s,;]+|www\.[^\s,;]+|[\w-]+\.(?:cz|com|eu|sk|net|org|io|app|shop)(?:\/[^\s,;]*)?)/i);
  if (url) {
    lead.website = url[0];
    rest = rest.replace(url[0], " ");
  }

  // phone: keep flexible (+420 / 00420 / spaces / dashes / parens), at least 7 digits total
  const phoneMatch = rest.match(/(\+?\d[\d\s\-()]{7,}\d)/);
  if (phoneMatch) {
    const digits = phoneMatch[0].replace(/[^\d+]/g, "");
    if (digits.replace(/\+/g, "").length >= 7) {
      lead.phone = phoneMatch[0].trim();
      rest = rest.replace(phoneMatch[0], " ");
    }
  }

  const company = rest.replace(/[\s,;|·•\t]+/g, " ").trim().replace(/^[-–—:]+|[-–—:]+$/g, "").trim();
  if (company) lead.company = company;

  return Object.keys(lead).length ? lead : null;
}

export async function parsePdf(file: File): Promise<Partial<Lead>[]> {
  const pdfjs: any = await import("pdfjs-dist");
  // Use a CDN-hosted worker that matches the installed version. This avoids
  // bundler-specific worker-loading boilerplate while staying offline-safe
  // (failure to load the worker falls back to main-thread parsing).
  try {
    pdfjs.GlobalWorkerOptions.workerSrc = `https://cdn.jsdelivr.net/npm/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
  } catch {
    /* noop */
  }

  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;

  type Item = { x: number; y: number; str: string };
  const aoa: string[][] = [];

  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const content = await page.getTextContent();

    const items: Item[] = (content.items as any[])
      .map((it) => ({
        x: it.transform[4] as number,
        y: Math.round(it.transform[5] as number),
        str: String(it.str ?? ""),
      }))
      .filter((it) => it.str.trim() !== "");

    // Bucket items into rows by Y coordinate (3 pt tolerance for the same line).
    const rows = new Map<number, Item[]>();
    for (const it of items) {
      let key = it.y;
      for (const k of rows.keys()) {
        if (Math.abs(k - it.y) <= 3) {
          key = k;
          break;
        }
      }
      const arr = rows.get(key) ?? [];
      arr.push(it);
      rows.set(key, arr);
    }

    // Pages emit rows top-down; PDF Y grows upward, so sort descending.
    const ordered = [...rows.keys()].sort((a, b) => b - a);
    for (const k of ordered) {
      const line = rows.get(k)!.sort((a, b) => a.x - b.x);

      // Detect columns by gaps in X (≥30 pt apart → new column).
      const cells: string[] = [];
      let cur = line[0].str;
      let lastEnd = line[0].x + line[0].str.length * 4;
      for (let i = 1; i < line.length; i++) {
        const it = line[i];
        if (it.x - lastEnd > 30) {
          cells.push(cur.trim());
          cur = it.str;
        } else {
          cur += (cur.endsWith(" ") || it.str.startsWith(" ") ? "" : " ") + it.str;
        }
        lastEnd = it.x + it.str.length * 4;
      }
      cells.push(cur.trim());
      if (cells.some((c) => c)) aoa.push(cells);
    }
  }

  if (!aoa.length) return [];

  // Heuristic: if rows mostly have >=2 columns, treat as a table.
  const multiCol = aoa.filter((r) => r.length >= 2).length;
  const tableLike = multiCol >= Math.max(2, aoa.length * 0.4);

  if (tableLike) {
    return rowsToLeads(aoaToObjects(aoa));
  }

  // Otherwise: text-flow mode. Each line is a potential lead — pull email/phone/url out.
  const leads: Partial<Lead>[] = [];
  for (const row of aoa) {
    const line = row.join(" ").trim();
    const lead = extractLeadFromLine(line);
    if (lead) leads.push(lead);
  }
  return leads;
}

export async function parseLeadFile(file: File): Promise<Partial<Lead>[]> {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "csv") return parseCsv(file);
  if (ext === "xlsx" || ext === "xls") return parseXlsx(file);
  if (ext === "pdf") return parsePdf(file);
  // try CSV as a fallback
  return parseCsv(file);
}

export function pasteToMatrix(text: string): string[][] {
  return text
    .replace(/\r/g, "")
    .split("\n")
    .filter((line, i, arr) => !(i === arr.length - 1 && line === ""))
    .map((line) => line.split("\t"));
}

const CSV_COLUMNS: (keyof Lead)[] = [
  "company",
  "website",
  "phone",
  "email",
  "status",
  "priority",
  "notes",
  "lastContact",
  "nextFollowUp",
  "owner",
];

export function leadsToCsv(leads: Lead[]): string {
  const header = [
    "Firma",
    "Web",
    "Telefon",
    "E-mail",
    "Stav",
    "Priorita",
    "Poznámky",
    "Poslední kontakt",
    "Další follow-up",
    "Vlastník",
  ];
  return Papa.unparse({
    fields: header,
    data: leads.map((l) => CSV_COLUMNS.map((c) => (l as any)[c] ?? "")),
  });
}

export function downloadCsv(filename: string, csv: string) {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
