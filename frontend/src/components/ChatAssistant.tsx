import { useEffect, useRef, useState } from "react";
import { ArrowUp, Bot, Loader2, Sparkles, Trash2, X } from "lucide-react";
import { api, ApiError } from "../lib/api";
import { useApp } from "../context/AppContext";
import { Markdown } from "../lib/markdown";
import { cn } from "../lib/utils";

type Message = { role: "user" | "assistant"; content: string };

const SUGGESTIONS = [
  "Explain this topic in simple words",
  "Give me a real-world example",
  "Create 3 practice questions",
  "What should I revise before the exam?",
];

export function ChatAssistant() {
  const { chatOpen, setChatOpen, context } = useApp();
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!chatOpen) return;
    api
      .chatHistory(context.subjectId, context.topicId)
      .then((history) => setMessages(history.map((item) => ({ role: item.role as Message["role"], content: item.content }))))
      .catch(() => setMessages([]));
  }, [chatOpen, context.subjectId, context.topicId]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || busy) return;
    setError("");
    setInput("");
    setMessages((current) => [...current, { role: "user", content: message }]);
    setBusy(true);
    try {
      const reply = await api.chat(message, context.subjectId, context.topicId);
      setMessages((current) => [...current, { role: "assistant", content: reply.reply }]);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The assistant is unavailable right now.");
    } finally {
      setBusy(false);
    }
  };

  if (!chatOpen) return null;

  return (
    <div className="fixed inset-0 z-40 sm:inset-auto sm:top-0 sm:right-0 sm:bottom-0 sm:w-[400px]">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-[2px] sm:hidden" onClick={() => setChatOpen(false)} />
      <aside className="animate-rise absolute inset-y-0 right-0 flex w-full max-w-[420px] flex-col border-l border-line bg-surface2 shadow-2xl">
        <header className="flex items-start justify-between gap-2 border-b border-line px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="grid h-8 w-8 place-items-center rounded-xl bg-brand text-white">
              <Sparkles size={15} />
            </div>
            <div>
              <div className="text-sm font-semibold text-ink">SmartStudy Assistant</div>
              <div className="text-[10px] text-muted">
                {context.topicName
                  ? `Topic · ${context.topicName}`
                  : context.subjectName
                    ? `Subject · ${context.subjectName}`
                    : "No study context selected"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button
              className="rounded-lg p-1.5 text-muted hover:bg-card hover:text-ink"
              title="Clear conversation"
              onClick={() => setMessages([])}
            >
              <Trash2 size={14} />
            </button>
            <button className="rounded-lg p-1.5 text-muted hover:bg-card hover:text-ink" onClick={() => setChatOpen(false)}>
              <X size={16} />
            </button>
          </div>
        </header>

        <div ref={scrollRef} className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
          {messages.length === 0 && !busy ? (
            <div className="space-y-3">
              <div className="rounded-2xl border border-line bg-card p-4">
                <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-ink">
                  <Bot size={15} className="text-brand" /> Ask me anything
                </div>
                <p className="text-xs leading-relaxed text-muted">
                  I can explain concepts, answer doubts about your uploaded documents, build examples and generate practice
                  questions. Open a topic in AI Teacher to give me full context.
                </p>
              </div>
              <div className="space-y-1.5">
                {SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion}
                    onClick={() => send(suggestion)}
                    className="w-full rounded-xl border border-line bg-card px-3 py-2 text-left text-xs text-ink/85 transition-colors hover:border-brand/40 hover:text-ink"
                  >
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {messages.map((message, index) => (
            <div key={index} className={cn("flex", message.role === "user" ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[92%] rounded-2xl px-3.5 py-2.5 text-[12.5px] leading-relaxed",
                  message.role === "user" ? "bg-brand text-white" : "border border-line bg-card text-ink",
                )}
              >
                {message.role === "user" ? <p className="whitespace-pre-wrap">{message.content}</p> : <Markdown text={message.content} />}
              </div>
            </div>
          ))}

          {busy ? (
            <div className="flex items-center gap-2 text-[11px] text-muted">
              <Loader2 size={13} className="animate-spin text-brand" /> Thinking…
            </div>
          ) : null}
          {error ? <div className="rounded-xl border border-danger/40 bg-danger/10 px-3 py-2 text-[11px] text-danger">{error}</div> : null}
        </div>

        <form
          className="border-t border-line p-3"
          onSubmit={(event) => {
            event.preventDefault();
            void send(input);
          }}
        >
          <div className="flex items-end gap-2 rounded-2xl border border-line bg-card p-2 focus-within:border-brand/60">
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void send(input);
                }
              }}
              rows={1}
              placeholder="Ask a doubt, request an example…"
              className="max-h-32 flex-1 resize-none bg-transparent px-2 py-1.5 text-xs text-ink placeholder:text-muted focus:outline-none"
            />
            <button
              type="submit"
              disabled={busy || !input.trim()}
              className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-brand text-white disabled:opacity-40"
            >
              <ArrowUp size={14} />
            </button>
          </div>
        </form>
      </aside>
    </div>
  );
}
