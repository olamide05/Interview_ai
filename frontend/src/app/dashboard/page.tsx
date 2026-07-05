"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  CheckCircle2,
  Clock,
  TrendingUp,
  Users,
  ArrowRight,
  Brain,
  Sparkles,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { api, type DashboardStats, type Interview } from "@/lib/api";
import { cn, formatDuration, getScoreColor } from "@/lib/utils";

function StatCard({
  title,
  value,
  icon: Icon,
  delay,
}: {
  title: string;
  value: string | number;
  icon: React.ElementType;
  delay: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay }}
    >
      <Card className="border-white/10 bg-white/5">
        <CardHeader className="flex flex-row items-center justify-between pb-2">
          <CardTitle className="text-sm font-medium text-muted-foreground">
            {title}
          </CardTitle>
          <Icon className="h-4 w-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          <div className="text-3xl font-bold tabular-nums">{value}</div>
        </CardContent>
      </Card>
    </motion.div>
  );
}

function statusBadge(status: string) {
  const styles: Record<string, string> = {
    in_progress: "bg-amber-500/20 text-amber-400",
    completed: "bg-emerald-500/20 text-emerald-400",
    scheduled: "bg-blue-500/20 text-blue-400",
    cancelled: "bg-red-500/20 text-red-400",
  };
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-xs font-medium capitalize",
        styles[status] || "bg-zinc-500/20 text-zinc-400"
      )}
    >
      {status.replace(/_/g, " ")}
    </span>
  );
}

export default function DashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.dashboard
      .stats()
      .then(setStats)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-indigo-500 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Dashboard</h1>
          <p className="text-muted-foreground">Live interview pipeline overview</p>
        </div>
        <Link href="/interview">
          <Button className="gap-2">
            New Interview <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Total Interviews" value={stats?.total_interviews ?? 0} icon={Users} delay={0} />
        <StatCard title="Active Now" value={stats?.active_interviews ?? 0} icon={Activity} delay={0.05} />
        <StatCard title="Completed" value={stats?.completed_interviews ?? 0} icon={CheckCircle2} delay={0.1} />
        <StatCard title="Avg Hire Score" value={stats?.average_hire_score ?? 0} icon={TrendingUp} delay={0.15} />
      </div>

      <Card className="border-white/10 bg-white/5">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Clock className="h-5 w-5" /> Recent Interviews
          </CardTitle>
        </CardHeader>
        <CardContent>
          {stats?.recent_interviews.length === 0 ? (
            <div className="grid gap-4 py-6 md:grid-cols-3">
              {[
                {
                  title: "Run a live interview",
                  body: "Start with a company-specific coding round and capture reasoning from the first edit.",
                  icon: Activity,
                },
                {
                  title: "Watch thoughts form",
                  body: "The AI Thought Stream turns typing, pauses, and code changes into recruiter signal.",
                  icon: Brain,
                },
                {
                  title: "Generate hiring insight",
                  body: "End the session to reveal a recruiter-grade report with hire probability.",
                  icon: Sparkles,
                },
              ].map((item, index) => (
                <motion.div
                  key={item.title}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.08 }}
                  className="rounded-xl border border-white/10 bg-white/[0.04] p-4"
                >
                  <item.icon className="mb-3 h-5 w-5 text-indigo-300" />
                  <p className="font-medium">{item.title}</p>
                  <p className="mt-2 text-sm text-muted-foreground">{item.body}</p>
                </motion.div>
              ))}
              <div className="md:col-span-3 text-center">
                <Link href="/interview" className="inline-block">
                  <Button variant="outline">Start your first interview</Button>
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {stats?.recent_interviews.map((interview: Interview, i: number) => (
                <motion.div
                  key={interview.id}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="flex items-center justify-between rounded-lg border border-white/5 bg-white/5 p-4"
                >
                  <div>
                    <p className="font-medium">{interview.candidate_name}</p>
                    <p className="text-sm text-muted-foreground">
                      {interview.role} &middot; {interview.problem_title}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    {statusBadge(interview.status)}
                    {interview.hire_score != null && (
                      <span className={cn("font-bold tabular-nums", getScoreColor(interview.hire_score))}>
                        {Math.round(interview.hire_score)}
                      </span>
                    )}
                    <Link href={`/reports?id=${interview.id}`}>
                      <Button variant="ghost" size="sm">Report</Button>
                    </Link>
                    {interview.status === "in_progress" && (
                      <Link href={`/interview?id=${interview.id}`}>
                        <Button size="sm">Resume</Button>
                      </Link>
                    )}
                  </div>
                </motion.div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
