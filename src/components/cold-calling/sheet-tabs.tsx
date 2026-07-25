"use client";

import * as React from "react";
import {
  Copy,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useAppStore } from "@/store/use-app-store";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";

/**
 * Google-Sheets-style tab bar pinned at the bottom of the spreadsheet.
 *
 * - `+` on the left adds a new sheet
 * - Active tab has a colored top border and white card
 * - Right-click (or chevron) opens Rename / Duplicate / Delete
 * - Drag and drop on tabs to reorder
 */
export function SheetTabs() {
  const sheets = useAppStore((s) => s.sheets);
  const activeSheetId = useAppStore((s) => s.activeSheetId);
  const setActiveSheet = useAppStore((s) => s.setActiveSheet);
  const createSheet = useAppStore((s) => s.createSheet);
  const renameSheet = useAppStore((s) => s.renameSheet);
  const deleteSheet = useAppStore((s) => s.deleteSheet);
  const duplicateSheet = useAppStore((s) => s.duplicateSheet);
  const reorderSheets = useAppStore((s) => s.reorderSheets);

  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [draft, setDraft] = React.useState("");
  const [dragId, setDragId] = React.useState<string | null>(null);
  const [overId, setOverId] = React.useState<string | null>(null);

  const startRename = (id: string, name: string) => {
    setEditingId(id);
    setDraft(name);
  };
  const commitRename = () => {
    if (editingId) renameSheet(editingId, draft.trim() || "List");
    setEditingId(null);
  };

  const onDrop = (targetId: string) => {
    if (!dragId || dragId === targetId) {
      setDragId(null);
      setOverId(null);
      return;
    }
    const ids = sheets.map((s) => s.id);
    const from = ids.indexOf(dragId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    ids.splice(to, 0, ids.splice(from, 1)[0]);
    reorderSheets(ids);
    setDragId(null);
    setOverId(null);
  };

  return (
    <div className="flex items-stretch border-t border-gray-300 bg-[#f1f3f4] text-gray-800">
      {/* + add */}
      <button
        onClick={() => createSheet()}
        title="Přidat list"
        className="flex h-9 w-9 shrink-0 items-center justify-center border-r border-gray-300 text-gray-600 hover:bg-gray-200"
      >
        <Plus className="h-4 w-4" />
      </button>

      {/* tabs scroller */}
      <div className="flex flex-1 items-stretch overflow-x-auto no-scrollbar">
        {sheets.map((sheet) => {
          const active = sheet.id === activeSheetId;
          const editing = editingId === sheet.id;
          const over = overId === sheet.id;
          return (
            <div
              key={sheet.id}
              draggable={!editing}
              onDragStart={() => setDragId(sheet.id)}
              onDragOver={(e) => {
                e.preventDefault();
                setOverId(sheet.id);
              }}
              onDragLeave={() => setOverId((cur) => (cur === sheet.id ? null : cur))}
              onDrop={() => onDrop(sheet.id)}
              onDragEnd={() => {
                setDragId(null);
                setOverId(null);
              }}
              onClick={() => setActiveSheet(sheet.id)}
              onDoubleClick={() => startRename(sheet.id, sheet.name)}
              className={cn(
                "group relative flex h-9 cursor-pointer select-none items-center gap-1.5 border-r border-gray-300 px-3 text-[12.5px] transition-colors",
                active
                  ? "bg-white font-medium text-gray-900 shadow-[inset_0_2px_0_0_#1a73e8]"
                  : "text-gray-700 hover:bg-gray-200",
                over && dragId !== sheet.id && "ring-2 ring-blue-400 ring-inset",
              )}
            >
              {editing ? (
                <input
                  autoFocus
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onBlur={commitRename}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitRename();
                    if (e.key === "Escape") setEditingId(null);
                  }}
                  onClick={(e) => e.stopPropagation()}
                  className="h-6 w-32 rounded border border-blue-400 bg-white px-1 text-[12.5px] outline-none"
                />
              ) : (
                <>
                  <span className="max-w-[180px] truncate">{sheet.name}</span>
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <button
                        onClick={(e) => e.stopPropagation()}
                        className={cn(
                          "ml-0.5 grid h-4 w-4 place-items-center rounded text-gray-500 transition-opacity hover:bg-gray-300",
                          active
                            ? "opacity-60 hover:opacity-100"
                            : "opacity-0 group-hover:opacity-60",
                        )}
                        title="Možnosti listu"
                        aria-label="Možnosti listu"
                      >
                        ▾
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="start">
                      <DropdownMenuItem
                        onSelect={() => startRename(sheet.id, sheet.name)}
                      >
                        <Pencil className="h-4 w-4" /> Přejmenovat
                      </DropdownMenuItem>
                      <DropdownMenuItem onSelect={() => duplicateSheet(sheet.id)}>
                        <Copy className="h-4 w-4" /> Duplikovat
                      </DropdownMenuItem>
                      {sheet.id !== "all" && (
                        <>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            className="text-rose-600 focus:bg-rose-50 focus:text-rose-700"
                            onSelect={() => {
                              if (
                                confirm(
                                  `Smazat list „${sheet.name}"? (leady samotné se nesmažou)`,
                                )
                              )
                                deleteSheet(sheet.id);
                            }}
                          >
                            <Trash2 className="h-4 w-4" /> Smazat list
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
