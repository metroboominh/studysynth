"use client";

import { use, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

function authHeaders() {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return token ? { Authorization: `Bearer ${token}`, "Content-Type": "application/json" } : { "Content-Type": "application/json" };
}

// ─── Types ────────────────────────────────────────────────────────────────────

interface QuizOption {
  label: string;
  text: string;
}

interface NormalizedQuestion {
  id: string;
  type: "mcq" | "true_false";
  topic: string;
  question: string;
  options: QuizOption[];
  correct_answer: string; // label string e.g. "A" or "True"
  explanation: string;
}

interface TopicStat {
  topic: string;
  total: number;
  correct: number;
  accuracy: number;
}

// Normalize raw API questions into a uniform format
function normalizeQuestions(raw: Record<string, unknown>[]): NormalizedQuestion[] {
  return raw.map((q, i) => {
    if (q.type === "true_false") {
      return {
        id: String(i),
        type: "true_false",
        topic: (q.topic as string) ?? "General",
        question: q.question as string,
        options: [{ label: "True", text: "True" }, { label: "False", text: "False" }],
        correct_answer: (q.correct_answer as boolean) ? "True" : "False",
        explanation: q.explanation as string,
      };
    }
    // MCQ
    return {
      id: String(i),
      type: "mcq",
      topic: (q.topic as string) ?? "General",
      question: q.question as string,
      options: (q.options as QuizOption[]),
      correct_answer: q.correct_answer as string,
      explanation: q.explanation as string,
    };
  });
}

async function fetchTopicStats(courseId: number): Promise<TopicStat[]> {
  try {
    const res = await fetch(`${API_BASE}/courses/${courseId}/topic-stats`, {
      headers: authHeaders() as Record<string, string>,
    });
    if (!res.ok) return [];
    return res.json();
  } catch {
    return [];
  }
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function QuizPage({ params }: { params: Promise<{ courseId: string }> }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { courseId: rawId } = use(params);
  const courseId = parseInt(rawId, 10);

  const noteIds = (searchParams.get("noteIds") ?? "").split(",").filter(Boolean).map(Number);
  const existingQuizId = searchParams.get("quizId") ? parseInt(searchParams.get("quizId")!, 10) : null;

  const [questions, setQuestions] = useState<NormalizedQuestion[]>([]);
  const [quizId, setQuizId] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const hasGenerated = useRef(false);

  useEffect(() => {
    if (hasGenerated.current) return;
    hasGenerated.current = true;

    const token = localStorage.getItem("token");
    if (!token) { router.push("/login"); return; }

    const generate = async () => {
      try {
        let res: Response;

        if (existingQuizId !== null) {
          // Load an existing quiz by ID (retake flow)
          res = await fetch(`${API_BASE}/quizzes/${existingQuizId}`, {
            headers: authHeaders() as Record<string, string>,
          });
        } else {
          if (noteIds.length === 0) {
            setError("No notes selected.");
            setLoading(false);
            return;
          }
          // Fetch topic stats first to bias generation toward weak topics
          const stats = await fetchTopicStats(courseId);
          const weakTopics = stats
            .filter((s) => s.total >= 3 && s.accuracy < 0.5)
            .map((s) => s.topic);

          res = await fetch(`${API_BASE}/quizzes/generate`, {
            method: "POST",
            headers: { ...authHeaders(), "Content-Type": "application/json" } as Record<string, string>,
            body: JSON.stringify({
              course_id: courseId,
              note_ids: noteIds,
              num_mcq: 5,
              num_tf: 3,
              weak_topics: weakTopics.length > 0 ? weakTopics : undefined,
            }),
          });
        }

        if (res.status === 401) {
          localStorage.removeItem("token");
          router.push("/login");
          return;
        }

        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          setError(err.detail ?? "Failed to generate quiz.");
          return;
        }

        const data = await res.json();
        setQuizId(data.quiz_id);
        setQuestions(normalizeQuestions(data.questions));
      } catch {
        setError("Network error. Please try again.");
      } finally {
        setLoading(false);
      }
    };

    generate();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelect = (questionId: string, label: string) => {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [questionId]: label }));
  };

  const handleSubmit = async () => {
    if (!allAnswered || submitting) return;
    setSubmitting(true);
    setSubmitted(true);

    // Fire-and-forget: persist the attempt; UI doesn't block on this
    if (quizId !== null) {
      try {
        await fetch(`${API_BASE}/quizzes/${quizId}/submit`, {
          method: "POST",
          headers: authHeaders() as Record<string, string>,
          body: JSON.stringify({
            answers: questions.map((q) => ({
              question_index: parseInt(q.id, 10),
              user_answer: answers[q.id] ?? "",
            })),
          }),
        });
      } catch {
        // Non-blocking — analytics failure shouldn't break the UX
      }
    }

    setSubmitting(false);
  };

  const allAnswered = questions.length > 0 && questions.every((q) => answers[q.id]);
  const score = submitted ? questions.filter((q) => answers[q.id] === q.correct_answer).length : 0;
  const pct = submitted && questions.length > 0 ? Math.round((score / questions.length) * 100) : 0;

  return (
    <div className="flex min-h-screen bg-black text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>
      <div className="flex-1 flex flex-col min-h-screen">

        {/* Header */}
        <header className="h-10 flex items-center px-4 border-b border-zinc-800 bg-zinc-950 gap-3">
          <button
            onClick={() => router.push(`/course/${courseId}`)}
            className="text-zinc-500 hover:text-zinc-200 transition flex items-center gap-1.5 text-xs"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            Course
          </button>
          <span className="text-zinc-700">/</span>
          <span className="text-sm font-semibold tracking-wide text-zinc-300">Quiz</span>
          <span className="ml-auto text-xs text-zinc-600">StudySynth</span>
        </header>

        <main className="flex-1 px-6 py-8 max-w-3xl w-full mx-auto animate-fade-in">

          {/* Loading */}
          {loading && (
            <div className="flex flex-col items-center justify-center gap-4 py-24">
              <svg className="w-8 h-8 text-violet-400 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg>
              <p className="text-zinc-400 text-sm">Generating your quiz…</p>
              <p className="text-zinc-600 text-xs">This may take a few seconds</p>
            </div>
          )}

          {/* Error */}
          {!loading && error && (
            <div className="flex flex-col items-center gap-5 py-24 text-center">
              <span className="text-4xl">⚠️</span>
              <p className="text-zinc-300 text-sm">{error}</p>
              <button
                onClick={() => router.push(`/course/${courseId}`)}
                className="px-5 py-2 rounded-lg border border-zinc-600 text-sm text-white hover:bg-zinc-800 transition"
              >
                ← Back to Course
              </button>
            </div>
          )}

          {/* Quiz */}
          {!loading && !error && (
            <>
              {/* Title */}
              <div className="mb-8">
                <span className="text-xs font-semibold uppercase tracking-widest text-violet-400">Mastery Challenge</span>
                <h1 className="text-2xl font-bold text-white mt-1">
                  {questions.length} Questions · {noteIds.length} {noteIds.length === 1 ? "Note" : "Notes"}
                </h1>
                <p className="text-zinc-500 text-sm mt-1">
                  {submitted ? "Review your answers below." : "Answer all questions, then submit to see your score."}
                </p>
              </div>

              {/* Score banner */}
              {submitted && (
                <div className={`rounded-xl border p-5 mb-8 flex items-center gap-5 animate-fade-in ${
                  pct >= 80 ? "border-emerald-500/40 bg-emerald-500/10"
                  : pct >= 50 ? "border-amber-500/40 bg-amber-500/10"
                  : "border-red-500/40 bg-red-500/10"
                }`}>
                  <div className={`text-5xl font-bold ${pct >= 80 ? "text-emerald-400" : pct >= 50 ? "text-amber-400" : "text-red-400"}`}>
                    {pct}%
                  </div>
                  <div>
                    <p className="text-white font-semibold text-base">
                      {pct >= 80 ? "Excellent work! 🎉" : pct >= 50 ? "Good effort — keep reviewing! 📖" : "Keep studying — you've got this! 💪"}
                    </p>
                    <p className="text-zinc-400 text-sm mt-0.5">{score} out of {questions.length} correct</p>
                  </div>
                  <button
                    onClick={() => { setAnswers({}); setSubmitted(false); }}
                    className="ml-auto px-4 py-2 rounded-lg border border-zinc-700 text-sm text-zinc-300 hover:bg-zinc-800 transition font-medium"
                  >
                    Retry
                  </button>
                </div>
              )}

              {/* Questions */}
              <div className="space-y-5">
                {questions.map((q, qi) => {
                  const chosen = answers[q.id];
                  const isCorrect = chosen === q.correct_answer;

                  return (
                    <div key={q.id} className={`rounded-xl border p-5 transition-colors ${
                      submitted
                        ? isCorrect ? "border-emerald-500/30 bg-emerald-500/5" : "border-red-500/30 bg-red-500/5"
                        : chosen ? "border-zinc-600 bg-zinc-900" : "border-zinc-800 bg-zinc-900"
                    }`}>
                      {/* Question header with topic badge */}
                      <div className="flex items-start justify-between gap-3 mb-4">
                        <p className="text-sm font-semibold text-white leading-relaxed">
                          <span className="text-zinc-500 mr-2">Q{qi + 1}.</span>
                          {q.question}
                          {q.type === "true_false" && (
                            <span className="ml-2 text-[10px] font-bold uppercase tracking-wider text-zinc-500 bg-zinc-800 px-1.5 py-0.5 rounded">T/F</span>
                          )}
                        </p>
                        <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-violet-400 bg-violet-500/10 border border-violet-500/20 px-2 py-0.5 rounded-full whitespace-nowrap">
                          {q.topic}
                        </span>
                      </div>

                      <div className="space-y-2">
                        {q.options.map((opt) => {
                          const isChosen = chosen === opt.label;
                          const isCorrectOpt = opt.label === q.correct_answer;

                          let optStyle = "border-zinc-800 bg-zinc-800/50 text-zinc-300 hover:border-zinc-600 hover:bg-zinc-800";
                          if (submitted) {
                            if (isCorrectOpt) optStyle = "border-emerald-500/60 bg-emerald-500/10 text-emerald-300";
                            else if (isChosen && !isCorrectOpt) optStyle = "border-red-500/60 bg-red-500/10 text-red-300";
                            else optStyle = "border-zinc-800 bg-zinc-800/30 text-zinc-600";
                          } else if (isChosen) {
                            optStyle = "border-violet-500 bg-violet-600/15 text-white";
                          }

                          return (
                            <button
                              key={opt.label}
                              type="button"
                              disabled={submitted}
                              onClick={() => handleSelect(q.id, opt.label)}
                              className={`w-full text-left flex items-center gap-3 px-4 py-3 rounded-lg border text-sm transition-all duration-100 ${optStyle} ${submitted ? "cursor-default" : "cursor-pointer"}`}
                            >
                              <span className={`shrink-0 w-6 h-6 rounded-full border flex items-center justify-center text-[11px] font-bold transition-colors ${
                                submitted
                                  ? isCorrectOpt ? "border-emerald-400 text-emerald-400"
                                    : isChosen ? "border-red-400 text-red-400"
                                    : "border-zinc-700 text-zinc-600"
                                  : isChosen ? "border-violet-400 bg-violet-600 text-white" : "border-zinc-600 text-zinc-500"
                              }`}>
                                {submitted && isCorrectOpt ? (
                                  <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                                ) : submitted && isChosen && !isCorrectOpt ? (
                                  <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><line x1={18} y1={6} x2={6} y2={18} /><line x1={6} y1={6} x2={18} y2={18} /></svg>
                                ) : opt.label}
                              </span>
                              {opt.text}
                            </button>
                          );
                        })}
                      </div>

                      {submitted && (
                        <div className={`mt-4 rounded-lg px-4 py-3 text-xs leading-relaxed ${
                          isCorrect ? "bg-emerald-500/10 text-emerald-300" : "bg-zinc-800/80 text-zinc-400"
                        }`}>
                          <span className="font-semibold mr-1">{isCorrect ? "✓ Correct." : "✗ Incorrect."}</span>
                          {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Submit / Back */}
              {questions.length > 0 && (
                <div className="flex items-center justify-between pt-6 pb-10">
                  <button
                    onClick={() => router.push(`/course/${courseId}`)}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-zinc-700 text-sm text-zinc-300 hover:bg-zinc-800 transition font-medium"
                  >
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="15 18 9 12 15 6" /></svg>
                    Back to Course
                  </button>

                  {!submitted ? (
                    <button
                      disabled={!allAnswered || submitting}
                      onClick={handleSubmit}
                      className={`flex items-center gap-2 px-8 py-2.5 rounded-xl text-sm font-bold transition-all ${
                        allAnswered && !submitting ? "bg-violet-600 hover:bg-violet-500 text-white" : "bg-zinc-800 text-zinc-600 cursor-not-allowed"
                      }`}
                    >
                      Submit Answers
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                    </button>
                  ) : (
                    <button
                      onClick={() => router.push(`/course/${courseId}`)}
                      className="flex items-center gap-2 px-8 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold transition"
                    >
                      Done
                      <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><line x1={5} y1={12} x2={19} y2={12} /><polyline points="12 5 19 12 12 19" /></svg>
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </main>
      </div>

      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap');
        body { font-family: 'Poppins', sans-serif; background: #000; }
        @keyframes fade-in {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in { animation: fade-in 0.3s ease both; }
      `}</style>
    </div>
  );
}
