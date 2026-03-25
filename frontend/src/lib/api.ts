export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

export function getToken(): string | null {
  return typeof window !== "undefined" ? localStorage.getItem("token") : null;
}

export function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/** Safely extract a string message from a FastAPI error response body. */
export function extractDetail(err: Record<string, unknown>, fallback = "Request failed"): string {
  const detail = err.detail;
  if (Array.isArray(detail)) {
    return detail.map((e: { msg?: string }) => e.msg ?? String(e)).join(", ");
  }
  return (detail as string | undefined) ?? fallback;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: { ...authHeaders(), ...(init?.headers ?? {}) },
  });
  if (res.status === 401) {
    localStorage.removeItem("token");
    window.location.href = "/login";
    throw new Error("Unauthorized");
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(extractDetail(err, `Request failed: ${res.status}`));
  }
  return res.json();
}

// ── Auth ──────────────────────────────────────────────────
export const fetchMe = () => apiFetch<{ id: number; email: string; full_name: string | null; is_teacher: boolean }>("/auth/me");

// ── Courses ───────────────────────────────────────────────
export const fetchEnrolledCourses = () => apiFetch<Course[]>("/courses/");
export const fetchAvailableCourses = () => apiFetch<AvailableCourse[]>("/courses/available");
export const fetchCourse = (courseId: number) => apiFetch<Course>(`/courses/${courseId}`);
export const fetchTopicStats = (courseId: number) => apiFetch<TopicStat[]>(`/courses/${courseId}/topic-stats`);
export const fetchAdminStats = (courseId: number) => apiFetch<StudentStats[]>(`/courses/${courseId}/admin-stats`);

// ── Notes ─────────────────────────────────────────────────
export const fetchNotes = (courseId: number) => apiFetch<ApiNote[]>(`/notes/?course_id=${courseId}`);
export const fetchNote = (noteId: number) => apiFetch<ApiNote>(`/notes/${noteId}`);
export const fetchNotePdfUrl = (noteId: number) => apiFetch<{ url: string }>(`/notes/${noteId}/pdf-url`);
export const fetchNoteSummary = (noteId: number) => apiFetch<{ id: number; note_id: number; content: string; created_at: string }>(`/notes/${noteId}/summary`);

// ── Quizzes ───────────────────────────────────────────────
export const fetchQuizzes = (courseId: number) => apiFetch<ApiQuiz[]>(`/quizzes/?course_id=${courseId}`);
export const fetchQuiz = (quizId: number) => apiFetch<ApiQuiz>(`/quizzes/${quizId}`);
export const fetchQuizAttempts = (quizId: number) => apiFetch<AttemptDetail[]>(`/quizzes/${quizId}/attempts`);

// ── Types ─────────────────────────────────────────────────
export interface Course {
  id: number;
  title: string;
  created_by: number | null;
  created_at: string;
}

export interface AvailableCourse {
  id: number;
  title: string;
  created_at: string;
  enrolled: boolean;
  member_count: number;
}

export interface ApiNote {
  id: number;
  course_id: number;
  user_id: number | null;
  title: string;
  s3_url: string | null;
  status: "processing" | "ready" | "error";
  created_at: string;
}

export interface ApiQuiz {
  quiz_id: number;
  course_id: number;
  note_ids: number[];
  questions: Record<string, unknown>[];
  created_at: string;
}

export interface TopicStat {
  topic: string;
  total: number;
  correct: number;
  accuracy: number;
}

export interface StudentTopicStat {
  topic: string;
  total: number;
  correct: number;
  accuracy: number;
}

export interface StudentStats {
  user_id: number;
  full_name: string | null;
  email: string;
  topic_stats: StudentTopicStat[];
}

export interface AttemptQuestion {
  question_index: number;
  topic: string;
  question: string;
  type: string;
  options: { label: string; text: string }[] | null;
  user_answer: string;
  correct_answer: string;
  is_correct: boolean;
  explanation: string;
}

export interface AttemptDetail {
  attempt_id: number;
  score: number;
  correct: number;
  total: number;
  completed_at: string;
  questions: AttemptQuestion[];
}
