"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import ReactMarkdown from "react-markdown";
import TravelForm from "@/components/TravelForm";
import { TravelRequest, generateTravelPlan } from "@/lib/api";
import { downloadItineraryPDF } from "@/lib/pdf";

// ── Constants ─────────────────────────────────────────────────────────────────

const HISTORY_KEY = "travel_plan_history";
const MAX_HISTORY = 15;

// ── Types ─────────────────────────────────────────────────────────────────────

interface TripHistory {
  id: string;
  destination: string;
  days: number;
  budget: number;
  currency: string;
  plan: string;
  timestamp: number;
}

interface DaySection {
  num: number;
  title: string;
  content: string;
}

interface DestTheme {
  blob1: string;
  blob2: string;
  titleGradient: string;
}

// ── Destination Theming ───────────────────────────────────────────────────────

const DEST_THEMES: Record<string, DestTheme> = {
  paris: {
    blob1: "bg-blue-600",
    blob2: "bg-red-500",
    titleGradient: "from-blue-400 to-red-400",
  },
  tunis: {
    blob1: "bg-amber-500",
    blob2: "bg-orange-500",
    titleGradient: "from-amber-400 to-orange-400",
  },
  tokyo: {
    blob1: "bg-pink-500",
    blob2: "bg-rose-400",
    titleGradient: "from-pink-400 to-rose-500",
  },
  default: {
    blob1: "bg-blue-600",
    blob2: "bg-purple-600",
    titleGradient: "from-blue-400 to-purple-500",
  },
};

function getDestTheme(destination: string): DestTheme {
  const d = destination.toLowerCase();
  if (d.includes("paris") || d.includes("france")) return DEST_THEMES.paris;
  if (d.includes("tunis") || d.includes("tunisia")) return DEST_THEMES.tunis;
  if (d.includes("tokyo") || d.includes("japan")) return DEST_THEMES.tokyo;
  return DEST_THEMES.default;
}

// ── Loading Messages ──────────────────────────────────────────────────────────

function loadingMessages(dest: string) {
  return [
    `Checking the weather in ${dest}...`,
    `Finding hotels in your budget...`,
    `Consulting local travel guides...`,
    `Building your Day 1 itinerary...`,
    `Planning the best food spots...`,
    `Calculating daily costs and tips...`,
    `Almost ready — polishing your itinerary...`,
  ];
}

// ── Day Parsing ───────────────────────────────────────────────────────────────

function parseDays(plan: string): { intro: string; days: DaySection[] } {
  const lines = plan.split("\n");
  const hits: Array<{ lineIdx: number; num: number; title: string }> = [];

  lines.forEach((line, idx) => {
    const stripped = line
      .trim()
      .replace(/^#+\s*/, "")
      .replace(/\*+/g, "")
      .replace(/_/g, "");
    const m = stripped.match(/^Day\s+(\d+)[:\s\-–—]+(.*)/i);
    if (m) hits.push({ lineIdx: idx, num: parseInt(m[1]), title: m[2].trim() });
  });

  if (hits.length === 0) return { intro: plan, days: [] };

  const intro = lines.slice(0, hits[0].lineIdx).join("\n").trim();
  const days: DaySection[] = hits.map((h, i) => ({
    num: h.num,
    title: h.title,
    content: lines
      .slice(h.lineIdx + 1, i < hits.length - 1 ? hits[i + 1].lineIdx : undefined)
      .join("\n")
      .trim(),
  }));

  return { intro, days };
}

// ── Activity Icons ────────────────────────────────────────────────────────────

function nodeText(node: React.ReactNode): string {
  if (node === null || node === undefined) return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join(" ");
  if (typeof node === "object") {
    const el = node as React.ReactElement<{ children?: React.ReactNode }>;
    if (el.props?.children !== undefined) return nodeText(el.props.children);
  }
  return "";
}

function getActivityIcon(text: string): string {
  const t = text.toLowerCase();
  if (/\b(morning|breakfast|sunrise)\b/.test(t)) return "☀️";
  if (/\b(evening|dinner|night|sunset|supper)\b/.test(t)) return "🌙";
  if (/\b(lunch|afternoon|midday)\b/.test(t)) return "🌅";
  if (/\b(museum|gallery|art|culture|exhibit)\b/.test(t)) return "🎨";
  if (/\b(hotel|check.?in|accommodat|resort|hostel)\b/.test(t)) return "🏨";
  if (/\b(restaurant|food|eat|cafe|cuisine|dish|meal)\b/.test(t)) return "🍽️";
  if (/\b(beach|swim|sea|ocean|coast|sand)\b/.test(t)) return "🏖️";
  if (/\b(shop|market|souk|bazaar|mall|store)\b/.test(t)) return "🛍️";
  if (/\b(mosque|church|temple|medina|cathedral|shrine)\b/.test(t)) return "🕌";
  if (/\b(transport|taxi|train|bus|metro|flight|airport)\b/.test(t)) return "🚌";
  if (/\b(park|garden|nature|forest|mountain|lake)\b/.test(t)) return "🌿";
  if (/\b(walk|stroll|hike|explore|wander|visit|discover)\b/.test(t)) return "🗺️";
  return "📍";
}

// ── Day Card Colors ───────────────────────────────────────────────────────────

const DAY_COLORS = [
  { border: "border-l-blue-400",   badge: "bg-blue-500"   },
  { border: "border-l-violet-400", badge: "bg-violet-500" },
  { border: "border-l-emerald-400",badge: "bg-emerald-500"},
  { border: "border-l-amber-400",  badge: "bg-amber-500"  },
  { border: "border-l-rose-400",   badge: "bg-rose-500"   },
  { border: "border-l-cyan-400",   badge: "bg-cyan-500"   },
  { border: "border-l-pink-400",   badge: "bg-pink-500"   },
];

// ── Markdown Component Factories ──────────────────────────────────────────────

// react-markdown v8's `components` type has an index-signature / SpecialComponents
// mismatch that makes direct object assignment fail; cast once at the return site.
type MdComponents = React.ComponentProps<typeof ReactMarkdown>["components"];
type C = { children?: React.ReactNode };

function getMdComponents(isDark: boolean): MdComponents {
  const h = isDark ? "text-white" : "text-slate-900";
  const p = isDark ? "text-slate-300" : "text-slate-600";
  const s = isDark ? "text-white font-semibold" : "text-slate-900 font-semibold";
  /* eslint-disable react/display-name */
  return {
    h1: ({ children }: C) => <h1 className={`text-2xl font-bold ${h} mt-6 mb-3 first:mt-0`}>{children}</h1>,
    h2: ({ children }: C) => <h2 className={`text-xl font-bold ${h} mt-5 mb-2`}>{children}</h2>,
    h3: ({ children }: C) => <h3 className={`text-lg font-semibold ${isDark ? "text-white/90" : "text-slate-800"} mt-4 mb-2`}>{children}</h3>,
    p:  ({ children }: C) => <p className={`${p} mb-3 leading-relaxed`}>{children}</p>,
    strong: ({ children }: C) => <strong className={s}>{children}</strong>,
    em:     ({ children }: C) => <em className={isDark ? "text-slate-200 italic" : "text-slate-700 italic"}>{children}</em>,
    ul: ({ children }: C) => <ul className={`list-disc list-outside ml-5 space-y-1 mb-3 ${p}`}>{children}</ul>,
    ol: ({ children }: C) => <ol className={`list-decimal list-outside ml-5 space-y-1 mb-3 ${p}`}>{children}</ol>,
    li: ({ children }: C) => <li className={`leading-relaxed ${p}`}>{children}</li>,
    hr: () => <hr className={isDark ? "border-white/10 my-5" : "border-slate-200 my-5"} />,
    blockquote: ({ children }: C) => (
      <blockquote className={`border-l-2 border-blue-400 pl-4 my-3 italic ${isDark ? "text-slate-400" : "text-slate-500"}`}>
        {children}
      </blockquote>
    ),
    code: ({ children }: C) => (
      <code className={`rounded px-1.5 py-0.5 text-sm font-mono ${isDark ? "bg-white/10 text-emerald-300" : "bg-slate-100 text-emerald-700"}`}>
        {children}
      </code>
    ),
  } as MdComponents;
}

function getDayMdComponents(isDark: boolean): MdComponents {
  const p = isDark ? "text-slate-300" : "text-slate-600";
  return {
    ...getMdComponents(isDark),
    ul: ({ children }: C) => <ul className={`space-y-1.5 mb-3 ${p}`}>{children}</ul>,
    ol: ({ children }: C) => <ol className={`space-y-1.5 mb-3 ${p}`}>{children}</ol>,
    li: ({ children }: C) => {
      const icon = getActivityIcon(nodeText(children));
      return (
        <li className={`flex items-start gap-2 ${p}`}>
          <span className="shrink-0 mt-0.5 text-base">{icon}</span>
          <span className="leading-relaxed">{children}</span>
        </li>
      );
    },
  } as MdComponents;
}

// ── Day Card Component ────────────────────────────────────────────────────────

function DayCard({
  day,
  isDark,
  dayMd,
}: {
  day: DaySection;
  isDark: boolean;
  dayMd: MdComponents;
}) {
  const color = DAY_COLORS[(day.num - 1) % DAY_COLORS.length];
  return (
    <div
      className={`rounded-xl border-l-4 ${color.border} overflow-hidden ${
        isDark
          ? "bg-white/5 border border-white/10"
          : "bg-white border border-slate-200 shadow-sm"
      }`}
    >
      <div
        className={`px-4 py-3 flex items-center gap-3 border-b ${
          isDark ? "border-white/10" : "border-slate-100"
        }`}
      >
        <span
          className={`w-8 h-8 rounded-full ${color.badge} flex items-center justify-center text-sm font-bold text-white shrink-0`}
        >
          {day.num}
        </span>
        <h3
          className={`font-bold ${isDark ? "text-white" : "text-slate-900"}`}
        >
          {day.title || `Day ${day.num}`}
        </h3>
      </div>
      <div className="p-4">
        <ReactMarkdown components={dayMd}>{day.content}</ReactMarkdown>
      </div>
    </div>
  );
}

// ── Home ──────────────────────────────────────────────────────────────────────

async function fetchDestPhoto(
  destination: string,
): Promise<{ url: string; credit: string } | null> {
  const d = destination.trim();
  if (!d) return null;
  try {
    // Wikipedia REST summary API — no key needed, handles case normalisation automatically
    const res = await fetch(
      `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(d)}`,
      { headers: { Accept: "application/json" } },
    );
    if (!res.ok) return null;
    const data = await res.json();
    // originalimage is the full-resolution file; thumbnail is 320 px fallback
    const url: string | undefined =
      (data.originalimage?.source as string | undefined) ??
      (data.thumbnail?.source as string | undefined);
    if (!url) return null;
    return { url, credit: "Wikimedia Commons" };
  } catch {
    return null;
  }
}

export default function Home() {
  const [isDark, setIsDark] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [plan, setPlan] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentDestination, setCurrentDestination] = useState("Tunis");
  const [currentRequest, setCurrentRequest] = useState<TravelRequest | null>(null);
  const [history, setHistory] = useState<TripHistory[]>([]);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [msgIdx, setMsgIdx] = useState(0);
  const [destPhoto, setDestPhoto] = useState<{ url: string; credit: string } | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const photoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load saved preferences
  useEffect(() => {
    try {
      const dark = localStorage.getItem("travel_dark_mode");
      if (dark !== null) setIsDark(dark === "true");
      const hist = localStorage.getItem(HISTORY_KEY);
      if (hist) setHistory(JSON.parse(hist));
    } catch {}
  }, []);

  // Persist dark mode
  useEffect(() => {
    try { localStorage.setItem("travel_dark_mode", String(isDark)); } catch {}
  }, [isDark]);

  // Debounced Unsplash photo fetch when destination changes
  useEffect(() => {
    if (photoTimerRef.current) clearTimeout(photoTimerRef.current);
    photoTimerRef.current = setTimeout(async () => {
      const result = await fetchDestPhoto(currentDestination);
      setDestPhoto(result);
    }, 700);
    return () => { if (photoTimerRef.current) clearTimeout(photoTimerRef.current); };
  }, [currentDestination]);

  // Loading message cycling
  useEffect(() => {
    if (isLoading) {
      setMsgIdx(0);
      intervalRef.current = setInterval(() => setMsgIdx((i) => i + 1), 2500);
    } else {
      if (intervalRef.current) clearInterval(intervalRef.current);
    }
    return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
  }, [isLoading]);

  const saveToHistory = (item: TripHistory) => {
    setHistory((prev) => {
      const updated = [item, ...prev.filter((h) => h.id !== item.id)].slice(0, MAX_HISTORY);
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });
  };

  const deleteFromHistory = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setHistory((prev) => {
      const updated = prev.filter((h) => h.id !== id);
      try { localStorage.setItem(HISTORY_KEY, JSON.stringify(updated)); } catch {}
      return updated;
    });
    if (activePlanId === id) { setActivePlanId(null); setPlan(null); }
  };

  const handleGeneratePlan = async (data: TravelRequest) => {
    setIsLoading(true);
    setError(null);
    setCurrentDestination(data.destination);
    setCurrentRequest(data);
    setActivePlanId(null);
    try {
      const generated = await generateTravelPlan(data);
      setPlan(generated);
      const item: TripHistory = {
        id: Date.now().toString(),
        destination: data.destination,
        days: data.days,
        budget: data.budget,
        currency: data.currency ?? "USD",
        plan: generated,
        timestamp: Date.now(),
      };
      setActivePlanId(item.id);
      saveToHistory(item);
    } catch {
      setError("Failed to generate the travel plan. Please check if the backend is running and the API keys are correct.");
    } finally {
      setIsLoading(false);
    }
  };

  const loadFromHistory = (item: TripHistory) => {
    setPlan(item.plan);
    setCurrentDestination(item.destination);
    setActivePlanId(item.id);
    setError(null);
    setCurrentRequest({
      destination: item.destination,
      days: item.days,
      budget: item.budget,
      currency: item.currency,
      preferences: "",
    });
  };

  const handleDownloadPDF = () => {
    if (!plan || !currentRequest) return;
    downloadItineraryPDF({
      destination: currentRequest.destination,
      days: currentRequest.days,
      budget: currentRequest.budget,
      currency: currentRequest.currency ?? "USD",
      preferences: currentRequest.preferences ?? "",
      plan,
    });
  };

  // Derived values — memoized to avoid re-creating on every render
  const destTheme = useMemo(() => getDestTheme(currentDestination), [currentDestination]);
  const planParsed = useMemo(() => (plan ? parseDays(plan) : null), [plan]);
  const baseMd = useMemo(() => getMdComponents(isDark), [isDark]);
  const dayMd  = useMemo(() => getDayMdComponents(isDark), [isDark]);
  const msgs = loadingMessages(currentDestination);
  const currentMsg = msgs[msgIdx % msgs.length];
  const hasDayCards = !!(planParsed && planParsed.days.length > 0);

  // ── Theme-aware class shorthands ─────────────────────────────────────────
  const bgMain    = isDark ? "bg-slate-900 text-white" : "bg-slate-100 text-slate-900";
  const bgCard    = isDark ? "bg-white/5 backdrop-blur-md border border-white/10" : "bg-white border border-slate-200 shadow-md";
  const textMuted = isDark ? "text-slate-300" : "text-slate-600";
  const textFaint = isDark ? "text-white/50" : "text-slate-400";
  const histDiv   = isDark ? "border-white/5" : "border-slate-100";
  const histActive= isDark ? "bg-blue-500/10 border-l-2 border-l-blue-400" : "bg-blue-50 border-l-2 border-l-blue-500";
  const toggleCls = isDark
    ? "bg-white/10 hover:bg-white/20 text-white/70 border border-white/20"
    : "bg-white hover:bg-slate-50 text-slate-600 border border-slate-200 shadow-sm";

  return (
    <main
      className={`min-h-screen relative overflow-hidden transition-colors duration-300 ${bgMain} selection:bg-blue-500/30`}
    >
      {/* Background: destination photo + colour blobs */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {/* Photo layer — shown as soon as destination photo loads */}
        {destPhoto && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={destPhoto.url}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover"
            style={{ opacity: isDark ? 0.4 : 0.18 }}
          />
        )}
        {/* Colour-accent blobs always present */}
        <div
          className={`absolute -top-60 -right-60 w-[600px] h-[600px] rounded-full blur-[120px] ${destTheme.blob1} transition-colors duration-700`}
          style={{ opacity: isDark ? 0.18 : 0.07 }}
        />
        <div
          className={`absolute -bottom-60 -left-60 w-[600px] h-[600px] rounded-full blur-[120px] ${destTheme.blob2} transition-colors duration-700`}
          style={{ opacity: isDark ? 0.15 : 0.06 }}
        />
      </div>

      <div className="relative z-10 max-w-6xl mx-auto px-4 py-12">
        {/* Header */}
        <header className="mb-12 text-center relative">
          {/* Dark / light toggle */}
          <button
            type="button"
            onClick={() => setIsDark((v) => !v)}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className={`absolute right-0 top-0 p-2 rounded-lg transition-all ${toggleCls}`}
          >
            {isDark ? (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M12 3v1m0 16v1m9-9h-1M4 12H3m15.364-6.364l-.707.707M6.343 17.657l-.707.707M17.657 17.657l.707-.707M6.343 6.343l-.707-.707M12 6a6 6 0 100 12A6 6 0 0012 6z" />
              </svg>
            ) : (
              <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                  d="M20.354 15.354A9 9 0 018.646 3.646 9.003 9.003 0 0012 21a9.003 9.003 0 008.354-5.646z" />
              </svg>
            )}
          </button>

          <h1
            className={`text-5xl md:text-6xl font-extrabold bg-clip-text text-transparent bg-gradient-to-r ${destTheme.titleGradient} tracking-tight transition-all duration-700`}
          >
            AI Travel Planner
          </h1>
          <p className={`mt-4 text-lg ${textMuted} max-w-2xl mx-auto`}>
            Your personal, intelligent agent for discovering destinations,
            estimating budgets, and creating the perfect itinerary.
          </p>
        </header>

        <div className="grid md:grid-cols-12 gap-8 items-start">
          {/* Left column: form + history */}
          <div className="md:col-span-4 flex flex-col gap-4 sticky top-6">
            <TravelForm
              onSubmit={handleGeneratePlan}
              isLoading={isLoading}
              isDark={isDark}
              onDestinationChange={setCurrentDestination}
            />

            {history.length > 0 && (
              <div className={`${bgCard} rounded-2xl overflow-hidden`}>
                <button
                  type="button"
                  onClick={() => setHistoryOpen((v) => !v)}
                  className={`w-full px-5 py-3.5 flex items-center justify-between transition-colors ${
                    isDark ? "text-white/80 hover:text-white" : "text-slate-700 hover:text-slate-900"
                  }`}
                >
                  <span className="font-semibold text-sm">
                    Past Trips ({history.length})
                  </span>
                  <svg
                    className={`w-4 h-4 transition-transform duration-200 ${historyOpen ? "rotate-180" : ""}`}
                    fill="none" viewBox="0 0 24 24" stroke="currentColor"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>

                {historyOpen && (
                  <div className={`border-t ${isDark ? "border-white/10" : "border-slate-200"} max-h-72 overflow-y-auto`}>
                    {history.map((item) => (
                      <div
                        key={item.id}
                        onClick={() => loadFromHistory(item)}
                        className={`group flex items-start justify-between gap-2 px-5 py-3 cursor-pointer transition-colors border-b ${histDiv} last:border-0 ${
                          isDark ? "hover:bg-white/10" : "hover:bg-slate-50"
                        } ${activePlanId === item.id ? histActive : ""}`}
                      >
                        <div className="min-w-0 flex-1">
                          <p className={`font-medium text-sm truncate ${isDark ? "text-white/90" : "text-slate-800"}`}>
                            {item.destination}
                          </p>
                          <p className={`text-xs mt-0.5 ${isDark ? "text-white/40" : "text-slate-400"}`}>
                            {item.days}d &middot; {item.budget} {item.currency} &middot;{" "}
                            {new Date(item.timestamp).toLocaleDateString()}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => deleteFromHistory(item.id, e)}
                          className={`opacity-0 group-hover:opacity-100 transition-all shrink-0 mt-0.5 ${
                            isDark ? "text-white/30 hover:text-red-400" : "text-slate-300 hover:text-red-500"
                          }`}
                          title="Remove"
                        >
                          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                          </svg>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Right column: output */}
          <div className="md:col-span-8 flex flex-col gap-6">
            {error && (
              <div className={`border rounded-2xl p-6 ${isDark ? "bg-red-500/10 border-red-500/20 text-red-200" : "bg-red-50 border-red-200 text-red-700"}`}>
                <p>{error}</p>
              </div>
            )}

            {isLoading && (
              <div className={`${bgCard} rounded-2xl p-12 text-center flex flex-col items-center justify-center`}>
                <div className="relative w-24 h-24 mb-6">
                  <div className="absolute inset-0 border-t-4 border-blue-500 rounded-full animate-spin" />
                  <div className="absolute inset-2 border-r-4 border-purple-500 rounded-full animate-spin"
                    style={{ animationDirection: "reverse" }} />
                  <div className="absolute inset-4 border-b-4 border-emerald-500 rounded-full animate-spin" />
                </div>
                <p className={`text-lg font-semibold animate-pulse ${isDark ? "text-white" : "text-slate-900"}`}>
                  {currentMsg}
                </p>
              </div>
            )}

            {!isLoading && plan && planParsed && (
              <>
                <div className={`${bgCard} rounded-2xl shadow-2xl`}>
                  <div className="flex items-center justify-between px-8 pt-8 pb-0 gap-4">
                    <h2 className="text-3xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-400 to-emerald-400">
                      Your Custom Itinerary
                    </h2>
                    <button
                      type="button"
                      onClick={handleDownloadPDF}
                      className="flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-600 active:scale-95 text-white text-sm font-semibold transition-all shrink-0"
                      title="Download as PDF"
                    >
                      <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2}
                          d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                      </svg>
                      Download PDF
                    </button>
                  </div>

                  <div className="p-8 pt-6">
                  {/* Intro section (overview, budget summary, etc.) */}
                  {planParsed.intro && (
                    <ReactMarkdown components={baseMd}>
                      {planParsed.intro}
                    </ReactMarkdown>
                  )}

                  {/* Day cards or plain markdown fallback */}
                  {hasDayCards ? (
                    <div className="mt-4 flex flex-col gap-4">
                      {planParsed.days.map((day) => (
                        <DayCard key={day.num} day={day} isDark={isDark} dayMd={dayMd} />
                      ))}
                    </div>
                  ) : (
                    !planParsed.intro && (
                      <ReactMarkdown components={baseMd}>{plan}</ReactMarkdown>
                    )
                  )}
                  </div>
                </div>

                {/* Map */}
                <div className={`${bgCard} rounded-2xl overflow-hidden shadow-2xl`}>
                  <div className={`px-6 py-4 border-b ${isDark ? "border-white/10" : "border-slate-200"}`}>
                    <p className={`font-semibold text-sm ${isDark ? "text-white/80" : "text-slate-600"}`}>
                      Map &mdash; {currentDestination}
                    </p>
                  </div>
                  <iframe
                    src={`https://maps.google.com/maps?q=${encodeURIComponent(currentDestination)}&output=embed`}
                    width="100%"
                    height="320"
                    style={{ border: 0, display: "block" }}
                    allowFullScreen
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                    title={`Map of ${currentDestination}`}
                  />
                </div>
              </>
            )}

            {!isLoading && !plan && !error && (
              <div className={`${bgCard} rounded-2xl p-12 text-center flex flex-col items-center justify-center`}>
                <svg className={`w-16 h-16 ${textFaint} mb-4`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5}
                    d="M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0 2 2 0 012-2h1.064M15 20.488V18a2 2 0 012-2h3.064M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                <p className={`text-xl font-medium ${textFaint}`}>
                  Your itinerary will appear here
                </p>
                <p className={`mt-2 text-sm ${isDark ? "text-white/30" : "text-slate-300"}`}>
                  Fill out the form to let our AI agent plan your perfect trip.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Photo attribution footer */}
        {destPhoto && (
          <p className={`mt-6 text-center text-xs ${isDark ? "text-white/25" : "text-slate-400"}`}>
            Background photo: {destPhoto.credit}
          </p>
        )}
      </div>
    </main>
  );
}
