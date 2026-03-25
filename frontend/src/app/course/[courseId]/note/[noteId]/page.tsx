"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import dynamic from "next/dynamic";
import { useQuery } from "@tanstack/react-query";
import { fetchNote as apiFetchNote } from "../../../../../lib/api";

const MarkdownContent = dynamic(() => import("../../MarkdownContent"), { ssr: false });
const PdfViewer = dynamic(() => import("./PdfViewer"), { ssr: false });

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

function authHeaders() {
  const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function NotePage({
  params,
}: {
  params: Promise<{ courseId: string; noteId: string }>;
}) {
  const router = useRouter();
  const { courseId: rawCourse, noteId: rawNote } = use(params);
  const courseId = parseInt(rawCourse, 10);
  const noteId = parseInt(rawNote, 10);

  const [summary, setSummary] = useState<string | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const { data: note, isLoading: loadingNote, isError: noteError } = useQuery({
    queryKey: ["note", noteId],
    queryFn: () => apiFetchNote(noteId),
  });

  // Auth guard
  useEffect(() => {
    if (typeof window !== "undefined" && !localStorage.getItem("token")) {
      router.push("/login");
    }
  }, [router]);

  // Redirect on note not found
  useEffect(() => {
    if (noteError) router.push(`/course/${courseId}`);
  }, [noteError, courseId, router]);

  const handleGenerateSummary = async () => {
    setLoadingSummary(true);
    setSummaryError(null);
    try {
      const res = await fetch(`${API_BASE}/notes/${noteId}/summary`, {
        headers: authHeaders() as Record<string, string>,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setSummaryError(err.detail ?? "Failed to generate summary.");
        return;
      }
      setSummary((await res.json()).content);
    } catch {
      setSummaryError("Network error. Please try again.");
    } finally {
      setLoadingSummary(false);
    }
  };

  if (loadingNote) {
    return (
      <div className="min-h-screen bg-black flex items-center justify-center">
        <svg className="w-6 h-6 text-zinc-500 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
          <path d="M21 12a9 9 0 1 1-6.219-8.56" />
        </svg>
      </div>
    );
  }

  if (!note) return null;

  return (
    <div className="h-screen overflow-hidden bg-black text-white flex flex-col" style={{ fontFamily: "'Poppins', sans-serif" }}>
      {/* Header */}
      <header className="h-10 flex items-center px-4 border-b border-zinc-800 bg-zinc-950 shrink-0 gap-3">
        <button
          onClick={() => router.push(`/course/${courseId}?tab=notes`)}
          className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-zinc-300 transition"
        >
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <line x1={19} y1={12} x2={5} y2={12} /><polyline points="12 19 5 12 12 5" />
          </svg>
          Back
        </button>
        <span className="text-zinc-700">/</span>
        <span className="text-xs text-zinc-400 truncate">{note.title}</span>
        <span className="ml-auto text-sm font-semibold tracking-wide text-white">StudySynth</span>
      </header>

      {/* Split view — each side scrolls independently */}
      <div className="flex flex-1 min-h-0">

        {/* Left — PDF viewer */}
        <div className="flex-1 border-r border-zinc-800 bg-zinc-900 min-h-0 overflow-y-auto">
          {note.s3_url ? (
            <PdfViewer noteId={note.id} />
          ) : (
            <div className="flex items-center justify-center h-full text-zinc-600 text-sm">
              No PDF available.
            </div>
          )}
        </div>

        {/* Right — Summary */}
        <div className="w-105 shrink-0 flex flex-col min-h-0 bg-zinc-950">
          <div className="px-6 py-4 border-b border-zinc-800 shrink-0">
            <h2 className="text-sm font-semibold text-white">AI Summary</h2>
            <p className="text-xs text-zinc-500 mt-0.5">{note.title}</p>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-6 py-5">
            {summary ? (
              <MarkdownContent content={summary} />
            ) : summaryError ? (
              <div className="space-y-4">
                <p className="text-sm text-red-400">{summaryError}</p>
                <button onClick={handleGenerateSummary} className="px-4 py-2 rounded-lg border border-zinc-600 text-sm text-white hover:bg-zinc-800 transition">
                  Try again
                </button>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-4 text-center pt-10">
                <span className="text-4xl">✨</span>
                <div>
                  <p className="text-sm font-medium text-zinc-300">No summary yet</p>
                  <p className="text-xs text-zinc-600 mt-1">Generate an AI summary of this note.</p>
                </div>
                <button
                  onClick={handleGenerateSummary}
                  disabled={loadingSummary}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-lg bg-violet-600 hover:bg-violet-500 text-sm font-semibold text-white transition disabled:opacity-50"
                >
                  {loadingSummary ? (
                    <>
                      <svg className="w-4 h-4 animate-spin" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                        <path d="M21 12a9 9 0 1 1-6.219-8.56" />
                      </svg>
                      Generating…
                    </>
                  ) : "Generate Summary"}
                </button>
              </div>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}
