"use client";

import * as React from "react";
import { Bot, Eraser, Send, Sparkles, User } from "lucide-react";
import { ChatMessage } from "@/types";
import { useAppStore } from "@/store/use-app-store";
import { useHydrated } from "@/hooks/use-hydrated";
import { answerQuery, SUGGESTED_PROMPTS } from "@/lib/assistant";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { cn, uid } from "@/lib/utils";

function renderMd(text: string) {
  return text.split("\n").map((line, i) => {
    const parts = line.split(/(\*\*[^*]+\*\*)/g).map((p, j) =>
      p.startsWith("**") && p.endsWith("**") ? (
        <strong key={j} className="font-semibold text-foreground">
          {p.slice(2, -2)}
        </strong>
      ) : (
        <span key={j}>{p}</span>
      ),
    );
    return (
      <p key={i} className={cn(line.startsWith("•") && "pl-1")}>
        {parts}
      </p>
    );
  });
}

export default function AssistantPage() {
  const hydrated = useHydrated();
  const leads = useAppStore((s) => s.leads);
  const tasks = useAppStore((s) => s.tasks);
  const habits = useAppStore((s) => s.habits);
  const notes = useAppStore((s) => s.notes);
  const metrics = useAppStore((s) => s.metrics);
  const chat = useAppStore((s) => s.chat);
  const addMessage = useAppStore((s) => s.addChatMessage);
  const clearChat = useAppStore((s) => s.clearChat);
  const [input, setInput] = React.useState("");
  const [thinking, setThinking] = React.useState(false);
  const endRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [chat.length, thinking]);

  const send = (text: string) => {
    const q = text.trim();
    if (!q || thinking) return;
    const userMsg: ChatMessage = {
      id: uid("msg"),
      role: "user",
      content: q,
      at: new Date().toISOString(),
    };
    addMessage(userMsg);
    setInput("");
    setThinking(true);
    const reply = answerQuery(q, { leads, tasks, habits, notes, metrics });
    setTimeout(
      () => {
        addMessage({
          id: uid("msg"),
          role: "assistant",
          content: reply,
          at: new Date().toISOString(),
        });
        setThinking(false);
      },
      420 + Math.min(900, reply.length * 4),
    );
  };

  if (!hydrated) return <Skeleton className="h-[calc(100vh-8rem)]" />;

  return (
    <div className="mx-auto flex h-[calc(100vh-8rem)] max-w-3xl flex-col">
      {/* header */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-gradient-to-br from-primary to-violet-500 text-primary-foreground shadow-lg shadow-primary/30">
            <Bot className="h-5 w-5" />
          </span>
          <div>
            <p className="font-semibold">Apex asistent</p>
            <p className="text-xs text-muted-foreground">
              Připojeno k tvým leadům, úkolům, návykům a výkonu
            </p>
          </div>
        </div>
        {chat.length > 0 && (
          <Button variant="ghost" size="sm" onClick={clearChat}>
            <Eraser className="h-4 w-4" /> Vymazat
          </Button>
        )}
      </div>

      {/* messages */}
      <div className="panel flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
          {chat.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center gap-4 text-center">
              <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/12 text-primary">
                <Sparkles className="h-7 w-7" />
              </span>
              <div>
                <p className="text-lg font-semibold">Zeptej se na cokoliv o svém byznysu</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
                  Čtu tvá data lokálně — nic neopouští toto zařízení.
                </p>
              </div>
              <div className="flex max-w-lg flex-wrap justify-center gap-2">
                {SUGGESTED_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => send(p)}
                    className="rounded-full border border-border bg-surface/50 px-3 py-1.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>
          )}

          {chat.map((m) => (
            <div
              key={m.id}
              className={cn(
                "flex gap-3",
                m.role === "user" && "flex-row-reverse",
              )}
            >
              <span
                className={cn(
                  "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-xs font-semibold",
                  m.role === "assistant"
                    ? "bg-gradient-to-br from-primary to-violet-500 text-primary-foreground"
                    : "bg-surface-muted text-muted-foreground",
                )}
              >
                {m.role === "assistant" ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
              </span>
              <div
                className={cn(
                  "max-w-[80%] space-y-1 rounded-2xl px-4 py-2.5 text-sm leading-relaxed",
                  m.role === "assistant"
                    ? "rounded-tl-sm bg-surface-muted/70"
                    : "rounded-tr-sm bg-primary text-primary-foreground",
                )}
              >
                {renderMd(m.content)}
              </div>
            </div>
          ))}

          {thinking && (
            <div className="flex gap-3">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-primary to-violet-500 text-primary-foreground">
                <Bot className="h-4 w-4" />
              </span>
              <div className="flex items-center gap-1 rounded-2xl rounded-tl-sm bg-surface-muted/70 px-4 py-3">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="h-1.5 w-1.5 animate-bounce rounded-full bg-muted-foreground"
                    style={{ animationDelay: `${i * 0.15}s` }}
                  />
                ))}
              </div>
            </div>
          )}
          <div ref={endRef} />
        </div>

        {/* input */}
        <div className="border-t border-border p-3">
          <div className="flex items-center gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send(input)}
              placeholder="Napiš asistentovi…"
              className="h-11"
            />
            <Button
              size="icon"
              className="h-11 w-11"
              onClick={() => send(input)}
              disabled={!input.trim() || thinking}
            >
              <Send className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
