export default function SaintsLoading() {
  return (
    <main
      role="status"
      aria-label="Loading saints library"
      className="space-y-4 px-5 pt-5 pb-[calc(var(--tabbar-h)+80px+var(--safe-bottom))]"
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
            className="h-3 w-36 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
        </div>
        <div
          className="h-11 w-11 shrink-0 animate-pulse rounded-full"
          style={{ background: 'var(--surface-2)' }}
        />
      </div>

      {/* Sticky search + browse bar */}
      <div
        aria-hidden="true"
        className="-mx-5 space-y-2.5 border-b px-5 pt-2 pb-3"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div
          className="h-11 w-full animate-pulse rounded-2xl border"
          style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
        />
        <div className="flex items-center gap-2">
          <div
            className="h-[52px] flex-1 animate-pulse rounded-2xl"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-11 w-28 shrink-0 animate-pulse rounded-2xl border"
            style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
          />
        </div>
      </div>

      {/* Month accordion header */}
      <div
        aria-hidden="true"
        className="h-12 w-full animate-pulse rounded-2xl border"
        style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
      />

      {/* Compact list cards */}
      <div aria-hidden="true" className="space-y-2.5">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="card-surface flex min-h-[72px] items-center gap-3 p-3">
            <div
              className="h-14 w-14 shrink-0 animate-pulse rounded-2xl"
              style={{ background: 'var(--surface-2)' }}
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div
                className="h-4 w-3/5 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
              <div
                className="h-3 w-4/5 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
              <div
                className="h-3 w-2/5 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
