const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const BASE = `${API_URL}/api/v1`;

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...options?.headers },
    ...options,
  });
  if (!res.ok) {
    const error = await res.text();
    throw new Error(error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  health: () => request<{ status: string }>("/health"),

  companies: {
    list: () => request<Company[]>("/companies"),
    get: (id: string) => request<Company>(`/companies/${id}`),
  },

  interviews: {
    list: (status?: string) =>
      request<Interview[]>(`/interviews${status ? `?status=${status}` : ""}`),
    get: (id: string) => request<InterviewDetail>(`/interviews/${id}`),
    create: (data: CreateInterview) =>
      request<Interview>("/interviews", { method: "POST", body: JSON.stringify(data) }),
    start: (id: string) =>
      request<Interview>(`/interviews/${id}/start`, { method: "POST" }),
    complete: (id: string) =>
      request<Interview>(`/interviews/${id}/complete`, { method: "POST" }),
  },

  timeline: {
    get: (interviewId: string) =>
      request<TimelineEvent[]>(`/interviews/${interviewId}/timeline`),
    add: (interviewId: string, data: Partial<TimelineEvent>) =>
      request<TimelineEvent>(`/interviews/${interviewId}/timeline`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
  },

  replay: {
    get: (interviewId: string) =>
      request<ReplayData>(`/interviews/${interviewId}/replay`),
  },

  reports: {
    get: (interviewId: string) =>
      request<RecruiterReport>(`/interviews/${interviewId}/report`),
    generate: (interviewId: string) =>
      request<RecruiterReport>(`/interviews/${interviewId}/report/generate`, {
        method: "POST",
      }),
    hireScore: (interviewId: string) =>
      request<HireScoreBreakdown>(`/interviews/${interviewId}/hire-score`),
  },

  ai: {
    question: (interviewId: string, context?: string) =>
      request<{ question: string; follow_up_hints: string[] }>("/ai/question", {
        method: "POST",
        body: JSON.stringify({ interview_id: interviewId, context }),
      }),
    analyzeCode: (data: {
      interview_id: string;
      code: string;
      language?: string;
      compile_error?: boolean;
      compile_output?: string;
    }) =>
      request<{ analysis: string; suggestions: string[]; thinking_detected: string | null }>(
        "/ai/analyze-code",
        { method: "POST", body: JSON.stringify(data) }
      ),
    execute: (data: { code: string; language?: string; stdin?: string; test_cases?: Array<{ input: string; expected: string }> }) =>
      request<CodeExecutionResult>("/ai/execute", {
        method: "POST",
        body: JSON.stringify(data),
      }),
    voice: (text: string) =>
      request<{ audio: string | null; format?: string }>("/ai/voice", {
        method: "POST",
        body: JSON.stringify({ text }),
      }),
  },

  dashboard: {
    stats: () => request<DashboardStats>("/dashboard/stats"),
  },
};

export interface Company {
  id: string;
  name: string;
  slug: string;
  logo_url: string | null;
  description: string | null;
  tech_stack: string[];
  interview_style: string | null;
  created_at: string;
}

export interface Interview {
  id: string;
  company_id: string;
  candidate_name: string;
  candidate_email: string | null;
  role: string;
  difficulty: string;
  status: string;
  problem_title: string | null;
  problem_description: string | null;
  starter_code: string | null;
  test_cases: Array<{ input: string; expected: string }> | null;
  language: string;
  hire_score: number | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export interface InterviewDetail extends Interview {
  company: Company | null;
}

export interface CreateInterview {
  company_id: string;
  candidate_name: string;
  candidate_email?: string;
  role: string;
  difficulty?: string;
  language?: string;
}

export interface TimelineEvent {
  id: string;
  interview_id: string;
  event_type: string;
  timestamp: string;
  elapsed_seconds: number;
  payload: Record<string, unknown> | null;
  code_snapshot: string | null;
  ai_analysis: string | null;
}

export interface RecruiterReport {
  id: string;
  interview_id: string;
  hire_score: number;
  recommendation: string;
  summary: string | null;
  strengths: string[];
  weaknesses: string[];
  thinking_process: string | null;
  code_quality_score: number | null;
  problem_solving_score: number | null;
  communication_score: number | null;
  debug_ability_score: number | null;
  timeline_highlights: Array<{ timestamp: string; event: string; significance: string }>;
  raw_evaluation?: {
    hire_probability?: number;
    reasoning_summary?: string;
    thinking_timeline?: Array<{ timestamp: string; observation: string; signal?: string }>;
    problem_solving_analysis?: string;
    communication_analysis?: string;
    algorithm_evolution?: string;
    confidence_analysis?: string;
    final_recommendation?: string;
    edge_cases_missed?: string[];
    interview_dna?: Record<string, number>;
    code_review?: string;
    architecture_review?: string;
    complexity_analysis?: string;
  } | null;
  created_at: string;
}

export interface HireScoreBreakdown {
  scores: Record<string, number>;
  weights: Record<string, number>;
  weighted_total: number;
  recommendation: string;
}

export interface CodeExecutionResult {
  stdout: string;
  stderr: string;
  exit_code: number;
  execution_time_ms: number;
  memory_mb: number;
  provider: string;
  command: string;
  status: string;
  provider_error?: string | null;
  test_results?: Array<{
    passed: boolean;
    input: string;
    expected: string;
    actual: string;
  }> | null;
}

export interface DashboardStats {
  total_interviews: number;
  active_interviews: number;
  completed_interviews: number;
  average_hire_score: number;
  recent_interviews: Interview[];
}

export interface ReplayData {
  interview_id: string;
  total_events: number;
  events: TimelineEvent[];
  code_evolution: Array<{
    timestamp: string;
    elapsed_seconds: number;
    event_type: string;
    code: string;
    analysis: string | null;
  }>;
}

export function getWsUrl(interviewId: string): string {
  const wsBase = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000";
  return `${wsBase}/api/v1/ws/interview/${interviewId}`;
}
