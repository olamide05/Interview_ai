"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronUp, Loader2, Terminal, CheckCircle2, XCircle, Beaker } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CodeExecutionResult } from "@/lib/api";

interface ExecutionTerminalProps {
  result: CodeExecutionResult | null;
  running: boolean;
  collapsed: boolean;
  onToggle: () => void;
  testCases?: Array<{ input: string; expected: string }> | null;
}

export function ExecutionTerminal({
  result,
  running,
  collapsed,
  onToggle,
  testCases,
}: ExecutionTerminalProps) {
  const [activeTab, setActiveTab] = useState<"console" | "tests">("console");

  const hasTestResults = !!result?.test_results?.length;
  const passedTests = result?.test_results?.filter(t => t.passed).length || 0;
  const totalTests = result?.test_results?.length || testCases?.length || 0;

  return (
    <div className="flex h-full flex-col border-t border-white/10 bg-[#0f111a] font-mono text-sm shadow-2xl shadow-black/40">
      <div className="flex shrink-0 items-center justify-between border-b border-white/5 px-2 bg-[#1a1d27]">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveTab("console")}
            className={cn(
              "flex items-center gap-2 px-3 py-2 text-xs font-medium transition-colors border-b-2",
              activeTab === "console"
                ? "border-indigo-400 text-indigo-300 bg-white/[0.02]"
                : "border-transparent text-zinc-400 hover:text-zinc-200"
            )}
          >
            <Terminal className="h-3.5 w-3.5" />
            Console
          </button>
          {totalTests > 0 && (
            <button
              onClick={() => setActiveTab("tests")}
              className={cn(
                "flex items-center gap-2 px-3 py-2 text-xs font-medium transition-colors border-b-2",
                activeTab === "tests"
                  ? "border-indigo-400 text-indigo-300 bg-white/[0.02]"
                  : "border-transparent text-zinc-400 hover:text-zinc-200"
              )}
            >
              <Beaker className="h-3.5 w-3.5" />
              Test Cases
              {hasTestResults && (
                <span className={cn(
                  "ml-1 rounded-full px-1.5 py-0.5 text-[10px]",
                  passedTests === totalTests ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"
                )}>
                  {passedTests}/{totalTests}
                </span>
              )}
            </button>
          )}
        </div>
        <div className="flex items-center gap-3 pr-2">
          {running && (
            <span className="flex items-center gap-1 text-[11px] text-indigo-300">
              <Loader2 className="h-3 w-3 animate-spin" /> Executing
            </span>
          )}
          <Button variant="ghost" size="icon" className="h-6 w-6 text-zinc-400 hover:text-zinc-100 hover:bg-white/10" onClick={onToggle}>
            {collapsed ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="flex-1 overflow-y-auto"
          >
            {activeTab === "console" ? (
              <div className="p-4 text-xs leading-relaxed text-zinc-300">
                <p className="text-zinc-500 mb-2">$ {result?.command || "python solution.py"}</p>
                {running ? (
                  <div className="space-y-1">
                    <p className="text-indigo-400">Executing code...</p>
                    <p>
                      <span className="inline-block h-3 w-1.5 animate-pulse bg-indigo-400 align-middle" />
                    </p>
                  </div>
                ) : result ? (
                  <div className="space-y-4">
                    {result.provider_error && (
                      <div className="rounded border border-red-500/30 bg-red-500/10 p-3 text-red-200">
                        {result.provider_error}
                      </div>
                    )}
                    {result.stdout && (
                      <pre className="whitespace-pre-wrap text-emerald-300 font-mono text-[13px] leading-relaxed">
                        {result.stdout}
                      </pre>
                    )}
                    {result.stderr && (
                      <pre className="whitespace-pre-wrap text-red-300 font-mono text-[13px] leading-relaxed mt-2">
                        {result.stderr}
                      </pre>
                    )}
                    {(!result.stdout && !result.stderr && !result.provider_error) && (
                      <p className="text-zinc-500 italic">No output.</p>
                    )}
                    <div className="mt-4 flex gap-4 text-[11px] text-zinc-500 border-t border-white/5 pt-2">
                      <span className="flex gap-1.5 items-center">
                        <span className="text-zinc-400">Exit code:</span>
                        <span className={result.exit_code === 0 ? "text-emerald-400" : "text-red-400"}>
                          {result.exit_code}
                        </span>
                      </span>
                      <span className="flex gap-1.5 items-center">
                        <span className="text-zinc-400">Time:</span>
                        <span className="text-zinc-300">{result.execution_time_ms}ms</span>
                      </span>
                      <span className="flex gap-1.5 items-center">
                        <span className="text-zinc-400">Memory:</span>
                        <span className="text-zinc-300">{result.memory_mb}MB</span>
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="text-zinc-500">
                    <p>Terminal ready. Waiting for execution...</p>
                    <p>
                      <span className="mt-1 inline-block h-3 w-1.5 animate-pulse bg-zinc-600 align-middle" />
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="p-4 text-xs space-y-4">
                {running ? (
                  <div className="flex h-20 items-center justify-center text-zinc-500">
                    <Loader2 className="h-5 w-5 animate-spin mr-2" /> Running test cases...
                  </div>
                ) : hasTestResults ? (
                  <div className="space-y-4">
                    {result!.test_results!.map((tr, idx) => (
                      <div key={idx} className={cn(
                        "rounded-md border p-3 bg-[#13151f]",
                        tr.passed ? "border-emerald-500/20" : "border-red-500/30"
                      )}>
                        <div className="flex items-center gap-2 mb-2 font-semibold">
                          {tr.passed ? (
                            <span className="flex items-center text-emerald-400"><CheckCircle2 className="h-4 w-4 mr-1.5" /> Test Case {idx + 1} Passed</span>
                          ) : (
                            <span className="flex items-center text-red-400"><XCircle className="h-4 w-4 mr-1.5" /> Test Case {idx + 1} Failed</span>
                          )}
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-3">
                          <div>
                            <span className="text-zinc-500 text-[10px] uppercase tracking-wider">Input</span>
                            <pre className="mt-1 whitespace-pre-wrap rounded bg-black/40 p-2 text-zinc-300 text-[11px]">{tr.input}</pre>
                          </div>
                          <div>
                            <span className="text-zinc-500 text-[10px] uppercase tracking-wider">Expected Output</span>
                            <pre className="mt-1 whitespace-pre-wrap rounded bg-black/40 p-2 text-zinc-300 text-[11px]">{tr.expected}</pre>
                          </div>
                          <div className="md:col-span-2">
                            <span className="text-zinc-500 text-[10px] uppercase tracking-wider">Actual Output</span>
                            <pre className={cn(
                              "mt-1 whitespace-pre-wrap rounded bg-black/40 p-2 text-[11px]",
                              tr.passed ? "text-emerald-300" : "text-red-300"
                            )}>
                              {tr.actual || "(empty)"}
                            </pre>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : testCases && testCases.length > 0 ? (
                  <div className="space-y-4">
                    {testCases.map((tc, idx) => (
                      <div key={idx} className="rounded-md border border-white/10 bg-[#13151f] p-3">
                        <div className="text-zinc-400 font-medium mb-2">Test Case {idx + 1}</div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <span className="text-zinc-500 text-[10px] uppercase tracking-wider">Input</span>
                            <pre className="mt-1 whitespace-pre-wrap rounded bg-black/40 p-2 text-zinc-300 text-[11px]">{tc.input}</pre>
                          </div>
                          <div>
                            <span className="text-zinc-500 text-[10px] uppercase tracking-wider">Expected Output</span>
                            <pre className="mt-1 whitespace-pre-wrap rounded bg-black/40 p-2 text-zinc-300 text-[11px]">{tc.expected}</pre>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-zinc-500 text-center py-4">No test cases available for this problem.</div>
                )}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
