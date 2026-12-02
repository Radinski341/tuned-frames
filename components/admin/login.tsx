"use client";

import { useState, type FormEvent } from "react";
import { Camera } from "lucide-react";
import { message, studioPost } from "./client";

export function Login() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError("");
    try {
      await studioPost("login", { email: fields.get("email"), password: fields.get("password") });
      window.location.replace("/admin");
    } catch (failure) {
      setError(message(failure));
      setBusy(false);
    }
  }

  return (
    <main className="studio-login">
      <div className="studio-login-card">
        <a className="studio-logo" href="/"><Camera size={23} aria-hidden /> Mofko Frames</a>
        <h1>Sign in to Studio</h1>
        <form onSubmit={submit} className="studio-stack">
          <label>Email <input name="email" type="email" autoComplete="username" required maxLength={254} /></label>
          <label>Password <input name="password" type="password" autoComplete="current-password" required maxLength={1024} /></label>
          {error && <p className="studio-error" role="alert">{error}</p>}
          <button className="studio-primary" type="submit" disabled={busy}>{busy ? "Signing in…" : "Sign in"}</button>
        </form>
      </div>
    </main>
  );
}
