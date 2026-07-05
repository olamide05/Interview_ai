"use client";

import { motion, AnimatePresence } from "framer-motion";
import { Bot, Loader2, MessageCircle, Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

interface VoiceInterviewerProps {
  question: string | null;
  isSpeaking?: boolean;
  status?: "listening" | "thinking" | "speaking" | "evaluating" | "generating";
}

const statusCopy: Record<NonNullable<VoiceInterviewerProps["status"]>, string> = {
  listening: "Listening...",
  thinking: "Thinking...",
  speaking: "Speaking...",
  evaluating: "Evaluating...",
  generating: "Generating follow-up...",
};

export function VoiceInterviewer({
  question,
  isSpeaking,
  status = "listening",
}: VoiceInterviewerProps) {
  const [muted, setMuted] = useState(false);
  const [playing, setPlaying] = useState(false);
  const lastSpokenRef = useRef<string | null>(null);
  const activeStatus = playing || isSpeaking ? "speaking" : status;

  const speakWithBrowser = useCallback((text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setPlaying(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 0.96;
    utterance.pitch = 1;
    utterance.onend = () => setPlaying(false);
    utterance.onerror = () => setPlaying(false);
    window.speechSynthesis.speak(utterance);
  }, []);

  const speak = useCallback(async (text: string) => {
    if (muted) return;
    setPlaying(true);
    try {
      const res = await api.ai.voice(text);
      if (res.audio) {
        const audio = new Audio(`data:audio/mpeg;base64,${res.audio}`);
        audio.onended = () => setPlaying(false);
        audio.onerror = () => setPlaying(false);
        await audio.play();
      } else {
        speakWithBrowser(text);
      }
    } catch {
      speakWithBrowser(text);
    }
  }, [muted, speakWithBrowser]);

  useEffect(() => {
    if (!question || muted || lastSpokenRef.current === question) return;
    lastSpokenRef.current = question;
    speak(question);
  }, [muted, question, speak]);

  return (
    <motion.div
      whileHover={{ y: -2 }}
      className="rounded-xl border border-indigo-500/20 bg-gradient-to-br from-indigo-950/40 via-background to-purple-950/20 p-4 shadow-lg shadow-indigo-950/20"
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <motion.div
            animate={
              activeStatus !== "listening"
                ? { scale: [1, 1.1, 1], boxShadow: ["0 0 0 0 rgba(99,102,241,.35)", "0 0 0 8px rgba(99,102,241,0)", "0 0 0 0 rgba(99,102,241,0)"] }
                : { opacity: [0.75, 1, 0.75] }
            }
            transition={{ repeat: Infinity, duration: 1.5 }}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-indigo-600/30"
          >
            {activeStatus === "thinking" || activeStatus === "generating" ? (
              <Loader2 className="h-5 w-5 animate-spin text-indigo-300" />
            ) : activeStatus === "evaluating" ? (
              <MessageCircle className="h-5 w-5 text-indigo-300" />
            ) : (
              <Bot className="h-5 w-5 text-indigo-300" />
            )}
          </motion.div>
          <div>
            <p className="text-sm font-medium">AI Interviewer</p>
            <p className="text-xs text-muted-foreground">
              {statusCopy[activeStatus]}
            </p>
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMuted(!muted)}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </Button>
      </div>

      <AnimatePresence mode="wait">
        {question && (
          <motion.div
            key={question}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="rounded-lg border border-white/10 bg-white/5 p-3 text-sm leading-relaxed shadow-inner"
          >
            <p className="mb-1 text-xs font-medium text-indigo-300">Follow-up question</p>
            <p>{question}</p>
            {!muted && (
              <Button
                variant="ghost"
                size="sm"
                className="mt-2"
                onClick={() => speak(question)}
              >
                <Volume2 className="mr-1 h-3 w-3" /> Replay
              </Button>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
