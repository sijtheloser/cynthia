export default function HomePage() {
  return (
    <div className="app-shell px-5 py-10">
      <header className="flex items-center justify-between border-b pb-5" style={{ borderColor: 'var(--line)' }}>
        <div className="flex items-center gap-3">
          <span
            className="grid h-10 w-10 place-items-center rounded-xl text-sm font-bold"
            style={{ background: 'var(--royal)', color: 'var(--gold)' }}
            aria-hidden="true"
          >
            ✝
          </span>
          <span className="font-serif-display text-2xl font-semibold tracking-tight" style={{ color: 'var(--ink)' }}>
            SAINTLY
          </span>
        </div>
        <span className="eyebrow">Foundation</span>
      </header>

      <main className="mt-8 space-y-6">
        <section className="space-y-3">
          <p className="eyebrow">Catholic Devotional Companion</p>
          <h1 className="font-serif-display text-4xl font-medium leading-tight" style={{ color: 'var(--ink)' }}>
            Walk with a saint today.
          </h1>
          <p className="text-base leading-relaxed" style={{ color: 'var(--ink-soft)' }}>
            Saint of the Day, Morning &amp; Evening Daily Prayers, the searchable Saints Library, and nine-day Novenas —
            crafted in Marian Royal Blue and Heavenly Gold.
          </p>
        </section>

        <section className="card-surface p-5 space-y-3">
          <p className="eyebrow">Four Offerings</p>
          <ul className="space-y-2.5 text-sm" style={{ color: 'var(--ink-soft)' }}>
            <li>
              <strong style={{ color: 'var(--ink)' }}>Saint of the Day:</strong> Discover a different saint every day with
              feast days and inspiring stories.
            </li>
            <li>
              <strong style={{ color: 'var(--ink)' }}>Daily Prayers:</strong> Morning prayers, evening prayers, and
              Catholic devotions.
            </li>
            <li>
              <strong style={{ color: 'var(--ink)' }}>Saints Library:</strong> Search saints by name, feast day, and
              patronage.
            </li>
            <li>
              <strong style={{ color: 'var(--ink)' }}>Novenas &amp; Devotions:</strong> Explore novenas and prayers for
              different saints.
            </li>
          </ul>
        </section>
      </main>
    </div>
  );
}
