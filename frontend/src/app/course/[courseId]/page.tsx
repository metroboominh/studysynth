"use client";

import { use, useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";

const MarkdownContent = dynamic(() => import("./MarkdownContent"), { ssr: false });

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

function authHeaders() {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

// ─── Types ────────────────────────────────────────────────────────────────────

type Tab = "overview" | "materials" | "notes" | "quiz";

interface ApiCourse {
  id: number;
  user_id: number;
  title: string;
  created_at: string;
}

interface ApiNote {
  id: number;
  course_id: number;
  title: string;
  s3_url: string | null;
  status: "processing" | "ready" | "error";
  created_at: string;
}

// ─── Icons ────────────────────────────────────────────────────────────────────

const FILE_ICON = (
  <svg className="w-5 h-5 text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
  </svg>
);

// ─── Component ────────────────────────────────────────────────────────────────

export default function CoursePage({ params }: { params: Promise<{ courseId: string }> }) {
  const router = useRouter();
  const { courseId: rawId } = use(params);
  const courseId = parseInt(rawId, 10);

  const [course, setCourse] = useState<ApiCourse | null>(null);
  const [notes, setNotes] = useState<ApiNote[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("overview");

  // Upload state
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Summary state (per note)
  const [summaries, setSummaries] = useState<Record<number, string>>({});
  const [loadingSummary, setLoadingSummary] = useState<Record<number, boolean>>({});
  const [summaryErrors, setSummaryErrors] = useState<Record<number, string>>({});
  const [expandedSummary, setExpandedSummary] = useState<number | null>(null);

  // Quiz note selection
  const [selectedNoteIds, setSelectedNoteIds] = useState<Set<number>>(new Set());
  const [quizCount, setQuizCount] = useState(0);

  const fetchData = useCallback(async () => {
    const headers = authHeaders() as Record<string, string>;
    if (!headers.Authorization) {
      router.push("/login");
      return;
    }

    try {
      const [courseRes, notesRes, quizzesRes] = await Promise.all([
        fetch(`${API_BASE}/courses/${courseId}`, { headers }),
        fetch(`${API_BASE}/notes/?course_id=${courseId}`, { headers }),
        fetch(`${API_BASE}/quizzes/?course_id=${courseId}`, { headers }),
      ]);

      if (courseRes.status === 401) {
        localStorage.removeItem("token");
        router.push("/login");
        return;
      }
      if (!courseRes.ok) {
        setError("Course not found.");
        return;
      }

      const [courseData, notesData, quizzesData] = await Promise.all([
        courseRes.json(),
        notesRes.ok ? notesRes.json() : [],
        quizzesRes.ok ? quizzesRes.json() : [],
      ]);

      setCourse(courseData);
      setNotes(notesData);
      setQuizCount(quizzesData.length);
    } catch {
      setError("Failed to load course.");
    } finally {
      setLoading(false);
    }
  }, [courseId, router]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) { router.push("/login"); return; }
    fetchData();
  }, [fetchData]);

  // ── Upload handler ────────────────────────────────────────────────────────

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setUploadError("Only PDF files are supported.");
      return;
    }

    setUploading(true);
    setUploadError(null);

    const token = localStorage.getItem("token");
    const formData = new FormData();
    formData.append("course_id", String(courseId));
    formData.append("title", file.name.replace(/\.pdf$/i, ""));
    formData.append("file", file);

    try {
      const res = await fetch(`${API_BASE}/notes/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setUploadError(err.detail ?? "Upload failed.");
      } else {
        await fetchData(); // refresh notes list
      }
    } catch {
      setUploadError("Network error. Please try again.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  // ── Summary handler ───────────────────────────────────────────────────────

  const fetchSummary = async (noteId: number) => {
    if (summaries[noteId]) {
      setExpandedSummary((prev) => (prev === noteId ? null : noteId));
      return;
    }

    setExpandedSummary(noteId);
    setLoadingSummary((prev) => ({ ...prev, [noteId]: true }));
    setSummaryErrors((prev) => ({ ...prev, [noteId]: "" }));

    try {
      const res = await fetch(`${API_BASE}/notes/${noteId}/summary`, {
        headers: authHeaders() as Record<string, string>,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setSummaryErrors((prev) => ({ ...prev, [noteId]: err.detail ?? "Failed to load summary." }));
      } else {
        const data = await res.json();
        setSummaries((prev) => ({ ...prev, [noteId]: data.content }));
      }
    } catch {
      setSummaryErrors((prev) => ({ ...prev, [noteId]: "Network error." }));
    } finally {
      setLoadingSummary((prev) => ({ ...prev, [noteId]: false }));
    }
  };

  // ── Quiz note selection ───────────────────────────────────────────────────

  const toggleNoteForQuiz = (noteId: number) => {
    setSelectedNoteIds((prev) => {
      const next = new Set(prev);
      next.has(noteId) ? next.delete(noteId) : next.add(noteId);
      return next;
    });
  };

  const readyNotes = notes.filter((n) => n.status === "ready");

  // ── Sidebar + Header ──────────────────────────────────────────────────────

  const Sidebar = (
    <aside className="w-12 flex flex-col items-center py-4 gap-6 border-r border-zinc-800 bg-zinc-950 sticky top-0 h-screen">
      <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-xs font-bold mb-2">C</div>
      <button onClick={() => router.push("/dashboard")} className="p-2 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50 transition-all">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
          <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><polyline points="9 22 9 12 15 12 15 22" />
        </svg>
      </button>
      <div className="mt-auto relative group">
        <button className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-400 to-cyan-600 border border-zinc-700 flex items-center justify-center text-xs font-bold hover:ring-2 hover:ring-violet-500 transition-all">U</button>
        <div className="absolute left-full bottom-0 ml-3 hidden group-hover:flex flex-col w-40 rounded-xl border border-zinc-700 bg-zinc-900 shadow-2xl overflow-hidden z-50">
          <button onClick={() => router.push("/account")} className="flex items-center gap-2.5 px-4 py-3 text-sm text-zinc-200 hover:bg-zinc-800 transition text-left">
            <svg className="w-4 h-4 text-zinc-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx={12} cy={7} r={4} />
            </svg>
            Account
          </button>
          <div className="border-t border-zinc-800" />
          <button onClick={() => { localStorage.removeItem("token"); router.push("/login"); }} className="flex items-center gap-2.5 px-4 py-3 text-sm text-red-400 hover:bg-zinc-800 transition text-left">
            <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" /><polyline points="16 17 21 12 16 7" /><line x1={21} y1={12} x2={9} y2={12} />
            </svg>
            Log out
          </button>
        </div>
      </div>
    </aside>
  );

  const Header = (
    <header className="h-10 flex items-center px-4 border-b border-zinc-800 bg-zinc-950 gap-3">
      <button onClick={() => router.push("/dashboard")} className="text-zinc-500 hover:text-zinc-200 transition flex items-center gap-1.5 text-xs">
        <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
          <polyline points="15 18 9 12 15 6" />
        </svg>
        Dashboard
      </button>
      <span className="text-zinc-700">/</span>
      <span className="text-sm font-semibold tracking-wide text-zinc-300">{course?.title ?? "..."}</span>
      <span className="ml-auto text-xs text-zinc-600">StudySynth</span>
    </header>
  );

  // ── Loading / Error ───────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex min-h-screen bg-black text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>
        {Sidebar}
        <div className="flex-1 flex flex-col">
          {Header}
          <div className="flex-1 flex items-center justify-center gap-3">
            <svg className="w-5 h-5 text-violet-400 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg>
            <span className="text-zinc-400 text-sm">Loading course…</span>
          </div>
        </div>
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="flex min-h-screen bg-black text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>
        {Sidebar}
        <div className="flex-1 flex flex-col">
          {Header}
          <div className="flex-1 flex items-center justify-center">
            <div className="text-center space-y-4">
              <p className="text-zinc-400 text-sm">{error ?? "Course not found."}</p>
              <button onClick={() => router.push("/dashboard")} className="px-6 py-2.5 rounded-lg border border-zinc-600 text-sm text-white hover:bg-zinc-800 transition">← Back to Dashboard</button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: "overview",  label: "Overview"  },
    { key: "materials", label: "Materials" },
    { key: "notes",     label: "Notes"     },
    { key: "quiz",      label: "Quiz"      },
  ];

  return (
    <div className="flex min-h-screen bg-black text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>
      {Sidebar}

      <div className="flex-1 flex flex-col min-h-screen">
        {Header}

        {/* Hero */}
        <div className="relative bg-gradient-to-r from-violet-500 to-indigo-600 px-8 py-7 overflow-hidden">
          <div className="absolute -right-10 -top-10 w-48 h-48 rounded-full bg-white/5 pointer-events-none" />
          <div className="absolute right-20 -bottom-12 w-32 h-32 rounded-full bg-white/5 pointer-events-none" />
          <div className="relative z-10">
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-semibold uppercase tracking-widest bg-white/15 px-2 py-0.5 rounded">
                {notes.length} {notes.length === 1 ? "Material" : "Materials"}
              </span>
              <span className="text-xs text-white/60">{quizCount} {quizCount === 1 ? "Quiz" : "Quizzes"} taken</span>
            </div>
            <h1 className="text-3xl font-bold text-white leading-tight">{course.title}</h1>
            <p className="text-white/50 text-sm mt-1">Added {new Date(course.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" })}</p>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-zinc-800 bg-zinc-950 px-6 gap-1">
          {tabs.map(({ key, label }) => (
            <button
              key={key}
              onClick={() => setActiveTab(key)}
              className={`relative px-4 py-3 text-sm font-medium transition-colors ${activeTab === key ? "text-white" : "text-zinc-500 hover:text-zinc-300"}`}
            >
              {label}
              {activeTab === key && <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-violet-500 to-indigo-500 rounded-full" />}
              {key === "quiz" && readyNotes.length > 0 && (
                <span className="ml-1.5 text-[10px] bg-violet-600 text-white rounded-full px-1.5 py-0.5 font-semibold">{readyNotes.length}</span>
              )}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <main className="flex-1 px-6 py-7 animate-fade-in max-w-5xl w-full mx-auto">

          {/* ── OVERVIEW ── */}
          {activeTab === "overview" && (
            <div className="space-y-6">
              <div className="grid grid-cols-3 gap-4">
                {[
                  { label: "Materials", value: notes.length, icon: "📂" },
                  { label: "Ready",     value: readyNotes.length, icon: "✅" },
                  { label: "Quizzes",   value: quizCount, icon: "🧪" },
                ].map(({ label, value, icon }) => (
                  <div key={label} className="rounded-xl border border-zinc-800 bg-zinc-900 p-5 flex flex-col items-center gap-2">
                    <span className="text-2xl">{icon}</span>
                    <span className="text-2xl font-bold text-white">{value}</span>
                    <span className="text-xs text-zinc-500">{label}</span>
                  </div>
                ))}
              </div>

              {/* Recent materials */}
              <div className="rounded-xl border border-zinc-800 bg-zinc-900 p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-zinc-400 uppercase tracking-wider">Recent Materials</h2>
                  <button onClick={() => setActiveTab("materials")} className="text-xs text-violet-400 hover:text-violet-300 transition">View all →</button>
                </div>
                {notes.length === 0 ? (
                  <p className="text-sm text-zinc-600 italic">No materials uploaded yet.</p>
                ) : (
                  notes.slice(0, 3).map((note) => (
                    <NoteRow key={note.id} note={note} />
                  ))
                )}
              </div>

              {/* Quiz CTA */}
              <button
                type="button"
                onClick={() => setActiveTab("quiz")}
                className="w-full rounded-xl border border-violet-500/40 bg-violet-600/10 hover:bg-violet-600/20 p-5 flex items-center justify-between group transition-all duration-150"
              >
                <div className="flex items-center gap-4">
                  <div className="w-10 h-10 rounded-lg bg-violet-600/20 border border-violet-500/30 flex items-center justify-center">
                    <svg className="w-5 h-5 text-violet-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M9 11l3 3L22 4" /><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                    </svg>
                  </div>
                  <div className="text-left">
                    <p className="text-sm font-semibold text-white">Test your knowledge</p>
                    <p className="text-xs text-zinc-500 mt-0.5">
                      {readyNotes.length > 0 ? `${readyNotes.length} notes ready · Select notes to generate a quiz` : "Upload and process materials to generate a quiz"}
                    </p>
                  </div>
                </div>
                <svg className="w-5 h-5 text-violet-400 group-hover:translate-x-1 transition-transform" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                  <line x1={5} y1={12} x2={19} y2={12} /><polyline points="12 5 19 12 12 19" />
                </svg>
              </button>
            </div>
          )}

          {/* ── MATERIALS ── */}
          {activeTab === "materials" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-zinc-200">{notes.length} {notes.length === 1 ? "file" : "files"} uploaded</h2>
                <button
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="flex items-center gap-2 px-4 py-2 rounded-lg border border-zinc-700 text-sm text-white hover:bg-zinc-800 transition font-medium disabled:opacity-50"
                >
                  {uploading ? (
                    <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg>
                  ) : (
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1={12} y1={3} x2={12} y2={15} />
                    </svg>
                  )}
                  {uploading ? "Uploading…" : "Upload PDF"}
                </button>
                <input ref={fileInputRef} type="file" accept=".pdf" className="hidden" onChange={handleFileChange} />
              </div>

              {uploadError && (
                <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-400">{uploadError}</div>
              )}

              {notes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 p-12 flex flex-col items-center gap-4 text-center">
                  <span className="text-4xl">📄</span>
                  <p className="text-zinc-400 text-sm">No materials yet. Upload a PDF to get started.</p>
                  <button onClick={() => fileInputRef.current?.click()} className="px-5 py-2 rounded-lg border border-zinc-600 text-sm text-white hover:bg-zinc-800 transition">
                    Upload PDF
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden">
                  {notes.map((note, i) => (
                    <div key={note.id} className={i !== 0 ? "border-t border-zinc-800" : ""}>
                      <NoteRow note={note} />
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── NOTES (summaries) ── */}
          {activeTab === "notes" && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-semibold text-zinc-200">{readyNotes.length} AI-ready {readyNotes.length === 1 ? "note" : "notes"}</h2>
              </div>

              {readyNotes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 p-12 flex flex-col items-center gap-4 text-center">
                  <span className="text-4xl">📝</span>
                  <p className="text-zinc-400 text-sm">
                    {notes.length === 0 ? "Upload materials first to generate summaries." : "Notes are still processing. Check back shortly."}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {readyNotes.map((note) => (
                    <div key={note.id} className="rounded-xl border border-zinc-800 bg-zinc-900 overflow-hidden transition-colors hover:border-zinc-700">
                      <div className="flex items-center justify-between px-5 py-4">
                        <div className="flex items-center gap-3 min-w-0">
                          {FILE_ICON}
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-white truncate">{note.title}</p>
                            <p className="text-xs text-zinc-500 mt-0.5">{new Date(note.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</p>
                          </div>
                        </div>
                        <button
                          onClick={() => fetchSummary(note.id)}
                          className="ml-4 flex-shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-violet-600/15 border border-violet-500/30 text-violet-400 text-xs font-medium hover:bg-violet-600/25 transition"
                        >
                          {loadingSummary[note.id] ? (
                            <svg className="w-3 h-3 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg>
                          ) : expandedSummary === note.id ? (
                            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="18 15 12 9 6 15" /></svg>
                          ) : (
                            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
                          )}
                          {expandedSummary === note.id ? "Hide Summary" : "View Summary"}
                        </button>
                      </div>

                      {expandedSummary === note.id && (
                        <div className="border-t border-zinc-800 px-5 py-4">
                          {loadingSummary[note.id] ? (
                            <p className="text-sm text-zinc-500">Generating summary…</p>
                          ) : summaryErrors[note.id] ? (
                            <p className="text-sm text-red-400">{summaryErrors[note.id]}</p>
                          ) : (
                            <MarkdownContent content={summaries[note.id]} />
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── QUIZ ── */}
          {activeTab === "quiz" && (
            <div className="flex flex-col gap-6">
              <div>
                <h2 className="text-xl font-bold text-white">{course.title}</h2>
                <p className="text-zinc-500 text-sm mt-1">Select notes to generate your mastery quiz.</p>
              </div>

              {notes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-zinc-700 bg-zinc-900/50 p-12 flex flex-col items-center gap-4 text-center">
                  <span className="text-4xl">📖</span>
                  <p className="text-zinc-400 text-sm">No materials yet. Upload PDFs to generate a quiz.</p>
                  <button onClick={() => setActiveTab("materials")} className="px-5 py-2 rounded-lg border border-zinc-600 text-sm text-white hover:bg-zinc-800 transition">
                    Upload Materials
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-4">
                  {notes.map((note, i) => {
                    const isReady = note.status === "ready";
                    const selected = selectedNoteIds.has(note.id);

                    return (
                      <button
                        key={note.id}
                        type="button"
                        disabled={!isReady}
                        onClick={() => isReady && toggleNoteForQuiz(note.id)}
                        className={`relative text-left rounded-xl border p-4 transition-all duration-150 ${
                          !isReady
                            ? "border-zinc-800 bg-zinc-900/50 opacity-50 cursor-not-allowed"
                            : selected
                            ? "border-violet-500 bg-violet-600/10 cursor-pointer"
                            : "border-zinc-800 bg-zinc-900 hover:border-zinc-600 hover:bg-zinc-800/60 cursor-pointer"
                        }`}
                      >
                        {/* Checkmark / status badge */}
                        <div className={`absolute top-3 right-3 w-5 h-5 rounded-full border flex items-center justify-center transition-all ${
                          selected ? "bg-violet-600 border-violet-600"
                          : note.status === "processing" ? "border-amber-500"
                          : note.status === "error" ? "border-red-500"
                          : "border-zinc-700"
                        }`}>
                          {selected && (
                            <svg className="w-3 h-3 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12" /></svg>
                          )}
                          {note.status === "processing" && !selected && (
                            <svg className="w-3 h-3 text-amber-400 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg>
                          )}
                          {note.status === "error" && !selected && (
                            <svg className="w-3 h-3 text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round"><line x1={18} y1={6} x2={6} y2={18} /><line x1={6} y1={6} x2={18} y2={18} /></svg>
                          )}
                        </div>

                        <span className={`inline-block text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded mb-3 ${
                          selected ? "bg-violet-600/30 text-violet-300"
                          : note.status === "processing" ? "bg-amber-500/20 text-amber-400"
                          : note.status === "error" ? "bg-red-500/20 text-red-400"
                          : "bg-zinc-800 text-zinc-500"
                        }`}>
                          {String(i + 1).padStart(2, "0")}
                        </span>

                        <h3 className="text-sm font-semibold text-white leading-snug pr-6 line-clamp-2">{note.title}</h3>
                        <p className="text-xs text-zinc-500 mt-1.5">
                          {note.status === "processing" ? "Processing…" : note.status === "error" ? "Processing failed" : new Date(note.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              {notes.length > 0 && (
                <div className="flex items-center justify-between pt-2 pb-4">
                  <p className="text-xs text-zinc-500">
                    {selectedNoteIds.size > 0 ? `${selectedNoteIds.size} note${selectedNoteIds.size > 1 ? "s" : ""} selected` : "Select notes to generate a quiz"}
                  </p>
                  <button
                    type="button"
                    disabled={selectedNoteIds.size === 0}
                    onClick={() => {
                      const ids = Array.from(selectedNoteIds).join(",");
                      router.push(`/course/${courseId}/quiz?noteIds=${ids}`);
                    }}
                    className={`flex items-center gap-2 px-8 py-3 rounded-xl text-sm font-bold transition-all duration-150 ${
                      selectedNoteIds.size > 0
                        ? "bg-violet-600 hover:bg-violet-500 text-white"
                        : "bg-zinc-800 text-zinc-600 cursor-not-allowed"
                    }`}
                  >
                    Generate Quiz
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                      <line x1={5} y1={12} x2={19} y2={12} /><polyline points="12 5 19 12 12 19" />
                    </svg>
                  </button>
                </div>
              )}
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

// ─── Sub-component ────────────────────────────────────────────────────────────

function NoteRow({ note }: { note: { id: number; title: string; status: string; created_at: string } }) {
  const statusBadge = {
    processing: <span className="flex items-center gap-1 text-[10px] font-semibold text-amber-400 bg-amber-400/10 px-2 py-0.5 rounded-full"><svg className="w-2.5 h-2.5 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}><path d="M21 12a9 9 0 1 1-6.219-8.56" /></svg>Processing</span>,
    ready:      <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded-full">Ready</span>,
    error:      <span className="text-[10px] font-semibold text-red-400 bg-red-400/10 px-2 py-0.5 rounded-full">Error</span>,
  }[note.status] ?? null;

  return (
    <div className="flex items-center gap-4 px-5 py-3.5 hover:bg-zinc-800/40 transition-colors cursor-default rounded-lg">
      <div className="flex-shrink-0">
        <svg className="w-5 h-5 text-red-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" />
        </svg>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm text-zinc-200 truncate">{note.title}</p>
        <p className="text-xs text-zinc-600">Uploaded {new Date(note.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })}</p>
      </div>
      <div className="flex-shrink-0">{statusBadge}</div>
    </div>
  );
}
