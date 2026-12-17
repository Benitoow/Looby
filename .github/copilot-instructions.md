# GitHub Copilot Instructions for Looby

Follow the architecture invariants, TypeScript workspace conventions, and verification workflow defined in [AGENTS.md](../AGENTS.md) and [ARCHITECTURE.md](../ARCHITECTURE.md).

Key rules:
- Write all code, tests, comments, commit messages, and documentation in **English**.
- Keep end-user UI strings localized in `apps/web/src/lib/i18n.ts` (`fr` and `en`).
- Preserve Hub-and-Spoke isolation, single-use `speaking_token` validation, `sanitizeOutputs` boundary redaction, and `projectRoomForViewer` Zero-Leak guarantees.
- Run `npm run typecheck`, `npm test`, and `npm run build` before considering changes ready.
