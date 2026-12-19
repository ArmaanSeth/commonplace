/** Shown at once while a page loads, so a tap visibly does something. */
export default function Loading() {
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-5 pt-6 sm:pt-12" aria-busy="true" aria-label="Loading">
      <div className="h-10 w-48 rounded-xl bg-line motion-safe:animate-pulse" />
      <div className="h-14 rounded-full bg-line/70 motion-safe:animate-pulse" />
      <div className="sheet divide-y divide-line">
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="space-y-2 px-5 py-4 sm:px-7">
            <div className="h-6 w-32 rounded-lg bg-line motion-safe:animate-pulse" />
            <div className="h-4 w-3/4 rounded-lg bg-line/70 motion-safe:animate-pulse" />
          </div>
        ))}
      </div>
    </div>
  );
}
