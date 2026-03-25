"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

function authHeaders() {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

interface Course {
  id: number;
  title: string;
  created_at: string;
}

interface TopicStat {
  topic: string;
  total: number;
  correct: number;
  accuracy: number;
}

interface StudentStats {
  user_id: number;
  full_name: string | null;
  email: string;
  topic_stats: TopicStat[];
}

interface AggregatedTopic {
  topic: string;
  total: number;
  correct: number;
  accuracy: number;
  studentCount: number;
}

function aggregateStats(students: StudentStats[]): {
  topics: AggregatedTopic[];
  studentsAttempted: number;
  classAverage: number | null;
} {
  const topicMap: Record<string, { total: number; correct: number; studentCount: number }> = {};
  let studentsAttempted = 0;
  let totalAccuracy = 0;

  for (const student of students) {
    if (student.topic_stats.length === 0) continue;
    studentsAttempted++;
    const studentAvg =
      student.topic_stats.reduce((s, t) => s + t.accuracy, 0) / student.topic_stats.length;
    totalAccuracy += studentAvg;

    for (const t of student.topic_stats) {
      if (!topicMap[t.topic]) topicMap[t.topic] = { total: 0, correct: 0, studentCount: 0 };
      topicMap[t.topic].total += t.total;
      topicMap[t.topic].correct += t.correct;
      topicMap[t.topic].studentCount++;
    }
  }

  const topics: AggregatedTopic[] = Object.entries(topicMap)
    .map(([topic, d]) => ({
      topic,
      total: d.total,
      correct: d.correct,
      accuracy: d.total > 0 ? d.correct / d.total : 0,
      studentCount: d.studentCount,
    }))
    .sort((a, b) => a.accuracy - b.accuracy); // worst topics first

  const classAverage = studentsAttempted > 0 ? totalAccuracy / studentsAttempted : null;

  return { topics, studentsAttempted, classAverage };
}

function AccuracyBar({ accuracy }: { accuracy: number }) {
  const pct = Math.round(accuracy * 100);
  const color = accuracy >= 0.7 ? "bg-emerald-500" : accuracy >= 0.4 ? "bg-amber-500" : "bg-red-500";
  const text = accuracy >= 0.7 ? "text-emerald-400" : accuracy >= 0.4 ? "text-amber-400" : "text-red-400";
  return (
    <div className="flex items-center gap-3">
      <div className="flex-1 h-2 rounded-full bg-zinc-800 overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className={`text-xs font-bold w-9 text-right tabular-nums ${text}`}>{pct}%</span>
    </div>
  );
}

export default function TeacherDashboard() {
  const router = useRouter();
  const [courses, setCourses] = useState<Course[]>([]);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [rawStats, setRawStats] = useState<StudentStats[]>([]);
  const [loadingCourses, setLoadingCourses] = useState(true);
  const [loadingStats, setLoadingStats] = useState(false);

  const fetchCourses = useCallback(async () => {
    const headers = authHeaders() as Record<string, string>;
    if (!headers.Authorization) { router.push("/login"); return; }

    try {
      const [meRes, coursesRes] = await Promise.all([
        fetch(`${API_BASE}/auth/me`, { headers }),
        fetch(`${API_BASE}/courses/`, { headers }),
      ]);

      if (meRes.status === 401) {
        localStorage.removeItem("token");
        router.push("/login");
        return;
      }

      const me = meRes.ok ? await meRes.json() : null;
      if (!me?.is_teacher) { router.replace("/dashboard"); return; }

      const data = coursesRes.ok ? await coursesRes.json() : [];
      setCourses(data);
    } catch {
      // silently fail
    } finally {
      setLoadingCourses(false);
    }
  }, [router]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) { router.push("/login"); return; }
    fetchCourses();
  }, [fetchCourses]);

  const handleSelectCourse = async (course: Course) => {
    setSelectedCourse(course);
    setRawStats([]);
    setLoadingStats(true);
    try {
      const res = await fetch(`${API_BASE}/courses/${course.id}/admin-stats`, {
        headers: authHeaders() as Record<string, string>,
      });
      if (res.ok) setRawStats(await res.json());
    } finally {
      setLoadingStats(false);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("full_name");
    router.push("/login");
  };

  const { topics, studentsAttempted, classAverage } = aggregateStats(rawStats);
  const totalEnrolled = rawStats.length;

  return (
    <div className="min-h-screen bg-black text-white flex flex-col" style={{ fontFamily: "'Poppins', sans-serif" }}>
      {/* Header */}
      <header className="h-12 flex items-center px-6 border-b border-zinc-800 bg-zinc-950 shrink-0">
        <span className="text-sm font-bold tracking-wide text-white">StudySynth</span>
        <span className="ml-3 text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30">
          Teacher
        </span>
        <button onClick={handleLogout} className="ml-auto text-xs text-zinc-500 hover:text-zinc-300 transition">
          Log out
        </button>
      </header>

      <div className="flex flex-1 overflow-hidden">
        {/* Sidebar */}
        <aside className="w-60 border-r border-zinc-800 bg-zinc-950 flex flex-col shrink-0 overflow-y-auto">
          <div className="px-4 pt-5 pb-3">
            <p className="text-[10px] font-semibold uppercase tracking-widest text-zinc-500">Courses</p>
          </div>
          {loadingCourses ? (
            <p className="px-4 py-3 text-xs text-zinc-600">Loading…</p>
          ) : courses.length === 0 ? (
            <p className="px-4 py-3 text-xs text-zinc-600">No courses found.</p>
          ) : (
            courses.map((c) => (
              <button
                key={c.id}
                onClick={() => handleSelectCourse(c)}
                className={`w-full text-left px-4 py-3 text-sm transition-colors border-l-2 ${
                  selectedCourse?.id === c.id
                    ? "bg-violet-600/20 text-white border-violet-500"
                    : "text-zinc-400 hover:bg-zinc-800 hover:text-zinc-200 border-transparent"
                }`}
              >
                {c.title}
              </button>
            ))
          )}
        </aside>

        {/* Main */}
        <main className="flex-1 overflow-y-auto px-8 py-8">
          {!selectedCourse ? (
            <div className="flex flex-col items-center justify-center h-full text-center gap-3">
              <p className="text-4xl">📊</p>
              <p className="text-zinc-400 text-sm">Select a course to view class performance.</p>
            </div>
          ) : (
            <div className="max-w-2xl mx-auto space-y-8">
              {/* Title */}
              <div>
                <h1 className="text-2xl font-bold">{selectedCourse.title}</h1>
                <p className="text-sm text-zinc-500 mt-0.5">Class performance overview</p>
              </div>

              {loadingStats ? (
                <div className="flex items-center gap-2 text-zinc-500 text-sm">
                  <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                    <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                  </svg>
                  Loading…
                </div>
              ) : (
                <>
                  {/* Summary cards */}
                  <div className="grid grid-cols-3 gap-4">
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-4">
                      <p className="text-xs text-zinc-500 mb-1">Enrolled</p>
                      <p className="text-2xl font-bold text-white">{totalEnrolled}</p>
                      <p className="text-xs text-zinc-600 mt-0.5">students</p>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-4">
                      <p className="text-xs text-zinc-500 mb-1">Attempted</p>
                      <p className="text-2xl font-bold text-white">{studentsAttempted}</p>
                      <p className="text-xs text-zinc-600 mt-0.5">took a quiz</p>
                    </div>
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900 px-5 py-4">
                      <p className="text-xs text-zinc-500 mb-1">Class Average</p>
                      <p className={`text-2xl font-bold ${
                        classAverage === null ? "text-zinc-600" :
                        classAverage >= 0.7 ? "text-emerald-400" :
                        classAverage >= 0.4 ? "text-amber-400" : "text-red-400"
                      }`}>
                        {classAverage !== null ? `${Math.round(classAverage * 100)}%` : "—"}
                      </p>
                      <p className="text-xs text-zinc-600 mt-0.5">across all topics</p>
                    </div>
                  </div>

                  {/* Topic breakdown */}
                  {topics.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-zinc-700 p-10 text-center">
                      <p className="text-zinc-500 text-sm">No quiz attempts yet in this course.</p>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <h2 className="text-sm font-semibold text-zinc-200">Topic Performance</h2>
                        <p className="text-xs text-zinc-600">sorted by weakest first</p>
                      </div>
                      <div className="rounded-xl border border-zinc-800 bg-zinc-900 divide-y divide-zinc-800 overflow-hidden">
                        {topics.map((t) => (
                          <div key={t.topic} className="px-5 py-4">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm font-medium text-zinc-200">{t.topic}</span>
                              <span className="text-xs text-zinc-500 tabular-nums">
                                {t.correct}/{t.total} correct · {t.studentCount} {t.studentCount === 1 ? "student" : "students"}
                              </span>
                            </div>
                            <AccuracyBar accuracy={t.accuracy} />
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
