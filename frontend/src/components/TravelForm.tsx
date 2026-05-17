"use client";

import { useState } from "react";
import { TravelRequest } from "@/lib/api";

interface TravelFormProps {
  onSubmit: (data: TravelRequest) => void;
  isLoading: boolean;
  isDark: boolean;
  onDestinationChange?: (destination: string) => void;
}

const CHIPS = [
  { label: "Beach",     emoji: "🏖️" },
  { label: "Culture",   emoji: "🎨" },
  { label: "Food",      emoji: "🍽️" },
  { label: "Adventure", emoji: "🏕️" },
  { label: "Shopping",  emoji: "🛍️" },
  { label: "History",   emoji: "🏛️" },
  { label: "Nature",    emoji: "🌿" },
  { label: "Nightlife", emoji: "🌙" },
];

const CURRENCIES = ["TND", "USD", "EUR", "GBP", "JPY", "AED", "AUD"];

export default function TravelForm({
  onSubmit,
  isLoading,
  isDark,
  onDestinationChange,
}: TravelFormProps) {
  const [destination, setDestination] = useState("Tunis");
  const [days, setDays] = useState(3);
  const [budget, setBudget] = useState(500);
  const [currency, setCurrency] = useState("TND");
  const [selectedPrefs, setSelectedPrefs] = useState<string[]>(["Culture", "Food"]);
  const [customPrefs, setCustomPrefs] = useState("");

  const toggle = (label: string) =>
    setSelectedPrefs((prev) =>
      prev.includes(label) ? prev.filter((p) => p !== label) : [...prev, label]
    );

  const handleDestChange = (value: string) => {
    setDestination(value);
    onDestinationChange?.(value);
  };

  const handleSubmit = (e: { preventDefault(): void }) => {
    e.preventDefault();
    const parts = [
      ...selectedPrefs,
      ...(customPrefs.trim() ? [customPrefs.trim()] : []),
    ];
    onSubmit({
      destination,
      days,
      budget,
      currency,
      preferences: parts.length ? parts.join(", ") : "General sightseeing",
    });
  };

  // ── Theme-aware class shorthands ──────────────────────────────────────────
  const formBg   = isDark ? "bg-white/10 border-white/20" : "bg-white border-slate-200 shadow-lg";
  const label    = isDark ? "text-white/80" : "text-slate-700";
  const heading  = isDark ? "text-white" : "text-slate-900";
  const input    = isDark
    ? "bg-white/5 border-white/20 text-white placeholder-white/50 focus:ring-blue-500"
    : "bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400 focus:ring-blue-500";
  const selectBg = isDark
    ? "bg-white/10 border-white/20 text-white"
    : "bg-slate-100 border-slate-200 text-slate-900";
  const chipOn   = isDark
    ? "bg-blue-500/30 border-blue-400/60 text-blue-200 shadow-[0_0_8px_rgba(59,130,246,0.25)]"
    : "bg-blue-100 border-blue-300 text-blue-700";
  const chipOff  = isDark
    ? "bg-white/5 border-white/20 text-white/60 hover:bg-white/10 hover:text-white/90"
    : "bg-white border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700";

  return (
    <form
      onSubmit={handleSubmit}
      className={`backdrop-blur-md rounded-2xl p-6 shadow-xl border transition-colors duration-300 ${formBg}`}
    >
      <h2 className={`text-2xl font-bold mb-6 ${heading}`}>Plan Your Trip</h2>

      <div className="space-y-4">
        {/* Destination */}
        <div>
          <label className={`block text-sm font-medium mb-1 ${label}`}>
            Destination
          </label>
          <input
            type="text"
            required
            value={destination}
            onChange={(e) => handleDestChange(e.target.value)}
            className={`w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-2 transition-colors ${input}`}
            placeholder="e.g., Tunis, Paris, Tokyo"
          />
        </div>

        {/* Days + Budget */}
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className={`block text-sm font-medium mb-1 ${label}`}>
              Days
            </label>
            <input
              type="number"
              min="1"
              max="30"
              required
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className={`w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-2 transition-colors ${input}`}
            />
          </div>
          <div>
            <label className={`block text-sm font-medium mb-1 ${label}`}>
              Budget
            </label>
            <div className="flex">
              <input
                type="number"
                min="10"
                required
                value={budget}
                onChange={(e) => setBudget(Number(e.target.value))}
                className={`w-full border-y border-l rounded-l-lg px-4 py-2 focus:outline-none focus:ring-2 transition-colors ${input}`}
              />
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className={`border-y border-r rounded-r-lg px-2 focus:outline-none transition-colors ${selectBg}`}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c} className="text-black">
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {/* Preference chips */}
        <div>
          <label className={`block text-sm font-medium mb-2 ${label}`}>
            Preferences
          </label>
          <div className="flex flex-wrap gap-2">
            {CHIPS.map(({ label: chipLabel, emoji }) => {
              const active = selectedPrefs.includes(chipLabel);
              return (
                <button
                  key={chipLabel}
                  type="button"
                  onClick={() => toggle(chipLabel)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-all duration-150 border ${
                    active ? chipOn : chipOff
                  }`}
                >
                  <span>{emoji}</span>
                  <span>{chipLabel}</span>
                </button>
              );
            })}
          </div>
          <input
            type="text"
            value={customPrefs}
            onChange={(e) => setCustomPrefs(e.target.value)}
            className={`mt-3 w-full border rounded-lg px-4 py-2 focus:outline-none focus:ring-2 text-sm transition-colors ${input}`}
            placeholder="Other notes… (halal food, wheelchair access)"
          />
        </div>

        {/* Submit */}
        <button
          type="submit"
          disabled={isLoading}
          className="w-full bg-gradient-to-r from-blue-500 to-purple-600 hover:from-blue-600 hover:to-purple-700 text-white font-bold py-3 px-4 rounded-lg transition-all duration-200 transform hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed mt-2 flex justify-center items-center gap-2"
        >
          {isLoading ? (
            <>
              <svg
                className="animate-spin h-5 w-5"
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
              >
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor"
                  d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Generating Plan...
            </>
          ) : (
            "Generate Itinerary"
          )}
        </button>
      </div>
    </form>
  );
}
