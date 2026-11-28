---
name: handoff
description: >-
  Read-only plain-English briefing of root `handoff.md` using the `humanizer`
  skill. Outputs only what is done, what is to check, and what is next to do.
  Reads only `handoff.md` and edits nothing. Use when the user invokes `/handoff`,
  asks to run the handoff skill, or asks what is inside `handoff.md`. Do NOT use
  when the user asks to implement, execute, commit, or update `handoff.md`.
---

# Handoff briefing (read-only)

Read `<workspace>/handoff.md` and give a short, plain-English update using the `humanizer` skill.

## Boundaries

- Read **only** `<workspace>/handoff.md` fresh from disk with `read_file` (plus `humanizer`'s `SKILL.md` if not yet loaded in this session). Do not read any other repo file.
- Edit **nothing** and run **nothing**: never call `write_file`, `edit_file`, `run_command`, `invoke_subagent`, `run_workflow`, or `exit_plan_mode`, and never use `humanizer`'s File mode.
- If `handoff.md` is missing, say so in one sentence and stop.

## Output format

Output **only** these three sections, with 1 to 3 short plain-English sentences under each (roughly 60 to 110 words total):

```markdown
## What is done
<what has been built so far and whether the latest work is already committed or still uncommitted>

## What is to check
<what the user needs to review, test in the browser, or approve right now, or "Nothing waiting for review right now." if clean>

## What is next to do
<what feature or milestone comes next, described by what it does for people using the app>
```

## Style rules (`humanizer` Embedded mode)

- Include nothing outside those three sections: no pre-reading list, no intro line, and no sign-off or follow-up question.
- Write in plain everyday English: leave out file paths, commit hashes, terminal commands, database table names, and developer jargon unless the user explicitly asks for them.
- Run the text through `humanizer` (**Embedded mode**, returning only the final output): no em or en dashes (`—`, `–`), no "not X, but Y" contrasts, no decorative bold-label bullets, no forced triads, and no stock AI buzzwords.
