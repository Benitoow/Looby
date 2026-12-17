# Contributing to Looby

Thank you for your interest in contributing to **Looby**!

## Development Setup

Requirements: Node.js `>= 20` and `npm`. No Docker or external database is required.

```bash
git clone https://github.com/Benitoow/Looby.git
cd Looby
npm install
npm run dev
```

The Fastify backend listens on `http://127.0.0.1:3001` and the Vite frontend on `http://localhost:5173`.

## Language & Style Standards

- All code, comments, tests, commit messages, PR descriptions, and documentation must be written in **English**.
- User-facing UI strings belong in `apps/web/src/lib/i18n.ts` (maintaining both `fr` and `en`).
- Follow [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`, `chore:`).

## Verification Before Opening a PR

Run the full verification suite locally:

```bash
npm run typecheck
npm test
npm run build
```

Read [AGENTS.md](./AGENTS.md) and [ARCHITECTURE.md](./ARCHITECTURE.md) before modifying the Dispatcher, Privacy Airlock, or `looby.v1` protocol schemas.
