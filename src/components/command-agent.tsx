"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  Bot,
  Check,
  Loader2,
  Mic,
  MicOff,
  Send,
  Sparkles,
  X,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useUIStore } from "@/store/use-ui-store";
import { useAppStore } from "@/store/use-app-store";
import { parseCommand, type ParsedIntent } from "@/lib/intent-parser";
import { createVoice, isVoiceSupported, type VoiceController } from "@/lib/voice-recognition";
import { cn } from "@/lib/utils";

type State =
  | { kind: "idle" }
  | { kind: "listening"; interim: string }
  | { kind: "thinking" }
  | { kind: "done"; echo: string; intent: ParsedIntent }
  | { kind: "error"; message: string };

const HINTS = [
  "vytvoř úkol zavolat Petrovi zítra urgentně",
  "přidej návyk meditace 7x týdně",
  "poznámka: nezapomenout poslat fakturu Hornbachu",
  "lead Decathlon onlineshop@decathlon.cz",
];

export function CommandAgent() {
  const open = useUIStore((s) => s.agentOpen);
  const setOpen = useUIStore((s) => s.setAgentOpen);
  const router = useRouter();

  const addTask = useAppStore((s) => s.addTask);
  const addHabit = useAppStore((s) => s.addHabit);
  const addNote = useAppStore((s) => s.addNote);
  const addLead = useAppStore((s) => s.addLead);
  const tasks = useAppStore((s) => s.tasks);
  const toggleTask = useAppStore((s) => s.toggleTask);

  const [text, setText] = React.useState("");
  const [state, setState] = React.useState<State>({ kind: "idle" });
  const voiceRef = React.useRef<VoiceController | null>(null);
  const voiceSupported = React.useRef(false);

  React.useEffect(() => {
    voiceSupported.current = isVoiceSupported();
  }, []);

  // Global ⌘. shortcut (⌘J was eaten by Chrome's Downloads page)
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === ".") {
        e.preventDefault();
        setOpen(!open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, setOpen]);

  // Reset on close
  React.useEffect(() => {
    if (!open) {
      setText("");
      setState({ kind: "idle" });
      voiceRef.current?.abort();
      voiceRef.current = null;
    }
  }, [open]);

  const startVoice = () => {
    if (!voiceSupported.current) {
      setState({
        kind: "error",
        message:
          "Tento prohlížeč nepodporuje rozpoznávání řeči. Použij Chrome nebo Edge.",
      });
      return;
    }
    voiceRef.current = createVoice({
      onStart: () => setState({ kind: "listening", interim: "" }),
      onInterim: (t) => setState({ kind: "listening", interim: t }),
      onFinal: (t) => {
        // Don't auto-submit — fill the input so the user can review
        // and edit the transcription before sending. Cleaner UX when
        // Czech recognition gets words wrong.
        setText(t);
      },
      onEnd: () => {
        setState((cur) => (cur.kind === "listening" ? { kind: "idle" } : cur));
      },
      onError: (err) =>
        setState({
          kind: "error",
          message:
            err === "not-allowed"
              ? "Nemám oprávnění k mikrofonu. Povol ho v prohlížeči."
              : `Chyba mikrofonu: ${err}`,
        }),
    });
    voiceRef.current?.start();
  };

  const stopVoice = () => {
    voiceRef.current?.stop();
  };

  const execute = (rawInput?: string) => {
    const input = (rawInput ?? text).trim();
    if (!input) return;
    setState({ kind: "thinking" });
    const intent = parseCommand(input);
    try {
      switch (intent.action) {
        case "task":
          addTask(intent.data);
          break;
        case "habit":
          addHabit(intent.data);
          break;
        case "note":
          addNote(intent.data);
          break;
        case "lead":
          addLead(intent.data);
          break;
        case "completeTask": {
          const frag = String(intent.data.titleFragment).toLowerCase();
          const target = tasks.find(
            (t) => t.status !== "Done" && t.title.toLowerCase().includes(frag),
          );
          if (target) {
            toggleTask(target.id);
            intent.echo = `Hotovo: „${target.title}"`;
          } else {
            intent.echo = `Nenašel jsem úkol obsahující „${frag}".`;
          }
          break;
        }
        case "query":
          router.push("/assistant");
          setOpen(false);
          return;
        case "unknown":
          setState({ kind: "error", message: intent.echo });
          return;
      }
      setState({ kind: "done", echo: intent.echo, intent });
      // auto-reset after short pause for chaining commands
      setTimeout(() => {
        setText("");
        setState({ kind: "idle" });
      }, 1600);
    } catch (e) {
      setState({
        kind: "error",
        message: "Něco se pokazilo při ukládání: " + String(e),
      });
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (state.kind === "listening") {
      stopVoice();
      return;
    }
    execute();
  };

  const listening = state.kind === "listening";
  const interim = listening ? state.interim : "";

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="top-[18%] max-w-xl translate-y-0 gap-0 overflow-hidden p-0">
        {/* Header */}
        <div className="flex items-center gap-2.5 border-b border-border px-4 py-3">
          <span className="grid h-8 w-8 place-items-center rounded-lg bg-gradient-to-br from-primary to-violet-500 text-primary-foreground">
            <Bot className="h-4 w-4" />
          </span>
          <div className="flex-1">
            <p className="text-sm font-semibold">Apex Agent</p>
            <p className="text-[11px] text-muted-foreground">
              Řekni co potřebuješ — pochopím a udělám
            </p>
          </div>
          <kbd className="hidden rounded bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
            ⌘ .
          </kbd>
        </div>

        {/* Input */}
        <form onSubmit={onSubmit} className="px-4 py-3">
          <div className="relative">
            <input
              autoFocus
              value={listening ? interim || "Poslouchám…" : text}
              onChange={(e) => setText(e.target.value)}
              placeholder="vytvoř úkol… / přidej návyk… / poznámka…"
              disabled={listening}
              className={cn(
                "h-12 w-full rounded-lg border border-input bg-surface/50 pl-3 pr-24 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-ring",
                listening && "border-primary text-primary",
              )}
            />
            <div className="absolute right-1.5 top-1/2 flex -translate-y-1/2 items-center gap-1">
              <button
                type="button"
                onClick={listening ? stopVoice : startVoice}
                disabled={!voiceSupported.current && !listening}
                className={cn(
                  "grid h-9 w-9 place-items-center rounded-md transition-colors",
                  listening
                    ? "bg-destructive/15 text-destructive animate-pulse"
                    : "text-muted-foreground hover:bg-surface-muted hover:text-foreground",
                  !voiceSupported.current && !listening && "opacity-40",
                )}
                title={
                  listening
                    ? "Zastavit"
                    : voiceSupported.current
                      ? "Diktovat (cs-CZ)"
                      : "Hlas nepodporován"
                }
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              </button>
              <Button
                type="submit"
                size="icon-sm"
                disabled={!text.trim() && !listening}
                title="Provést (Enter)"
              >
                <Send className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {/* State */}
          <div className="mt-3 min-h-[44px] text-sm">
            {state.kind === "idle" && (
              <div className="flex flex-wrap gap-1.5">
                {HINTS.map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => {
                      setText(h);
                    }}
                    className="rounded-full border border-border bg-surface/40 px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                  >
                    {h}
                  </button>
                ))}
              </div>
            )}
            {state.kind === "thinking" && (
              <div className="flex items-center gap-2 text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Zpracovávám…
              </div>
            )}
            {state.kind === "done" && (
              <div className="flex items-start gap-2 rounded-md border border-success/30 bg-success/10 px-2.5 py-2 text-success">
                <Check className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="flex-1">{state.echo}</p>
              </div>
            )}
            {state.kind === "error" && (
              <div className="flex items-start gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-2.5 py-2 text-destructive">
                <X className="mt-0.5 h-4 w-4 shrink-0" />
                <p className="flex-1">{state.message}</p>
              </div>
            )}
            {state.kind === "listening" && (
              <div className="flex items-center gap-2 text-primary">
                <Sparkles className="h-3.5 w-3.5 animate-pulse" />
                {interim || "Poslouchám česky…"}
              </div>
            )}
          </div>
        </form>

        <div className="border-t border-border bg-surface-muted/30 px-4 py-2 text-[10px] text-muted-foreground">
          Lokální parser (žádné cloud API). Mikrofon přes Web Speech API (Chrome /
          Edge). ⌘ . otevřít · Enter odeslat · Esc zavřít · diktovaný text můžeš opravit
          před odesláním
        </div>
      </DialogContent>
    </Dialog>
  );
}

/** Floating action button — always visible launcher for the agent. */
export function CommandAgentFab() {
  const open = useUIStore((s) => s.agentOpen);
  const setOpen = useUIStore((s) => s.setAgentOpen);
  if (open) return null;
  return (
    <button
      onClick={() => setOpen(true)}
      title="Apex Agent (⌘.)"
      className="fixed bottom-5 right-5 z-30 hidden h-12 w-12 place-items-center rounded-full bg-gradient-to-br from-primary to-violet-500 text-primary-foreground shadow-lg shadow-primary/40 transition-transform hover:scale-105 md:grid"
    >
      <Bot className="h-5 w-5" />
    </button>
  );
}
