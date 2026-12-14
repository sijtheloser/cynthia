export default function SaintsLoading() {
  return (
    <main
      role="status"
      aria-label="Loading saints library"
      className="space-y-5 px-5 pt-5 pb-[calc(var(--tabbar-h)+32px+var(--safe-bottom))]"
    >
      <span className="sr-only">Loading saints library…</span>

      {/* Header */}
      <div aria-hidden="true" className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <div
            className="h-3 w-24 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-8 w-44 animate-pulse rounded-lg"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-3 w-56 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
        </div>
        <div
          className="h-11 w-11 shrink-0 animate-pulse rounded-full"
          style={{ background: 'var(--surface-2)' }}
        />
      </div>

      {/* Search bar */}
      <div
        aria-hidden="true"
        className="h-12 w-full animate-pulse rounded-2xl border"
        style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
      />

      {/* Filter chips */}
      <div aria-hidden="true" className="flex gap-2 overflow-hidden">
        {Array.from({ length: 6 }, (_, index) => (
          <div
            key={index}
            className="h-11 w-16 shrink-0 animate-pulse rounded-full border"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--line)' }}
          />
        ))}
      </div>

      {/* List cards */}
      <div aria-hidden="true" className="space-y-3">
        {Array.from({ length: 5 }, (_, index) => (
          <div
            key={index}
            className="card-surface flex items-start gap-3.5 p-4"
          >
            <div
              className="h-16 w-16 shrink-0 animate-pulse rounded-2xl"
              style={{ background: 'var(--surface-2)' }}
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div
                className="h-5 w-3/5 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
              <div
                className="h-3 w-2/5 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
              <div
                className="h-3 w-4/5 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
