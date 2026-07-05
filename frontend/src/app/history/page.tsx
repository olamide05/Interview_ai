"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { ArrowRight, Brain, Clock, FileText, History, Play, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { api, type Interview } from "@/lib/api";
import { cn, getScoreColor } from "@/lib/utils";

const demoHistory = [
  {
    candidate_name: "Maya Chen",
    role: "Backend Engineer",
    problem_title: "LRU Cache",
    status: "completed",
    hire_score: 91,
    signal: "Introduced hash map + recency list after identifying repeated lookups.",
  },
  {
    candidate_name: "Noah Patel",
    role: "Frontend Engineer",
    problem_title: "Two Sum",
    status: "completed",
    hire_score: 84,
    signal: "Moved from scanning pairs to a one-pass lookup strategy.",
  },
  {
    candidate_name: "Ava Johnson",
    role: "Staff Engineer",
    problem_title: "Design Twitter",
    status: "in_progress",
    hire_score: null,
    signal: "Currently decomposing feed retrieval and follow graph state.",
  },
];

function statusClass(status: string) {
  return {
    completed: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
    in_progress: "border-amber-500/30 bg-amber-500/10 text-amber-300",
    scheduled: "border-blue-500/30 bg-blue-500/10 text-blue-300",
    cancelled: "border-red-500/30 bg-red-500/10 text-red-300",
  }[status] || "border-white/10 bg-white/10 text-muted-foreground";
}

export default function HistoryPage() {
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.interviews
      .list()
      .then(setInterviews)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  const visible = useMemo(() => {
    const source = interviews.length ? interviews : demoHistory;
    return source.filter((item) =>
      [item.candidate_name, item.role, item.problem_title, item.status]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase())
    );
  }, [interviews, query]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-8 flex flex-col justify-between gap-4 md:flex-row md:items-end">
        <div>
          <p className="mb-2 flex items-center gap-2 text-sm font-medium text-indigo-300">
            <History className="h-4 w-4" /> Interview Memory
          </p>
          <h1 className="text-3xl font-bold">History</h1>
          <p className="text-muted-foreground">
            Every completed session becomes a searchable reasoning record.
          </p>
        </div>
        <Link href="/interview">
          <Button className="gap-2 transition-transform hover:scale-[1.02]">
            New Interview <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      <Card className="mb-6 border-white/10 bg-white/5">
        <CardContent className="flex items-center gap-3 p-4">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search candidates, roles, problems, or status..."
            className="border-0 bg-transparent focus-visible:ring-0"
          />
        </CardContent>
      </Card>

      <div className="grid gap-4">
        {visible.map((item, index) => {
          const real = "id" in item;
          return (
            <motion.div
              key={real ? item.id : `${item.candidate_name}-${index}`}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.04 }}
              whileHover={{ y: -2 }}
            >
              <Card className="border-white/10 bg-gradient-to-br from-white/[0.06] to-white/[0.025] shadow-lg shadow-black/10">
                <CardContent className="flex flex-col justify-between gap-4 p-5 md:flex-row md:items-center">
                  <div className="min-w-0">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <h2 className="font-semibold">{item.candidate_name}</h2>
                      <span className={cn("rounded-full border px-2 py-0.5 text-xs", statusClass(item.status))}>
                        {item.status.replace(/_/g, " ")}
                      </span>
                      {item.hire_score != null && (
                        <span className={cn("font-mono text-sm font-semibold", getScoreColor(item.hire_score))}>
                          {Math.round(item.hire_score)}%
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">
                      {item.role} · {item.problem_title || "Interview problem"}
                    </p>
                    <p className="mt-2 flex items-center gap-2 text-sm text-indigo-200/80">
                      <Brain className="h-4 w-4" />
                      {"signal" in item ? item.signal : "Reasoning timeline captured for recruiter review."}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    {real && (
                      <>
                        <Link href={`/replay?id=${item.id}`}>
                          <Button variant="outline" size="sm" className="gap-1">
                            <Play className="h-3.5 w-3.5" /> Replay
                          </Button>
                        </Link>
                        <Link href={`/reports?id=${item.id}`}>
                          <Button size="sm" className="gap-1">
                            <FileText className="h-3.5 w-3.5" /> Report
                          </Button>
                        </Link>
                      </>
                    )}
                    {!real && (
                      <Link href="/interview">
                        <Button size="sm" className="gap-1">
                          <Clock className="h-3.5 w-3.5" /> Run Live Demo
                        </Button>
                      </Link>
                    )}
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>

      {!loading && interviews.length === 0 && (
        <p className="mt-4 text-center text-xs text-muted-foreground">
          Demo records shown until your first live interview is completed.
        </p>
      )}
    </div>
  );
}
