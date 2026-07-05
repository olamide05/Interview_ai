"use client";

import { motion } from "framer-motion";
import {
  Code2,
  AlertTriangle,
  CheckCircle2,
  MessageSquare,
  Pause,
  Play,
  Brain,
} from "lucide-react";
import { cn, formatDuration } from "@/lib/utils";
import type { TimelineEvent } from "@/lib/api";

const eventIcons: Record<string, React.ElementType> = {
  code_edit: Code2,
  compile_error: AlertTriangle,
  compile_success: CheckCircle2,
  ai_question: MessageSquare,
  candidate_response: MessageSquare,
  thinking_pause: Pause,
  run_code: Play,
  session_start: Play,
  session_end: CheckCircle2,
};

const eventColors: Record<string, string> = {
  code_edit: "border-blue-500/30 bg-blue-500/10",
  compile_error: "border-red-500/30 bg-red-500/10",
  compile_success: "border-emerald-500/30 bg-emerald-500/10",
  ai_question: "border-indigo-500/30 bg-indigo-500/10",
  candidate_response: "border-purple-500/30 bg-purple-500/10",
  thinking_pause: "border-amber-500/30 bg-amber-500/10",
};

interface TimelineProps {
  events: TimelineEvent[];
  activeIndex?: number;
  onSelect?: (index: number) => void;
  compact?: boolean;
}

export function TimelineView({ events, activeIndex, onSelect, compact }: TimelineProps) {
  if (events.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
        <Brain className="mb-2 h-8 w-8 opacity-50" />
        <p className="text-sm">No timeline events yet</p>
      </div>
    );
  }

  return (
    <div className="relative space-y-0">
      <div className="absolute left-[19px] top-2 bottom-2 w-px bg-white/10" />
      {events.map((event, i) => {
        const Icon = eventIcons[event.event_type] || Code2;
        const color = eventColors[event.event_type] || "border-zinc-500/30 bg-zinc-500/10";
        const isActive = activeIndex === i;

        return (
          <motion.button
            key={event.id}
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.03 }}
            onClick={() => onSelect?.(i)}
            className={cn(
              "relative flex w-full gap-3 rounded-lg p-3 text-left transition-colors",
              onSelect && "hover:bg-white/5 cursor-pointer",
              isActive && "bg-white/5"
            )}
          >
            <div
              className={cn(
                "relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border",
                color
              )}
            >
              <Icon className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium capitalize">
                  {event.event_type.replace(/_/g, " ")}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatDuration(event.elapsed_seconds)}
                </span>
              </div>
              {!compact && event.ai_analysis && (
                <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                  {event.ai_analysis}
                </p>
              )}
            </div>
          </motion.button>
        );
      })}
    </div>
  );
}
