"use client";

import { useState, useEffect, use } from "react";
import { useRouter, useSearchParams } from "next/navigation";

// ─── Types ────────────────────────────────────────────────────────────────────

interface Option {
  id: string;
  label: string;
  text: string;
}

interface Question {
  id: string;
  chapterId: string;
  chapterTitle: string;
  question: string;
  options: Option[];
  correctId: string;
  explanation: string;
}

// ─── Mock question generator (replace with API call) ─────────────────────────

function generateMockQuestions(chapterIds: string[], courseCode: string): Question[] {
  const CHAPTER_QUESTIONS: Record<string, Question[]> = {
    // IE2108 chapters
    c1: [
      {
        id: "c1q1", chapterId: "c1", chapterTitle: "Arrays & Linked Lists",
        question: "What is the time complexity of accessing an element by index in an array?",
        options: [{ id: "a", label: "A", text: "O(n)" }, { id: "b", label: "B", text: "O(1)" }, { id: "c", label: "C", text: "O(log n)" }, { id: "d", label: "D", text: "O(n²)" }],
        correctId: "b", explanation: "Arrays store elements in contiguous memory, so index-based access is always O(1) — a single memory address calculation.",
      },
      {
        id: "c1q2", chapterId: "c1", chapterTitle: "Arrays & Linked Lists",
        question: "Which of the following is an advantage of a linked list over an array?",
        options: [{ id: "a", label: "A", text: "Faster random access" }, { id: "b", label: "B", text: "Better cache locality" }, { id: "c", label: "C", text: "O(1) insertion at the head" }, { id: "d", label: "D", text: "Less memory overhead" }],
        correctId: "c", explanation: "Inserting at the head of a linked list is O(1) — just update the head pointer. Arrays require shifting all elements, which is O(n).",
      },
    ],
    c2: [
      {
        id: "c2q1", chapterId: "c2", chapterTitle: "Stacks & Queues",
        question: "Which data structure follows the LIFO (Last In, First Out) principle?",
        options: [{ id: "a", label: "A", text: "Queue" }, { id: "b", label: "B", text: "Stack" }, { id: "c", label: "C", text: "Deque" }, { id: "d", label: "D", text: "Priority Queue" }],
        correctId: "b", explanation: "A stack follows LIFO — the last element pushed is the first to be popped. Think of a stack of plates.",
      },
      {
        id: "c2q2", chapterId: "c2", chapterTitle: "Stacks & Queues",
        question: "What does the 'enqueue' operation do in a queue?",
        options: [{ id: "a", label: "A", text: "Removes the front element" }, { id: "b", label: "B", text: "Peeks at the rear element" }, { id: "c", label: "C", text: "Adds an element to the rear" }, { id: "d", label: "D", text: "Clears the entire queue" }],
        correctId: "c", explanation: "Enqueue adds an element to the rear (tail) of the queue. Dequeue removes from the front (head).",
      },
    ],
    c3: [
      {
        id: "c3q1", chapterId: "c3", chapterTitle: "Trees & Heaps",
        question: "In a max-heap, where is the largest element always located?",
        options: [{ id: "a", label: "A", text: "Last leaf node" }, { id: "b", label: "B", text: "Root node" }, { id: "c", label: "C", text: "Middle node" }, { id: "d", label: "D", text: "Left subtree root" }],
        correctId: "b", explanation: "By the max-heap property, every parent node is ≥ its children, so the maximum element is always at the root.",
      },
    ],
    c4: [
      {
        id: "c4q1", chapterId: "c4", chapterTitle: "Sorting Algorithms",
        question: "What is the average-case time complexity of QuickSort?",
        options: [{ id: "a", label: "A", text: "O(n²)" }, { id: "b", label: "B", text: "O(n)" }, { id: "c", label: "C", text: "O(n log n)" }, { id: "d", label: "D", text: "O(log n)" }],
        correctId: "c", explanation: "QuickSort averages O(n log n) with a good pivot. The worst case is O(n²) when the pivot is always the min or max.",
      },
    ],
    c5: [
      {
        id: "c5q1", chapterId: "c5", chapterTitle: "Graphs",
        question: "Which algorithm finds the shortest path in an unweighted graph?",
        options: [{ id: "a", label: "A", text: "DFS" }, { id: "b", label: "B", text: "Dijkstra's" }, { id: "c", label: "C", text: "BFS" }, { id: "d", label: "D", text: "Bellman-Ford" }],
        correctId: "c", explanation: "BFS explores nodes level by level, so the first time it reaches a node is always via the shortest (fewest hops) path in an unweighted graph.",
      },
    ],
    c6: [
      {
        id: "c6q1", chapterId: "c6", chapterTitle: "Dynamic Programming",
        question: "What are the two key properties that make a problem suitable for dynamic programming?",
        options: [{ id: "a", label: "A", text: "Greedy choice & local optima" }, { id: "b", label: "B", text: "Overlapping subproblems & optimal substructure" }, { id: "c", label: "C", text: "Divide & conquer & recursion" }, { id: "d", label: "D", text: "Sorting & searching" }],
        correctId: "b", explanation: "DP applies when a problem has overlapping subproblems (same subproblem solved multiple times) and optimal substructure (optimal solution built from optimal sub-solutions).",
      },
    ],
    // IE3102 chapters
    IE3102_c1: [
      {
        id: "ie3102c1q1", chapterId: "c1", chapterTitle: "Linear Programming Formulation",
        question: "In a linear programming problem, the feasible region is defined by:",
        options: [{ id: "a", label: "A", text: "The objective function only" }, { id: "b", label: "B", text: "All constraint inequalities and non-negativity restrictions" }, { id: "c", label: "C", text: "The optimal solution point" }, { id: "d", label: "D", text: "The slack variables only" }],
        correctId: "b", explanation: "The feasible region is the set of all points satisfying every constraint simultaneously, including non-negativity restrictions.",
      },
    ],
    IE3102_c2: [
      {
        id: "ie3102c2q1", chapterId: "c2", chapterTitle: "The Simplex Method",
        question: "In the Simplex method, a pivot operation moves from one _______ to an adjacent one.",
        options: [{ id: "a", label: "A", text: "Objective value" }, { id: "b", label: "B", text: "Basic feasible solution" }, { id: "c", label: "C", text: "Decision variable" }, { id: "d", label: "D", text: "Constraint" }],
        correctId: "b", explanation: "Each Simplex iteration moves between adjacent basic feasible solutions (corner points of the feasible region), improving the objective value at each step.",
      },
    ],
    IE3102_c3: [
      {
        id: "ie3102c3q1", chapterId: "c3", chapterTitle: "Duality & Sensitivity",
        question: "The shadow price of a constraint represents:",
        options: [{ id: "a", label: "A", text: "The cost of adding a new variable" }, { id: "b", label: "B", text: "The change in optimal objective value per unit increase in the RHS" }, { id: "c", label: "C", text: "The number of iterations needed" }, { id: "d", label: "D", text: "The dual variable's feasibility" }],
        correctId: "b", explanation: "A shadow price (dual variable) tells you how much the optimal objective value improves for each one-unit increase in the right-hand-side of that constraint.",
      },
    ],
    IE3102_c4: [
      {
        id: "ie3102c4q1", chapterId: "c4", chapterTitle: "Transportation Models",
        question: "The Northwest Corner method is used to find:",
        options: [{ id: "a", label: "A", text: "The optimal transportation solution" }, { id: "b", label: "B", text: "An initial basic feasible solution" }, { id: "c", label: "C", text: "The dual variables" }, { id: "d", label: "D", text: "The degenerate solution" }],
        correctId: "b", explanation: "The Northwest Corner method gives a quick initial BFS — it doesn't consider costs, so it's rarely optimal but provides a valid starting point for the MODI method.",
      },
    ],
    IE3102_c5: [
      {
        id: "ie3102c5q1", chapterId: "c5", chapterTitle: "Integer Programming",
        question: "Branch and Bound solves integer programs by:",
        options: [{ id: "a", label: "A", text: "Rounding LP solutions to the nearest integer" }, { id: "b", label: "B", text: "Systematically partitioning the feasible region and pruning subproblems" }, { id: "c", label: "C", text: "Adding random integer constraints" }, { id: "d", label: "D", text: "Converting to a transportation problem" }],
        correctId: "b", explanation: "Branch and Bound partitions the problem into sub-LPs (branching) and eliminates branches that cannot contain the optimal integer solution (bounding/pruning).",
      },
    ],
  };

  const prefix = courseCode === "IE3102" ? "IE3102_" : "";
  return chapterIds.flatMap((id) => CHAPTER_QUESTIONS[`${prefix}${id}`] ?? []);
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function QuizPage({ params }: { params: Promise<{ courseCode: string }> }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { courseCode: rawCode } = use(params);
  const courseCode = rawCode.toUpperCase();

  const chapterIds = (searchParams.get("chapters") ?? "").split(",").filter(Boolean);

  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    // TODO: replace with real API call:
    // fetch(`/api/courses/${courseCode}/quiz?chapters=${chapterIds.join(",")}`)
    //   .then(r => r.json()).then(data => setQuestions(data.questions));
    setQuestions(generateMockQuestions(chapterIds, courseCode));
  }, [courseCode]);

  const handleSelect = (questionId: string, optionId: string) => {
    if (submitted) return;
    setAnswers((prev) => ({ ...prev, [questionId]: optionId }));
  };

  const allAnswered = questions.length > 0 && questions.every((q) => answers[q.id]);
  const score = submitted ? questions.filter((q) => answers[q.id] === q.correctId).length : 0;
  const pct = submitted ? Math.round((score / questions.length) * 100) : 0;

  // Group questions by chapter
  const byChapter = questions.reduce<Record<string, Question[]>>((acc, q) => {
    (acc[q.chapterTitle] ??= []).push(q);
    return acc;
  }, {});

  return (
    <div className="flex min-h-screen bg-black text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>

      {/* Main */}
      <div className="flex-1 flex flex-col min-h-screen">

        {/* Header */}
        <header className="h-10 flex items-center px-4 border-b border-zinc-800 bg-zinc-950 gap-3">
          <button onClick={() => router.push(`/course/${courseCode}`)}
            className="text-zinc-500 hover:text-zinc-200 transition flex items-center gap-1.5 text-xs">
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
            {courseCode}
          </button>
          <span className="text-zinc-700">/</span>
          <span className="text-sm font-semibold tracking-wide text-zinc-300">Quiz</span>
          <span className="ml-auto text-xs text-zinc-600">StudySync</span>
        </header>

        <main className="flex-1 px-6 py-8 max-w-3xl w-full mx-auto animate-fade-in">

          {/* Page title */}
          <div className="mb-8">
            <div className="flex items-center gap-3 mb-1">
              <span className="text-xs font-semibold uppercase tracking-widest text-violet-400">{courseCode} · Mastery Challenge</span>
            </div>
            <h1 className="text-2xl font-bold text-white">
              {chapterIds.length === 1 ? "Chapter Quiz" : `${questions.length} Questions across ${chapterIds.length} Chapters`}
            </h1>
            <p className="text-zinc-500 text-sm mt-1">
              {submitted ? "Review your answers below." : "Answer all questions, then submit to see your score."}
            </p>
          </div>

          {/* Score banner — shown after submit */}
          {submitted && (
            <div className={`rounded-xl border p-5 mb-8 flex items-center gap-5 animate-fade-in ${
              pct >= 80 ? "border-emerald-500/40 bg-emerald-500/10" :
              pct >= 50 ? "border-amber-500/40 bg-amber-500/10" :
                          "border-red-500/40 bg-red-500/10"
            }`}>
              {/* Big score */}
              <div className={`text-5xl font-bold ${pct >= 80 ? "text-emerald-400" : pct >= 50 ? "text-amber-400" : "text-red-400"}`}>
                {pct}%
              </div>
              <div>
                <p className="text-white font-semibold text-base">
                  {pct >= 80 ? "Excellent work! 🎉" : pct >= 50 ? "Good effort — keep reviewing! 📖" : "Keep studying — you've got this! 💪"}
                </p>
                <p className="text-zinc-400 text-sm mt-0.5">
                  {score} out of {questions.length} correct
                </p>
              </div>
              <button
                onClick={() => { setAnswers({}); setSubmitted(false); }}
                className="ml-auto px-4 py-2 rounded-lg border border-zinc-700 text-sm text-zinc-300 hover:bg-zinc-800 transition font-medium"
              >
                Retry
              </button>
            </div>
          )}

          {/* Questions grouped by chapter */}
          {questions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 p-12 flex flex-col items-center gap-4 text-center">
              <span className="text-4xl">🧪</span>
              <p className="text-zinc-400 text-sm">No questions found for the selected chapters.</p>
              <button onClick={() => router.push(`/course/${courseCode}`)}
                className="px-5 py-2 rounded-lg border border-zinc-600 text-sm text-white hover:bg-zinc-800 transition">
                ← Back to Course
              </button>
            </div>
          ) : (
            <div className="space-y-10">
              {Object.entries(byChapter).map(([chapterTitle, qs]) => (
                <div key={chapterTitle}>

                  {/* Chapter label */}
                  <div className="flex items-center gap-3 mb-4">
                    <span className="text-xs font-bold uppercase tracking-widest text-violet-400">{chapterTitle}</span>
                    <div className="flex-1 h-px bg-zinc-800" />
                  </div>

                  {/* Questions */}
                  <div className="space-y-5">
                    {qs.map((q, qi) => {
                      const chosen = answers[q.id];
                      const isCorrect = chosen === q.correctId;

                      return (
                        <div key={q.id} className={`rounded-xl border p-5 transition-colors ${
                          submitted
                            ? isCorrect ? "border-emerald-500/30 bg-emerald-500/5" : "border-red-500/30 bg-red-500/5"
                            : chosen ? "border-zinc-600 bg-zinc-900" : "border-zinc-800 bg-zinc-900"
                        }`}>

                          {/* Question text */}
                          <p className="text-sm font-semibold text-white leading-relaxed mb-4">
                            <span className="text-zinc-500 mr-2">Q{qi + 1}.</span>
                            {q.question}
                          </p>

                          {/* Options */}
                          <div className="space-y-2">
                            {q.options.map((opt) => {
                              const isChosen = chosen === opt.id;
                              const isCorrectOpt = opt.id === q.correctId;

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
                                  key={opt.id}
                                  type="button"
                                  disabled={submitted}
                                  onClick={() => handleSelect(q.id, opt.id)}
                                  className={`w-full text-left flex items-center gap-3 px-4 py-3 rounded-lg border text-sm transition-all duration-100 ${optStyle} ${submitted ? "cursor-default" : "cursor-pointer"}`}
                                >
                                  {/* Option label bubble */}
                                  <span className={`flex-shrink-0 w-6 h-6 rounded-full border flex items-center justify-center text-[11px] font-bold transition-colors ${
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

                          {/* Explanation — shown after submit */}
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
                </div>
              ))}

              {/* Submit / Back buttons */}
              <div className="flex items-center justify-between pt-4 pb-10">
                <button
                  onClick={() => router.push(`/course/${courseCode}`)}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl border border-zinc-700 text-sm text-zinc-300 hover:bg-zinc-800 transition font-medium"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="15 18 9 12 15 6" />
                  </svg>
                  Back to Course
                </button>

                {!submitted ? (
                  <button
                    disabled={!allAnswered}
                    onClick={() => setSubmitted(true)}
                    className={`flex items-center gap-2 px-8 py-2.5 rounded-xl text-sm font-bold transition-all ${
                      allAnswered
                        ? "bg-violet-600 hover:bg-violet-500 text-white"
                        : "bg-zinc-800 text-zinc-600 cursor-not-allowed"
                    }`}
                  >
                    Submit Answers
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  </button>
                ) : (
                  <button
                    onClick={() => router.push(`/course/${courseCode}`)}
                    className="flex items-center gap-2 px-8 py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-sm font-bold transition"
                  >
                    Done
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                      <line x1={5} y1={12} x2={19} y2={12} /><polyline points="12 5 19 12 12 19" />
                    </svg>
                  </button>
                )}
              </div>
            </div>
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