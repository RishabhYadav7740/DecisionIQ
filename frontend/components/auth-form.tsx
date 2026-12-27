"use client";
import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Brand } from "./brand";
import { Button } from "./ui/button";
import { authConfigured, browserAuth } from "@/lib/supabase";

const headings = { login: "Log in to DecisionIQ", register: "Create your account", reset: "Reset your password", update: "Choose a new password" };
export function AuthForm({ mode, callbackFailed }: { mode: keyof typeof headings; callbackFailed: boolean }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(callbackFailed ? "This sign-in link has expired or could not be verified." : "");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") || "");
    const password = String(data.get("password") || "");
    setBusy(true); setMessage(""); setError("");
    try {
      const auth = browserAuth().auth;
      const callback = new URL("/auth/callback", location.origin);
      if (mode === "register") {
        const { error, data } = await auth.signUp({ email, password, options: { emailRedirectTo: callback.href } });
        if (error) throw error;
        if (data.session) router.replace("/workspace");
        else setMessage("Check your email to confirm your account.");
      } else if (mode === "reset") {
        callback.searchParams.set("flow", "recovery");
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo: callback.href });
        if (error) throw error;
        setMessage("If an account exists for this address, a password reset link has been sent.");
      } else if (mode === "update") {
        const { error } = await auth.updateUser({ password });
        if (error) throw error;
        router.replace("/workspace");
      } else {
        const { error } = await auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.replace("/workspace");
      }
    } catch (err) { setError(err instanceof Error ? err.message : "Authentication failed."); }
    finally { setBusy(false); }
  }
  return <main className="auth-page"><Brand /><section className="panel auth-panel">
    <h1>{headings[mode]}</h1>
    {!authConfigured && <div className="callout">Private accounts require a configured Supabase project. <Link href="/demo">Open the demo</Link>.</div>}
    {error && <div className="callout callout-error" role="alert">{error}</div>}
    {message && <div className="callout callout-success" role="status">{message}</div>}
    <form className="form-stack" onSubmit={submit}>
      {mode !== "update" && <label>Email address<input name="email" type="email" autoComplete="email" required /></label>}
      {mode !== "reset" && <label>Password<input name="password" type="password" minLength={mode === "login" ? undefined : 8} autoComplete={mode === "login" ? "current-password" : "new-password"} required /></label>}
      {mode === "login" && <Link className="text-link" href="/auth/reset">Forgot password?</Link>}
      <Button type="submit" disabled={busy || !authConfigured}>{busy ? "Please wait…" : { login: "Log in", register: "Create account", reset: "Send reset link", update: "Save password" }[mode]}</Button>
    </form>
    <div className="auth-switch">{mode === "login" ? <>New to DecisionIQ? <Link href="/auth/register">Create an account</Link></> : <Link href="/auth/login">Back to log in</Link>}</div>
  </section><Link href="/" className="back-link"><ArrowLeft size={16} /> Back to home</Link></main>;
}
