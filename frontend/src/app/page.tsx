"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  Brain,
  Code2,
  LineChart,
  Mic,
  Play,
  Sparkles,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const features = [
  {
    icon: Brain,
    title: "Thinking Process Reconstruction",
    description:
      "AI analyzes every code edit, pause, and compile error to reconstruct how candidates think.",
  },
  {
    icon: Mic,
    title: "Voice Interviewer",
    description:
      "Natural voice-driven interviews powered by OpenAI and ElevenLabs.",
  },
  {
    icon: Code2,
    title: "Live Code Tracking",
    description:
      "Watch code evolve in real-time with compile error detection and AI analysis.",
  },
  {
    icon: LineChart,
    title: "Recruiter Reports",
    description:
      "Comprehensive hire scores with strengths, weaknesses, and timeline highlights.",
  },
  {
    icon: Play,
    title: "Replay Timeline",
    description:
      "Scrub through the entire interview session with code evolution snapshots.",
  },
  {
    icon: Zap,
    title: "Live Dashboard",
    description:
      "Real-time visibility into active interviews and hiring pipeline metrics.",
  },
];

const steps = [
  "Capture code edits, pauses, compile errors, and responses.",
  "Infer planning, debugging, optimization, and confidence signals.",
  "Generate recruiter-grade evidence instead of generic feedback.",
];

const companies = ["Amazon", "OpenAI", "Google", "Meta", "Stripe", "Netflix"];

const testimonials = [
  {
    quote: "It does not just score the answer. It shows when the candidate actually understood the problem.",
    name: "Staff Engineer",
  },
  {
    quote: "The reasoning timeline is the closest thing I have seen to an interview black box recorder.",
    name: "Technical Recruiter",
  },
];

export default function LandingPage() {
  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute left-1/2 top-0 h-[600px] w-[800px] -translate-x-1/2 rounded-full bg-indigo-600/20 blur-[120px]" />
        <div className="absolute bottom-0 right-0 h-[400px] w-[600px] rounded-full bg-purple-600/10 blur-[100px]" />
      </div>

      <div className="relative mx-auto max-w-6xl px-4">
        <header className="flex h-16 items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-600">
              <Sparkles className="h-5 w-5 text-white" />
            </div>
            <span className="text-lg font-semibold">Intervue AI</span>
          </div>
          <div className="flex items-center gap-3">
            <Link href="/dashboard">
              <Button variant="ghost">Dashboard</Button>
            </Link>
            <Link href="/interview">
              <Button>Start Interview</Button>
            </Link>
          </div>
        </header>

        <section className="py-24 text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <p className="mb-4 text-sm font-medium text-indigo-400">
              The AI Interview Operating System
            </p>
            <h1 className="mx-auto max-w-4xl text-5xl font-bold leading-tight tracking-tight sm:text-6xl">
              See how candidates{" "}
              <span className="gradient-text">think</span>, not just what they
              code
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
              Intervue AI reconstructs the candidate&apos;s thinking process from
              live code edits, compile errors, and interview responses — giving
              recruiters insight no whiteboard ever could.
            </p>
            <div className="mt-10 flex items-center justify-center gap-4">
              <Link href="/interview">
                <Button size="lg" className="gap-2">
                  Start Interview <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link href="/dashboard">
                <Button size="lg" variant="outline">
                  View Dashboard
                </Button>
              </Link>
            </div>
          </motion.div>
        </section>

        <section className="py-16">
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((feature, i) => (
              <motion.div
                key={feature.title}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 + i * 0.08 }}
                className="glass rounded-xl p-6"
              >
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-600/20">
                  <feature.icon className="h-5 w-5 text-indigo-400" />
                </div>
                <h3 className="mb-2 font-semibold">{feature.title}</h3>
                <p className="text-sm text-muted-foreground">{feature.description}</p>
              </motion.div>
            ))}
          </div>
        </section>

        <section className="py-16">
          <div className="mb-8 text-center">
            <p className="text-sm font-medium text-indigo-400">How It Works</p>
            <h2 className="mt-2 text-3xl font-bold">From keystrokes to hiring signal</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <motion.div
                key={step}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.08 }}
                className="glass rounded-2xl p-6"
              >
                <div className="mb-4 flex h-9 w-9 items-center justify-center rounded-full bg-indigo-500/20 text-sm font-bold text-indigo-300">
                  {index + 1}
                </div>
                <p className="text-sm leading-relaxed text-muted-foreground">{step}</p>
              </motion.div>
            ))}
          </div>
        </section>

        <section className="py-16">
          <div className="grid gap-6 lg:grid-cols-2">
            <motion.div
              initial={{ opacity: 0, x: -16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="glass rounded-2xl p-8"
            >
              <p className="text-sm font-medium text-indigo-400">Companies Supported</p>
              <h2 className="mt-2 text-2xl font-bold">Every company feels different</h2>
              <div className="mt-6 flex flex-wrap gap-2">
                {companies.map((company) => (
                  <span key={company} className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-sm">
                    {company}
                  </span>
                ))}
              </div>
            </motion.div>
            <motion.div
              initial={{ opacity: 0, x: 16 }}
              whileInView={{ opacity: 1, x: 0 }}
              viewport={{ once: true }}
              className="glass rounded-2xl p-8"
            >
              <p className="text-sm font-medium text-indigo-400">Architecture</p>
              <h2 className="mt-2 text-2xl font-bold">Live interview intelligence loop</h2>
              <div className="mt-6 grid gap-3 text-sm text-muted-foreground">
                {["Next.js interview cockpit", "FastAPI + WebSocket event stream", "AI evaluation engine", "Recruiter report + replay"].map((item) => (
                  <div key={item} className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
                    {item}
                  </div>
                ))}
              </div>
            </motion.div>
          </div>
        </section>

        <section className="py-16">
          <div className="grid gap-4 md:grid-cols-2">
            {testimonials.map((testimonial, index) => (
              <motion.blockquote
                key={testimonial.name}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: index * 0.08 }}
                className="glass rounded-2xl p-6"
              >
                <p className="text-lg leading-relaxed">&ldquo;{testimonial.quote}&rdquo;</p>
                <footer className="mt-4 border-0 py-0 text-left text-sm text-indigo-300">
                  {testimonial.name}
                </footer>
              </motion.blockquote>
            ))}
          </div>
        </section>

        <section className="py-16 text-center">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="glass mx-auto max-w-2xl rounded-2xl p-10"
          >
            <h2 className="text-2xl font-bold">Ready to transform hiring?</h2>
            <p className="mt-3 text-muted-foreground">
              Join the next generation of technical interviews.
            </p>
            <Link href="/interview" className="mt-6 inline-block">
              <Button size="lg">Get Started</Button>
            </Link>
          </motion.div>
        </section>

        <footer className="border-t border-white/10 py-8 text-center text-sm text-muted-foreground">
          Intervue AI &copy; {new Date().getFullYear()}
        </footer>
      </div>
    </div>
  );
}
