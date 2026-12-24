export default function PrayersLoading() {
  return (
    <main
      role="status"
      aria-label="Loading prayers"
      className="space-y-4 px-5 pt-5 pb-[calc(var(--tabbar-h)+80px+var(--safe-bottom))]"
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
          <div
            className="h-3 w-52 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
        </div>
        <div
          className="h-11 w-11 shrink-0 animate-pulse rounded-full"
          style={{ background: 'var(--surface-2)' }}
        />
      </div>

      {/* Sticky 3-tab bar + search */}
      <div
        aria-hidden="true"
        className="-mx-5 space-y-2.5 border-b px-5 pt-2 pb-3"
        style={{ background: 'var(--bg)', borderColor: 'var(--line)' }}
      >
        <div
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
        <div
          className="h-11 w-full animate-pulse rounded-2xl border"
          style={{ background: 'var(--surface)', borderColor: 'var(--line)' }}
        />
      </div>

      {/* Inset grouped prayer card */}
      <div aria-hidden="true" className="space-y-2.5">
        <div
          className="h-6 w-36 animate-pulse rounded"
          style={{ background: 'var(--surface-2)' }}
        />
        <div className="card-surface overflow-hidden">
          <ul className="[&>li+li]:border-t [&>li+li]:border-[var(--line)]">
            {Array.from({ length: 4 }, (_, index) => (
              <li
                key={index}
                className="flex min-h-[60px] items-center justify-between gap-3 px-4 py-3"
              >
                <div className="min-w-0 flex-1 space-y-2">
                  <div
                    className="h-4 w-3/5 animate-pulse rounded"
                    style={{ background: 'var(--surface-2)' }}
                  />
                  <div
                    className="h-3 w-2/5 animate-pulse rounded"
                    style={{ background: 'var(--surface-2)' }}
                  />
                </div>
                <div
                  className="h-4 w-4 shrink-0 animate-pulse rounded-full"
                  style={{ background: 'var(--surface-2)' }}
                />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </main>
  );
}
