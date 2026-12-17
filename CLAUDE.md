# CLAUDE.md

Read and follow [AGENTS.md](./AGENTS.md) as the primary source of truth for repository architecture, invariants, language policy, and commands.

## Quick Reference

- **Architecture:** [ARCHITECTURE.md](./ARCHITECTURE.md)
- **Workspaces:** `packages/shared`, `apps/server`, `apps/web`
- **Verify before completion:**
  ```bash
  npm run typecheck && npm test && npm run build
  ```
- **Critical rules:**
  - Keep all code, comments, docs, commits, and GitHub content strictly in **English**.
  - Add UI copy to `apps/web/src/lib/i18n.ts` for both `fr` and `en`.
  - Never break Zero-Leak viewer projections (`projectRoomForViewer`), `sanitizeOutputs` redaction, or speaking-token replay protection.
