import Link from "next/link";

/** Switches the Words tab between the list and the graph of all words. */
export function ViewSwitch({ current }: { current: "list" | "graph" }) {
  return (
    <nav aria-label="View" className="inline-flex gap-1">
      {(["list", "graph"] as const).map((view) => (
        <Link
          key={view}
          href={view === "list" ? "/" : "/graph"}
          aria-current={current === view ? "page" : undefined}
          className="chip capitalize aria-[current=page]:bg-ink aria-[current=page]:text-white"
        >
          {view}
        </Link>
      ))}
    </nav>
  );
}
