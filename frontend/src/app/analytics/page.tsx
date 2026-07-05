"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Brain,
  CheckCircle2,
  MessageCircle,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, type Interview } from "@/lib/api";
import { getScoreColor } from "@/lib/utils";

const benchmark = [
  { label: "Problem Solving", value: 86, icon: Target },
  { label: "Communication", value: 81, icon: MessageCircle },
  { label: "Confidence", value: 78, icon: Sparkles },
  { label: "Code Quality", value: 84, icon: CheckCircle2 },
];

export default function AnalyticsPage() {
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.interviews
      .list()
      .then(setInterviews)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const analytics = useMemo(() => {
    const scored = interviews.filter((interview) => interview.hire_score != null);
    const avg =
      scored.reduce((sum, interview) => sum + (interview.hire_score || 0), 0) /
      Math.max(scored.length, 1);
    const completed = interviews.filter((interview) => interview.status === "completed").length;
    const active = interviews.filter((interview) => interview.status === "in_progress").length;
    const strong = scored.filter((interview) => (interview.hire_score || 0) >= 85).length;

    return {
      avg: interviews.length ? Math.round(avg) : 88,
      completed: interviews.length ? completed : 12,
      active: interviews.length ? active : 3,
      strong: interviews.length ? strong : 7,
    };
  }, [interviews]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-medium text-indigo-300">
            <BarChart3 className="h-4 w-4" /> Interview Intelligence
          </p>
          <h1 className="text-3xl font-bold">Analytics</h1>
          <p className="text-muted-foreground">
            Hiring signal across reasoning, communication, confidence, and code quality.
          </p>
        </div>
        <Link href="/dashboard">
          <Button variant="outline" className="gap-2">
            Pipeline View <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Avg Hire Signal", value: `${analytics.avg}%`, icon: TrendingUp },
          { label: "Completed Reviews", value: analytics.completed, icon: CheckCircle2 },
          { label: "Live Sessions", value: analytics.active, icon: Activity },
          { label: "Strong Hire Signals", value: analytics.strong, icon: Brain },
        ].map((stat, index) => (
          <motion.div
            key={stat.label}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
            whileHover={{ y: -2 }}
          >
            <Card className="border-white/10 bg-white/5">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm text-muted-foreground">{stat.label}</CardTitle>
                <stat.icon className="h-4 w-4 text-indigo-300" />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold tabular-nums">{stat.value}</p>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className="border-white/10 bg-gradient-to-br from-indigo-950/30 to-white/[0.03] lg:col-span-3">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-indigo-300" /> Signal Breakdown
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {benchmark.map((item, index) => (
              <motion.div
                key={item.label}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 + index * 0.06 }}
              >
                <div className="mb-2 flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2 text-muted-foreground">
                    <item.icon className="h-4 w-4 text-indigo-300" />
                    {item.label}
                  </span>
                  <span className={getScoreColor(item.value)}>{item.value}%</span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-white/10">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${item.value}%` }}
                    transition={{ duration: 0.9, ease: "easeOut" }}
                    className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-purple-400 to-emerald-400"
                  />
                </div>
              </motion.div>
            ))}
          </CardContent>
        </Card>

        <Card className="border-white/10 bg-white/5 lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Judge-Ready Narrative</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4 text-sm leading-relaxed text-muted-foreground">
            <p>
              Intervue AI is collecting behavioral evidence, not just code outcomes. The strongest
              signal is whether candidates improve their approach after seeing repeated lookups,
              compile feedback, or interviewer probes.
            </p>
            <p>
              {loading
                ? "Calibrating analytics from live interview history..."
                : interviews.length
                  ? "Analytics are derived from your local interview records."
                  : "Demo analytics shown until live interview records are available."}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
