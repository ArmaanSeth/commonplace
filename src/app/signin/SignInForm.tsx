"use client";

import { createAuthClient } from "better-auth/react";
import { useState } from "react";

const authClient = createAuthClient();

export function SignInForm({ google, oauthError }: { google: boolean; oauthError?: string }) {
  const [isNew, setIsNew] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(
    oauthError === "account_not_linked"
      ? "An account with this email already exists. Sign in with your password."
      : oauthError
        ? "Google sign-in didn't work. Please try again."
        : "",
  );

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email"));
    const password = String(form.get("password"));
    setBusy(true);
    setError("");
    const result = isNew
      ? await authClient.signUp.email({ email, password, name: String(form.get("name")) })
      : await authClient.signIn.email({ email, password });
    if (result.error) {
      setError(result.error.message || "Something went wrong. Please try again.");
      setBusy(false);
    } else {
      window.location.assign("/");
    }
  }

  return (
    <div className="space-y-4">
      {google && (
        <>
          <button
            type="button"
            className="btn-soft w-full"
            onClick={() => authClient.signIn.social({ provider: "google", callbackURL: "/", errorCallbackURL: "/signin" })}
          >
            Continue with Google
          </button>
          <p className="text-center text-muted">or use email</p>
        </>
      )}
      <form onSubmit={submit} className="space-y-3">
        {isNew && <input className="field" name="name" placeholder="Your name" autoComplete="name" required />}
        <input className="field" name="email" type="email" placeholder="Email" autoComplete="email" required />
        <input
          className="field"
          name="password"
          type="password"
          placeholder={isNew ? "Password (8+ characters)" : "Password"}
          autoComplete={isNew ? "new-password" : "current-password"}
          minLength={8}
          required
        />
        {error && <p role="alert" className="text-bad">{error}</p>}
        <button className="btn w-full" disabled={busy}>
          {isNew ? "Create account" : "Sign in"}
        </button>
      </form>
      <button type="button" className="link w-full" onClick={() => { setIsNew(!isNew); setError(""); }}>
        {isNew ? "I already have an account" : "Create a new account"}
      </button>
    </div>
  );
}
