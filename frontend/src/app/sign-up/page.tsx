"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api/v1";

export default function CreateAccountPage() {
  const router = useRouter();
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Client-side validation
    if (!form.name.trim() || !form.email.trim() || !form.password) {
      setError("Please fill in all fields.");
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (form.password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }

    setIsLoading(true);

    try {
      const res = await fetch(`${API_BASE}/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.email.trim(),
          password: form.password,
          full_name: form.name.trim(),
        }),
      });

      if (res.status === 409) {
        setError("An account with this email already exists.");
        return;
      }

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data?.detail ?? "Something went wrong. Please try again.");
        return;
      }

      // Registration successful — now auto-login
      const loginRes = await fetch(`${API_BASE}/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: form.email.trim(),
          password: form.password,
        }),
      });

      if (loginRes.ok) {
        const loginData = await loginRes.json();
        localStorage.setItem("token", loginData.access_token);
        router.push("/dashboard");
      } else {
        // Registration worked but auto-login failed — send to login page
        router.push("/login");
      }

    } catch {
      setError("Unable to reach the server. Please check your connection.");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-black flex items-center justify-center px-4">
      <div aria-hidden className="pointer-events-none fixed inset-0 flex items-center justify-center">
        <div className="h-[600px] w-[600px] rounded-full bg-white/[0.03] blur-3xl" />
      </div>

      <div className="relative w-full max-w-md space-y-8 animate-fade-in py-10">
        <h1 className="text-center text-4xl font-bold tracking-tight text-white">
          Create Account
        </h1>

        <form onSubmit={handleSubmit} className="space-y-4" noValidate>

          {/* Error banner */}
          {error && (
            <div className="flex items-start gap-3 rounded-md border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-400 animate-shake">
              <ErrorIcon className="h-4 w-4 mt-0.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <FloatingInput
            id="name"
            name="name"
            label="Full Name"
            type="text"
            autoComplete="name"
            value={form.name}
            onChange={handleChange}
            hasError={!!error}
          />

          <FloatingInput
            id="email"
            name="email"
            label="Email"
            type="email"
            autoComplete="email"
            value={form.email}
            onChange={handleChange}
            hasError={!!error}
          />

          <FloatingInput
            id="password"
            name="password"
            label="Password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            value={form.password}
            onChange={handleChange}
            hasError={!!error}
            rightSlot={
              <ToggleButton visible={showPassword} onToggle={() => setShowPassword((v) => !v)} />
            }
          />

          <FloatingInput
            id="confirmPassword"
            name="confirmPassword"
            label="Confirm Password"
            type={showConfirm ? "text" : "password"}
            autoComplete="new-password"
            value={form.confirmPassword}
            onChange={handleChange}
            hasError={!!error && form.password !== form.confirmPassword}
            rightSlot={
              <ToggleButton visible={showConfirm} onToggle={() => setShowConfirm((v) => !v)} />
            }
          />

          <div className="pt-4">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full rounded-md bg-white py-3.5 text-sm font-semibold text-black tracking-wide transition-all duration-200 hover:bg-zinc-100 active:scale-[0.98] disabled:opacity-70 flex items-center justify-center gap-2"
            >
              {isLoading ? (
                <>
                  <SpinnerIcon className="h-4 w-4 animate-spin" />
                  Creating…
                </>
              ) : "Create Account"}
            </button>
          </div>

          <p className="text-center text-sm text-zinc-500">
            Already have an account?{" "}
            <a href="/login" className="text-[#7ca1ff] underline underline-offset-2 transition hover:text-zinc-300">
              Sign In
            </a>
          </p>
        </form>
      </div>

      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap');
        body { font-family: 'Poppins', sans-serif; }
        @keyframes fade-in {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in { animation: fade-in 0.5s ease both; }
        @keyframes shake {
          0%, 100% { transform: translateX(0); }
          20%       { transform: translateX(-6px); }
          40%       { transform: translateX(6px); }
          60%       { transform: translateX(-4px); }
          80%       { transform: translateX(4px); }
        }
        .animate-shake { animation: shake 0.4s ease both; }
      `}</style>
    </main>
  );
}

/* ── Floating Label Input ─────────────────────────────────── */

interface FloatingInputProps {
  id: string;
  name: string;
  label: string;
  type: string;
  autoComplete?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  rightSlot?: React.ReactNode;
  hasError?: boolean;
}

function FloatingInput({ id, name, label, type, autoComplete, value, onChange, rightSlot, hasError }: FloatingInputProps) {
  return (
    <div className="relative">
      <label htmlFor={id} className="absolute -top-2.5 left-3 bg-black px-1 text-xs font-medium text-zinc-400 tracking-wide">
        {label}
      </label>
      <input
        id={id}
        name={name}
        type={type}
        autoComplete={autoComplete}
        value={value}
        onChange={onChange}
        className={`w-full rounded-md border bg-transparent px-4 py-3.5 pr-12 text-sm text-white placeholder-transparent outline-none transition-all duration-200 focus:ring-1 ${
          hasError
            ? "border-red-500/60 focus:border-red-400 focus:ring-red-400/30"
            : "border-zinc-700 focus:border-zinc-400 focus:ring-zinc-400/40"
        }`}
      />
      {rightSlot && (
        <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center justify-center">
          {rightSlot}
        </div>
      )}
    </div>
  );
}

function ToggleButton({ visible, onToggle }: { visible: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={visible ? "Hide" : "Show"}
      className="flex h-7 w-7 items-center justify-center rounded-full border border-zinc-600 bg-zinc-900 text-zinc-400 transition hover:border-zinc-400 hover:text-zinc-200"
    >
      {visible ? <EyeOffIcon className="h-3.5 w-3.5" /> : <EyeIcon className="h-3.5 w-3.5" />}
    </button>
  );
}

function ErrorIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <circle cx={12} cy={12} r={10} /><line x1={12} y1={8} x2={12} y2={12} /><line x1={12} y1={16} x2={12.01} y2={16} />
    </svg>
  );
}

function EyeIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" /><circle cx={12} cy={12} r={3} />
    </svg>
  );
}

function EyeOffIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
      <line x1={1} y1={1} x2={23} y2={23} />
    </svg>
  );
}

function SpinnerIcon({ className }: { className?: string }) {
  return (
    <svg className={className} fill="none" viewBox="0 0 24 24">
      <circle className="opacity-25" cx={12} cy={12} r={10} stroke="currentColor" strokeWidth={4} />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
    </svg>
  );
}