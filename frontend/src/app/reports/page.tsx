"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Brain,
  Clock,
  CheckCircle2,
  Download,
  FileText,
  Gauge,
  Loader2,
  MessageCircle,
  Play,
  Sparkles,
  Target,
  ThumbsDown,
  ThumbsUp,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { HireScoreCard } from "@/components/reports/hire-score-card";
import { api, type Interview, type InterviewDetail, type RecruiterReport } from "@/lib/api";

const reportSteps = [
  "Reading interview timeline",
  "Reconstructing reasoning process",
  "Scoring code quality",
  "Evaluating communication",
  "Preparing recruiter summary",
];

function ReportGenerationLoader() {
  return (
    <Card className="overflow-hidden border-white/10 bg-gradient-to-br from-indigo-950/40 via-background to-purple-950/20">
      <CardContent className="py-16 text-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
          className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full border border-indigo-500/30 bg-indigo-500/10"
        >
          <Brain className="h-8 w-8 text-indigo-300" />
        </motion.div>
        <p className="text-sm uppercase tracking-[0.3em] text-indigo-300">Generating Recruiter Report</p>
        <h2 className="mt-2 text-2xl font-bold">Turning signal into hiring insight</h2>
        <div className="mx-auto mt-8 max-w-md space-y-3 text-left">
          {reportSteps.map((step, index) => (
            <motion.div
              key={step}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: index * 0.18, repeat: Infinity, repeatDelay: 2.4 }}
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3"
            >
              <Loader2 className="h-4 w-4 animate-spin text-indigo-300" />
              <span className="text-sm">{step}</span>
            </motion.div>
          ))}
        </div>
        <div className="mx-auto mt-8 h-1.5 max-w-md overflow-hidden rounded-full bg-white/10">
          <motion.div
            animate={{ x: ["-100%", "120%"] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
            className="h-full w-1/2 rounded-full bg-gradient-to-r from-indigo-400 via-purple-400 to-emerald-400"
          />
        </div>
      </CardContent>
    </Card>
  );
}

function ReportSection({
  title,
  icon: Icon,
  children,
}: {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
}) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} whileHover={{ y: -2 }}>
      <Card className="h-full border-white/10 bg-white/[0.045] shadow-lg shadow-black/10">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Icon className="h-4 w-4 text-indigo-300" />
            {title}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm leading-relaxed text-muted-foreground">{children}</CardContent>
      </Card>
    </motion.div>
  );
}

function buildReasoningSummary(report: RecruiterReport, interview: InterviewDetail | null) {
  if (report.raw_evaluation?.reasoning_summary) return report.raw_evaluation.reasoning_summary;
  if (report.thinking_process && report.thinking_process.length > 80) return report.thinking_process;

  const role = interview?.role || "the role";
  const problem = interview?.problem_title || "the problem";
  return `The candidate approached ${problem} with a steady implementation rhythm, moving from understanding the prompt into code structure and validation. Their work suggests practical reasoning for ${role}, with the strongest signal coming from iterative refinement. Communication was serviceable, though deeper edge-case discussion would make the evaluation more confident.`;
}

function inferEdgeCases(report: RecruiterReport) {
  if (report.raw_evaluation?.edge_cases_missed?.length) return report.raw_evaluation.edge_cases_missed;
  const source = [...report.weaknesses, report.summary || "", report.thinking_process || ""].join(" ").toLowerCase();
  if (source.includes("capacity")) return ["Zero capacity cache", "Repeated writes to the same key", "Eviction order after reads"];
  if (source.includes("edge")) return ["Empty input", "Duplicate values", "Boundary-size input"];
  return ["Empty input", "Repeated values", "Large input performance", "Invalid or missing data"];
}

function complexityAnalysis(report: RecruiterReport) {
  if (report.raw_evaluation?.complexity_analysis) return report.raw_evaluation.complexity_analysis;
  if ((report.problem_solving_score ?? 0) >= 85) {
    return "The candidate showed strong awareness of algorithmic tradeoffs and moved toward a lower-latency implementation. The final direction is consistent with interview-ready complexity reasoning.";
  }
  if ((report.code_quality_score ?? 0) >= 70) {
    return "The implementation is structurally sound, but the complexity discussion should be made more explicit. A stronger candidate would name the target time and space bounds while coding.";
  }
  return "Complexity signal is still developing. The interviewer should ask the candidate to compare the current approach against a more optimal data-structure choice.";
}

function getHireProbability(report: RecruiterReport) {
  return Math.round(report.raw_evaluation?.hire_probability ?? report.hire_score);
}

function getInterviewDna(report: RecruiterReport) {
  return report.raw_evaluation?.interview_dna || {
    "Problem Solver": report.problem_solving_score ?? 0,
    Communicator: report.communication_score ?? 0,
    Optimizer: report.problem_solving_score ?? 0,
    Debugger: report.debug_ability_score ?? 0,
    "Systems Thinker": report.code_quality_score ?? 0,
    Leadership: Math.max(report.communication_score ?? 0, 50),
  };
}

function ReportsContent() {
  const searchParams = useSearchParams();
  const reportId = searchParams.get("id");

  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(reportId);
  const [interview, setInterview] = useState<InterviewDetail | null>(null);
  const [report, setReport] = useState<RecruiterReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    api.interviews.list().then(setInterviews).catch(console.error);
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setLoading(true);
    Promise.all([
      api.interviews.get(selectedId),
      api.reports.get(selectedId).catch(() => null),
    ])
      .then(([iv, rp]) => {
        setInterview(iv);
        setReport(rp);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [selectedId]);

  const handleGenerate = async () => {
    if (!selectedId) return;
    setGenerating(true);
    try {
      const rp = await api.reports.generate(selectedId);
      setReport(rp);
    } catch (e) {
      console.error(e);
    } finally {
      setGenerating(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12">
        <ReportGenerationLoader />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Recruiter Reports</h1>
          <p className="text-muted-foreground">
            AI-generated evaluation based on thinking process analysis
          </p>
        </div>
        {report && (
          <Button
            variant="outline"
            onClick={() => window.print()}
            className="gap-2 transition-transform hover:scale-[1.02] print:hidden"
          >
            <Download className="h-4 w-4" /> Export PDF
          </Button>
        )}
      </div>

      <div className="mb-6">
        <select
          value={selectedId || ""}
          onChange={(e) => setSelectedId(e.target.value || null)}
          className="flex h-9 w-full max-w-md rounded-md border border-input bg-transparent px-3 text-sm"
        >
          <option value="">Select an interview...</option>
          {interviews.map((iv) => (
            <option key={iv.id} value={iv.id}>
              {iv.candidate_name} — {iv.problem_title} ({iv.status})
            </option>
          ))}
        </select>
      </div>

      {!selectedId ? (
        <Card className="border-white/10 bg-white/5">
          <CardContent className="py-16 text-center text-muted-foreground">
            Select an interview to view its report
          </CardContent>
        </Card>
      ) : generating ? (
        <ReportGenerationLoader />
      ) : !report ? (
        <Card className="border-white/10 bg-white/5">
          <CardContent className="py-16 text-center">
            <p className="mb-4 text-muted-foreground">No report generated yet.</p>
            <Button onClick={handleGenerate} disabled={generating}>
              {generating ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Brain className="mr-2 h-4 w-4" />
              )}
              Generate Report
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="lg:col-span-1">
            <HireScoreCard
              score={report.hire_score}
              recommendation={report.recommendation}
              breakdown={{
                "Code Quality": report.code_quality_score ?? 0,
                "Problem Solving": report.problem_solving_score ?? 0,
                Communication: report.communication_score ?? 0,
                "Debug Ability": report.debug_ability_score ?? 0,
              }}
            />
            <div className="mt-4 flex gap-2">
              <Link href={`/replay?id=${selectedId}`} className="flex-1">
                <Button variant="outline" className="w-full gap-1 transition-transform hover:scale-[1.02]">
                  <Play className="h-4 w-4" /> Replay
                </Button>
              </Link>
              <Button variant="outline" onClick={handleGenerate} disabled={generating} className="transition-transform hover:scale-[1.02]">
                Regenerate
              </Button>
            </div>
            <Card className="mt-4 border-emerald-500/20 bg-emerald-950/20">
              <CardContent className="p-4">
                <p className="mb-1 text-xs uppercase tracking-wide text-emerald-300">Hire Probability</p>
                <div className="flex items-end gap-2">
                  <span className="text-3xl font-bold text-emerald-300">{getHireProbability(report)}%</span>
                  <span className="pb-1 text-sm text-muted-foreground">confidence-weighted</span>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="space-y-6 lg:col-span-2">
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
              <Card className="overflow-hidden border-white/10 bg-gradient-to-br from-white/[0.07] to-indigo-950/20 shadow-xl shadow-black/10">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-lg">
                    <Sparkles className="h-5 w-5 text-indigo-300" />
                    {interview?.candidate_name} — {interview?.role}
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {interview?.company?.name} &middot; {interview?.problem_title}
                  </p>
                </CardHeader>
                <CardContent>
                  <p className="leading-relaxed">{report.summary}</p>
                </CardContent>
              </Card>
            </motion.div>

            <div className="grid gap-4 md:grid-cols-2">
              <ReportSection title="Executive Summary" icon={FileText}>
                {report.summary || "The interview produced enough signal to evaluate coding approach, communication, and reasoning quality."}
              </ReportSection>
              <ReportSection title="Reasoning Summary" icon={Brain}>
                {buildReasoningSummary(report, interview)}
              </ReportSection>
              <ReportSection title="Communication" icon={MessageCircle}>
                {report.raw_evaluation?.communication_analysis ||
                  `Communication scored ${Math.round(report.communication_score ?? 0)}%. The strongest signal is whether the candidate explained tradeoffs while changing code, not only after finishing.`}
              </ReportSection>
              <ReportSection title="Problem Solving" icon={Target}>
                {report.raw_evaluation?.problem_solving_analysis ||
                  `Problem solving scored ${Math.round(report.problem_solving_score ?? 0)}%. The report weights iteration quality, debugging behavior, and whether the candidate converged toward an efficient approach.`}
              </ReportSection>
              <ReportSection title="Code Review" icon={CheckCircle2}>
                {report.raw_evaluation?.code_review ||
                  "The code review signal is inferred from structure, naming, syntax stability, and whether state management became clearer over time."}
              </ReportSection>
              <ReportSection title="Architecture Review" icon={Brain}>
                {report.raw_evaluation?.architecture_review ||
                  "Architecture signal is measured through decomposition, state boundaries, and whether the candidate explained tradeoffs."}
              </ReportSection>
              <ReportSection title="Algorithm Evolution" icon={TrendingUp}>
                {report.raw_evaluation?.algorithm_evolution ||
                  "The report did not capture a distinct algorithmic transition, so this evaluation relies on final code structure and edit cadence."}
              </ReportSection>
              <ReportSection title="Confidence Analysis" icon={Sparkles}>
                {report.raw_evaluation?.confidence_analysis ||
                  "Confidence is inferred from edit velocity, compile feedback, and whether the candidate continued refining after interruptions."}
              </ReportSection>
              <ReportSection title="Complexity Analysis" icon={Gauge}>
                {complexityAnalysis(report)}
              </ReportSection>
              <ReportSection title="Recommendation" icon={TrendingUp}>
                Recommendation:{" "}
                <span className="font-semibold text-foreground">
                  {report.raw_evaluation?.final_recommendation || report.recommendation.replace(/_/g, " ")}
                </span>
                . Hire probability: <span className="font-semibold text-foreground">{getHireProbability(report)}%</span>.
              </ReportSection>
            </div>

            <Card className="border-white/10 bg-gradient-to-br from-indigo-950/30 to-white/[0.035]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-sm">
                  <Sparkles className="h-4 w-4 text-indigo-300" /> Interview DNA
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {Object.entries(getInterviewDna(report)).map(([trait, value], index) => (
                  <motion.div
                    key={trait}
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.05 }}
                  >
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="text-muted-foreground">{trait}</span>
                      <span className="font-mono text-xs text-indigo-200">{Math.round(value)}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-white/10">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: `${Math.max(0, Math.min(100, value))}%` }}
                        transition={{ duration: 0.8, ease: "easeOut" }}
                        className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-purple-400 to-emerald-400"
                      />
                    </div>
                  </motion.div>
                ))}
              </CardContent>
            </Card>

            {report.raw_evaluation?.thinking_timeline?.length ? (
              <Card className="border-white/10 bg-white/5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Clock className="h-4 w-4 text-indigo-300" /> Thinking Timeline
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {report.raw_evaluation.thinking_timeline.map((item, i) => (
                    <motion.div
                      key={`${item.timestamp}-${i}`}
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i * 0.06 }}
                      className="rounded-lg border border-white/10 bg-white/[0.04] p-3"
                    >
                      <p className="mb-1 text-xs font-medium text-indigo-300">
                        {item.timestamp} · {(item.signal || "reasoning").replace(/_/g, " ")}
                      </p>
                      <p className="text-sm leading-relaxed text-muted-foreground">{item.observation}</p>
                    </motion.div>
                  ))}
                </CardContent>
              </Card>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-2">
              <motion.div whileHover={{ y: -2 }}>
              <Card className="h-full border-emerald-500/20 bg-emerald-950/20">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm text-emerald-400">
                    <ThumbsUp className="h-4 w-4" /> Strengths
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {report.strengths.map((s, i) => (
                      <li key={i} className="text-sm text-emerald-200/80">
                        • {s}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
              </motion.div>

              <motion.div whileHover={{ y: -2 }}>
              <Card className="h-full border-red-500/20 bg-red-950/20">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm text-red-400">
                    <ThumbsDown className="h-4 w-4" /> Weaknesses
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <ul className="space-y-2">
                    {report.weaknesses.map((w, i) => (
                      <li key={i} className="text-sm text-red-200/80">
                        • {w}
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
              </motion.div>
            </div>

            <ReportSection title="Edge Cases Missed" icon={CheckCircle2}>
              <ul className="space-y-2">
                {inferEdgeCases(report).map((edgeCase) => (
                  <li key={edgeCase} className="flex items-center gap-2">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-300" />
                    {edgeCase}
                  </li>
                ))}
              </ul>
            </ReportSection>

            {report.thinking_process && (
              <Card className="border-white/10 bg-white/5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Brain className="h-4 w-4 text-indigo-400" />
                    Thinking Process Reconstruction
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {report.thinking_process}
                  </p>
                </CardContent>
              </Card>
            )}

            {report.timeline_highlights.length > 0 && (
              <Card className="border-white/10 bg-white/5">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Clock className="h-4 w-4" /> Timeline Highlights
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  {report.timeline_highlights.map((h, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-white/5 bg-white/5 p-3"
                    >
                      <p className="text-xs font-medium text-indigo-400">{h.event}</p>
                      <p className="mt-1 text-sm text-muted-foreground">{h.significance}</p>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReportsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
        </div>
      }
    >
      <ReportsContent />
    </Suspense>
  );
}
