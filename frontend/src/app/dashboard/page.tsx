"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

function authHeaders() {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

interface Course {
  id: number;
  title: string;
  created_by: number | null;
  created_at: string;
}

interface AvailableCourse {
  id: number;
  title: string;
  created_at: string;
  enrolled: boolean;
  member_count: number;
}

const NAV_ICONS = {
  home: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
      <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <polyline points="9 22 9 12 15 12 15 22" />
    </svg>
  ),
};

export default function DashboardPage() {
  const router = useRouter();

  const [userName, setUserName] = useState<string>("");
  const [enrolledCourses, setEnrolledCourses] = useState<Course[]>([]);
  const [availableCourses, setAvailableCourses] = useState<AvailableCourse[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [newCourseName, setNewCourseName] = useState("");
  const [showNewCourseInput, setShowNewCourseInput] = useState(false);
  const [activeNav, setActiveNav] = useState("home");
  const [addingCourse, setAddingCourse] = useState(false);
  const [courseError, setCourseError] = useState("");
  const [joiningCourseId, setJoiningCourseId] = useState<number | null>(null);

  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const fetchData = useCallback(async () => {
    const headers = authHeaders() as Record<string, string>;
    if (!headers.Authorization) { router.push("/login"); return; }

    try {
      const [enrolledRes, availableRes, meRes] = await Promise.all([
        fetch(`${API_BASE}/courses/`, { headers }),
        fetch(`${API_BASE}/courses/available`, { headers }),
        fetch(`${API_BASE}/auth/me`, { headers }),
      ]);

      if (enrolledRes.status === 401) {
        localStorage.removeItem("token");
        router.push("/login");
        return;
      }

      const [enrolled, available, me] = await Promise.all([
        enrolledRes.ok ? enrolledRes.json() : [],
        availableRes.ok ? availableRes.json() : [],
        meRes.ok ? meRes.json() : null,
      ]);

      if (me?.is_teacher) {
        router.replace("/teacher");
        return;
      }

      setEnrolledCourses(enrolled);
      setAvailableCourses(available);
      if (me) setUserName(me.full_name ?? "there");
    } catch {
      // silently fail
    } finally {
      setLoadingCourses(false);
    }
  }, [router]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) { router.push("/login"); return; }
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
        setShowNewCourseInput(false);
        setCourseError("");
        setSearchQuery(selectedCourse?.title ?? "");
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [selectedCourse]);

  // What shows in the dropdown list
  const query = searchQuery.trim().toLowerCase();
  const filteredAvailable = availableCourses.filter((c) =>
    c.title.toLowerCase().includes(query)
  );

  const handleSelectCourse = (course: Course) => {
    setSelectedCourse(course);
    setSearchQuery(course.title);
    setDropdownOpen(false);
    setShowNewCourseInput(false);
    setCourseError("");
  };

  const handleJoinCourse = async (courseId: number) => {
    setJoiningCourseId(courseId);
    try {
      const res = await fetch(`${API_BASE}/courses/${courseId}/enroll`, {
        method: "POST",
        headers: authHeaders() as Record<string, string>,
      });
      if (res.ok) {
        await fetchData();
        // Select the just-joined course
        const joined = enrolledCourses.find((c) => c.id === courseId);
        if (joined) handleSelectCourse(joined);
      }
    } finally {
      setJoiningCourseId(null);
    }
  };

  const handleAddCourse = async () => {
    const trimmed = newCourseName.trim().toUpperCase();
    if (!trimmed) return;
    if (!/^[A-Za-z0-9]+$/.test(trimmed)) {
      setCourseError("Only letters and numbers allowed (e.g. IE4111)");
      return;
    }

    setAddingCourse(true);
    setCourseError("");
    try {
      const res = await fetch(`${API_BASE}/courses/`, {
        method: "POST",
        headers: authHeaders() as Record<string, string>,
        body: JSON.stringify({ title: trimmed }),
      });

      if (res.ok) {
        const newCourse: Course = await res.json();
        await fetchData();
        handleSelectCourse(newCourse);
        setNewCourseName("");
        setShowNewCourseInput(false);
        setDropdownOpen(false);
      } else {
        const err = await res.json();
        // 409 = already exists → offer to join
        if (res.status === 409) {
          setCourseError("Course already exists. Find it in the list and click Join.");
          setSearchQuery(trimmed);
        } else {
          setCourseError(err.detail ?? "Failed to add course");
        }
      }
    } catch {
      setCourseError("Network error, please try again");
    } finally {
      setAddingCourse(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!selectedCourse) { setUploadError("Please select a course first."); return; }

    const token = localStorage.getItem("token");
    if (!token) { router.push("/login"); return; }

    setUploading(true);
    setUploadError(null);
    try {
      const formData = new FormData();
      formData.append("course_id", String(selectedCourse.id));
      formData.append("title", file.name.replace(/\.[^.]+$/, ""));
      formData.append("file", file);

      const res = await fetch(`${API_BASE}/notes/upload`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      if (res.status === 401) { localStorage.removeItem("token"); router.push("/login"); return; }
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setUploadError(err.detail ?? "Upload failed.");
        return;
      }
      router.push(`/course/${selectedCourse.id}`);
    } catch {
      setUploadError("Network error. Please try again.");
    } finally {
      setUploading(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("full_name");
    router.push("/login");
  };

  const firstName = userName ? userName.split(" ")[0] : "there";

  return (
    <div className="flex min-h-screen bg-black text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>

      {/* Sidebar */}
      <aside className="w-12 flex flex-col items-center py-4 gap-6 border-r border-zinc-800 bg-zinc-950 sticky top-0 h-screen">
        <div className="w-7 h-7 rounded-full bg-linear-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-xs font-bold mb-2">C</div>
        <button
          onClick={() => setActiveNav("home")}
          className={`p-2 rounded-lg transition-all duration-150 ${activeNav === "home" ? "text-white bg-zinc-800" : "text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50"}`}
        >
          {NAV_ICONS.home}
        </button>
        <div className="mt-auto">
          <button
            onClick={() => router.push("/account")}
            className="w-7 h-7 rounded-full bg-linear-to-br from-blue-400 to-cyan-600 border border-zinc-700 flex items-center justify-center text-xs font-bold hover:ring-2 hover:ring-violet-500 transition-all"
          >
            {firstName.charAt(0).toUpperCase()}
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col">
        <header className="h-10 flex items-center px-4 border-b border-zinc-800 bg-zinc-950">
          <span className="text-sm font-semibold tracking-wide">StudySynth</span>
          <button onClick={handleLogout} className="ml-auto text-xs text-zinc-500 hover:text-zinc-300 transition">Log out</button>
        </header>

        <main className="flex-1 flex flex-col items-center justify-center px-4 py-10 animate-fade-in">
          <div className="text-center mb-8">
            <h1 className="text-5xl font-bold">
              <span className="text-transparent bg-clip-text bg-linear-to-r from-violet-400 to-indigo-400">
                Welcome, {firstName}!
              </span>
            </h1>
            <p className="text-zinc-400 text-lg mt-3">Select a course to get started</p>
          </div>

          <div className="w-full max-w-2xl space-y-5">

            {/* ── Course Dropdown ── */}
            <div
              ref={dropdownRef}
              className={`relative rounded-xl border bg-zinc-900 transition-colors duration-150 ${dropdownOpen ? "border-zinc-500" : "border-zinc-700"}`}
            >
              <div className="px-5 pt-4 pb-0 flex items-center justify-between">
                <span className="text-sm text-zinc-400 font-medium">Select Course</span>
                {selectedCourse && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-400 border border-violet-500/30">
                    Enrolled
                  </span>
                )}
              </div>

              <div className="flex items-center gap-3 px-5 pt-2 pb-4">
                <svg className="w-5 h-5 text-zinc-500 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <circle cx={11} cy={11} r={8} /><line x1={21} y1={21} x2={16.65} y2={16.65} />
                </svg>
                <input
                  ref={searchInputRef}
                  type="text"
                  value={searchQuery}
                  placeholder={loadingCourses ? "Loading courses..." : "Search or choose a course..."}
                  onChange={(e) => { setSearchQuery(e.target.value); setSelectedCourse(null); setDropdownOpen(true); setShowNewCourseInput(false); }}
                  onFocus={() => setDropdownOpen(true)}
                  className="flex-1 bg-transparent text-base text-white placeholder-zinc-500 outline-none min-w-0"
                />
                {searchQuery && (
                  <button type="button" onClick={() => { setSearchQuery(""); setSelectedCourse(null); setDropdownOpen(true); searchInputRef.current?.focus(); }} className="text-zinc-500 hover:text-zinc-200 transition shrink-0">
                    <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                      <line x1={18} y1={6} x2={6} y2={18} /><line x1={6} y1={6} x2={18} y2={18} />
                    </svg>
                  </button>
                )}
                <button type="button" onClick={() => setDropdownOpen((v) => !v)} className="shrink-0 text-zinc-400 hover:text-zinc-200 transition">
                  <svg className={`w-5 h-5 transition-transform duration-200 ${dropdownOpen ? "rotate-180" : ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="6 9 12 15 18 9" />
                  </svg>
                </button>
              </div>

              {dropdownOpen && (
                <div className="absolute left-0 right-0 top-full mt-1 z-50 rounded-xl border border-zinc-700 bg-zinc-900 shadow-2xl overflow-hidden animate-dropdown max-h-80 overflow-y-auto">
                  {loadingCourses ? (
                    <p className="px-5 py-4 text-sm text-zinc-500">Loading…</p>
                  ) : filteredAvailable.length === 0 ? (
                    <p className="px-5 py-4 text-sm text-zinc-500 italic">No courses match &ldquo;{searchQuery}&rdquo;</p>
                  ) : (
                    filteredAvailable.map((course) => {
                      const enrolled = enrolledCourses.find((e) => e.id === course.id);
                      const isSelected = selectedCourse?.id === course.id;
                      return (
                        <div
                          key={course.id}
                          className={`flex items-center justify-between px-5 py-3.5 transition-colors ${isSelected ? "bg-indigo-600" : "course-item"}`}
                        >
                          <button
                            type="button"
                            onClick={() => enrolled && handleSelectCourse(enrolled)}
                            className="flex-1 text-left"
                          >
                            <span className={`text-base font-medium ${isSelected ? "text-white" : "text-zinc-200"}`}>{course.title}</span>
                            <span className="ml-2 text-xs text-zinc-500">{course.member_count} member{course.member_count !== 1 ? "s" : ""}</span>
                          </button>
                          {enrolled ? (
                            <span className="text-[10px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-full shrink-0 bg-emerald-500/20 text-emerald-400">
                              Enrolled
                            </span>
                          ) : (
                            <button
                              type="button"
                              disabled={joiningCourseId === course.id}
                              onClick={() => handleJoinCourse(course.id)}
                              className="shrink-0 text-xs font-semibold text-violet-400 hover:text-violet-300 border border-violet-500/30 px-2.5 py-1 rounded-lg transition hover:bg-violet-600/10 disabled:opacity-50"
                            >
                              {joiningCourseId === course.id ? "Joining…" : "Join"}
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}

                  <div className="border-t border-zinc-800">
                    {!showNewCourseInput ? (
                      <button type="button" onClick={() => { setShowNewCourseInput(true); setCourseError(""); }} className="w-full text-left px-5 py-3.5 text-base text-violet-400 hover:bg-zinc-800 flex items-center gap-2 transition-colors">
                        <svg className="w-4 h-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                          <line x1={12} y1={5} x2={12} y2={19} /><line x1={5} y1={12} x2={19} y2={12} />
                        </svg>
                        Create new course
                      </button>
                    ) : (
                      <div className="px-4 py-3 flex flex-col gap-2">
                        <div className="flex gap-2">
                          <input
                            autoFocus
                            type="text"
                            placeholder="e.g. IE4201"
                            value={newCourseName}
                            onChange={(e) => { setNewCourseName(e.target.value); setCourseError(""); }}
                            onKeyDown={(e) => { if (e.key === "Enter") handleAddCourse(); if (e.key === "Escape") { setShowNewCourseInput(false); setCourseError(""); } }}
                            className={`flex-1 bg-zinc-800 text-white text-sm px-4 py-2 rounded-md border outline-none placeholder-zinc-500 transition ${courseError ? "border-red-500" : "border-zinc-700 focus:border-violet-500"}`}
                          />
                          <button type="button" onClick={handleAddCourse} disabled={addingCourse} className="px-4 py-2 bg-violet-600 hover:bg-violet-500 text-white text-sm font-semibold rounded-md transition disabled:opacity-50">
                            {addingCourse ? "…" : "Create"}
                          </button>
                          <button type="button" onClick={() => { setShowNewCourseInput(false); setCourseError(""); }} className="px-3 py-2 text-zinc-400 hover:text-zinc-200 text-sm rounded-md transition">✕</button>
                        </div>
                        {courseError && <p className="text-xs text-red-400 px-1">{courseError}</p>}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

            {selectedCourse && (
              <div className="grid grid-cols-2 gap-5">
                <div className="rounded-xl border border-zinc-700 bg-zinc-900 p-8 flex flex-col items-center gap-4 text-center">
                  <div className="w-16 h-16 rounded-full border border-zinc-600 flex items-center justify-center">
                    <svg className="w-8 h-8 text-zinc-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="17 8 12 3 7 8" /><line x1={12} y1={3} x2={12} y2={15} />
                    </svg>
                  </div>
                  <p className="text-base font-bold text-white">Upload Materials</p>
                  <p className="text-sm text-zinc-500 leading-relaxed">Upload your own PDF notes for this course.</p>
                  <input ref={fileInputRef} type="file" accept=".pdf" className="hidden" onChange={handleFileChange} />
                  <button
                    type="button"
                    disabled={uploading}
                    onClick={() => fileInputRef.current?.click()}
                    className="mt-1 px-6 py-2.5 rounded-lg border border-zinc-600 text-sm text-white hover:bg-zinc-800 transition font-medium disabled:opacity-50"
                  >
                    {uploading ? "Uploading…" : "Browse Files"}
                  </button>
                  {uploadError && <p className="text-xs text-red-400">{uploadError}</p>}
                </div>

                <div className="rounded-xl border border-zinc-700 bg-zinc-900 p-8 flex flex-col items-center gap-4 text-center">
                  <div className="w-16 h-16 rounded-full border border-zinc-600 flex items-center justify-center">
                    <svg className="w-8 h-8 text-zinc-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" /><path d="M19 10v2a7 7 0 0 1-14 0v-2" /><line x1={12} y1={19} x2={12} y2={23} /><line x1={8} y1={23} x2={16} y2={23} />
                    </svg>
                  </div>
                  <p className="text-base font-bold text-white">Record Live Audio</p>
                  <p className="text-sm text-zinc-500 leading-relaxed">Record lectures or voice with AI transcription</p>
                  <button type="button" className="mt-1 px-6 py-2.5 rounded-lg border border-zinc-600 text-sm text-white hover:bg-zinc-800 transition font-medium">Start Recording</button>
                </div>
              </div>
            )}

            {/* Course Page button */}
            <button
              type="button"
              onClick={() => { if (selectedCourse) router.push(`/course/${selectedCourse.id}`); }}
              className={`w-full py-3.5 rounded-xl border text-sm font-bold transition ${
                selectedCourse
                  ? "border-[#977DFF] bg-[#977DFF]/10 text-[#977DFF] hover:bg-[#977DFF]/20 cursor-pointer"
                  : "border-zinc-700 text-zinc-500 cursor-not-allowed"
              }`}
            >
              {selectedCourse ? `${selectedCourse.title} — Course Page` : "Select a course to continue"}
            </button>
          </div>
        </main>
      </div>

      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap');
        body { font-family: 'Poppins', sans-serif; background: #000; }
        @keyframes fade-in {
          from { opacity: 0; transform: translateY(10px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in { animation: fade-in 0.4s ease both; }
        @keyframes dropdown {
          from { opacity: 0; transform: translateY(-6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .animate-dropdown { animation: dropdown 0.15s ease both; }
        .course-item:hover {
          background: linear-gradient(90deg, #000000 0%, rgba(155,129,255,0.5) 50%);
          color: #ffffff;
          transition: background 180ms ease, color 120ms ease;
        }
      `}</style>
    </div>
  );
}
