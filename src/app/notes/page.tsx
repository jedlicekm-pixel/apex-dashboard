"use client";

import * as React from "react";
import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import {
  Eye,
  FileText,
  FolderClosed,
  Hash,
  Pencil,
  Pin,
  PinOff,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { useAppStore } from "@/store/use-app-store";
import { useHydrated } from "@/hooks/use-hydrated";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { mdToHtml } from "@/lib/markdown";
import { cn, relativeDate } from "@/lib/utils";

const ALL_FOLDERS = "Vše";

function NotesInner() {
  const hydrated = useHydrated();
  const params = useSearchParams();
  const notes = useAppStore((s) => s.notes);
  const addNote = useAppStore((s) => s.addNote);
  const updateNote = useAppStore((s) => s.updateNote);
  const deleteNote = useAppStore((s) => s.deleteNote);

  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [folder, setFolder] = React.useState<string>(ALL_FOLDERS);
  const [query, setQuery] = React.useState("");
  const [mode, setMode] = React.useState<"edit" | "preview">("preview");
  const [tagInput, setTagInput] = React.useState("");

  React.useEffect(() => {
    const p = params.get("note");
    if (p) setActiveId(p);
  }, [params]);

  React.useEffect(() => {
    if (!activeId && notes.length) setActiveId(notes[0].id);
  }, [notes, activeId]);

  if (!hydrated) return <NotesSkeleton />;

  const folders = [ALL_FOLDERS, ...Array.from(new Set(notes.map((n) => n.folder)))];
  const filtered = notes
    .filter((n) => (folder === ALL_FOLDERS ? true : n.folder === folder))
    .filter((n) => {
      const q = query.toLowerCase();
      return (
        !q ||
        n.title.toLowerCase().includes(q) ||
        n.body.toLowerCase().includes(q) ||
        n.tags.some((t) => t.includes(q))
      );
    })
    .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));

  const active = notes.find((n) => n.id === activeId) ?? null;

  const create = () => {
    const id = addNote({
      title: "Bez názvu",
      folder: folder === ALL_FOLDERS ? "Inbox" : folder,
    });
    setActiveId(id);
    setMode("edit");
  };

  return (
    <div className="flex h-[calc(100vh-8rem)] gap-4">
      {/* List column */}
      <div className="flex w-72 shrink-0 flex-col gap-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Hledat poznámky…"
            className="pl-8"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {folders.map((f) => (
            <button
              key={f}
              onClick={() => setFolder(f)}
              className={cn(
                "flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium transition-colors",
                folder === f
                  ? "bg-primary/15 text-primary"
                  : "text-muted-foreground hover:bg-surface-muted",
              )}
            >
              <FolderClosed className="h-3 w-3" />
              {f}
            </button>
          ))}
        </div>

        <Button size="sm" onClick={create} className="w-full">
          <Plus className="h-4 w-4" /> Nová poznámka
        </Button>

        <div className="-mr-1 flex-1 space-y-1.5 overflow-y-auto pr-1">
          {filtered.map((n) => (
            <button
              key={n.id}
              onClick={() => {
                setActiveId(n.id);
                setMode("preview");
              }}
              className={cn(
                "w-full rounded-lg border p-3 text-left transition-colors",
                activeId === n.id
                  ? "border-primary/40 bg-primary/5"
                  : "border-border bg-surface/40 hover:border-border hover:bg-surface-muted/50",
              )}
            >
              <div className="flex items-center gap-1.5">
                {n.pinned && <Pin className="h-3 w-3 shrink-0 text-primary" />}
                <p className="truncate text-sm font-medium">{n.title}</p>
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                {n.body.replace(/[#>*`|-]/g, "").trim() || "Prázdná poznámka"}
              </p>
              <div className="mt-1.5 flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <span>{relativeDate(n.updatedAt)}</span>
                {n.tags.slice(0, 2).map((t) => (
                  <span key={t} className="rounded bg-surface-muted px-1">
                    #{t}
                  </span>
                ))}
              </div>
            </button>
          ))}
          {filtered.length === 0 && (
            <p className="px-2 py-8 text-center text-sm text-muted-foreground">
              Žádné poznámky.
            </p>
          )}
        </div>
      </div>

      {/* Editor column */}
      <div className="panel flex min-w-0 flex-1 flex-col">
        {active ? (
          <>
            <div className="flex items-center gap-2 border-b border-border p-3">
              <input
                value={active.title}
                onChange={(e) => updateNote(active.id, { title: e.target.value })}
                className="min-w-0 flex-1 bg-transparent text-lg font-semibold outline-none"
                placeholder="Název poznámky"
              />
              <input
                value={active.folder}
                onChange={(e) => updateNote(active.id, { folder: e.target.value })}
                className="w-28 rounded-md border border-border bg-surface/50 px-2 py-1 text-xs outline-none"
                placeholder="Složka"
              />
              <div className="flex items-center rounded-lg border border-border bg-surface/50 p-0.5">
                <button
                  onClick={() => setMode("edit")}
                  className={cn(
                    "flex items-center gap-1 rounded-md px-2 py-1 text-xs",
                    mode === "edit" ? "bg-surface-elevated text-foreground" : "text-muted-foreground",
                  )}
                >
                  <Pencil className="h-3.5 w-3.5" /> Editor
                </button>
                <button
                  onClick={() => setMode("preview")}
                  className={cn(
                    "flex items-center gap-1 rounded-md px-2 py-1 text-xs",
                    mode === "preview" ? "bg-surface-elevated text-foreground" : "text-muted-foreground",
                  )}
                >
                  <Eye className="h-3.5 w-3.5" /> Náhled
                </button>
              </div>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => updateNote(active.id, { pinned: !active.pinned })}
                aria-label={active.pinned ? "Odepnout" : "Připnout"}
              >
                {active.pinned ? <PinOff className="h-4 w-4" /> : <Pin className="h-4 w-4" />}
              </Button>
              <Button
                variant="ghost"
                size="icon-sm"
                className="text-destructive hover:bg-destructive/10"
                onClick={() => {
                  deleteNote(active.id);
                  setActiveId(null);
                }}
                aria-label="Smazat"
              >
                <Trash2 className="h-4 w-4" />
              </Button>
            </div>

            {/* tags */}
            <div className="flex flex-wrap items-center gap-1.5 border-b border-border px-3 py-2">
              <Hash className="h-3.5 w-3.5 text-muted-foreground" />
              {active.tags.map((t) => (
                <Badge
                  key={t}
                  variant="secondary"
                  className="cursor-pointer hover:bg-destructive/10 hover:text-destructive"
                  onClick={() =>
                    updateNote(active.id, { tags: active.tags.filter((x) => x !== t) })
                  }
                >
                  {t}
                </Badge>
              ))}
              <input
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && tagInput.trim()) {
                    const t = tagInput.trim().toLowerCase();
                    if (!active.tags.includes(t))
                      updateNote(active.id, { tags: [...active.tags, t] });
                    setTagInput("");
                  }
                }}
                placeholder="přidat štítek…"
                className="w-28 bg-transparent text-xs outline-none placeholder:text-muted-foreground"
              />
            </div>

            {/* body */}
            <div className="min-h-0 flex-1 overflow-y-auto">
              {mode === "edit" ? (
                <textarea
                  value={active.body}
                  onChange={(e) => updateNote(active.id, { body: e.target.value })}
                  placeholder="Začni psát… Markdown podporován (# nadpisy, **tučně**, seznamy, tabulky, > citace)"
                  className="h-full w-full resize-none bg-transparent p-5 font-mono text-sm leading-relaxed outline-none"
                />
              ) : (
                <div
                  className="prose-invert max-w-none p-5 text-sm"
                  dangerouslySetInnerHTML={{ __html: mdToHtml(active.body) }}
                />
              )}
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
            <FileText className="h-10 w-10" />
            <p className="text-sm">Vyber poznámku nebo vytvoř novou.</p>
            <Button size="sm" onClick={create}>
              <Plus className="h-4 w-4" /> Nová poznámka
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

export default function NotesPage() {
  return (
    <Suspense fallback={<NotesSkeleton />}>
      <NotesInner />
    </Suspense>
  );
}

function NotesSkeleton() {
  return (
    <div className="flex h-[calc(100vh-8rem)] gap-4">
      <div className="w-72 space-y-3">
        <Skeleton className="h-9" />
        <Skeleton className="h-9" />
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-16" />
        ))}
      </div>
      <Skeleton className="flex-1" />
    </div>
  );
}
