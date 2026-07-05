import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

export function getScoreColor(score: number): string {
  if (score >= 80) return "text-emerald-400";
  if (score >= 60) return "text-amber-400";
  return "text-red-400";
}

export function getRecommendationBadge(rec: string): { label: string; className: string } {
  const map: Record<string, { label: string; className: string }> = {
    strong_hire: { label: "Strong Hire", className: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" },
    hire: { label: "Hire", className: "bg-green-500/20 text-green-400 border-green-500/30" },
    no_hire: { label: "No Hire", className: "bg-red-500/20 text-red-400 border-red-500/30" },
    strong_no_hire: { label: "Strong No Hire", className: "bg-red-600/20 text-red-500 border-red-600/30" },
    pending: { label: "Pending", className: "bg-zinc-500/20 text-zinc-400 border-zinc-500/30" },
  };
  return map[rec] || map.pending;
}
