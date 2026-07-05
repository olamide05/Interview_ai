"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronUp, Loader2, Terminal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { CodeExecutionResult } from "@/lib/api";

interface ExecutionTerminalProps {
  result: CodeExecutionResult | null;
  running: boolean;
  collapsed: boolean;
  onToggle: () => void;
}

export function ExecutionTerminal({
  result,
  running,
  collapsed,
  onToggle,
}: ExecutionTerminalProps) {
  return (
    <div className="shrink-0 border-t border-white/10 bg-zinc-950/95 shadow-2xl shadow-black/40">
      <div className="flex items-center justify-between border-b border-white/10 px-3 py-2">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-2 text-xs font-medium text-zinc-200">
            <Terminal className="h-3.5 w-3.5 text-indigo-300" />
            Terminal
          </span>
          <span className="rounded-md bg-white/10 px-2 py-0.5 text-[11px] text-muted-foreground">
            Output
          </span>
          {running && (
            <span className="flex items-center gap-1 text-[11px] text-indigo-300">
              <Loader2 className="h-3 w-3 animate-spin" /> Running
            </span>
          )}
        </div>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onToggle}>
          {collapsed ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </Button>
      </div>

      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          style={{ height: "calc(100% - 41px)" }}
          className="overflow-y-auto"
        >
            <div className="h-full overflow-y-auto p-4 font-mono text-xs leading-relaxed text-zinc-200">
              <p className="text-zinc-500">$ {result?.command || "python solution.py"}</p>
              {running ? (
                <div className="mt-3 space-y-2">
                  <p className="text-indigo-300">Compiling...</p>
                  <p className="text-indigo-300">Running...</p>
                  <p>
                    <span className="inline-block h-3 w-1.5 animate-pulse bg-indigo-300 align-middle" />
                  </p>
                </div>
              ) : result ? (
                <div className="mt-3 space-y-3">
                  {result.provider_error && (
                    <p className="rounded-md border border-amber-500/30 bg-amber-500/10 p-2 text-amber-200">
                      {result.provider_error}
                    </p>
                  )}
                  {result.stdout && (
                    <div>
                      <p className="mb-1 text-zinc-500">stdout</p>
                      <pre className="whitespace-pre-wrap rounded-md bg-black/40 p-2 text-emerald-200">
                        {result.stdout}
                      </pre>
                    </div>
                  )}
                  {result.stderr && (
                    <div>
                      <p className="mb-1 text-zinc-500">stderr</p>
                      <pre className="whitespace-pre-wrap rounded-md bg-red-950/40 p-2 text-red-200">
                        {result.stderr}
                      </pre>
                    </div>
                  )}
                  <div className="grid grid-cols-3 gap-2 text-[11px] text-zinc-400">
                    <Metric label="Execution Time" value={`${result.execution_time_ms} ms`} />
                    <Metric label="Memory" value={`${result.memory_mb} MB`} />
                    <Metric
                      label="Exit Code"
                      value={`${result.exit_code}`}
                      className={result.exit_code === 0 ? "text-emerald-300" : "text-red-300"}
                    />
                  </div>
                </div>
              ) : (
                <div className="mt-3 space-y-2 text-zinc-400">
                  <p>Execution terminal ready.</p>
                  <p>Run the solution to see stdout, stderr, timing, memory, and exit code.</p>
                  <p>
                    <span className="inline-block h-3 w-1.5 animate-pulse bg-zinc-400 align-middle" />
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function Metric({
  label,
  value,
  className,
}: {
  label: string;
  value: string;
  className?: string;
}) {
  return (
    <div className="rounded-md border border-white/10 bg-white/[0.04] p-2">
      <p className="text-zinc-500">{label}</p>
      <p className={cn("mt-1 text-zinc-100", className)}>{value}</p>
    </div>
  );
}
