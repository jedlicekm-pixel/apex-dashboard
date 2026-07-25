"use client";

import * as React from "react";
import { FileSpreadsheet, Loader2, UploadCloud } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { parseLeadFile } from "@/lib/spreadsheet";
import { Lead } from "@/types";
import { cn } from "@/lib/utils";

export function ImportDialog({
  open,
  onOpenChange,
  onImport,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onImport: (rows: Partial<Lead>[]) => void;
}) {
  const [dragging, setDragging] = React.useState(false);
  const [parsing, setParsing] = React.useState(false);
  const [preview, setPreview] = React.useState<Partial<Lead>[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [fileName, setFileName] = React.useState("");
  const inputRef = React.useRef<HTMLInputElement>(null);

  const reset = () => {
    setPreview(null);
    setError(null);
    setFileName("");
    setParsing(false);
  };

  const handleFile = async (file: File) => {
    reset();
    setParsing(true);
    setFileName(file.name);
    try {
      const rows = await parseLeadFile(file);
      if (!rows.length) {
        setError("Soubor je prázdný — žádné řádky k importu.");
      }
      setPreview(rows);
    } catch {
      setError("Soubor se nepodařilo načíst. Zkus .csv, .xlsx nebo .pdf.");
    } finally {
      setParsing(false);
    }
  };

  const confirm = () => {
    if (preview?.length) onImport(preview);
    onOpenChange(false);
    reset();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) reset();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Importovat leady</DialogTitle>
          <DialogDescription>
            Přetáhni CSV, XLSX nebo PDF soubor. Sloupce se napárují automaticky
            (Firma, Web, Telefon, E-mail, Stav…). U PDF zkusí najít tabulku nebo
            vytáhnout e-maily, telefony a URL z textu.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={inputRef}
          type="file"
          accept=".csv,.xlsx,.xls,.pdf"
          className="hidden"
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
        />

        <div
          role="button"
          tabIndex={0}
          onClick={() => inputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            const f = e.dataTransfer.files?.[0];
            if (f) handleFile(f);
          }}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border bg-surface/40 px-6 py-10 text-center transition-colors hover:border-primary/50",
            dragging && "border-primary bg-primary/5",
          )}
        >
          {parsing ? (
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          ) : (
            <UploadCloud className="h-8 w-8 text-muted-foreground" />
          )}
          <p className="text-sm font-medium">
            {fileName || "Klikni pro výběr nebo přetáhni soubor"}
          </p>
          <p className="text-xs text-muted-foreground">CSV · XLSX · XLS · PDF</p>
        </div>

        {error && (
          <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </p>
        )}

        {preview && !error && (
          <div className="flex items-center gap-3 rounded-lg border border-border bg-surface/40 px-3 py-2.5">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            <div className="flex-1">
              <p className="text-sm font-medium">{fileName}</p>
              <p className="text-xs text-muted-foreground">Připraveno k importu</p>
            </div>
            <Badge variant="success">{preview.length} řádků</Badge>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            Zrušit
          </Button>
          <Button onClick={confirm} disabled={!preview?.length}>
            Importovat {preview?.length ? `${preview.length} leadů` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
