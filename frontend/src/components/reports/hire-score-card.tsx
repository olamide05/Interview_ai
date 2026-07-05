"use client";

import { motion } from "framer-motion";
import { Progress } from "@/components/ui/progress";
import { cn, getScoreColor, getRecommendationBadge } from "@/lib/utils";

interface HireScoreCardProps {
  score: number;
  recommendation: string;
  breakdown?: Record<string, number>;
}

export function HireScoreCard({ score, recommendation, breakdown }: HireScoreCardProps) {
  const badge = getRecommendationBadge(recommendation);

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      className="rounded-xl border border-white/10 bg-gradient-to-br from-indigo-950/50 to-background p-6"
    >
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-medium text-muted-foreground">Hire Score</h3>
        <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-medium", badge.className)}>
          {badge.label}
        </span>
      </div>

      <div className="mb-6 flex items-end gap-2">
        <span className={cn("text-5xl font-bold tabular-nums", getScoreColor(score))}>
          {Math.round(score)}
        </span>
        <span className="mb-2 text-muted-foreground">/100</span>
      </div>

      {breakdown && (
        <div className="space-y-3">
          {Object.entries(breakdown).map(([key, val]) => (
            <div key={key}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="capitalize text-muted-foreground">
                  {key.replace(/_/g, " ")}
                </span>
                <span className={getScoreColor(val)}>{Math.round(val)}</span>
              </div>
              <Progress value={val} className="h-1.5" />
            </div>
          ))}
        </div>
      )}
    </motion.div>
  );
}
