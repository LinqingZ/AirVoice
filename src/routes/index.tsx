import { createFileRoute } from "@tanstack/react-router";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport } from "ai";
import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import { useServerFn } from "@tanstack/react-start";
import { fetchAirNow } from "@/lib/airnow.functions";
import { aqiCategoryNumber, type AirSnapshot } from "@/lib/airnow";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Wind, Send, Loader2 } from "lucide-react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "AirVoice — Real-time air quality, in plain English" },
      { name: "description", content: "Type your zip. Hear what's in the air right now from a calm, knowledgeable neighbor." },
      { property: "og:title", content: "AirVoice" },
      { property: "og:description", content: "Real-time EPA air quality, explained like a friend would." },
    ],
  }),
  component: Index,
});

type Persona = "myself" | "kids" | "asthma" | "elderly";

const PERSONA_OPTIONS: { value: Persona; label: string; sub: string }[] = [
  { value: "myself", label: "Myself", sub: "General adult health" },
  { value: "kids", label: "My kids", sub: "Developing lungs, outdoor play" },
  { value: "asthma", label: "Someone with asthma", sub: "Respiratory sensitivity" },
  { value: "elderly", label: "My elderly parent", sub: "Cardiovascular & respiratory care" },
];

function Index() {
  const fetchAir = useServerFn(fetchAirNow);
  const [zipInput, setZipInput] = useState("");
  const [zipCode, setZipCode] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<AirSnapshot | null>(null);
  const [airError, setAirError] = useState<string | null>(null);
  const [airLoading, setAirLoading] = useState(false);
  const [persona, setPersona] = useState<Persona | null>(null);
  const [personaOpen, setPersonaOpen] = useState(false);
  const [composer, setComposer] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const aqiCat = aqiCategoryNumber(snapshot?.topAqi);

  // Mood ring — set data-aqi on <html> so the whole UI breathes with the data.
  useEffect(() => {
    const html = document.documentElement;
    if (aqiCat) html.setAttribute("data-aqi", String(aqiCat));
    else html.removeAttribute("data-aqi");
    return () => html.removeAttribute("data-aqi");
  }, [aqiCat]);

  const { messages, sendMessage, status, error, setMessages } = useChat({
    transport: useMemo(
      () =>
        new DefaultChatTransport({
          api: "/api/chat",
          body: () => ({ zipCode, persona: persona ?? "myself" }),
        }),
      [zipCode, persona],
    ),
  });

  // Auto-scroll
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages]);

  // Once we have a snapshot AND a persona, kick off the briefing automatically.
  const briefedRef = useRef(false);
  useEffect(() => {
    if (!snapshot || !persona || briefedRef.current) return;
    briefedRef.current = true;
    setMessages([]);
    sendMessage({
      text: `I just opened AirVoice. Give me a warm, plain-English briefing of the air in ${snapshot.reportingArea ?? `zip ${snapshot.zipCode}`} right now. Lead with the single biggest pollutant, what it is, what it does to the body, and one specific thing I should do in the next few hours.`,
    });
  }, [snapshot, persona, sendMessage, setMessages]);

  async function handleZipSubmit(e: React.FormEvent) {
    e.preventDefault();
    const zip = zipInput.trim();
    if (!/^\d{5}$/.test(zip)) {
      setAirError("Please enter a 5-digit US zip code.");
      return;
    }
    setAirError(null);
    setAirLoading(true);
    briefedRef.current = false;
    try {
      const result = await fetchAir({ data: { zipCode: zip } });
      if ("error" in result) {
        setAirError(result.error);
        setSnapshot(null);
        setZipCode(null);
      } else {
        setSnapshot(result.snapshot);
        setZipCode(zip);
        if (!persona) setPersonaOpen(true);
      }
    } catch (err) {
      setAirError(err instanceof Error ? err.message : "Something went wrong.");
    } finally {
      setAirLoading(false);
    }
  }

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const text = composer.trim();
    if (!text || status === "streaming" || status === "submitted") return;
    sendMessage({ text });
    setComposer("");
  }

  const isLoading = status === "streaming" || status === "submitted";

  // Breathing circle tuning — gets tighter/faster as AQI worsens.
  const breathDuration = Math.max(2.2, 7.5 - aqiCat * 0.9); // seconds
  const breathScale = Math.max(1.04, 1.22 - aqiCat * 0.03);

  return (
    <div
      className="min-h-screen w-full transition-[background] duration-1000 ease-out"
      style={{
        background:
          "radial-gradient(ellipse at top, var(--aqi-bg-from), var(--aqi-bg-to) 70%)",
      }}
    >
      <div className="mx-auto flex min-h-screen max-w-2xl flex-col px-5 pb-8 pt-10 sm:px-8">
        <header className="mb-8 flex items-center gap-2 text-foreground/80">
          <Wind className="h-5 w-5" style={{ color: "var(--aqi-accent)" }} />
          <span className="text-sm font-semibold tracking-wide">AirVoice</span>
          {snapshot && (
            <span className="ml-auto text-xs text-foreground/60">
              {snapshot.reportingArea}, {snapshot.stateCode} · AQI {snapshot.topAqi} ·{" "}
              {snapshot.category}
            </span>
          )}
        </header>

        {!snapshot ? (
          <Landing
            zipInput={zipInput}
            setZipInput={setZipInput}
            onSubmit={handleZipSubmit}
            loading={airLoading}
            error={airError}
            breathDuration={breathDuration}
            breathScale={breathScale}
          />
        ) : (
          <ChatPanel
            messages={messages}
            composer={composer}
            setComposer={setComposer}
            onSend={handleSend}
            isLoading={isLoading}
            scrollRef={scrollRef}
            error={error?.message}
            breathDuration={breathDuration}
            breathScale={breathScale}
            personaLabel={
              PERSONA_OPTIONS.find((p) => p.value === persona)?.label ?? "—"
            }
            onChangePersona={() => setPersonaOpen(true)}
            snapshot={snapshot}
          />
        )}
      </div>

      <Dialog open={personaOpen} onOpenChange={setPersonaOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Who are you protecting today?</DialogTitle>
            <DialogDescription>
              I'll tailor every answer to that person — kids' lungs, asthma triggers, and
              elderly hearts all need different advice.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-2 grid gap-2">
            {PERSONA_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => {
                  setPersona(opt.value);
                  setPersonaOpen(false);
                  briefedRef.current = false;
                  setMessages([]);
                }}
                className="group flex items-center justify-between rounded-xl border border-foreground/10 bg-background/60 px-4 py-3 text-left transition hover:border-foreground/30 hover:bg-background"
              >
                <div>
                  <div className="font-medium">{opt.label}</div>
                  <div className="text-xs text-foreground/60">{opt.sub}</div>
                </div>
                <span
                  className="text-xs opacity-0 transition group-hover:opacity-100"
                  style={{ color: "var(--aqi-accent)" }}
                >
                  Select →
                </span>
              </button>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function BreathingCircle({ duration, scale }: { duration: number; scale: number }) {
  return (
    <div className="relative flex h-56 w-56 items-center justify-center sm:h-72 sm:w-72">
      <div
        className="absolute inset-0 rounded-full blur-2xl"
        style={{
          background: "var(--aqi-accent)",
          opacity: 0.25,
          animation: `air-breathe ${duration}s ease-in-out infinite`,
          ["--breath-scale" as string]: scale,
        }}
      />
      <div
        className="absolute inset-6 rounded-full"
        style={{
          background:
            "radial-gradient(circle at 30% 30%, color-mix(in oklch, var(--aqi-accent) 60%, white), var(--aqi-accent))",
          animation: `air-breathe ${duration}s ease-in-out infinite`,
          ["--breath-scale" as string]: scale,
        }}
      />
      <div
        className="absolute inset-14 rounded-full bg-background/70 backdrop-blur-sm"
        style={{
          animation: `air-breathe ${duration * 1.2}s ease-in-out infinite`,
          ["--breath-scale" as string]: 1.05,
        }}
      />
    </div>
  );
}

function Landing({
  zipInput,
  setZipInput,
  onSubmit,
  loading,
  error,
  breathDuration,
  breathScale,
}: {
  zipInput: string;
  setZipInput: (v: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  loading: boolean;
  error: string | null;
  breathDuration: number;
  breathScale: number;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center">
      <BreathingCircle duration={breathDuration} scale={breathScale} />

      <h1 className="mt-10 max-w-md text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
        What's in the air you're breathing right now?
      </h1>
      <p className="mt-3 max-w-sm text-sm text-foreground/70">
        AirVoice pulls live EPA data and tells you in plain English — like a neighbor would.
      </p>

      <form onSubmit={onSubmit} className="mt-8 flex w-full max-w-sm gap-2">
        <input
          type="text"
          inputMode="numeric"
          autoFocus
          value={zipInput}
          onChange={(e) => setZipInput(e.target.value.replace(/[^\d]/g, "").slice(0, 5))}
          placeholder="Enter your zip code"
          className="flex-1 rounded-xl border border-foreground/15 bg-background/70 px-4 py-3 text-base outline-none backdrop-blur-sm transition focus:border-foreground/40"
          aria-label="US zip code"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-xl px-5 py-3 text-sm font-medium text-white shadow-sm transition disabled:opacity-60"
          style={{ background: "var(--aqi-accent)" }}
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Check air"}
        </button>
      </form>
      {error && <p className="mt-3 text-sm text-destructive">{error}</p>}
    </div>
  );
}

function ChatPanel({
  messages,
  composer,
  setComposer,
  onSend,
  isLoading,
  scrollRef,
  error,
  breathDuration,
  breathScale,
  personaLabel,
  onChangePersona,
  snapshot,
}: {
  messages: ReturnType<typeof useChat>["messages"];
  composer: string;
  setComposer: (v: string) => void;
  onSend: (e: React.FormEvent) => void;
  isLoading: boolean;
  scrollRef: React.RefObject<HTMLDivElement | null>;
  error?: string;
  breathDuration: number;
  breathScale: number;
  personaLabel: string;
  onChangePersona: () => void;
  snapshot: AirSnapshot;
}) {
  return (
    <div className="flex flex-1 flex-col gap-4">
      <div className="flex items-center justify-between rounded-2xl border border-foreground/10 bg-background/50 px-4 py-3 backdrop-blur-sm">
        <div className="flex items-center gap-3">
          <div
            className="relative h-10 w-10 rounded-full"
            style={{
              background:
                "radial-gradient(circle at 30% 30%, color-mix(in oklch, var(--aqi-accent) 60%, white), var(--aqi-accent))",
              animation: `air-breathe ${breathDuration}s ease-in-out infinite`,
              ["--breath-scale" as string]: breathScale,
            }}
          />
          <div className="text-sm">
            <div className="font-semibold text-foreground">
              {snapshot.topPollutant} · AQI {snapshot.topAqi}
            </div>
            <div className="text-xs text-foreground/60">{snapshot.category}</div>
          </div>
        </div>
        <button
          onClick={onChangePersona}
          className="text-xs text-foreground/60 underline-offset-2 hover:text-foreground hover:underline"
        >
          For: {personaLabel}
        </button>
      </div>

      <div
        ref={scrollRef}
        className="flex-1 space-y-4 overflow-y-auto rounded-2xl border border-foreground/10 bg-background/40 p-4 backdrop-blur-sm sm:p-6"
        style={{ minHeight: "50vh", maxHeight: "60vh" }}
      >
        {messages.length === 0 && (
          <p className="text-sm text-foreground/60">Loading your briefing…</p>
        )}
        {messages.map((m) => {
          const text = m.parts
            .map((p) => (p.type === "text" ? p.text : ""))
            .join("");
          const isUser = m.role === "user";
          return (
            <div key={m.id} className={isUser ? "flex justify-end" : "flex justify-start"}>
              {isUser ? (
                <div
                  className="max-w-[85%] rounded-2xl px-4 py-2 text-sm"
                  style={{
                    background: "var(--aqi-accent)",
                    color: "white",
                  }}
                >
                  {text}
                </div>
              ) : (
                <div className="prose prose-sm max-w-[90%] text-foreground prose-p:my-2 prose-strong:text-foreground">
                  <ReactMarkdown>{text || "…"}</ReactMarkdown>
                </div>
              )}
            </div>
          );
        })}
        {isLoading && (
          <div className="text-xs text-foreground/50">AirVoice is thinking…</div>
        )}
        {error && <div className="text-xs text-destructive">{error}</div>}
      </div>

      <form onSubmit={onSend} className="flex gap-2">
        <input
          value={composer}
          onChange={(e) => setComposer(e.target.value)}
          placeholder="Ask anything — 'Can my kid play outside?'"
          className="flex-1 rounded-xl border border-foreground/15 bg-background/70 px-4 py-3 text-sm outline-none backdrop-blur-sm transition focus:border-foreground/40"
        />
        <button
          type="submit"
          disabled={isLoading || !composer.trim()}
          className="rounded-xl px-4 py-3 text-white shadow-sm transition disabled:opacity-60"
          style={{ background: "var(--aqi-accent)" }}
          aria-label="Send"
        >
          {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
        </button>
      </form>
    </div>
  );
}
