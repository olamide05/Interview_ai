"use client";

import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  Code2,
  Gauge,
  Lightbulb,
  Search,
  Sparkles,
} from "lucide-react";
import { cn, formatDuration } from "@/lib/utils";

export interface ThoughtObservation {
  id: string;
  timestamp: number;
  text: string;
  confidence: number;
  tone: "reading" | "planning" | "coding" | "debugging" | "quality" | "complexity";
}

const toneConfig: Record<
  ThoughtObservation["tone"],
  { icon: React.ElementType; className: string; label: string }
> = {
  reading: {
    icon: Search,
    className: "border-sky-500/30 bg-sky-500/10 text-sky-300",
    label: "Reading",
  },
  planning: {
    icon: Lightbulb,
    className: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    label: "Planning",
  },
  coding: {
    icon: Code2,
    className: "border-indigo-500/30 bg-indigo-500/10 text-indigo-300",
    label: "Coding",
  },
  debugging: {
    icon: AlertTriangle,
    className: "border-red-500/30 bg-red-500/10 text-red-300",
    label: "Debugging",
  },
  quality: {
    icon: CheckCircle2,
    className: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    label: "Quality",
  },
  complexity: {
    icon: Gauge,
    className: "border-purple-500/30 bg-purple-500/10 text-purple-300",
    label: "Complexity",
  },
};

interface AIThoughtStreamProps {
  observations: ThoughtObservation[];
  elapsed: number;
}

export function AIThoughtStream({ observations, elapsed }: AIThoughtStreamProps) {
  if (observations.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center text-muted-foreground">
        <motion.div
          animate={{ scale: [1, 1.06, 1], opacity: [0.7, 1, 0.7] }}
          transition={{ duration: 2, repeat: Infinity }}
          className="mb-3 flex h-12 w-12 items-center justify-center rounded-full border border-indigo-500/30 bg-indigo-500/10"
        >
          <Brain className="h-6 w-6 text-indigo-300" />
        </motion.div>
        <p className="text-sm font-medium text-foreground">AI observer is calibrating</p>
        <p className="mt-1 text-xs">
          Observations will appear as the candidate reads, edits, debugs, and explains.
        </p>
      </div>
    );
  }

  return (
    <div className="relative h-full overflow-y-auto px-3 pb-4 pt-3">
      <div className="sticky top-0 z-10 mb-3 rounded-xl border border-white/10 bg-background/85 p-3 backdrop-blur">
        <div className="flex items-center justify-between">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="h-4 w-4 text-indigo-300" />
              AI Thought Stream
            </p>
            <p className="text-xs text-muted-foreground">Live reasoning reconstruction</p>
          </div>
          <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-xs text-emerald-300">
            {formatDuration(elapsed)}
          </span>
        </div>
      </div>

      <div className="relative space-y-3">
        <div className="absolute bottom-3 left-5 top-3 w-px bg-gradient-to-b from-indigo-400/40 via-white/10 to-transparent" />
        <AnimatePresence initial={false}>
          {observations.map((observation) => {
            const config = toneConfig[observation.tone];
            const Icon = config.icon;

            return (
              <motion.div
                key={observation.id}
                layout
                initial={{ opacity: 0, y: 16, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ type: "spring", stiffness: 260, damping: 24 }}
                className="relative flex gap-3"
              >
                <div
                  className={cn(
                    "relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border shadow-lg",
                    config.className
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <motion.div
                  whileHover={{ y: -1 }}
                  className="min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.045] p-3 shadow-sm transition-colors hover:bg-white/[0.07]"
                >
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-muted-foreground">
                      {formatDuration(observation.timestamp)} · {config.label}
                    </span>
                    <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-muted-foreground">
                      {observation.confidence}% confidence
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-foreground">{observation.text}</p>
                  <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/10">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${observation.confidence}%` }}
                      transition={{ duration: 0.7, ease: "easeOut" }}
                      className="h-full rounded-full bg-gradient-to-r from-indigo-400 to-emerald-400"
                    />
                  </div>
                </motion.div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
