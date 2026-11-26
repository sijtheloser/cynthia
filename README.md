# SAINTLY

A mobile-first Catholic devotional Progressive Web App (**Saint of the Day**, **Daily Prayers**, **Saints Library**, and **Novenas & Devotions**) with a built-in `/admin` CMS and passwordless authentication.

- Confirmed intent: [docs/intent/saintly.md](docs/intent/saintly.md)
- Technical spec: [docs/spec/saintly-v1.md](docs/spec/saintly-v1.md)
- Implementation plan & tasks: [tasks/plan.md](tasks/plan.md) · [tasks/todo.md](tasks/todo.md)
- Archived static prototype: [prototype/README.md](prototype/README.md)

## Quick Start

```bash
cp .env.example .env.local
npm install
npx supabase start
npx supabase db push
npm run seed
npm run dev
```

## Verification Commands

```bash
npm run lint
npm run typecheck
npm test
npm run build
```
