"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

// ─── Types ────────────────────────────────────────────────────────────────────

type Tab = "overview" | "materials" | "notes" | "quiz";

interface Material {
  id: string;
  name: string;
  type: "pdf" | "ppt" | "audio";
  size: string;
  uploadedAt: string;
}

interface Note {
  id: string;
  title: string;
  preview: string;
  createdAt: string;
  tags: string[];
}

export interface Chapter {
  id: string;
  number: number;
  title: string;
  description: string;
  tags: string[];
}

export interface CourseData {
  code: string;
  name: string;
  description: string;
  instructor: string;
  credits: number;
  progress: number;
  color: string;
  materials: Material[];
  notes: Note[];
  quizCount: number;
  lastActive: string;
  chapters: Chapter[]; // used for quiz chapter selection
}

// ─── Nav icons ────────────────────────────────────────────────────────────────

const NAV_ICONS = {
  home: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  ),
};

// ─── File type icons ──────────────────────────────────────────────────────────

const FILE_ICON = {
  pdf: (
    <svg className="w-5 h-5 text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <polyline points="14 2 14 8 20 8" />
    </svg>
  ),
  ppt: (
    <svg className="w-5 h-5 text-orange-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x={2} y={3} width={20} height={14} rx={2} ry={2} />
      <line x1={8} y1={21} x2={16} y2={21} />
      <line x1={12} y1={17} x2={12} y2={21} />
    </svg>
  ),
  audio: (
    <svg className="w-5 h-5 text-green-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
      <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
      <line x1={12} y1={19} x2={12} y2={23} />
      <line x1={8} y1={23} x2={16} y2={23} />
    </svg>
  ),
};

// ─── Component ────────────────────────────────────────────────────────────────

import { use } from "react";

export default function CoursePage({ params }: { params: Promise<{ courseCode: string }> }) {
  const router = useRouter();
  const { courseCode: rawCode } = use(params);
  const courseCode = rawCode.toUpperCase();

  const [course, setCourse] = useState<CourseData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeNav, setActiveNav] = useState("home");
  const [activeTab, setActiveTab] = useState<Tab>("overview");

  // Quiz chapter selection
  const [selectedChapters, setSelectedChapters] = useState<Set<string>>(new Set());

  useEffect(() => {
  const MOCK_COURSES: Record<string, CourseData> = {
    IE2108: {
      code: "IE2108", name: "Data Structures & Algorithms",
      description: "Fundamental data structures including arrays, linked lists, stacks, queues, trees, and graphs. Algorithm design paradigms: divide-and-conquer, dynamic programming, greedy methods, and complexity analysis.",
      instructor: "Prof. Lee Wei Ming", credits: 4, progress: 62,
      color: "from-violet-500 to-indigo-600", lastActive: "2 hours ago", quizCount: 3,
      materials: [
        { id: "m1", name: "Week 01 - Introduction to DSA.pdf", type: "pdf",   size: "2.4 MB", uploadedAt: "Jan 14" },
        { id: "m2", name: "Week 03 - Sorting Algorithms.ppt",  type: "ppt",   size: "5.1 MB", uploadedAt: "Jan 28" },
        { id: "m3", name: "Lecture 05 Recording.m4a",           type: "audio", size: "48 MB",  uploadedAt: "Feb 4"  },
      ],
      notes: [
        { id: "n1", title: "Big-O Cheat Sheet",      preview: "O(1) → hash lookups. O(log n) → binary search...", createdAt: "Jan 20", tags: ["complexity", "reference"] },
        { id: "n2", title: "Binary Tree Traversals", preview: "Inorder: left → root → right...",                  createdAt: "Feb 10", tags: ["trees", "recursion"] },
      ],
      chapters: [
        { id: "c1", number: 1, title: "Arrays & Linked Lists",   description: "Fundamentals of sequential and linked storage.",              tags: ["arrays", "linked lists"] },
        { id: "c2", number: 2, title: "Stacks & Queues",         description: "LIFO and FIFO structures and applications.",                  tags: ["stacks", "queues"] },
        { id: "c3", number: 3, title: "Trees & Heaps",           description: "Binary trees, BSTs, AVL trees, and priority queues.",         tags: ["trees", "heaps"] },
        { id: "c4", number: 4, title: "Sorting Algorithms",      description: "Comparison sorts and time/space complexity analysis.",        tags: ["sorting", "complexity"] },
        { id: "c5", number: 5, title: "Graphs",                  description: "BFS, DFS, shortest paths, and spanning trees.",               tags: ["graphs", "BFS", "DFS"] },
        { id: "c6", number: 6, title: "Dynamic Programming",     description: "Memoisation, tabulation, and optimal substructure.",          tags: ["DP", "optimisation"] },
      ],
    },
    IE3102: {
      code: "IE3102", name: "Operations Research",
      description: "Mathematical modelling for decision-making: linear programming, simplex method, transportation & assignment problems, network flow, and integer programming.",
      instructor: "Assoc. Prof. Tan Siew Lin", credits: 4, progress: 38,
      color: "from-cyan-500 to-blue-600", lastActive: "Yesterday", quizCount: 1,
      materials: [
        { id: "m1", name: "Lecture 01 - LP Formulation.pdf", type: "pdf",   size: "1.9 MB", uploadedAt: "Jan 15" },
        { id: "m2", name: "Tutorial 02 - Simplex.pdf",        type: "pdf",   size: "1.1 MB", uploadedAt: "Jan 29" },
        { id: "m3", name: "Week 04 Lecture Recording.mp3",    type: "audio", size: "62 MB",  uploadedAt: "Feb 5"  },
      ],
      notes: [
        { id: "n1", title: "Simplex Method Steps",    preview: "1. Convert to standard form. 2. Identify initial BFS...", createdAt: "Jan 30", tags: ["simplex", "LP"] },
        { id: "n2", title: "Duality Theorem Summary", preview: "Every LP has a dual. Optimal primal value = optimal dual value...", createdAt: "Feb 20", tags: ["duality", "theory"] },
      ],
      chapters: [
        { id: "c1", number: 1, title: "LP Formulation",      description: "Modelling real-world problems as LP.",               tags: ["LP", "modelling"] },
        { id: "c2", number: 2, title: "The Simplex Method",  description: "Algebraic procedure, pivoting rules, degeneracy.",   tags: ["simplex", "pivoting"] },
        { id: "c3", number: 3, title: "Duality & Sensitivity", description: "Dual problems and sensitivity analysis.",           tags: ["duality", "sensitivity"] },
        { id: "c4", number: 4, title: "Transportation Models", description: "Northwest corner, Vogel's, MODI method.",           tags: ["transportation", "assignment"] },
        { id: "c5", number: 5, title: "Integer Programming", description: "Branch and bound, cutting planes.",                  tags: ["ILP", "branch-bound"] },
      ],
    },
  };

  const data = MOCK_COURSES[courseCode];
  if (data) { setCourse(data); } else { setError(`Course "${courseCode}" not found.`); }
  setLoading(false);
  // TODO: replace with real API when backend is ready:
  // fetch(`http://localhost:8000/api/courses/${courseCode}`)
  //   .then(res => { if (!res.ok) throw new Error(`${res.status}`); return res.json(); })
  //   .then(data => { setCourse(data); setLoading(false); })
  //   .catch(err => { setError(err.message); setLoading(false); });
}, [courseCode]);

  // ── API CALL — replace with your real endpoint later ─────────────────────
  /*useEffect(() => {
    setLoading(true);
    setError(null);

    // TODO: swap this URL for your real backend endpoint
    // e.g. fetch(`http://localhost:8000/api/courses/${courseCode}`)
    fetch(`/api/courses/${courseCode}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Course not found (${res.status})`);
        return res.json();
      })
      .then((data: CourseData) => {
        setCourse(data);
        setLoading(false);
      })
      .catch((err: Error) => {
        setError(err.message);
        setLoading(false);
      });
  }, [courseCode]);
  // ─────────────────────────────────────────────────────────────────────────*/

  const toggleChapter = (id: string) => {
    setSelectedChapters((prev) => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "overview",  label: "Overview"  },
    { key: "materials", label: "Materials" },
    { key: "notes",     label: "Notes"     },
    { key: "quiz",      label: "Quiz"      },
  ];

  // ── Sidebar ───────────────────────────────────────────────────────────────
  const Sidebar = (
  <aside className="w-12 flex flex-col items-center py-4 gap-6 border-r border-zinc-800 bg-zinc-950 sticky top-0 h-screen">
    {/* Logo */}
    <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-xs font-bold mb-2">
      C
    </div>

    {/* Home */}
    <button
      onClick={() => router.push("/dashboard")}
      className="p-2 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50 transition-all duration-150"
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
        <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
        <polyline points="9 22 9 12 15 12 15 22" />
      </svg>
    </button>

    {/* Profile + logout menu */}
    <div className="mt-auto relative group">
      <button className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-400 to-cyan-600 border border-zinc-700 flex items-center justify-center text-xs font-bold hover:ring-2 hover:ring-violet-500 transition-all">
        U
      </button>
      <div className="absolute left-full bottom-0 ml-3 hidden group-hover:flex flex-col w-40 rounded-xl border border-zinc-700 bg-zinc-900 shadow-2xl overflow-hidden z-50">
        <button
          onClick={() => router.push("/account")}
          className="flex items-center gap-2.5 px-4 py-3 text-sm text-zinc-200 hover:bg-zinc-800 transition text-left"
        >
          <svg className="w-4 h-4 text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
            <circle cx={12} cy={7} r={4} />
          </svg>
          Account
        </button>
        <div className="border-t border-zinc-800" />
        <button
          onClick={() => router.push("/login")}
          className="flex items-center gap-2.5 px-4 py-3 text-sm text-red-400 hover:bg-zinc-800 transition text-left"
        >
          <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1={21} y1={12} x2={9} y2={12} />
          </svg>
          Log out
        </button>
      </div>
    </div>
  </aside>
);

  const Header = (
    <header className="h-10 flex items-center px-4 border-b border-zinc-800 bg-zinc-950 gap-3">
      <button
        onClick={() => router.push("/dashboard")}
        className="text-zinc-500 hover:text-zinc-200 transition flex items-center gap-1.5 text-xs"
      >
        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6" />
        </svg>
        Dashboard
      </button>
      <span className="text-zinc-700">/</span>
      <span className="text-sm font-semibold tracking-wide text-zinc-300">{courseCode}</span>
      <span className="ml-auto text-xs text-zinc-600">StudySync</span>
    </header>
  );

  // ── Loading ───────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex min-h-screen bg-black text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>
        {Sidebar}
        <div className="flex-1 flex flex-col">
          {Header}
          <div className="flex-1 flex items-center justify-center gap-3">
            <svg className="w-5 h-5 text-violet-400 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
              <path d="M21 12a9 9 0 1 1-6.219-8.56" />
            </svg>
            <span className="text-zinc-400 text-sm">Loading {courseCode}...</span>
          </div>
        </div>
      </div>
    );
  }

  // ── Error ─────────────────────────────────────────────────────────────────
  if (error || !course) {
    return (
      <div className="flex min-h-screen bg-black text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>
        {Sidebar}
        <div className="flex-1 flex flex-col">
          {Header}
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center space-y-4">
              <p className="text-zinc-400 text-sm">{error ?? "Course not found."}</p>
              <button onClick={() => router.push("/dashboard")} className="px-6 py-2.5 rounded-lg border border-zinc-600 text-sm text-white hover:bg-zinc-800 transition">
                ← Back to Dashboard
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ── Main render ───────────────────────────────────────────────────────────
  return (
    <div className="flex min-h-screen bg-black text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>
      {Sidebar}

      <div className="flex-1 flex flex-col min-h-screen">
        {Header}

        {/* Hero banner */}
        <div className={`relative bg-gradient-to-r ${course.color} px-8 py-7 overflow-hidden`}>
          <div className="absolute -right-10 -top-10 w-48 h-48 rounded-full bg-white/5 pointer-events-none" />
          <div className="absolute right-20 -bottom-12 w-32 h-32 rounded-full bg-white/5 pointer-events-none" />
          <div className="relative z-10 flex items-end justify-between flex-wrap gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <span className="text-xs font-semibold uppercase tracking-widest bg-white/15 px-2 py-0.5 rounded">
                  {course.credits} Credits
                </span>
                <span className="text-xs text-white/60">Active {course.lastActive}</span>
              </div>
              <h1 className="text-3xl font-bold text-white leading-tight">{course.code}</h1>
              <p className="text-white/80 text-base font-medium mt-0.5">{course.name}</p>
              <p className="text-white/50 text-sm mt-1">{course.instructor}</p>
            </div>
            <div className="flex flex-col items-center gap-1">
              <ProgressRing pct={course.progress} />
              <span className="text-xs text-white/60">Progress</span>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-zinc-800 bg-zinc-950 px-6 gap-1">
          {tabs.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`relative px-4 py-3 text-sm font-medium transition-colors ${
                activeTab === key ? "text-white" : "text-zinc-500 hover:text-zinc-300"
              }`}
            >
              {label}
              {activeTab === key && (
                <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-violet-500 to-indigo-500 rounded-full" />
              )}
              {key === "quiz" && course.chapters.length > 0 && (
                <span className="ml-1.5 text-[10px] bg-violet-600 text-white rounded-full px-1.5 py-0.5 font-semibold">
                  {course.chapters.length}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <main className="flex-1 px-6 py-7 animate-fade-in max-w-5xl w-full mx-auto">

          {/* OVERVIEW */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 space-y-3">
                <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider">About this Course</h2>
                <p className="text-zinc-200 text-sm leading-relaxed">{course.description}</p>
              </div>
              <div className="grid grid-cols-3 gap-4">
                {[
                  { label: "Materials", value: course.materials.length, icon: "📂" },
                  { label: "Notes",     value: course.notes.length,     icon: "📝" },
                  { label: "Chapters",  value: course.chapters.length,  icon: "🧪" },
                ].map(({ label, value, icon }) => (
                  <div key={label} className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 flex flex-col items-center gap-2">
                    <span className="text-2xl">{icon}</span>
                    <span className="text-2xl font-bold text-white">{value}</span>
                    <span className="text-xs text-zinc-500">{label}</span>
                  </div>
                ))}
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider">Recent Materials</h2>
                  <button onClick={() => setActiveTab("materials")} className="text-xs text-violet-400 hover:text-violet-300 transition">
                    View all →
                  </button>
                </div>
                {course.materials.slice(-3).reverse().map((m) => (
                  <MaterialRow key={m.id} material={m} />
                ))}
              </div>
              {/* ── Quiz CTA ── */}
            <button
              type="button"
              onClick={() => setActiveTab("quiz")}
              className="w-full rounded-xl border border-violet-500/40 bg-violet-600/10 hover:bg-violet-600/20 p-5 flex items-center justify-between group transition-all duration-150"
            >
              <div className="flex items-center gap-4">
                <div className="w-10 h-10 rounded-lg bg-violet-600/20 border border-violet-500/30 flex items-center justify-center">
                  <svg className="w-5 h-5 text-violet-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>
                  </svg>
                </div>
                <div className="text-left">
                  <p className="text-sm font-semibold text-white">Test your knowledge</p>
                  <p className="text-xs text-zinc-500 mt-0.5">{course.chapters.length} chapters available · Select chapters to begin</p>
                </div>
              </div>
              <svg className="w-5 h-5 text-violet-400 group-hover:translate-x-1 transition-transform" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                <line x1={5} y1={12} x2={19} y2={12}/><polyline points="12 5 19 12 12 19"/>
              </svg>
            </button>
            </div>
          )}

          {/* MATERIALS */}
          {activeTab === "materials" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-zinc-200">{course.materials.length} files uploaded</h2>
                <button className="flex items-center gap-2 px-4 py-2 rounded-lg border border-zinc-700 text-sm text-white hover:bg-zinc-800 transition font-medium">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                    <polyline points="17 8 12 3 7 8" />
                    <line x1={12} y1={3} x2={12} y2={15} />
                  </svg>
                  Upload
                </button>
              </div>
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden">
                {course.materials.map((m, i) => (
                  <div key={m.id} className={i !== 0 ? "border-t border-zinc-800" : ""}>
                    <MaterialRow material={m} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* NOTES */}
          {activeTab === "notes" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-zinc-200">{course.notes.length} AI-generated notes</h2>
                <button className="flex items-center gap-2 px-4 py-2 rounded-lg bg-violet-600 hover:bg-violet-500 text-sm text-white transition font-medium">
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                    <line x1={12} y1={5} x2={12} y2={19} /><line x1={5} y1={12} x2={19} y2={12} />
                  </svg>
                  New Note
                </button>
              </div>
              <div className="space-y-3">
                {course.notes.map((note) => (
                  <NoteCard key={note.id} note={note} />
                ))}
              </div>
            </div>
          )}

          {/* ── QUIZ — chapter selection ── */}
          {activeTab === "quiz" && (
            <div className="flex flex-col gap-6">

              {/* Header */}
              <div>
                <h2 className="text-xl font-bold text-white">{course.name}</h2>
                <p className="text-zinc-500 text-sm mt-1">Select chapters to generate your mastery challenge.</p>
              </div>

              {/* Chapter grid */}
              {course.chapters.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 p-12 flex flex-col items-center gap-4 text-center">
                  <span className="text-4xl">📖</span>
                  <p className="text-zinc-400 text-sm">No chapters available yet. Upload materials to generate chapters.</p>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-4">
                  {course.chapters.map((chapter) => {
                    const selected = selectedChapters.has(chapter.id);
                    return (
                      <button
                        key={chapter.id}
                        type="button"
                        onClick={() => toggleChapter(chapter.id)}
                        className={`relative text-left rounded-xl border p-4 transition-all duration-150 group ${
                          selected
                            ? "border-violet-500 bg-violet-600/10"
                            : "border-zinc-800 bg-zinc-900 hover:border-zinc-600 hover:bg-zinc-800/60"
                        }`}
                      >
                        {/* Checkmark */}
                        <div className={`absolute top-3 right-3 w-5 h-5 rounded-full border flex items-center justify-center transition-all duration-150 ${
                          selected ? "bg-violet-600 border-violet-600" : "border-zinc-700 group-hover:border-zinc-500"
                        }`}>
                          {selected && (
                            <svg className="w-3 h-3 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round">
                              <polyline points="20 6 9 17 4 12" />
                            </svg>
                          )}
                        </div>

                        {/* Chapter number badge */}
                        <span className={`inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded mb-3 ${
                          selected ? "bg-violet-600/30 text-violet-300" : "bg-zinc-800 text-zinc-500"
                        }`}>
                          {String(chapter.number).padStart(2, "0")}
                        </span>

                        <h3 className="text-sm font-semibold text-white leading-snug pr-6">{chapter.title}</h3>
                        <p className="text-xs text-zinc-500 mt-1.5 leading-relaxed line-clamp-2">{chapter.description}</p>

                        {/* Tags */}
                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {chapter.tags.map((tag) => (
                            <span key={tag} className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                              selected ? "bg-violet-600/20 text-violet-300" : "bg-zinc-800 text-zinc-500"
                            }`}>
                              {tag}
                            </span>
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Start Mastery Challenge */}
              <div className="flex justify-center pt-2 pb-4">
                <button
                  type="button"
                  disabled={selectedChapters.size === 0}
                  onClick={() => {
                    const ids = Array.from(selectedChapters).join(",");
                    router.push(`/course/${courseCode}/quiz?chapters=${ids}`);
                  }}
                  className={`flex items-center gap-2 px-8 py-3 rounded-xl text-sm font-bold transition-all duration-150 ${
                    selectedChapters.size > 0
                      ? "bg-violet-600 hover:bg-violet-500 text-white"
                      : "bg-zinc-800 text-zinc-600 cursor-not-allowed"
                  }`}
                >
                  Start Mastery Challenge
                  <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                    <line x1={5} y1={12} x2={19} y2={12} />
                    <polyline points="12 5 19 12 12 19" />
                  </svg>
                </button>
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
        .material-row:hover { background: rgba(39,39,42,0.8); }
        .note-card:hover { border-color: #52525b; }
      `}</style>
    </div>
  );
}

// ─── Sub-components ────────────────────────────────────────────────────────────

function ProgressRing({ pct }: { pct: number }) {
  const r = 26;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - pct / 100);
  return (
    <svg width={64} height={64} viewBox="0 0 64 64" className="-rotate-90">
      <circle cx={32} cy={32} r={r} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth={5} />
      <circle cx={32} cy={32} r={r} fill="none" stroke="white" strokeWidth={5}
        strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round"
        style={{ transition: "stroke-dashoffset 0.6s ease" }}
      />
      <text x={32} y={32} dominantBaseline="middle" textAnchor="middle" fill="white"
        fontSize={13} fontWeight={700}
        style={{ transform: "rotate(90deg)", transformOrigin: "32px 32px", fontFamily: "Poppins, sans-serif" }}
      >
        {pct}%
      </text>
    </svg>
  );
}

function MaterialRow({ material }: { material: Material }) {
  return (
    <div className="material-row flex items-center gap-4 px-5 py-3.5 transition-colors cursor-pointer rounded-lg">
      <div className="flex-shrink-0">{FILE_ICON[material.type]}</div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-zinc-200 truncate">{material.name}</p>
        <p className="text-xs text-zinc-600">{material.size} · Uploaded {material.uploadedAt}</p>
      </div>
      <button className="flex-shrink-0 text-zinc-600 hover:text-zinc-300 transition p-1">
        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="7 10 12 15 17 10" />
          <line x1={12} y1={15} x2={12} y2={3} />
        </svg>
      </button>
    </div>
  );
}

function NoteCard({ note }: { note: Note }) {
  return (
    <div className="note-card rounded-xl border border-zinc-800 bg-zinc-900 p-5 space-y-2 cursor-pointer transition-colors">
      <div className="flex items-start justify-between gap-3">
        <h3 className="text-sm font-semibold text-white">{note.title}</h3>
        <span className="text-xs text-zinc-600 flex-shrink-0">{note.createdAt}</span>
      </div>
      <p className="text-xs text-zinc-500 leading-relaxed line-clamp-2">{note.preview}</p>
      <div className="flex flex-wrap gap-1.5 pt-1">
        {note.tags.map((tag) => (
          <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full bg-zinc-800 text-zinc-400 font-medium">
            #{tag}
          </span>
        ))}
      </div>
    </div>
  );
}