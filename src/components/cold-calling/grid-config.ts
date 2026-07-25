export type CellType = "text" | "link" | "email" | "enum" | "date" | "tag" | "pipeline";

export interface GridColumn {
  /** Column key. Either a `keyof Lead` or a synthetic id prefixed with "_". */
  key: string;
  label: string;
  type: CellType;
  size: number;
  minSize: number;
  align?: "left" | "right";
  /** True if value is computed at render time and not stored on Lead. */
  derived?: boolean;
  /** True if user cannot edit this cell. */
  readOnly?: boolean;
}

export const SELECT_WIDTH = 44;

/** Order mirrors the original Google Sheet:
 *  Firma → Web → E-mail → Poznámka, then derived Status Tag, then system fields. */
export const GRID_COLUMNS: GridColumn[] = [
  { key: "company", label: "Firma", type: "text", size: 240, minSize: 140 },
  { key: "website", label: "Web", type: "link", size: 260, minSize: 140 },
  { key: "email", label: "E-mail", type: "email", size: 240, minSize: 140 },
  { key: "notes", label: "Poznámka", type: "text", size: 320, minSize: 180 },
  {
    key: "firstEmailDate",
    label: "1. email",
    type: "date",
    size: 130,
    minSize: 110,
  },
  {
    key: "_fu1",
    label: "2. email",
    type: "date",
    size: 120,
    minSize: 100,
    derived: true,
    readOnly: true,
  },
  {
    key: "_fu2",
    label: "3. email",
    type: "date",
    size: 120,
    minSize: 100,
    derived: true,
    readOnly: true,
  },
  {
    key: "_fu3",
    label: "4. email",
    type: "date",
    size: 120,
    minSize: 100,
    derived: true,
    readOnly: true,
  },
  {
    key: "_fu4",
    label: "5. email",
    type: "date",
    size: 120,
    minSize: 100,
    derived: true,
    readOnly: true,
  },
  {
    key: "_fu5",
    label: "6. email",
    type: "date",
    size: 120,
    minSize: 100,
    derived: true,
    readOnly: true,
  },
  {
    key: "_fu6",
    label: "7. email",
    type: "date",
    size: 120,
    minSize: 100,
    derived: true,
    readOnly: true,
  },
  {
    key: "_statusTag",
    label: "Status Tag",
    type: "tag",
    size: 170,
    minSize: 120,
    // Value is derived (auto-from-notes) but the user can override it
    // manually — clicking the cell opens a tag picker.
    derived: true,
  },
  {
    key: "pipeline",
    label: "Pipeline",
    type: "pipeline",
    size: 170,
    minSize: 130,
  },
  { key: "status", label: "Stav", type: "enum", size: 140, minSize: 110 },
  { key: "priority", label: "Priorita", type: "enum", size: 120, minSize: 100 },
  { key: "phone", label: "Telefon", type: "text", size: 160, minSize: 110 },
  { key: "lastContact", label: "Poslední kontakt", type: "date", size: 160, minSize: 120 },
  { key: "nextFollowUp", label: "Další follow-up", type: "date", size: 170, minSize: 120 },
  { key: "owner", label: "Vlastník", type: "text", size: 160, minSize: 120 },
];

export const FROZEN_KEYS: string[] = ["company"];
