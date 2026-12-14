export default function TodayLoading() {
  return (
    <main
      role="status"
      aria-label="Loading today's saint"
      className="space-y-6 px-5 pt-5 pb-[calc(var(--tabbar-h)+32px+var(--safe-bottom))]"
    >
      <span className="sr-only">Loading today&apos;s saint…</span>

      {/* Header + greeting */}
      <div aria-hidden="true" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div
              className="h-10 w-10 shrink-0 animate-pulse rounded-xl"
              style={{ background: 'var(--surface-2)' }}
            />
            <div className="space-y-1.5">
              <div
                className="h-4 w-20 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
              <div
                className="h-3 w-32 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
            </div>
          </div>
          <div
            className="h-11 w-11 shrink-0 animate-pulse rounded-full"
            style={{ background: 'var(--surface-2)' }}
          />
        </div>

        <div className="space-y-2">
          <div
            className="h-3 w-28 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-8 w-4/5 animate-pulse rounded-lg"
            style={{ background: 'var(--surface-2)' }}
          />
        </div>
      </div>

      {/* Quick daily prayer bar */}
      <div
        aria-hidden="true"
        className="card-surface flex min-h-[60px] items-center gap-3.5 px-4 py-3.5"
      >
        <div
          className="h-11 w-11 shrink-0 animate-pulse rounded-2xl"
          style={{ background: 'var(--surface-2)' }}
        />
        <div className="min-w-0 flex-1 space-y-2">
          <div
            className="h-3 w-24 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-4 w-2/3 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
        </div>
      </div>

      {/* 4:5 Hero card */}
      <div aria-hidden="true" className="card-surface overflow-hidden">
        <div
          className="aspect-[4/5] w-full animate-pulse"
          style={{ background: 'var(--surface-2)' }}
        />
        <div className="space-y-3 p-5">
          <div
            className="h-6 w-3/4 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-4 w-full animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-4 w-5/6 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
        </div>
      </div>

      {/* Upcoming feast rows */}
      <div aria-hidden="true" className="space-y-3">
        <div
          className="h-5 w-40 animate-pulse rounded"
          style={{ background: 'var(--surface-2)' }}
        />
        {Array.from({ length: 3 }, (_, index) => (
          <div
            key={index}
            className="card-surface flex items-center gap-3.5 p-3.5"
          >
            <div
              className="h-14 w-14 shrink-0 animate-pulse rounded-2xl"
              style={{ background: 'var(--surface-2)' }}
            />
            <div className="min-w-0 flex-1 space-y-2">
              <div
                className="h-4 w-1/2 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
              <div
                className="h-3 w-1/3 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
