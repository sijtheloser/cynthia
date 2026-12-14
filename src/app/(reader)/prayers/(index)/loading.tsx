export default function PrayersLoading() {
  return (
    <main
      role="status"
      aria-label="Loading prayers"
      className="space-y-5 px-5 pt-5 pb-[calc(var(--tabbar-h)+32px+var(--safe-bottom))]"
    >
      <span className="sr-only">Loading prayers…</span>

      {/* Header */}
      <div aria-hidden="true" className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <div
            className="h-3 w-28 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-8 w-36 animate-pulse rounded-lg"
            style={{ background: 'var(--surface-2)' }}
          />
        </div>
        <div
          className="h-11 w-11 shrink-0 animate-pulse rounded-full"
          style={{ background: 'var(--surface-2)' }}
        />
      </div>

      {/* 3-tab bar */}
      <div
        aria-hidden="true"
        className="grid grid-cols-3 gap-1.5 rounded-2xl p-1"
        style={{ background: 'var(--surface-2)' }}
      >
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="h-11 animate-pulse rounded-xl"
            style={{ background: 'var(--surface)' }}
          />
        ))}
      </div>

      {/* Prayer cards */}
      <div aria-hidden="true" className="space-y-3">
        {Array.from({ length: 4 }, (_, index) => (
          <div
            key={index}
            className="card-surface flex min-h-[68px] items-center justify-between gap-3 p-4"
          >
            <div className="min-w-0 flex-1 space-y-2">
              <div
                className="h-3 w-24 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
              <div
                className="h-5 w-3/4 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
            </div>
            <div
              className="h-5 w-5 shrink-0 animate-pulse rounded-full"
              style={{ background: 'var(--surface-2)' }}
            />
          </div>
        ))}
      </div>
    </main>
  );
}
