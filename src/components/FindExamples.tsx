"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

export function FindExamples({ id }: { id: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function find() {
    setBusy(true);
    setError("");
    try {
      await api(`/api/words/${id}/examples`, "POST");
      router.refresh();
    } catch (caught) {
      setError((caught as Error).message);
    }
    setBusy(false);
  }

  return (
    <div className="space-y-2">
      <button className="btn-soft w-full" onClick={find} disabled={busy}>
        {busy ? "Finding…" : "Find example sentences"}
      </button>
      {error && <p role="alert" className="text-bad">{error}</p>}
    </div>
  );
}
