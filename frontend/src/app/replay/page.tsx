"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { Play, Pause, SkipBack, SkipForward, Loader2, Brain, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CodeEditor } from "@/components/interview/code-editor";
import { TimelineView } from "@/components/interview/timeline-view";
import { api, type InterviewDetail, type ReplayData } from "@/lib/api";
import { formatDuration } from "@/lib/utils";

function ReplayContent() {
  const searchParams = useSearchParams();
  const interviewId = searchParams.get("id");

  const [interviews, setInterviews] = useState<Array<{ id: string; candidate_name: string; problem_title: string | null }>>([]);
  const [selectedId, setSelectedId] = useState<string | null>(interviewId);
  const [interview, setInterview] = useState<InterviewDetail | null>(null);
  const [replay, setReplay] = useState<ReplayData | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.interviews.list("completed").then(setInterviews).catch(console.error);
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    setLoading(true);
    Promise.all([
      api.interviews.get(selectedId),
      api.replay.get(selectedId),
    ])
      .then(([iv, rp]) => {
        setInterview(iv);
        setReplay(rp);
        setCurrentIndex(0);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [selectedId]);

  useEffect(() => {
    if (!playing || !replay) return;
    const interval = setInterval(() => {
      setCurrentIndex((i) => {
        if (i >= replay.events.length - 1) {
          setPlaying(false);
          return i;
        }
        return i + 1;
      });
    }, 2000);
    return () => clearInterval(interval);
  }, [playing, replay]);

  const currentEvent = replay?.events[currentIndex];
  const currentCode =
    currentEvent?.code_snapshot ||
    replay?.events
      .slice(0, currentIndex + 1)
      .reverse()
      .find((event) => event.code_snapshot)?.code_snapshot ||
    interview?.starter_code ||
    "";

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold">Interview Replay</h1>
        <p className="text-muted-foreground">
          Scrub through the candidate&apos;s thinking process
        </p>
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
              {iv.candidate_name} — {iv.problem_title}
            </option>
          ))}
        </select>
      </div>

      {!selectedId ? (
        <Card className="overflow-hidden border-white/10 bg-gradient-to-br from-indigo-950/30 to-white/[0.03]">
          <CardContent className="py-16 text-center">
            <motion.div
              animate={{ scale: [1, 1.06, 1], opacity: [0.75, 1, 0.75] }}
              transition={{ duration: 2, repeat: Infinity }}
              className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full border border-indigo-500/30 bg-indigo-500/10"
            >
              <Brain className="h-7 w-7 text-indigo-300" />
            </motion.div>
            <h2 className="text-xl font-semibold">Replay the candidate&apos;s reasoning</h2>
            <p className="mx-auto mt-2 max-w-xl text-sm text-muted-foreground">
              Choose a completed interview to scrub through code evolution, AI observations,
              interviewer questions, and the moments where the solution changed direction.
            </p>
            <div className="mx-auto mt-6 grid max-w-2xl gap-3 md:grid-cols-3">
              {["Code snapshots", "Thought stream", "Interview questions"].map((item) => (
                <div key={item} className="rounded-xl border border-white/10 bg-white/[0.04] p-3 text-sm">
                  <Sparkles className="mx-auto mb-2 h-4 w-4 text-indigo-300" />
                  {item}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8">
            <Card className="border-white/10 bg-white/5">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-sm">
                  {interview?.candidate_name} — {interview?.problem_title}
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setCurrentIndex(Math.max(0, currentIndex - 1))}
                  >
                    <SkipBack className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setPlaying(!playing)}
                  >
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() =>
                      setCurrentIndex(
                        Math.min((replay?.events.length ?? 1) - 1, currentIndex + 1)
                      )
                    }
                  >
                    <SkipForward className="h-4 w-4" />
                  </Button>
                  <span className="font-mono text-sm tabular-nums">
                    {formatDuration(currentEvent?.elapsed_seconds ?? 0)}
                  </span>
                </div>
              </CardHeader>
              <CardContent>
                <div className="h-[400px]">
                  <CodeEditor
                    value={currentCode}
                    onChange={() => {}}
                    language={interview?.language || "python"}
                    readOnly
                    height="400px"
                  />
                </div>
                {currentEvent?.ai_analysis && (
                  <motion.div
                    key={currentEvent.id}
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    className="mt-4 rounded-lg bg-indigo-950/30 p-3 text-sm text-indigo-200"
                  >
                    {currentEvent.ai_analysis}
                  </motion.div>
                )}
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-4">
            <Card className="border-white/10 bg-white/5">
              <CardHeader>
                <CardTitle className="text-sm">
                  Timeline ({replay?.total_events ?? 0} events)
                </CardTitle>
              </CardHeader>
              <CardContent className="max-h-[500px] overflow-y-auto">
                <TimelineView
                  events={replay?.events ?? []}
                  activeIndex={currentIndex}
                  onSelect={setCurrentIndex}
                />
              </CardContent>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

export default function ReplayPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[60vh] items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-500" />
        </div>
      }
    >
      <ReplayContent />
    </Suspense>
  );
}
