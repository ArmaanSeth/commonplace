/** A page heading with its content, in the app's single column. */
export function Page({ title, aside, children }: { title?: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-5 pt-6 sm:pt-12">
      {(title || aside) && (
        <header className="flex items-baseline justify-between gap-4">
          {title && <h1 className="font-serif text-4xl font-normal tracking-tight">{title}</h1>}
          {aside && <div className="min-w-0 truncate text-right text-sm text-muted">{aside}</div>}
        </header>
      )}
      {children}
    </div>
  );
}
