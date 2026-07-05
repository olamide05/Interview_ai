"use client";

import { useCallback, useEffect, useMemo, useRef, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import {
  Brain,
  Building2,
  CheckCircle2,
  Clock3,
  FlaskConical,
  Gauge,
  Layers3,
  Play,
  Square,
  Send,
  AlertTriangle,
  Loader2,
  MessageCircle,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CodeEditor } from "@/components/interview/code-editor";
import { VoiceInterviewer } from "@/components/interview/voice-interviewer";
import { ExecutionTerminal } from "@/components/interview/execution-terminal";
import {
  AIThoughtStream,
  type ThoughtObservation,
} from "@/components/interview/ai-thought-stream";
import { CompanyPicker } from "@/components/interview/company-picker";
import { useInterviewWebSocket, type WSMessage } from "@/hooks/use-interview-ws";
import { api, type CodeExecutionResult, type Company, type InterviewDetail, type TimelineEvent } from "@/lib/api";
import { cn, formatDuration } from "@/lib/utils";

type InterviewerStatus = "listening" | "thinking" | "speaking" | "evaluating" | "generating";

const completionSteps = [
  "Analyzing interview...",
  "Reviewing code...",
  "Reconstructing reasoning...",
  "Calculating hire score...",
  "Generating recruiter report...",
];

const fallbackQuestions = [
  "Walk me through your approach.",
  "Can you explain your time complexity?",
  "What edge cases are you protecting against?",
  "Could this be optimized further?",
  "Why did you choose this data structure?",
  "What happens if the input is empty?",
];

const metricLabels = [
  "Problem Solving",
  "Communication",
  "Confidence",
  "Code Quality",
  "Optimization",
  "Complexity",
  "Testing",
  "Debugging",
  "Hire Probability",
] as const;

type MetricLabel = (typeof metricLabels)[number];
type MetricScores = Record<MetricLabel, number>;

const initialMetrics: MetricScores = {
  "Problem Solving": 61,
  Communication: 58,
  Confidence: 55,
  "Code Quality": 60,
  Optimization: 48,
  Complexity: 52,
  Testing: 35,
  Debugging: 48,
  "Hire Probability": 56,
};

function clampScore(value: number) {
  return Math.max(18, Math.min(96, Math.round(value)));
}

function getProblemMeta(interview: InterviewDetail | null) {
  const difficulty = interview?.difficulty || "medium";
  const company = interview?.company?.name || "Amazon";
  const base = {
    easy: {
      expectedTime: "25 min",
      topics: ["HashMap", "Arrays", "Search"],
      hints: ["Track values you have already seen.", "Return indices, not values."],
    },
    medium: {
      expectedTime: "45 min",
      topics: ["HashMap", "Linked List", "Design"],
      hints: ["Keep reads and writes O(1).", "Update recency every time a key is touched."],
    },
    hard: {
      expectedTime: "60 min",
      topics: ["System Design", "Heap", "Feed Ranking"],
      hints: ["Separate posting from feed retrieval.", "Think about ordering and fan-out."],
    },
  }[difficulty as "easy" | "medium" | "hard"] ?? {
    expectedTime: "45 min",
    topics: ["Reasoning", "Data Structures", "Tradeoffs"],
    hints: ["State your invariant.", "Talk through complexity as you iterate."],
  };

  return {
    difficulty,
    expectedTime: base.expectedTime,
    topics: base.topics,
    companies: [company, "Meta", "Google"].filter((v, i, arr) => arr.indexOf(v) === i),
    hints: base.hints,
  };
}

function inferObservation(
  code: string,
  previousCode: string,
  elapsed: number,
  analysis: string | null,
  compileErrors: Array<{ line?: number; message: string }>
): Omit<ThoughtObservation, "id" | "timestamp"> {
  const normalized = code.toLowerCase();
  const lines = code.split("\n").filter((line) => line.trim().length > 0);
  const previousLines = previousCode.split("\n").filter((line) => line.trim().length > 0);
  const addedLines = lines.length - previousLines.length;

  if (compileErrors.length > 0) {
    return {
      text: `Candidate introduced a syntax issue around line ${compileErrors[0]?.line ?? "unknown"} and is now in a debugging loop.`,
      confidence: 91,
      tone: "debugging",
    };
  }

  if (analysis && analysis.length > 20) {
    return {
      text: analysis.replace(/^Analysis:\s*/i, "").slice(0, 150),
      confidence: 88,
      tone: normalized.includes("error") ? "debugging" : "quality",
    };
  }

  if (elapsed < 20 && code.trim().length < Math.max(previousCode.trim().length + 12, 80)) {
    return {
      text: "Candidate is reading the problem carefully before committing to an implementation.",
      confidence: 76,
      tone: "reading",
    };
  }

  if (normalized.includes("dict") || normalized.includes("{}") || normalized.includes("map")) {
    return {
      text: "Hash-based lookup strategy detected, suggesting the candidate is optimizing repeated access.",
      confidence: 89,
      tone: "complexity",
    };
  }

  if (normalized.includes("test") || normalized.includes("assert") || normalized.includes("edge")) {
    return {
      text: "Candidate is validating behavior with explicit checks rather than relying only on the happy path.",
      confidence: 86,
      tone: "quality",
    };
  }

  if (normalized.includes("class") || normalized.includes("def ") || addedLines >= 3) {
    return {
      text: "Good decomposition is emerging as the solution is broken into named methods and responsibilities.",
      confidence: 82,
      tone: "coding",
    };
  }

  if (normalized.includes("for ") && !normalized.includes("dict") && !normalized.includes("{}")) {
    return {
      text: "Initial iterative approach detected; optimization opportunities may still be available.",
      confidence: 78,
      tone: "planning",
    };
  }

  return {
    text: "Candidate appears to be planning the next step before changing the implementation.",
    confidence: 72,
    tone: "planning",
  };
}

function inferMetrics(
  code: string,
  elapsed: number,
  compileErrors: Array<{ line?: number; message: string }>,
  responses: number
): MetricScores {
  const normalized = code.toLowerCase();
  const lineCount = code.split("\n").filter((line) => line.trim()).length;
  const hasHash = normalized.includes("dict") || normalized.includes("{}") || normalized.includes("map");
  const hasTests = normalized.includes("assert") || normalized.includes("test") || normalized.includes("edge");
  const hasStructure = normalized.includes("class") || (normalized.match(/def /g)?.length ?? 0) > 1;
  const errorPenalty = compileErrors.length > 0 ? 12 : 0;
  const activity = Math.min(22, Math.floor(lineCount / 2) + Math.floor(elapsed / 25));

  return {
    "Problem Solving": clampScore(58 + activity + (hasHash ? 10 : 0) + (hasStructure ? 5 : 0) - errorPenalty),
    Communication: clampScore(55 + responses * 8 + Math.min(12, Math.floor(elapsed / 40))),
    Confidence: clampScore(52 + activity + (compileErrors.length === 0 ? 7 : -6)),
    "Code Quality": clampScore(56 + Math.min(20, lineCount) + (hasStructure ? 9 : 0) - errorPenalty),
    Optimization: clampScore(45 + (hasHash ? 32 : 6) + (hasStructure ? 5 : 0)),
    Complexity: clampScore(50 + (hasHash ? 24 : 4) + (normalized.includes("while") ? 5 : 0)),
    Testing: clampScore(32 + (hasTests ? 38 : 0) + Math.min(14, responses * 4)),
    Debugging: clampScore(49 + (compileErrors.length === 0 && lineCount > 4 ? 18 : 0) + Math.min(12, activity)),
    "Hire Probability": clampScore(52 + activity + (hasHash ? 8 : 0) + (hasTests ? 5 : 0) + responses * 3 - errorPenalty),
  };
}

function pickQuestion(code: string, index: number) {
  const normalized = code.toLowerCase();
  if (normalized.includes("dict") || normalized.includes("{}") || normalized.includes("map")) {
    return "Can you explain the time and space complexity of this hash-based approach?";
  }
  if (normalized.includes("class") && normalized.includes("capacity")) {
    return "What happens if the cache capacity is zero?";
  }
  if (normalized.includes("assert") || normalized.includes("test")) {
    return "Which edge case would you test next, and why?";
  }
  return fallbackQuestions[index % fallbackQuestions.length];
}

function LiveMetrics({ scores }: { scores: MetricScores }) {
  const icons: Record<MetricLabel, React.ElementType> = {
    "Problem Solving": Target,
    Communication: MessageCircle,
    Confidence: Sparkles,
    "Code Quality": CheckCircle2,
    Optimization: TrendingUp,
    Complexity: Gauge,
    Testing: FlaskConical,
    Debugging: AlertTriangle,
    "Hire Probability": Brain,
  };

  return (
    <div className="grid gap-2 sm:grid-cols-2">
      {metricLabels.map((label, index) => {
        const Icon = icons[label];
        const value = scores[label];
        return (
          <motion.div
            key={label}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.03 }}
            whileHover={{ y: -2 }}
            className="rounded-xl border border-white/10 bg-white/[0.045] p-3"
          >
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <Icon className="h-3.5 w-3.5 text-indigo-300" />
                {label}
              </span>
              <motion.span
                key={value}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                className="font-mono text-sm font-semibold tabular-nums text-foreground"
              >
                {value}%
              </motion.span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
              <motion.div
                animate={{ width: `${value}%` }}
                transition={{ duration: 0.9, ease: "easeOut" }}
                className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-purple-400 to-emerald-400"
              />
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}

function AnimateCompletion({ step }: { step: number | null }) {
  if (step === null) return null;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-background/90 backdrop-blur-xl"
    >
      <motion.div
        initial={{ opacity: 0, y: 20, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        className="w-full max-w-lg rounded-3xl border border-white/10 bg-gradient-to-br from-indigo-950/50 via-background to-purple-950/30 p-8 text-center shadow-2xl shadow-indigo-950/30"
      >
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
          className="mx-auto mb-6 flex h-16 w-16 items-center justify-center rounded-full border border-indigo-500/30 bg-indigo-500/10"
        >
          <Brain className="h-8 w-8 text-indigo-300" />
        </motion.div>
        <p className="mb-2 text-sm uppercase tracking-[0.3em] text-indigo-300">Intervue AI</p>
        <h2 className="text-2xl font-bold">Reconstructing Candidate Reasoning</h2>
        <div className="mt-6 space-y-3 text-left">
          {completionSteps.map((label, index) => (
            <motion.div
              key={label}
              initial={{ opacity: 0.35, x: -8 }}
              animate={{
                opacity: index <= step ? 1 : 0.35,
                x: index <= step ? 0 : -8,
              }}
              className="flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.04] p-3"
            >
              <div
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-full",
                  index < step
                    ? "bg-emerald-500/20 text-emerald-300"
                    : index === step
                      ? "bg-indigo-500/20 text-indigo-300"
                      : "bg-white/10 text-muted-foreground"
                )}
              >
                {index < step ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : index === step ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-current" />
                )}
              </div>
              <span className="text-sm">{label}</span>
            </motion.div>
          ))}
        </div>
        <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-white/10">
          <motion.div
            animate={{ width: `${((step + 1) / completionSteps.length) * 100}%` }}
            transition={{ duration: 0.5, ease: "easeOut" }}
            className="h-full rounded-full bg-gradient-to-r from-indigo-400 via-purple-400 to-emerald-400"
          />
        </div>
      </motion.div>
    </motion.div>
  );
}

function InterviewContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const existingId = searchParams.get("id");

  const [step, setStep] = useState<"setup" | "active">(existingId ? "active" : "setup");
  const [companies, setCompanies] = useState<Company[]>([]);
  const [selectedCompany, setSelectedCompany] = useState<Company | null>(null);
  const [candidateName, setCandidateName] = useState("");
  const [role, setRole] = useState("Software Engineer");
  const [difficulty, setDifficulty] = useState("medium");
  const [interview, setInterview] = useState<InterviewDetail | null>(null);
  const [code, setCode] = useState("");
  const [timeline, setTimeline] = useState<TimelineEvent[]>([]);
  const [currentQuestion, setCurrentQuestion] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [compileErrors, setCompileErrors] = useState<Array<{ line?: number; message: string }>>([]);
  const [elapsed, setElapsed] = useState(0);
  const [loading, setLoading] = useState(false);
  const [responseText, setResponseText] = useState("");
  const [thoughts, setThoughts] = useState<ThoughtObservation[]>([]);
  const [metrics, setMetrics] = useState<MetricScores>(initialMetrics);
  const [interviewerStatus, setInterviewerStatus] = useState<InterviewerStatus>("listening");
  const [completionStep, setCompletionStep] = useState<number | null>(null);
  const [executionResult, setExecutionResult] = useState<CodeExecutionResult | null>(null);
  const [executionRunning, setExecutionRunning] = useState(false);
  const [terminalCollapsed, setTerminalCollapsed] = useState(false);
  const responseCountRef = useRef(0);
  const previousCodeRef = useRef("");
  const questionIndexRef = useRef(0);
  const problemMeta = useMemo(() => getProblemMeta(interview), [interview]);

  const addThought = useCallback(
    (observation: Omit<ThoughtObservation, "id" | "timestamp">, at = elapsed) => {
      setThoughts((current) => {
        const last = current[current.length - 1];
        if (last && last.text === observation.text) return current;
        return [
          ...current,
          {
            ...observation,
            id: `${Date.now()}-${current.length}`,
            timestamp: at,
          },
        ].slice(-18);
      });
    },
    [elapsed]
  );

  const handleWSMessage = useCallback((msg: WSMessage) => {
    if (msg.type === "code_analysis") {
      const a = msg.analysis as { analysis?: string } | undefined;
      setAnalysis(a?.analysis || null);
      const errs = msg.compile_errors as { has_errors?: boolean; errors?: Array<{ line?: number; message: string }> } | undefined;
      setCompileErrors(errs?.errors || []);
      if (typeof msg.elapsed_seconds === "number") setElapsed(msg.elapsed_seconds);
      setInterviewerStatus(errs?.errors?.length ? "evaluating" : "thinking");
      addThought(
        inferObservation(
          code,
          previousCodeRef.current,
          typeof msg.elapsed_seconds === "number" ? msg.elapsed_seconds : elapsed,
          a?.analysis || null,
          errs?.errors || []
        ),
        typeof msg.elapsed_seconds === "number" ? msg.elapsed_seconds : elapsed
      );
    }
    if (msg.type === "ai_question") {
      setCurrentQuestion(msg.question as string);
      setInterviewerStatus("speaking");
    }
    if (msg.type === "run_result") {
      const errs = msg.compile_errors as { errors?: Array<{ line?: number; message: string }> } | undefined;
      setCompileErrors(errs?.errors || []);
      addThought(
        errs?.errors?.length
          ? {
              text: "Candidate ran the code and immediately surfaced a compile issue to resolve.",
              confidence: 92,
              tone: "debugging",
            }
          : {
              text: "Candidate verified the current solution path without syntax errors.",
              confidence: 90,
              tone: "quality",
            }
      );
    }
  }, [addThought, code, elapsed]);

  const { connected, send } = useInterviewWebSocket({
    interviewId: interview?.id ?? null,
    onMessage: handleWSMessage,
    enabled: step === "active",
  });

  useEffect(() => {
    api.companies.list().then(setCompanies).catch(console.error);
  }, []);

  useEffect(() => {
    if (!existingId) return;
    setLoading(true);
    Promise.all([
      api.interviews.get(existingId),
      api.timeline.get(existingId),
    ])
      .then(([iv, tl]) => {
        setInterview(iv);
        setCode(iv.starter_code || "");
        previousCodeRef.current = iv.starter_code || "";
        setTimeline(tl);
        setStep("active");
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [existingId]);

  useEffect(() => {
    if (step !== "active") return;
    const interval = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(interval);
  }, [step]);

  useEffect(() => {
    if (step !== "active") return;
    setMetrics(inferMetrics(code, elapsed, compileErrors, responseCountRef.current));
  }, [code, compileErrors, elapsed, step]);

  useEffect(() => {
    if (step !== "active") return;
    if (thoughts.length === 0) {
      addThought({
        text: "Candidate is reading the prompt and orienting around the problem constraints.",
        confidence: 74,
        tone: "reading",
      }, 0);
    }
  }, [addThought, step, thoughts.length]);

  useEffect(() => {
    if (step !== "active" || !interview) return;
    const interval = setInterval(() => {
      if (code.trim().length < 20) return;
      setInterviewerStatus("generating");
      questionIndexRef.current += 1;
      send({
        type: "ai_question",
        context: `Current code:\n${code}\nAnalysis: ${analysis || "none"}\nSuggested focus: ${pickQuestion(code, questionIndexRef.current)}`,
      });
      addThought({
        text: "AI interviewer is probing the candidate's reasoning with a contextual follow-up.",
        confidence: 84,
        tone: "quality",
      });
      setTimeout(() => setInterviewerStatus("listening"), 5200);
    }, 18000);
    return () => clearInterval(interval);
  }, [addThought, analysis, code, interview, send, step]);

  useEffect(() => {
    if (!interview?.id) return;
    const interval = setInterval(() => {
      api.timeline.get(interview.id).then(setTimeline).catch(() => {});
    }, 5000);
    return () => clearInterval(interval);
  }, [interview?.id]);

  const handleStart = async () => {
    if (!selectedCompany || !candidateName) return;
    setLoading(true);
    try {
      const iv = await api.interviews.create({
        company_id: selectedCompany.id,
        candidate_name: candidateName,
        role,
        difficulty,
      });
      const started = await api.interviews.start(iv.id);
      const detail = await api.interviews.get(started.id);
      setInterview(detail);
      setCode(detail.starter_code || "");
      previousCodeRef.current = detail.starter_code || "";
      setStep("active");
      router.replace(`/interview?id=${detail.id}`);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  };

  const handleCodeChange = (newCode: string) => {
    const previous = previousCodeRef.current || code;
    setCode(newCode);
    const inferred = inferObservation(newCode, previous, elapsed, null, compileErrors);
    addThought(inferred);
    setInterviewerStatus(compileErrors.length ? "evaluating" : "thinking");
    setTimeout(() => setInterviewerStatus("listening"), 1600);
    previousCodeRef.current = newCode;
    send({
      type: "code_edit",
      code: newCode,
      language: interview?.language || "python",
    });
  };

  const handleRun = async () => {
    addThought({
      text: "Candidate is validating the implementation by executing the current solution.",
      confidence: 87,
      tone: "quality",
    });
    setInterviewerStatus("evaluating");
    setExecutionRunning(true);
    setTerminalCollapsed(false);
    setExecutionResult(null);
    let result: CodeExecutionResult | null = null;
    try {
      result = await api.ai.execute({
        code,
        language: interview?.language || "python",
        test_cases: interview?.test_cases || undefined,
      });
      setExecutionResult(result);
      addThought(
        result.exit_code === 0
          ? {
              text: "Execution completed successfully; candidate now has runtime feedback to validate the approach.",
              confidence: 90,
              tone: "quality",
            }
          : {
              text: result.stderr.includes("SyntaxError")
                ? "Runtime feedback surfaced a syntax issue, creating a clear debugging opportunity."
                : "Runtime error detected; candidate needs to reason from execution output, not just code shape.",
              confidence: 92,
              tone: "debugging",
            }
      );
      setCompileErrors(
        result.exit_code === 0
          ? []
          : [{ message: result.stderr || "Execution failed", line: undefined }]
      );
    } catch (error) {
      const fallback: CodeExecutionResult = {
        stdout: "Execution backend unavailable. Demo-safe mock execution completed.",
        stderr: "",
        exit_code: 0,
        execution_time_ms: 420,
        memory_mb: 18,
        provider: "browser-fallback",
        command: `${interview?.language || "python"} solution`,
        status: "completed",
        provider_error: error instanceof Error ? error.message : "Unknown execution error",
      };
      result = fallback;
      setExecutionResult(fallback);
      addThought({
        text: "Execution provider was unavailable, so Intervue AI used demo-safe local execution fallback.",
        confidence: 80,
        tone: "quality",
      });
    } finally {
      setExecutionRunning(false);
    }
    send({
      type: "run_code",
      code,
      language: interview?.language || "python",
      output: result ? `${result.stdout}\n${result.stderr}`.trim() : "",
    });
  };

  const handleAskQuestion = () => {
    setInterviewerStatus("generating");
    send({
      type: "ai_question",
      context: `Current code:\n${code}\nAnalysis: ${analysis || "none"}`,
    });
  };

  const handleSendResponse = () => {
    if (!responseText.trim()) return;
    responseCountRef.current += 1;
    addThought({
      text: responseText.length > 90
        ? "Candidate is giving a detailed verbal explanation of the tradeoffs behind the implementation."
        : "Candidate responded briefly; interviewer may need to probe for deeper reasoning.",
      confidence: responseText.length > 90 ? 86 : 71,
      tone: responseText.length > 90 ? "quality" : "planning",
    });
    send({ type: "candidate_response", text: responseText });
    setResponseText("");
  };

  const handleEnd = async () => {
    if (!interview) return;
    setLoading(true);
    setCompletionStep(0);
    try {
      for (let i = 0; i < completionSteps.length; i += 1) {
        setCompletionStep(i);
        await new Promise((resolve) => setTimeout(resolve, i === 0 ? 650 : 900));
      }
      await api.interviews.complete(interview.id);
      router.push(`/reports?id=${interview.id}`);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
      setCompletionStep(null);
    }
  };

  if (loading && !interview) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  if (step === "setup") {
    return (
      <div className="mx-auto max-w-4xl px-4 py-8">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="mb-2 text-3xl font-bold">Start Interview</h1>
          <p className="mb-8 text-muted-foreground">
            Select a company and configure the interview session.
          </p>

          <div className="mb-8">
            <Label className="mb-3 block">Select Company</Label>
            <CompanyPicker
              companies={companies}
              selectedId={selectedCompany?.id ?? null}
              onSelect={setSelectedCompany}
            />
          </div>

          <div className="mb-8 grid gap-4 sm:grid-cols-2">
            <div>
              <Label htmlFor="name">Candidate Name</Label>
              <Input
                id="name"
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
                placeholder="Jane Doe"
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="role">Role</Label>
              <Input
                id="role"
                value={role}
                onChange={(e) => setRole(e.target.value)}
                className="mt-1.5"
              />
            </div>
            <div>
              <Label htmlFor="difficulty">Difficulty</Label>
              <select
                id="difficulty"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="mt-1.5 flex h-9 w-full rounded-md border border-input bg-transparent px-3 text-sm"
              >
                <option value="easy">Easy</option>
                <option value="medium">Medium</option>
                <option value="hard">Hard</option>
              </select>
            </div>
          </div>

          <Button
            size="lg"
            onClick={handleStart}
            disabled={!selectedCompany || !candidateName || loading}
            className="gap-2"
          >
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            Begin Interview
          </Button>
        </motion.div>
      </div>
    );
  }

  return (
    <div className="flex min-h-[calc(100vh-3.5rem)] flex-col">
      <AnimateCompletion step={completionStep} />
      <div className="shrink-0 flex items-center justify-between border-b border-white/10 bg-background/85 px-4 py-3 backdrop-blur">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate font-semibold">
              {interview?.company?.name || "Amazon"} {interview?.role || "Software Engineer"} Interview
            </h1>
            <span className="rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2 py-0.5 text-xs text-indigo-300">
              Round 1
            </span>
            <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-xs text-muted-foreground">
              Coding Assessment
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
            <span>{interview?.candidate_name}</span>
            <span className="flex items-center gap-1">
              <Layers3 className="h-3 w-3" />
              {interview?.problem_title}
            </span>
            <span className="flex items-center gap-1 capitalize">
              <Gauge className="h-3 w-3" />
              {problemMeta.difficulty}
            </span>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-3 py-1 font-mono text-sm tabular-nums">
            <Clock3 className="h-3.5 w-3.5 text-indigo-300" />
            {formatDuration(elapsed)}
          </span>
          <span
            className={`h-2.5 w-2.5 rounded-full shadow ${connected ? "bg-emerald-400 shadow-emerald-400/50" : "bg-red-400 shadow-red-400/50"}`}
          />
          <Button
            variant="destructive"
            size="sm"
            onClick={handleEnd}
            disabled={loading}
            className="transition-transform hover:scale-[1.02] active:scale-[0.98]"
          >
            <Square className="mr-1 h-3 w-3" /> End Interview
          </Button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-0 lg:grid-cols-12">
        <div className="flex min-h-0 flex-col overflow-hidden lg:col-span-3 border-r border-white/10">
          <div className="overflow-y-auto p-4 space-y-4">
            <VoiceInterviewer question={currentQuestion} status={interviewerStatus} />
            <motion.div whileHover={{ y: -2 }}>
            <Card className="border-white/10 bg-white/5 shadow-lg shadow-black/10">
              <CardHeader className="pb-2">
                <CardTitle className="flex items-center justify-between text-sm">
                  <span>Problem</span>
                  <span className="rounded-full border border-white/10 bg-white/5 px-2 py-0.5 text-[10px] uppercase tracking-wide text-muted-foreground">
                    {problemMeta.expectedTime}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="whitespace-pre-wrap text-xs text-muted-foreground leading-relaxed">
                  {interview?.problem_description}
                </p>
                <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-2 text-xs text-emerald-200">
                  Interview tailored using live company research when available, with local company intelligence as a demo-safe fallback.
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2">
                    <p className="mb-1 text-muted-foreground">Difficulty</p>
                    <p className="font-medium capitalize text-foreground">{problemMeta.difficulty}</p>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-white/[0.04] p-2">
                    <p className="mb-1 text-muted-foreground">Expected Time</p>
                    <p className="font-medium text-foreground">{problemMeta.expectedTime}</p>
                  </div>
                </div>
                <div>
                  <p className="mb-2 flex items-center gap-1 text-xs font-medium text-muted-foreground">
                    <Target className="h-3 w-3" /> Topics
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {problemMeta.topics.map((topic) => (
                      <span key={topic} className="rounded-full bg-indigo-500/10 px-2 py-0.5 text-xs text-indigo-200">
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="mb-2 flex items-center gap-1 text-xs font-medium text-muted-foreground">
                    <Building2 className="h-3 w-3" /> Companies
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {problemMeta.companies.map((company) => (
                      <span key={company} className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-muted-foreground">
                        {company}
                      </span>
                    ))}
                  </div>
                </div>
                <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 p-2">
                  <p className="mb-1 text-xs font-medium text-amber-200">Hints</p>
                  <ul className="space-y-1 text-xs text-amber-100/80">
                    {problemMeta.hints.map((hint) => (
                      <li key={hint}>• {hint}</li>
                    ))}
                  </ul>
                </div>
              </CardContent>
            </Card>
            </motion.div>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={handleAskQuestion} className="flex-1 transition-transform hover:scale-[1.02]">
                Ask AI Question
              </Button>
            </div>
            <div className="flex gap-2">
              <Input
                value={responseText}
                onChange={(e) => setResponseText(e.target.value)}
                placeholder="Your response..."
                onKeyDown={(e) => e.key === "Enter" && handleSendResponse()}
              />
              <Button size="icon" onClick={handleSendResponse}>
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>

        <div className="flex h-full min-h-0 flex-col overflow-hidden lg:col-span-6">
          <div className="shrink-0 flex items-center justify-between border-b border-white/10 px-4 py-2">
            <span className="text-sm text-muted-foreground">
              {interview?.language || "python"}
            </span>
            <Button size="sm" onClick={handleRun} className="gap-1 transition-transform hover:scale-[1.02] active:scale-[0.98]">
              <Play className="h-3 w-3" /> Run
            </Button>
          </div>
          <div className="min-h-0 flex-1 overflow-hidden">
            <CodeEditor
              value={code}
              onChange={handleCodeChange}
              language={interview?.language || "python"}
              height="100%"
            />
          </div>
          <div
              className={cn(
               "h-[300px] shrink-0 border-t border-white/10",
               terminalCollapsed && "h-[44px]"
               )}
             >
            <ExecutionTerminal
              result={executionResult}
              running={executionRunning}
              collapsed={terminalCollapsed}
              onToggle={() => setTerminalCollapsed((value) => !value)}
              testCases={interview?.test_cases || null}
            />
          </div>
        </div>

        <div className="min-h-0 overflow-hidden lg:col-span-3 border-l border-white/10">
          <Tabs defaultValue="timeline" className="flex h-full flex-col">
            <TabsList className="mx-4 mt-2">
              <TabsTrigger value="timeline">Thought Stream</TabsTrigger>
              <TabsTrigger value="analysis">Live Metrics</TabsTrigger>
            </TabsList>
            <TabsContent value="timeline" className="flex-1 overflow-y-auto px-2">
              <AIThoughtStream observations={thoughts} elapsed={elapsed} />
            </TabsContent>
            <TabsContent value="analysis" className="flex-1 overflow-y-auto p-4 space-y-4">
              <LiveMetrics scores={metrics} />
              <Card className="border-white/10 bg-white/5">
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-2 text-sm">
                    <Brain className="h-4 w-4 text-indigo-300" /> Latest AI Read
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <p className="text-sm leading-relaxed text-muted-foreground">
                    {analysis || thoughts.at(-1)?.text || "Code analysis will appear here as the candidate edits."}
                  </p>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </div>
  );
}

export default function InterviewPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
        </div>
      }
    >
      <InterviewContent />
    </Suspense>
  );
}
