export type LeadStatus =
  | "New"
  | "Contacted"
  | "Follow-up"
  | "Meeting"
  | "Won"
  | "Lost";

export type Priority = "Low" | "Medium" | "High" | "Urgent";

export interface ActivityEntry {
  id: string;
  type: "call" | "email" | "note" | "meeting" | "status";
  text: string;
  at: string; // ISO datetime
}

export interface Lead {
  id: string;
  company: string;
  website: string;
  phone: string;
  email: string;
  status: LeadStatus;
  priority: Priority;
  notes: string;
  lastContact: string | null; // ISO date
  nextFollowUp: string | null; // ISO date
  owner: string;
  tags: string[];
  activity: ActivityEntry[];
  createdAt: string;
  /** Manual Status Tag override. When set, takes precedence over the
   *  auto-detected tag derived from `notes`. `null` / undefined = auto. */
  statusTagOverride?: string | null;
  /** Outreach pipeline label (e.g. "POSLAT EMAIL", "NEZVEDÁ").
   *  Set automatically from source-file colors; can be edited manually.
   *  Acts as a non-owning label — one lead can sit in ALL LEADS AND a
   *  pipeline view at the same time. */
  pipeline?: string | null;
  /** ISO date (YYYY-MM-DD) of the first email sent to this lead.
   *  Populated by the batch-2 note sync; editable in the spreadsheet. */
  firstEmailDate?: string | null;
}

export type TaskStatus = "Todo" | "In Progress" | "Done";

export interface Task {
  id: string;
  title: string;
  notes?: string;
  status: TaskStatus;
  priority: Priority;
  due: string | null; // ISO date
  estimateMins: number;
  createdAt: string;
  completedAt?: string | null;
}

export interface Habit {
  id: string;
  name: string;
  emoji: string;
  color: string; // hsl string
  cadenceTarget: number; // times per week
  /** ISO date -> done */
  log: Record<string, boolean>;
  createdAt: string;
}

export interface Note {
  id: string;
  title: string;
  body: string; // markdown
  folder: string;
  tags: string[];
  pinned: boolean;
  updatedAt: string;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  at: string;
}

export interface DayMetric {
  date: string; // ISO date
  calls: number;
  meetings: number;
  emails: number;
  tasksCompleted: number;
  focusHours: number;
}

/** A Cold Calling sheet (tab). All leads live in a single global pool;
 *  sheets reference IDs. A sheet with `leadIds === undefined` is the
 *  virtual "Všechny leady" view that always shows everything. */
export interface Sheet {
  id: string;
  name: string;
  /** Lead IDs included in this sheet. Undefined = "all leads" virtual view
   *  OR a pipeline-filtered dynamic view (see `pipelineFilter`). */
  leadIds?: string[];
  /** If set, this sheet is a dynamic FILTER view that shows every lead
   *  whose `pipeline` field equals this value. Lead is NOT "owned" by
   *  this sheet — it stays visible in ALL LEADS too. */
  pipelineFilter?: string;
  /** Optional tab color accent. */
  color?: string;
  /** System sheet cannot be deleted (e.g. "Všechny leady"). */
  system?: boolean;
  createdAt: string;
}
