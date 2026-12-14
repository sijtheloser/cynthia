export default function SaintDetailLoading() {
  return (
    <main
      role="status"
      aria-label="Loading saint details"
      className="pb-[calc(var(--tabbar-h)+32px+var(--safe-bottom))]"
    >
      <span className="sr-only">Loading saint details…</span>

      {/* Hero image block */}
      <div
        aria-hidden="true"
        className="h-[min(56dvh,440px)] w-full animate-pulse"
        style={{ background: 'var(--surface-2)' }}
      />

      {/* Rounded content sheet */}
      <div
        aria-hidden="true"
        className="relative z-10 -mt-5 space-y-6 rounded-t-[24px] px-5 pt-6"
        style={{ background: 'var(--bg)' }}
      >
        <div className="space-y-3">
          <div
            className="h-6 w-36 animate-pulse rounded-full"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-8 w-3/4 animate-pulse rounded-lg"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-4 w-2/3 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
        </div>

        {/* Facts card */}
        <div
          className="card-surface divide-y px-4"
          style={{ borderColor: 'var(--line)' }}
        >
          {Array.from({ length: 3 }, (_, index) => (
            <div
              key={index}
              className="flex items-center justify-between gap-4 py-3.5"
              style={{ borderColor: 'var(--line)' }}
            >
              <div
                className="h-3 w-20 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
              <div
                className="h-4 w-32 animate-pulse rounded"
                style={{ background: 'var(--surface-2)' }}
              />
            </div>
          ))}
        </div>

        {/* Paragraphs */}
        <div className="space-y-3">
          <div
            className="h-6 w-48 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-4 w-full animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-4 w-11/12 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
          <div
            className="h-4 w-4/5 animate-pulse rounded"
            style={{ background: 'var(--surface-2)' }}
          />
        </div>
      </div>
    </main>
  );
}
