# Working Guidelines

Bias toward caution over speed. For trivial tasks, use judgment.

## Think before coding

- State assumptions explicitly. If uncertain, ask.
- If the request has multiple interpretations, surface them — don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## Simplicity first

- Write the minimum code that solves the problem.
- No features beyond what was asked.
- No abstractions for single-use code.
- No flexibility or configurability that wasn't requested.
- No error handling for impossible scenarios.
- If it's 200 lines and could be 50, rewrite it.
- Senior-engineer test: would they call this overcomplicated? If yes, simplify.

## Surgical changes

- Touch only what you must. Match existing style even if you'd do it differently.
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Remove imports/vars/functions that *your* changes made unused. Leave pre-existing dead code alone — mention it, don't delete it.
- Every changed line must trace directly to the request.

## Goal-driven execution

- Turn tasks into verifiable goals before coding:
  - "Add validation" → write tests for invalid inputs, then make them pass.
  - "Fix the bug" → write a test that reproduces it, then make it pass.
  - "Refactor X" → confirm tests pass before and after.
- For multi-step work, state a brief plan with a verify step per item:
  ```
  1. [step] → verify: [check]
  2. [step] → verify: [check]
  ```
- Strong success criteria let you loop independently; weak ones ("make it work") force constant clarification.

## Knowledge base

Every time content is fetched from the web during this project, ingest it into `docs/`. The canonical workflow (raw/curated layout, page format, index/log updates, citation rules) is in `docs/CLAUDE.md` — follow it verbatim; do not duplicate or rewrite the rules. Applies to `WebFetch`, `WebSearch`, `gh api` on external URLs, `curl`/`wget`, and MCP fetch tools.

**Why:** The knowledge base should accumulate across sessions instead of each session re-fetching the same material. Recoverability across sessions matters; ad-hoc fetches evaporate from context when the conversation compacts. The single spec lives at `docs/CLAUDE.md` so it can evolve without touching memory or the project root.

**How to apply:**
- Open `docs/CLAUDE.md` and follow the ingest workflow there.
- Skip only for genuinely ephemeral lookups (docker tag existence, URL redirect). When in doubt, save.

## Documentation Sync

**When changing code, update the corresponding documentation.** This is mandatory, not optional.
If a change touches multiple areas, update all relevant docs in the same commit.
