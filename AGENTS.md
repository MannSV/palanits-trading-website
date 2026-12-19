# Notes for coding assistants (Codex, Claude Code) and developers

Read `README.md` first, then `PROGRESS.md` for current status and decisions.

## Ground rules
- **Never invent business facts.** Use only facts confirmed in `PROGRESS.md` §1 or provided by the owner. Missing items are tracked in `CONTENT_CHECKLIST.md`. Do not add placeholder contact details, certifications, licences, client names, testimonials or statistics.
- The firm trades regulated goods (medicines, medical devices, OTC, nutrition). Never write copy claiming licences, approvals or registrations unless the owner supplies them.
- Keep runtime dependencies at zero: the server uses Node built-ins only.
- No third-party scripts, trackers or CDNs. The CSP in `server/security.mjs` would block them anyway.
- Never use `innerHTML` with user input. Build DOM with `textContent`.
- Secrets live only in environment variables (`.env.example` lists names only).

## Workflow
1. Edit `src/` (never `dist/`, which is generated).
2. `npm run build`, then `npm test`, then `npm run test:e2e` (prefix `NODE_PATH="$(npm root -g)"` if Playwright is global).
3. Update `PROGRESS.md`, and `WEBSITE_TEST_SHEET.md` if behaviour changed.
