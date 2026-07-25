"use client";

import * as React from "react";
import {
  ColumnDef,
  SortingState,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowDownAZ,
  ArrowUpAZ,
  ChevronsUpDown,
  Download,
  ExternalLink,
  Filter,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { Lead, LeadStatus, Priority } from "@/types";
import { useAppStore } from "@/store/use-app-store";
import {
  GRID_COLUMNS,
  GridColumn,
  SELECT_WIDTH,
  FROZEN_KEYS,
} from "./grid-config";
import {
  LEAD_STATUSES,
  PRIORITIES,
} from "@/lib/lead-meta";
import { PRIORITY_LABEL, STATUS_LABEL } from "@/lib/labels";
import { getLeadTag, TAG_DEFS } from "@/lib/lead-tags";
import { downloadCsv, leadsToCsv, pasteToMatrix } from "@/lib/spreadsheet";
import { cn, computeFollowUpDates, formatDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

const ROW_H = 34;

interface Props {
  onOpenLead: (id: string) => void;
  onImportClick: () => void;
}

/* Google-Sheets-ish status pills displayed inside the `Stav` cell.
   Kept compact and quiet so the auto Status Tag stays the main signal. */
const STATUS_PILL: Record<LeadStatus, string> = {
  New: "bg-slate-100 text-slate-700",
  Contacted: "bg-violet-100 text-violet-700",
  "Follow-up": "bg-amber-100 text-amber-800",
  Meeting: "bg-cyan-100 text-cyan-700",
  Won: "bg-emerald-100 text-emerald-700",
  Lost: "bg-rose-100 text-rose-700",
};

const PRIORITY_COLOR: Record<Priority, { text: string; bars: number }> = {
  Low: { text: "text-slate-500", bars: 1 },
  Medium: { text: "text-sky-600", bars: 2 },
  High: { text: "text-amber-600", bars: 3 },
  Urgent: { text: "text-rose-600", bars: 4 },
};

const isDerivedKey = (k: string) => k.startsWith("_");

export function Spreadsheet({ onOpenLead, onImportClick }: Props) {
  const allLeads = useAppStore((s) => s.leads);
  const sheets = useAppStore((s) => s.sheets);
  const activeSheetId = useAppStore((s) => s.activeSheetId);
  const updateLead = useAppStore((s) => s.updateLead);
  const addLead = useAppStore((s) => s.addLead);
  const deleteLeads = useAppStore((s) => s.deleteLeads);
  const bulkUpdate = useAppStore((s) => s.bulkUpdateLeads);
  const removeLeadsFromSheet = useAppStore((s) => s.removeLeadsFromSheet);
  const moveLeadsToSheet = useAppStore((s) => s.moveLeadsToSheet);
  const addLeadsToSheet = useAppStore((s) => s.addLeadsToSheet);
  const importLeads = useAppStore((s) => s.importLeads);

  const activeSheet = React.useMemo(
    () => sheets.find((sh) => sh.id === activeSheetId) ?? sheets[0],
    [sheets, activeSheetId],
  );

  // The leads visible in this sheet:
  //   - Pipeline-filtered sheet → leads whose `pipeline` === filter (non-owning)
  //   - User sheet with leadIds → exact subset
  //   - Virtual "Všechny leady" → all leads MINUS those owned by a leadIds sheet
  //     (pipeline-filtered sheets do NOT own leads, so leads stay in All)
  const leads = React.useMemo(() => {
    if (activeSheet?.pipelineFilter) {
      const f = activeSheet.pipelineFilter;
      return allLeads.filter((l) => l.pipeline === f);
    }
    if (activeSheet?.leadIds) {
      const ids = new Set(activeSheet.leadIds);
      return allLeads.filter((l) => ids.has(l.id));
    }
    // Virtual "all" — hide leads that are explicitly assigned to another
    // user (leadIds) sheet. Pipeline sheets don't own anything.
    const owned = new Set<string>();
    for (const sh of sheets) {
      if (sh.id !== activeSheet?.id && sh.leadIds) {
        for (const id of sh.leadIds) owned.add(id);
      }
    }
    return owned.size === 0 ? allLeads : allLeads.filter((l) => !owned.has(l.id));
  }, [allLeads, activeSheet, sheets]);

  const [sorting, setSorting] = React.useState<SortingState>([]);
  const [rowSelection, setRowSelection] = React.useState<Record<string, boolean>>({});
  const [globalFilter, setGlobalFilter] = React.useState("");
  const [statusFilter, setStatusFilter] = React.useState<LeadStatus[]>([]);
  const [priorityFilter, setPriorityFilter] = React.useState<Priority[]>([]);
  const [tagFilter, setTagFilter] = React.useState<string[]>([]);

  // Reset selection + filters when switching sheets
  React.useEffect(() => {
    setRowSelection({});
    setGlobalFilter("");
    setStatusFilter([]);
    setPriorityFilter([]);
    setTagFilter([]);
    setActive(null);
    // scroll grid back to top so it doesn't look stuck
    requestAnimationFrame(() => {
      if (scrollRef.current) scrollRef.current.scrollTop = 0;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSheetId]);

  // active cell + editing
  const [active, setActive] = React.useState<{ r: number; c: number } | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [draft, setDraft] = React.useState("");

  const scrollRef = React.useRef<HTMLDivElement>(null);

  const filtered = React.useMemo(() => {
    const q = globalFilter.trim().toLowerCase();
    return leads.filter((l) => {
      if (statusFilter.length && !statusFilter.includes(l.status)) return false;
      if (priorityFilter.length && !priorityFilter.includes(l.priority)) return false;
      if (tagFilter.length) {
        const tag = getLeadTag(l)?.key ?? null;
        if (!tag || !tagFilter.includes(tag)) return false;
      }
      if (!q) return true;
      return [l.company, l.email, l.website, l.phone, l.owner, l.notes].some(
        (f) => String(f).toLowerCase().includes(q),
      );
    });
  }, [leads, globalFilter, statusFilter, priorityFilter, tagFilter]);

  const columns = React.useMemo<ColumnDef<Lead>[]>(() => {
    const select: ColumnDef<Lead> = {
      id: "select",
      size: SELECT_WIDTH,
      enableSorting: false,
      enableResizing: false,
    };
    const data = GRID_COLUMNS.map<ColumnDef<Lead>>((col) => {
      if (col.derived && col.key === "_statusTag") {
        return {
          id: col.key,
          accessorFn: (row) => getLeadTag(row)?.label ?? "",
          header: col.label,
          size: col.size,
          minSize: col.minSize,
          meta: col,
        };
      }
      if (col.derived && col.key.startsWith("_fu")) {
        return {
          id: col.key,
          accessorFn: (row) => {
            const fus = computeFollowUpDates(row.firstEmailDate);
            return (fus as any)[col.key.slice(1)] ?? "";
          },
          header: col.label,
          size: col.size,
          minSize: col.minSize,
          meta: col,
        };
      }
      return {
        id: col.key,
        accessorKey: col.key,
        header: col.label,
        size: col.size,
        minSize: col.minSize,
        meta: col,
      };
    });
    return [select, ...data];
  }, []);

  const table = useReactTable({
    data: filtered,
    columns,
    state: { sorting, rowSelection },
    getRowId: (l) => l.id,
    enableRowSelection: true,
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    columnResizeMode: "onChange",
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  });

  const rows = table.getRowModel().rows;
  const dataCols = GRID_COLUMNS;

  const rowVirtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => ROW_H,
    overscan: 14,
  });

  const frozenLeft = React.useCallback(
    (key: string) => {
      let left = SELECT_WIDTH;
      for (const fk of FROZEN_KEYS) {
        if (fk === key) return left;
        left += table.getColumn(fk)?.getSize() ?? 0;
      }
      return left;
    },
    [table],
  );
  const isFrozen = (key: string) => FROZEN_KEYS.includes(key);
  const frozenTotal =
    SELECT_WIDTH +
    FROZEN_KEYS.reduce(
      (acc, k) => acc + (table.getColumn(k)?.getSize() ?? 0),
      0,
    );

  const selectedIds = Object.keys(rowSelection).filter((k) => rowSelection[k]);

  const commit = React.useCallback(
    (rowIdx: number, col: GridColumn, value: string) => {
      if (col.derived || col.readOnly || isDerivedKey(col.key)) return;
      const lead = rows[rowIdx]?.original;
      if (!lead) return;
      const v = col.type === "date" ? (value ? value : null) : value;
      if ((lead as any)[col.key] === v) return;
      updateLead(lead.id, { [col.key]: v } as Partial<Lead>);
    },
    [rows, updateLead],
  );

  const startEdit = (r: number, c: number, initial?: string) => {
    const col = dataCols[c];
    const lead = rows[r]?.original;
    if (!lead || !col) return;
    if (col.readOnly) return;
    setActive({ r, c });
    // enum + tag + pipeline render a dropdown picker
    if (col.type === "enum" || col.type === "tag" || col.type === "pipeline") {
      setEditing(true);
      return;
    }
    if (col.derived) return; // other derived types stay read-only
    const cur = (lead as any)[col.key] ?? "";
    setDraft(initial !== undefined ? initial : String(cur));
    setEditing(true);
  };

  const move = (dr: number, dc: number) => {
    setActive((prev) => {
      const r = Math.min(rows.length - 1, Math.max(0, (prev?.r ?? 0) + dr));
      const c = Math.min(dataCols.length - 1, Math.max(0, (prev?.c ?? 0) + dc));
      rowVirtualizer.scrollToIndex(r, { align: "auto" });
      ensureColVisible(c);
      return { r, c };
    });
  };

  const ensureColVisible = (c: number) => {
    const el = scrollRef.current;
    if (!el) return;
    let left = SELECT_WIDTH;
    for (let i = 0; i < c; i++)
      left += table.getColumn(dataCols[i].key)?.getSize() ?? dataCols[i].size;
    const width = table.getColumn(dataCols[c].key)?.getSize() ?? dataCols[c].size;
    const viewLeft = el.scrollLeft + frozenTotal;
    const viewRight = el.scrollLeft + el.clientWidth;
    if (left < viewLeft) el.scrollLeft = left - frozenTotal;
    else if (left + width > viewRight)
      el.scrollLeft = left + width - el.clientWidth;
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (editing) return;
    if (!active) {
      if (rows.length) setActive({ r: 0, c: 0 });
      return;
    }
    const { r, c } = active;
    const col = dataCols[c];
    const meta = e.metaKey || e.ctrlKey;

    if (meta && e.key.toLowerCase() === "c") {
      e.preventDefault();
      copy();
      return;
    }
    if (meta && e.key.toLowerCase() === "v") {
      e.preventDefault();
      paste();
      return;
    }
    if (meta && e.key.toLowerCase() === "a") {
      e.preventDefault();
      table.toggleAllRowsSelected(true);
      return;
    }
    switch (e.key) {
      case "ArrowUp":
        e.preventDefault();
        move(-1, 0);
        break;
      case "ArrowDown":
        e.preventDefault();
        move(1, 0);
        break;
      case "ArrowLeft":
        e.preventDefault();
        move(0, -1);
        break;
      case "ArrowRight":
      case "Tab":
        e.preventDefault();
        move(0, e.shiftKey ? -1 : 1);
        break;
      case "Enter":
        e.preventDefault();
        startEdit(r, c);
        break;
      case "Backspace":
      case "Delete":
        e.preventDefault();
        if (col.key === "_statusTag") {
          // clear manual override -> revert to auto-from-notes
          const lead = rows[r]?.original;
          if (lead) updateLead(lead.id, { statusTagOverride: null });
        } else if (col.type !== "enum" && !col.derived) {
          commit(r, col, "");
        }
        break;
      case " ":
        e.preventDefault();
        rows[r]?.toggleSelected();
        break;
      default:
        if (
          e.key.length === 1 &&
          !meta &&
          !col.derived &&
          (col.type === "text" || col.type === "email" || col.type === "link")
        ) {
          startEdit(r, c, e.key);
        }
    }
  };

  const copy = () => {
    let text = "";
    if (selectedIds.length) {
      text = rows
        .filter((row) => row.getIsSelected())
        .map((row) =>
          dataCols
            .map((col) => {
              if (col.key === "_statusTag")
                return getLeadTag(row.original)?.label ?? "";
              return (row.original as any)[col.key] ?? "";
            })
            .join("\t"),
        )
        .join("\n");
    } else if (active) {
      const col = dataCols[active.c];
      const lead = rows[active.r]?.original;
      if (col.key === "_statusTag") text = (lead ? getLeadTag(lead) : null)?.label ?? "";
      else text = String((lead as any)?.[col.key] ?? "");
    }
    navigator.clipboard?.writeText(text);
  };

  const paste = async () => {
    if (!active) return;
    try {
      const text = await navigator.clipboard.readText();
      const matrix = pasteToMatrix(text);
      if (matrix.length === 0) return;

      // Split the matrix into:
      //   - rows that overlap with existing visible rows → update in place
      //   - rows past the last visible row → become brand-new leads
      const newLeads: Partial<Lead>[] = [];

      matrix.forEach((line, dr) => {
        const r = active.r + dr;
        const targetLead = rows[r]?.original;

        if (targetLead) {
          // overwrite existing cells
          line.forEach((val, dc) => {
            const c = active.c + dc;
            const col = dataCols[c];
            if (!col || col.type === "enum" || col.derived) return;
            commit(r, col, val);
          });
        } else {
          // build a new lead row from the pasted line
          const newLead: Partial<Lead> = {};
          if (activeSheet?.pipelineFilter) {
            (newLead as any).pipeline = activeSheet.pipelineFilter;
          }
          let realFields = 0;
          line.forEach((val, dc) => {
            const c = active.c + dc;
            const col = dataCols[c];
            if (
              !col ||
              col.type === "enum" ||
              col.derived ||
              col.key.startsWith("_")
            )
              return;
            const v = String(val ?? "").trim();
            if (!v) return;
            (newLead as any)[col.key] = v;
            realFields++;
          });
          if (realFields > 0) newLeads.push(newLead);
        }
      });

      if (newLeads.length > 0) {
        const newIds = importLeads(newLeads);
        // For manual leadIds-based sheets, also add the new leads to the
        // current sheet so they remain visible right after paste.
        if (
          activeSheet?.leadIds &&
          !activeSheet.pipelineFilter &&
          Array.isArray(newIds)
        ) {
          addLeadsToSheet(activeSheet.id, newIds);
        }
      }
    } catch {
      /* clipboard blocked */
    }
  };

  const addRow = () => {
    // Ensure the new lead is actually visible in the currently-active sheet:
    //   - pipeline-filtered sheet → stamp lead.pipeline with the filter value
    //   - leadIds sheet (manual)  → also append the new id to that sheet
    //   - virtual "Všechny leady" → no extra step needed
    const initial: Partial<Lead> = {};
    if (activeSheet?.pipelineFilter) {
      initial.pipeline = activeSheet.pipelineFilter;
    }
    const id = addLead(initial);
    if (activeSheet?.leadIds && !activeSheet.pipelineFilter) {
      addLeadsToSheet(activeSheet.id, [id]);
    }
    setGlobalFilter("");
    setStatusFilter([]);
    setPriorityFilter([]);
    setTagFilter([]);
    requestAnimationFrame(() => {
      setActive({ r: 0, c: 0 });
      startEditById(id, 0);
    });
  };
  const startEditById = (id: string, c: number) => {
    const idx = table.getRowModel().rows.findIndex((row) => row.id === id);
    if (idx >= 0) {
      setActive({ r: idx, c });
      startEdit(idx, c);
    }
  };

  const totalWidth =
    SELECT_WIDTH +
    dataCols.reduce(
      (acc, col) => acc + (table.getColumn(col.key)?.getSize() ?? col.size),
      0,
    );

  const hasFilters =
    !!globalFilter ||
    statusFilter.length > 0 ||
    priorityFilter.length > 0 ||
    tagFilter.length > 0;

  return (
    <div className="flex h-full flex-col gap-2 rounded-md border border-gray-300 bg-white text-gray-900 shadow-sm">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 px-3 py-2">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            value={globalFilter}
            onChange={(e) => setGlobalFilter(e.target.value)}
            placeholder="Hledat leady…"
            className="h-8 w-56 border-gray-300 bg-white pl-8 text-gray-900 placeholder:text-gray-400 shadow-none focus-visible:border-blue-500 focus-visible:ring-blue-200"
          />
        </div>

        <FilterMenu
          label="Stav"
          options={LEAD_STATUSES}
          getLabel={(o) => STATUS_LABEL[o as LeadStatus]}
          value={statusFilter}
          onChange={(v) => setStatusFilter(v as LeadStatus[])}
        />
        <FilterMenu
          label="Priorita"
          options={PRIORITIES}
          getLabel={(o) => PRIORITY_LABEL[o as Priority]}
          value={priorityFilter}
          onChange={(v) => setPriorityFilter(v as Priority[])}
        />
        <FilterMenu
          label="Tag"
          options={TAG_DEFS.map((t) => t.key)}
          value={tagFilter}
          onChange={setTagFilter}
        />
        {hasFilters && (
          <Button
            variant="ghost"
            size="sm"
            className="text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            onClick={() => {
              setGlobalFilter("");
              setStatusFilter([]);
              setPriorityFilter([]);
              setTagFilter([]);
            }}
          >
            <X className="h-3.5 w-3.5" /> Vymazat
          </Button>
        )}

        <div className="ml-auto flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="border-gray-300 bg-white text-gray-700 shadow-none hover:bg-gray-50"
            onClick={onImportClick}
          >
            <Upload className="h-4 w-4" /> Importovat
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="border-gray-300 bg-white text-gray-700 shadow-none hover:bg-gray-50"
            onClick={() => downloadCsv("leady.csv", leadsToCsv(filtered))}
          >
            <Download className="h-4 w-4" /> Exportovat
          </Button>
          <Button
            size="sm"
            className="bg-blue-600 text-white shadow-none hover:bg-blue-700"
            onClick={addRow}
          >
            <Plus className="h-4 w-4" /> Přidat lead
          </Button>
        </div>
      </div>

      {/* Bulk action bar */}
      {selectedIds.length > 0 && (
        <div className="mx-2 flex items-center gap-2 rounded-md border border-blue-300 bg-blue-50 px-3 py-1.5 text-sm text-blue-900 animate-fade-in">
          <Badge className="border-transparent bg-blue-600/15 text-blue-700">
            {selectedIds.length} vybráno
          </Badge>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="border-gray-300 bg-white text-gray-700 shadow-none hover:bg-gray-50"
              >
                Nastavit stav
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {LEAD_STATUSES.map((s) => (
                <DropdownMenuItem
                  key={s}
                  onClick={() => bulkUpdate(selectedIds, { status: s as LeadStatus })}
                >
                  {STATUS_LABEL[s]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="border-gray-300 bg-white text-gray-700 shadow-none hover:bg-gray-50"
              >
                Nastavit prioritu
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              {PRIORITIES.map((p) => (
                <DropdownMenuItem
                  key={p}
                  onClick={() => bulkUpdate(selectedIds, { priority: p as Priority })}
                >
                  {PRIORITY_LABEL[p]}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {/* Move/Copy to other sheet (manual + pipeline targets) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="outline"
                size="sm"
                className="border-gray-300 bg-white text-gray-700 shadow-none hover:bg-gray-50"
              >
                Přesunout do listu
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className="max-h-[70vh] overflow-y-auto">
              {(() => {
                const allSheet = sheets.find((sh) => sh.id === "all");
                const manualTargets = sheets.filter(
                  (sh) =>
                    sh.id !== activeSheetId &&
                    sh.id !== "all" &&
                    sh.leadIds &&
                    !sh.pipelineFilter,
                );
                const pipelineTargets = sheets.filter(
                  (sh) => sh.id !== activeSheetId && sh.pipelineFilter,
                );
                return (
                  <>
                    {activeSheetId !== "all" && allSheet && (
                      <>
                        <DropdownMenuItem
                          onClick={() => {
                            moveLeadsToSheet(activeSheetId, "all", selectedIds);
                            setRowSelection({});
                          }}
                        >
                          <span className="flex items-center gap-1.5">
                            <span className="rounded bg-gray-100 px-1 text-[9px] font-semibold text-gray-700">
                              VŠECHNY
                            </span>
                            Všechny leady
                            <span className="ml-1 text-[10px] text-muted-foreground">
                              (vyčistit pipeline + listy)
                            </span>
                          </span>
                        </DropdownMenuItem>
                        {(manualTargets.length > 0 || pipelineTargets.length > 0) && (
                          <DropdownMenuSeparator />
                        )}
                      </>
                    )}
                    {manualTargets.map((sh) => (
                      <DropdownMenuItem
                        key={sh.id}
                        onClick={() => {
                          moveLeadsToSheet(activeSheetId, sh.id, selectedIds);
                          setRowSelection({});
                        }}
                      >
                        {sh.name}
                      </DropdownMenuItem>
                    ))}
                    {pipelineTargets.length > 0 && manualTargets.length > 0 && (
                      <DropdownMenuSeparator />
                    )}
                    {pipelineTargets.map((sh) => (
                      <DropdownMenuItem
                        key={sh.id}
                        onClick={() => {
                          moveLeadsToSheet(activeSheetId, sh.id, selectedIds);
                          setRowSelection({});
                        }}
                      >
                        <span className="flex items-center gap-1.5">
                          <span className="rounded bg-purple-100 px-1 text-[9px] font-semibold text-purple-700">
                            PIPELINE
                          </span>
                          {sh.name}
                        </span>
                      </DropdownMenuItem>
                    ))}
                    {manualTargets.length === 0 &&
                      pipelineTargets.length === 0 &&
                      activeSheetId === "all" && (
                        <DropdownMenuItem disabled>
                          Žádný cílový list
                        </DropdownMenuItem>
                      )}
                  </>
                );
              })()}
            </DropdownMenuContent>
          </DropdownMenu>
          {activeSheet?.leadIds && (
            <Button
              variant="outline"
              size="sm"
              className="border-gray-300 bg-white text-gray-700 shadow-none hover:bg-gray-50"
              onClick={() => {
                removeLeadsFromSheet(activeSheetId, selectedIds);
                setRowSelection({});
              }}
              title="Odstranit z listu (leady zůstanou v poolu)"
            >
              Odebrat z listu
            </Button>
          )}
          <Button
            variant="ghost"
            size="sm"
            className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
            onClick={() => {
              if (
                confirm(
                  `Trvale smazat ${selectedIds.length} ${
                    selectedIds.length === 1 ? "lead" : "leadů"
                  } ze všech listů?`,
                )
              ) {
                deleteLeads(selectedIds);
                setRowSelection({});
              }
            }}
          >
            <Trash2 className="h-4 w-4" /> Smazat
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="ml-auto text-gray-600 hover:bg-gray-100 hover:text-gray-900"
            onClick={() => setRowSelection({})}
          >
            Zrušit výběr
          </Button>
        </div>
      )}

      {/* Grid */}
      <div
        ref={scrollRef}
        tabIndex={0}
        onKeyDown={onKeyDown}
        className="relative flex-1 overflow-auto bg-white outline-none focus-visible:ring-2 focus-visible:ring-blue-300"
        style={{ contain: "strict" }}
      >
        <div style={{ width: totalWidth, position: "relative" }}>
          {/* Header */}
          <div
            className="sticky top-0 z-20 flex h-8 border-b border-gray-300 bg-[#f8f9fa]"
            style={{ width: totalWidth }}
          >
            <HeaderCell
              frozen
              left={0}
              width={SELECT_WIDTH}
              className="justify-center"
            >
              <Checkbox
                checked={
                  table.getIsAllRowsSelected()
                    ? true
                    : table.getIsSomeRowsSelected()
                      ? "indeterminate"
                      : false
                }
                onCheckedChange={(v) => table.toggleAllRowsSelected(!!v)}
                className="h-3.5 w-3.5 border-gray-400 data-[state=checked]:border-blue-600 data-[state=checked]:bg-blue-600"
              />
            </HeaderCell>
            {dataCols.map((col) => {
              const column = table.getColumn(col.key)!;
              const size = column.getSize();
              const sortDir = column.getIsSorted();
              return (
                <HeaderCell
                  key={col.key}
                  frozen={isFrozen(col.key)}
                  left={isFrozen(col.key) ? frozenLeft(col.key) : undefined}
                  width={size}
                >
                  <button
                    className="flex flex-1 items-center gap-1 truncate text-left text-[12px] font-semibold uppercase tracking-wide text-gray-600 hover:text-gray-900"
                    onClick={() => column.toggleSorting()}
                  >
                    <span className="truncate">{col.label}</span>
                    {sortDir === "asc" ? (
                      <ArrowUpAZ className="h-3.5 w-3.5 text-blue-600" />
                    ) : sortDir === "desc" ? (
                      <ArrowDownAZ className="h-3.5 w-3.5 text-blue-600" />
                    ) : (
                      <ChevronsUpDown className="h-3 w-3 opacity-30" />
                    )}
                  </button>
                  <div
                    onDoubleClick={() => column.resetSize()}
                    onPointerDown={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      startResize(e, column, table);
                    }}
                    className="absolute right-0 top-0 h-full w-1.5 cursor-col-resize touch-none select-none hover:bg-blue-300"
                  />
                </HeaderCell>
              );
            })}
          </div>

          {/* Body */}
          <div
            style={{
              height: rowVirtualizer.getTotalSize(),
              position: "relative",
              width: totalWidth,
            }}
          >
            {rowVirtualizer.getVirtualItems().map((vi) => {
              const row = rows[vi.index];
              const lead = row.original;
              const selected = row.getIsSelected();
              const tag = getLeadTag(lead);
              // Selection wins over tag tint; default is white.
              const rowBg = selected
                ? "bg-blue-50"
                : tag?.rowTint ?? "bg-white";

              // When this row is the one being edited, lift it above
              // sibling rows so any inline dropdown (Pipeline / Status Tag /
              // Stav / Priorita) can extend out without being covered by
              // the next row's stacking context.
              const isEditingRow = editing && active?.r === vi.index;
              return (
                <div
                  key={row.id}
                  className={cn(
                    "group absolute left-0 flex border-b border-gray-200",
                    rowBg,
                  )}
                  style={{
                    transform: `translateY(${vi.start}px)`,
                    height: ROW_H,
                    width: totalWidth,
                    zIndex: isEditingRow ? 50 : undefined,
                  }}
                >
                  <BodyCellShell
                    frozen
                    left={0}
                    width={SELECT_WIDTH}
                    bgClass={rowBg}
                    className="justify-center"
                  >
                    <span className="grid place-items-center">
                      <span className="group-hover:hidden tabular text-[11px] text-gray-400 data-[on]:hidden" data-on={selected || undefined}>
                        {!selected && vi.index + 1}
                      </span>
                      <Checkbox
                        checked={selected}
                        onCheckedChange={() => row.toggleSelected()}
                        className={cn(
                          "absolute h-3.5 w-3.5 border-gray-400 data-[state=checked]:border-blue-600 data-[state=checked]:bg-blue-600",
                          !selected && "opacity-0 group-hover:opacity-100",
                        )}
                      />
                    </span>
                  </BodyCellShell>

                  {dataCols.map((col, ci) => {
                    const size = table.getColumn(col.key)?.getSize() ?? col.size;
                    const isActive = active?.r === vi.index && active?.c === ci;
                    return (
                      <BodyCellShell
                        key={col.key}
                        frozen={isFrozen(col.key)}
                        left={isFrozen(col.key) ? frozenLeft(col.key) : undefined}
                        width={size}
                        bgClass={rowBg}
                        active={isActive}
                        className={
                          col.key === "firstEmailDate"
                            ? "bg-gray-100"
                            : undefined
                        }
                        onMouseDown={() => {
                          // Commit the current edit before moving focus.
                          // Without this, mousedown on another cell unmounts
                          // the input before React fires onBlur, dropping
                          // the typed text.
                          if (
                            editing &&
                            active &&
                            (active.r !== vi.index || active.c !== ci)
                          ) {
                            const prevCol = dataCols[active.c];
                            if (prevCol) commit(active.r, prevCol, draft);
                          }
                          setActive({ r: vi.index, c: ci });
                          // Single click opens the editor directly.
                          // startEdit no-ops for readOnly / derived cells.
                          startEdit(vi.index, ci);
                        }}
                        onDoubleClick={() => startEdit(vi.index, ci)}
                      >
                        <CellRenderer
                          col={col}
                          lead={lead}
                          editing={isActive && editing}
                          draft={draft}
                          setDraft={setDraft}
                          onCommitText={(val) => {
                            commit(vi.index, col, val);
                            setEditing(false);
                          }}
                          onCancel={() => setEditing(false)}
                          onCommitEnum={(val) => {
                            if (col.key === "_statusTag") {
                              // sentinel "__auto__" clears the override
                              updateLead(lead.id, {
                                statusTagOverride: val === "__auto__" ? null : val,
                              });
                            } else if (col.key === "pipeline") {
                              // sentinel "__clear__" clears the pipeline
                              updateLead(lead.id, {
                                pipeline: val === "__clear__" ? null : val,
                              });
                            } else {
                              updateLead(lead.id, { [col.key]: val } as Partial<Lead>);
                            }
                            setEditing(false);
                          }}
                          onNav={(dr, dc) => {
                            setEditing(false);
                            move(dr, dc);
                          }}
                          onOpen={() => onOpenLead(lead.id)}
                          isFirst={col.key === "company"}
                        />
                      </BodyCellShell>
                    );
                  })}
                </div>
              );
            })}
          </div>

          {rows.length === 0 && leads.length > 0 && (
            <div className="flex h-40 items-center justify-center text-sm text-gray-500">
              Žádné leady neodpovídají filtrům.
            </div>
          )}
          {leads.length === 0 && (
            <div className="flex h-72 flex-col items-center justify-center gap-3 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-xl bg-blue-50 text-blue-600">
                <Upload className="h-6 w-6" />
              </span>
              <div>
                <p className="text-base font-semibold text-gray-900">Žádné leady</p>
                <p className="mt-1 max-w-xs text-sm text-gray-500">
                  Naimportuj CSV, XLSX nebo PDF, nebo přidej první lead ručně.
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  className="bg-blue-600 text-white shadow-none hover:bg-blue-700"
                  onClick={onImportClick}
                >
                  <Upload className="h-4 w-4" /> Importovat soubor
                </Button>
                <Button
                  variant="outline"
                  className="border-gray-300 bg-white text-gray-700 shadow-none hover:bg-gray-50"
                  onClick={addRow}
                >
                  <Plus className="h-4 w-4" /> Přidat lead
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* status bar */}
      <p className="border-t border-gray-200 px-3 py-1.5 text-[11px] text-gray-500">
        {rows.length.toLocaleString("cs-CZ")} z{" "}
        {leads.length.toLocaleString("cs-CZ")} leadů · Klikni do buňky a piš · ↵
        editovat · ⌘C/⌘V kopírovat/vložit · ⌘A vybrat vše · tažením záhlaví měníš
        šířku · Status Tag se generuje automaticky z Poznámky
      </p>
    </div>
  );
}

/* ------------------------------ subcomponents ------------------------------ */

function startResize(e: React.PointerEvent, column: any, table: any) {
  const startX = e.clientX;
  const startSize = column.getSize();
  const min = column.columnDef.minSize ?? 80;
  const onMove = (ev: PointerEvent) => {
    const next = Math.max(min, startSize + (ev.clientX - startX));
    table.setColumnSizing((old: Record<string, number>) => ({
      ...old,
      [column.id]: next,
    }));
  };
  const onUp = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
  };
  window.addEventListener("pointermove", onMove);
  window.addEventListener("pointerup", onUp);
}

function HeaderCell({
  children,
  width,
  frozen,
  left,
  className,
}: {
  children: React.ReactNode;
  width: number;
  frozen?: boolean;
  left?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "relative flex items-center gap-1 border-r border-gray-200 px-3",
        frozen && "z-30 bg-[#f8f9fa]",
        className,
      )}
      style={{
        width,
        minWidth: width,
        position: frozen ? "sticky" : undefined,
        left: frozen ? left : undefined,
      }}
    >
      {children}
    </div>
  );
}

function BodyCellShell({
  children,
  width,
  frozen,
  left,
  bgClass,
  active,
  className,
  onMouseDown,
  onDoubleClick,
}: {
  children: React.ReactNode;
  width: number;
  frozen?: boolean;
  left?: number;
  bgClass?: string;
  active?: boolean;
  className?: string;
  onMouseDown?: () => void;
  onDoubleClick?: () => void;
}) {
  return (
    <div
      onMouseDown={onMouseDown}
      onDoubleClick={onDoubleClick}
      className={cn(
        "relative flex h-full items-center border-r border-gray-200 px-3 text-[13px] text-gray-900",
        frozen && cn("z-10", bgClass ?? "bg-white"),
        active &&
          "z-[15] outline outline-2 -outline-offset-2 outline-blue-600",
        className,
      )}
      style={{
        width,
        minWidth: width,
        position: frozen ? "sticky" : undefined,
        left: frozen ? left : undefined,
      }}
    >
      {children}
    </div>
  );
}

function CellRenderer({
  col,
  lead,
  editing,
  draft,
  setDraft,
  onCommitText,
  onCommitEnum,
  onCancel,
  onNav,
  onOpen,
  isFirst,
}: {
  col: GridColumn;
  lead: Lead;
  editing: boolean;
  draft: string;
  setDraft: (v: string) => void;
  onCommitText: (val: string) => void;
  onCommitEnum: (val: string) => void;
  onCancel: () => void;
  onNav: (dr: number, dc: number) => void;
  onOpen: () => void;
  isFirst?: boolean;
}) {
  // Status Tag — auto-detected from notes, manually overridable via dropdown.
  if (col.type === "tag") {
    if (editing) {
      const isOverridden = !!lead.statusTagOverride;
      return (
        <div className="absolute left-0 top-full z-50 mt-0.5 w-56 rounded-md border border-gray-200 bg-white p-1 shadow-xl animate-fade-in">
          <button
            onMouseDown={(e) => {
              e.preventDefault();
              onCommitEnum("__auto__");
            }}
            className={cn(
              "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-gray-800 hover:bg-gray-100",
              !isOverridden && "bg-gray-50",
            )}
          >
            <span className="grid h-4 w-4 place-items-center rounded-full border border-gray-300 text-[10px] text-gray-500">
              A
            </span>
            <span className="flex-1">Auto (z poznámky)</span>
            {!isOverridden && (
              <span className="text-[10px] text-gray-400">aktivní</span>
            )}
          </button>
          <div className="my-1 h-px bg-gray-200" />
          {TAG_DEFS.map((t) => (
            <button
              key={t.key}
              onMouseDown={(e) => {
                e.preventDefault();
                onCommitEnum(t.key);
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-gray-800 hover:bg-gray-100",
                lead.statusTagOverride === t.key && "bg-gray-50",
              )}
            >
              <span
                className={cn(
                  "inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold",
                  t.badge,
                  t.glow,
                )}
              >
                {t.label}
              </span>
              {lead.statusTagOverride === t.key && (
                <span className="ml-auto text-[10px] text-gray-400">vybráno</span>
              )}
            </button>
          ))}
        </div>
      );
    }
    const tag = getLeadTag(lead);
    if (!tag) {
      return (
        <span className="text-gray-300 group-hover:text-gray-400">+</span>
      );
    }
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold tracking-wide",
          tag.badge,
          tag.glow,
        )}
      >
        {tag.label}
        {lead.statusTagOverride && (
          <span
            className="ml-1 opacity-70"
            title="Manuálně nastaveno"
          >
            ✱
          </span>
        )}
      </span>
    );
  }

  // Pipeline — outreach stage label, editable via dropdown.
  if (col.type === "pipeline") {
    const PIPELINES = [
      { key: "POSLAT EMAIL", badge: "bg-purple-600 text-white" },
      { key: "NEZVEDÁ", badge: "bg-cyan-500 text-white" },
      { key: "NEMÁ ZÁJEM", badge: "bg-rose-500 text-white" },
      { key: "ZÁJEM", badge: "bg-blue-500 text-white" },
      { key: "CALLBACK", badge: "bg-orange-500 text-white" },
      { key: "SCHŮZKA", badge: "bg-emerald-500 text-white" },
      { key: "ROZJEDNANÉ", badge: "bg-indigo-500 text-white" },
      { key: "JEŠTĚ SE OZVAT", badge: "bg-teal-500 text-white" },
      { key: "ZAVOLAT POZDĚJI", badge: "bg-amber-500 text-white" },
      { key: "CLOSED", badge: "bg-slate-600 text-white" },
      { key: "POLO CLOSED", badge: "bg-slate-400 text-white" },
    ];
    if (editing) {
      return (
        <div className="absolute left-0 top-full z-50 mt-0.5 w-60 rounded-md border border-gray-200 bg-white p-1 shadow-xl animate-fade-in">
          <button
            onMouseDown={(e) => {
              e.preventDefault();
              onCommitEnum("__clear__");
            }}
            className={cn(
              "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-gray-800 hover:bg-gray-100",
              !lead.pipeline && "bg-gray-50",
            )}
          >
            <span className="grid h-4 w-4 place-items-center rounded-full border border-gray-300 text-[10px] text-gray-500">
              —
            </span>
            <span className="flex-1">Bez pipeline</span>
          </button>
          <div className="my-1 h-px bg-gray-200" />
          {PIPELINES.map((p) => (
            <button
              key={p.key}
              onMouseDown={(e) => {
                e.preventDefault();
                onCommitEnum(p.key);
              }}
              className={cn(
                "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-gray-800 hover:bg-gray-100",
                lead.pipeline === p.key && "bg-gray-50",
              )}
            >
              <span
                className={cn(
                  "inline-flex items-center rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wide",
                  p.badge,
                )}
              >
                {p.key}
              </span>
              {lead.pipeline === p.key && (
                <span className="ml-auto text-[10px] text-gray-400">vybráno</span>
              )}
            </button>
          ))}
        </div>
      );
    }
    if (!lead.pipeline) {
      return (
        <span className="text-gray-300 group-hover:text-gray-400">+</span>
      );
    }
    const pdef = PIPELINES.find((p) => p.key === lead.pipeline);
    return (
      <span
        className={cn(
          "inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold tracking-wide",
          pdef?.badge ?? "bg-gray-400 text-white",
        )}
      >
        {lead.pipeline}
      </span>
    );
  }

  // Derived follow-up email columns: compute from firstEmailDate at render.
  let value: string | null = null;
  if (col.derived && col.key.startsWith("_fu")) {
    const fus = computeFollowUpDates(lead.firstEmailDate);
    value = (fus as any)[col.key.slice(1)] ?? null;
  } else {
    value = (lead as any)[col.key] as string | null;
  }

  if (editing && col.type === "enum") {
    const options = col.key === "status" ? LEAD_STATUSES : PRIORITIES;
    return (
      <div className="absolute left-0 top-full z-50 mt-0.5 w-44 rounded-md border border-gray-200 bg-white p-1 shadow-lg animate-fade-in">
        {options.map((opt) => (
          <button
            key={opt}
            onMouseDown={(e) => {
              e.preventDefault();
              onCommitEnum(opt);
            }}
            className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm text-gray-800 hover:bg-gray-100"
          >
            {col.key === "status"
              ? STATUS_LABEL[opt as LeadStatus]
              : PRIORITY_LABEL[opt as Priority]}
          </button>
        ))}
      </div>
    );
  }

  if (editing) {
    return (
      <input
        autoFocus
        type={col.type === "date" ? "date" : "text"}
        defaultValue={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={(e) => onCommitText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onCommitText((e.target as HTMLInputElement).value);
            onNav(1, 0);
          } else if (e.key === "Escape") {
            e.preventDefault();
            onCancel();
          } else if (e.key === "Tab") {
            e.preventDefault();
            onCommitText((e.target as HTMLInputElement).value);
            onNav(0, e.shiftKey ? -1 : 1);
          }
        }}
        className="absolute inset-0 z-10 h-full w-full bg-white px-3 text-[13px] text-gray-900 outline-none ring-2 ring-inset ring-blue-500"
      />
    );
  }

  if (col.type === "enum") {
    if (col.key === "status") {
      const v = value as LeadStatus;
      const cls = STATUS_PILL[v] ?? STATUS_PILL.New;
      return (
        <span className={cn("inline-flex items-center rounded px-1.5 py-0.5 text-[11px] font-medium", cls)}>
          {STATUS_LABEL[v] ?? v}
        </span>
      );
    }
    const v = value as Priority;
    const pr = PRIORITY_COLOR[v] ?? PRIORITY_COLOR.Medium;
    return (
      <span className={cn("inline-flex items-center gap-1.5 text-[12px] font-medium", pr.text)}>
        <span className="flex items-end gap-0.5">
          {[1, 2, 3, 4].map((b) => (
            <span
              key={b}
              className={cn(
                "w-0.5 rounded-full",
                b <= pr.bars ? "bg-current" : "bg-current/25",
              )}
              style={{ height: 4 + b * 2 }}
            />
          ))}
        </span>
        {PRIORITY_LABEL[v] ?? v}
      </span>
    );
  }

  if (col.type === "link" && value) {
    const href = value.startsWith("http") ? value : `https://${value}`;
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        onMouseDown={(e) => e.stopPropagation()}
        className="group/link flex items-center gap-1 truncate text-blue-600 hover:underline"
      >
        <span className="truncate">{value.replace(/^https?:\/\//, "")}</span>
        <ExternalLink className="h-3 w-3 shrink-0 opacity-0 group-hover/link:opacity-100" />
      </a>
    );
  }

  if (col.type === "email" && value) {
    return (
      <a
        href={`mailto:${value}`}
        onMouseDown={(e) => e.stopPropagation()}
        className="truncate text-gray-900 hover:text-blue-600"
      >
        {value}
      </a>
    );
  }

  if (col.type === "date") {
    const isFirstEmail = col.key === "firstEmailDate";
    const isFollowUp = col.derived && col.key.startsWith("_fu");
    return (
      <span
        className={cn(
          "tabular",
          isFirstEmail && "font-bold text-gray-900",
          isFollowUp && "font-bold text-gray-900",
          !isFirstEmail && !isFollowUp && "text-gray-600",
        )}
      >
        {formatDate(value)}
      </span>
    );
  }

  return (
    <span className="flex w-full items-center gap-2 truncate">
      <span className="truncate">
        {value || <span className="text-gray-300">—</span>}
      </span>
      {isFirst && value && (
        <button
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onOpen();
          }}
          className="ml-auto shrink-0 rounded p-1 text-gray-400 opacity-0 transition-opacity hover:bg-gray-100 hover:text-blue-600 group-hover:opacity-100"
          title="Otevřít detail"
        >
          <ExternalLink className="h-3.5 w-3.5" />
        </button>
      )}
    </span>
  );
}

function FilterMenu({
  label,
  options,
  value,
  onChange,
  getLabel,
}: {
  label: string;
  options: readonly string[];
  value: string[];
  onChange: (v: string[]) => void;
  getLabel?: (opt: string) => string;
}) {
  const display = getLabel ?? ((o: string) => o);
  const toggle = (opt: string) =>
    onChange(value.includes(opt) ? value.filter((v) => v !== opt) : [...value, opt]);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={cn(
            "border-gray-300 bg-white text-gray-700 shadow-none hover:bg-gray-50",
            value.length && "border-blue-400 text-blue-700",
          )}
        >
          <Filter className="h-3.5 w-3.5" /> {label}
          {value.length > 0 && (
            <Badge className="ml-1 border-transparent bg-blue-100 text-blue-700">
              {value.length}
            </Badge>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {options.map((opt) => (
          <DropdownMenuCheckboxItem
            key={opt}
            checked={value.includes(opt)}
            onSelect={(e) => {
              e.preventDefault();
              toggle(opt);
            }}
          >
            {display(opt)}
          </DropdownMenuCheckboxItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
