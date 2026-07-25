import {
  Bot,
  CalendarCheck,
  LayoutDashboard,
  LineChart,
  ListTodo,
  Map,
  NotebookPen,
  PhoneCall,
  Settings,
  Workflow,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  hint?: string;
}

export const NAV_ITEMS: NavItem[] = [
  { label: "Přehled", href: "/", icon: LayoutDashboard, hint: "Souhrn dne" },
  {
    label: "Cold calling",
    href: "/cold-calling",
    icon: PhoneCall,
    hint: "Pipeline leadů",
  },
  {
    label: "Outreach systém",
    href: "/outreach",
    icon: Workflow,
    hint: "Playbook & workflow",
  },
  {
    label: "Business roadmap",
    href: "/business-roadmap",
    icon: Map,
    hint: "Firmy & databáze",
  },
  { label: "Úkoly", href: "/tasks", icon: ListTodo, hint: "Denní plánování" },
  { label: "Návyky", href: "/habits", icon: CalendarCheck, hint: "Streaky" },
  {
    label: "Výkon",
    href: "/performance",
    icon: LineChart,
    hint: "Analytika",
  },
  { label: "Poznámky", href: "/notes", icon: NotebookPen, hint: "Znalostní báze" },
  { label: "AI asistent", href: "/assistant", icon: Bot, hint: "Zeptej se" },
  { label: "Nastavení", href: "/settings", icon: Settings },
];
