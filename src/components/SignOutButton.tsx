"use client";

import { createAuthClient } from "better-auth/react";
import { writeKey } from "@/lib/gemini-key";

const authClient = createAuthClient();

export function SignOutButton({ userId }: { userId: string }) {
  async function signOut() {
    await authClient.signOut();
    writeKey(userId, "");
    window.location.assign("/signin");
  }
  return <button className="btn-soft w-full" onClick={signOut}>Sign out</button>;
}
