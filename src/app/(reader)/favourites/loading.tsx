export default function FavouritesLoading() {
  return (
    <main
      role="status"
      aria-label="Loading favourites"
      className="space-y-5 px-5 pt-5 pb-[calc(var(--tabbar-h)+32px+var(--safe-bottom))]"
    >
      <span className="sr-only">Loading favourites…</span>

      {/* Header */}
      <div aria-hidden="true" className="flex items-start justify-between gap-3">
        <div className="space-y-2">
          <div
            className="h-3 w-24 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-8 w-40 animate-pulse rounded-lg"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-3 w-48 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
        </div>
        <div
          className="h-11 w-11 shrink-0 animate-pulse rounded-full"
          style={{ background: 'var(--surface-2)' }}
        />
      </div>

      {/* Saved saint cards */}
      <div aria-hidden="true" className="space-y-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="card-surface space-y-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-3.5">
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
              <div
                className="h-11 w-11 shrink-0 animate-pulse rounded-full"
                style={{ background: 'var(--surface-2)' }}
              />
            </div>

            <div className="flex gap-2">
              <div
                className="h-11 flex-1 animate-pulse rounded-full"
                style={{ background: 'var(--surface-2)' }}
              />
              <div
                className="h-11 flex-1 animate-pulse rounded-full"
                style={{ background: 'var(--surface-2)' }}
              />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}
