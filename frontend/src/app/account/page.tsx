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

interface Me {
  id: number;
  email: string;
  full_name: string;
  created_at: string;
}

export default function AccountPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [user, setUser] = useState<Me | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchMe = useCallback(async () => {
    const res = await fetch(`${API_BASE}/auth/me`, { headers: authHeaders() });
    if (res.status === 401) {
      localStorage.removeItem("token");
      router.push("/login");
      return;
    }
    if (res.ok) {
      const data: Me = await res.json();
      setUser(data);
    }
  }, [router]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token) { router.push("/login"); return; }
    fetchMe();
  }, [fetchMe]);

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("full_name");
    router.push("/login");
  };

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAvatarUrl(URL.createObjectURL(file));
  };

  const handleCopy = () => {
    if (!user) return;
    navigator.clipboard.writeText(String(user.id));
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const initials = user?.full_name ? user.full_name.charAt(0).toUpperCase() : "?";

  return (
    <div className="flex min-h-screen bg-[#111111] text-white" style={{ fontFamily: "'Poppins', sans-serif" }}>

      {/* Sidebar */}
      <aside className="w-12 flex flex-col items-center py-4 gap-6 border-r border-zinc-800 bg-zinc-950 sticky top-0 h-screen">
        <div className="w-7 h-7 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-xs font-bold mb-2">C</div>
        <button onClick={() => router.push("/dashboard")} className="p-2 rounded-lg text-zinc-500 hover:text-zinc-300 hover:bg-zinc-800/50 transition-all">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5">
            <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
            <polyline points="9 22 9 12 15 12 15 22" />
          </svg>
        </button>
        <div className="mt-auto">
          <button
            onClick={() => router.push("/account")}
            className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-400 to-cyan-600 border border-zinc-700 flex items-center justify-center text-xs font-bold hover:ring-2 hover:ring-violet-500 transition-all"
          >
            {initials}
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col">
        <header className="h-10 flex items-center px-5 border-b border-zinc-800 bg-zinc-950">
          <span className="text-sm font-semibold text-zinc-300">Settings</span>
        </header>

        <main className="flex-1 flex items-center justify-center animate-fade-in">
          <div style={{ width: 320 }} className="space-y-5">

            {/* Avatar */}
            <div className="flex flex-col items-center gap-2">
              <button type="button" onClick={() => fileInputRef.current?.click()} className="relative group">
                <div className="w-20 h-20 max-w-[80px] max-h-[80px] rounded-full overflow-hidden bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center text-2xl font-bold text-white ring-4 ring-zinc-800 group-hover:ring-violet-500/40 transition-all">
                  {avatarUrl
                    ? <img src={avatarUrl} alt="avatar" className="w-full h-full object-cover" />
                    : initials
                  }
                </div>
                <div className="absolute inset-0 rounded-full bg-black/55 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <svg className="w-5 h-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                    <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                    <circle cx={12} cy={13} r={4} />
                  </svg>
                </div>
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" className="hidden" onChange={handleImageChange} />
              <button type="button" onClick={() => fileInputRef.current?.click()} className="text-[10px] text-zinc-500 hover:text-zinc-300 transition">
                Change photo
              </button>
            </div>

            {/* Divider */}
            <div className="border-t border-zinc-800" />

            {/* Fields */}
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <p className="text-[9px] font-semibold uppercase tracking-widest text-zinc-500">Display Name</p>
                  <div className="rounded-md px-2.5 py-2 text-xs text-zinc-300 bg-zinc-900 border border-zinc-800 cursor-default">
                    {user?.full_name ?? "—"}
                  </div>
                </div>
                <div className="space-y-1">
                  <p className="text-[9px] font-semibold uppercase tracking-widest text-zinc-500">Email Address</p>
                  <div className="rounded-md px-2.5 py-2 text-xs text-zinc-400 bg-zinc-900 border border-zinc-800 truncate cursor-default">
                    {user?.email ?? "—"}
                  </div>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-[9px] font-semibold uppercase tracking-widest text-zinc-500">Account ID</p>
                <div className="rounded-md px-2.5 py-2 text-xs text-zinc-400 bg-zinc-900 border border-zinc-800 flex items-center justify-between gap-2">
                  <span className="font-mono truncate cursor-default">{user ? `#${user.id}` : "—"}</span>
                  <button type="button" onClick={handleCopy} title="Copy" className="text-zinc-600 hover:text-zinc-300 transition flex-shrink-0">
                    {copied ? (
                      <svg className="w-3 h-3 text-green-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="20 6 9 17 4 12" />
                      </svg>
                    ) : (
                      <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                        <rect x={9} y={9} width={13} height={13} rx={2} ry={2} />
                        <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                      </svg>
                    )}
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <p className="text-[9px] font-semibold uppercase tracking-widest text-zinc-500">Member Since</p>
                <div className="rounded-md px-2.5 py-2 text-xs text-zinc-400 bg-zinc-900 border border-zinc-800 cursor-default">
                  {user ? new Date(user.created_at).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "—"}
                </div>
              </div>
            </div>

            {/* Divider */}
            <div className="border-t border-zinc-800" />

            {/* Sign out */}
            <div className="space-y-2">
              <p className="text-sm font-bold text-white">Account</p>
              <button type="button" onClick={handleLogout} className="flex items-center gap-2 text-xs text-red-400 hover:text-red-300 transition">
                <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1={21} y1={12} x2={9} y2={12} />
                </svg>
                Sign Out of Account
              </button>
            </div>

          </div>
        </main>
      </div>

      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap');
        body { font-family: 'Poppins', sans-serif; background: #111111; }
        @keyframes fade-in {
          from { opacity: 0; transform: translateY(8px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in { animation: fade-in 0.3s ease both; }
      `}</style>
    </div>
  );
}