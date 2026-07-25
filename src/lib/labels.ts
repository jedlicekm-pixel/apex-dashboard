import { LeadStatus, Priority, TaskStatus } from "@/types";

/**
 * Display labels (Czech). Underlying values stay English so CSV/XLSX
 * import/export stays portable.
 */

export const STATUS_LABEL: Record<LeadStatus, string> = {
  New: "Nový",
  Contacted: "Kontaktováno",
  "Follow-up": "Follow-up",
  Meeting: "Schůzka",
  Won: "Vyhráno",
  Lost: "Ztraceno",
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  Low: "Nízká",
  Medium: "Střední",
  High: "Vysoká",
  Urgent: "Urgentní",
};

export const TASK_STATUS_LABEL: Record<TaskStatus, string> = {
  Todo: "K udělání",
  "In Progress": "Probíhá",
  Done: "Hotovo",
};

export const ACTIVITY_TYPE_LABEL: Record<string, string> = {
  call: "Hovor",
  email: "E-mail",
  meeting: "Schůzka",
  note: "Poznámka",
  status: "Stav",
};
