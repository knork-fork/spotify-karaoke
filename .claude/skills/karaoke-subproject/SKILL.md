---
name: karaoke-subproject
description: Create a new internal doc (docs/internal/<topic>.md) for a feature or topic, and register it in the root CLAUDE.md topic index. Use when the user wants to document a new topic/subproject so its context lives in one file.
---

# Create a new internal doc for a feature

Goal: all context for one topic lives in a single file, and root `CLAUDE.md` only points to it with a one-line index entry. Sessions on other topics then never load it.

This skill is self-contained. It does not assume any internal docs, template or index already exist in the repo; it creates what is missing.

## Conventions

- **Location:** `docs/internal/<topic>.md`. If the repo already keeps topic docs elsewhere (look for an existing "Topic index" or similar in root `CLAUDE.md`), use that folder instead. If none exists, create `docs/internal/`.
- **Name:** short, lowercase, hyphenated (e.g. `workflows.md`). Not `CLAUDE.md`.
- **Index:** root `CLAUDE.md` has an "Internal docs" section containing a "Topic index", one line per doc:

  `- \`docs/internal/<file>.md\`: <short description of the topic>`

  No status or details in the index; those belong in the doc itself.
- **Read-first rule:** the "Internal docs" section tells sessions to read a topic's doc *before any planning, code reading or editing* on that topic (implementation work included, not only discussion), and not to read docs for other topics. This wording matters: without it sessions skip the docs.

## Steps

Steps 1-2 are read-only. Create, edit or delete nothing until the user has confirmed the plan from step 2.

1. **Investigate.**
   - Read root `CLAUDE.md` and look for an "Internal docs" section / Topic index, and for an existing doc on the topic (if one exists, propose extending it instead of creating another).
   - Search root `CLAUDE.md`, any sub-directory `CLAUDE.md` files and existing topic docs for mentions of the topic (architecture notes, to-dos, future plans, cross-component flows). These are what gets moved.
   - Learn what the code actually does for the topic (routes, controllers, entities, templates, services) and what the user says is planned. If the repo has several independent components, only read those the topic concerns.
   - Read any existing topic doc in the repo to match its style.
2. **Propose, then wait for confirmation.** Tell the user concretely:
   - **Where:** the path of the new doc.
   - **What it will contain:** the sections and the real content for each, including content moved from elsewhere.
   - **What changes in `CLAUDE.md` files:** the exact lines to remove or move, the index line to add, and, if the repo has no "Internal docs" section yet, that it will be created (step 5). Say so if nothing is stripped.

   Apply changes only after the user agrees, adjusting to corrections.
3. **Create the doc** using the structure below, adapted to the topic.
4. **Move, don't copy.** Remove the topic's detail from where it was found so it's described in one place only. Keep nothing in root `CLAUDE.md` except the one-line index entry. Don't delete content that isn't about the topic.
5. **Register it in the index.** In root `CLAUDE.md`:
   - If an "Internal docs" section with a "Topic index" exists, add one line for the doc.
   - If not, create it (near the top, after the project's one-paragraph description) using this shape, adjusting paths if you chose another folder:

     ```
     ## Internal docs

     Topic-specific guidance lives in `docs/internal/` so unrelated sessions aren't cluttered.

     **Before any planning, code reading or editing on a topic in the index below, read its doc first and follow it.** This applies to implementation tasks (UI, endpoints, templates, services), not only to discussion. Don't read docs for other topics.

     ### Topic index

     - `docs/internal/<file>.md`: <short description of the topic>
     ```
   - If the repo has sub-directory `CLAUDE.md` files (separate services/packages), offer to add one line to each relevant one: "**Internal docs:** before working on any topic in the "Internal docs" index in the project-root `CLAUDE.md`, read that topic's doc first, even for small or UI-only changes. Not needed for other work." Add it only if the user agrees.
6. **Tidy.** Re-read root `CLAUDE.md`: no duplicated references to the topic, no stale pointers, no broken paths.
7. **Confirm** to the user that what was proposed in step 2 is what was done, noting any deviation.

## Structure of the new doc

Use this skeleton, replacing every placeholder with real content about the topic. Keep it terse: short one-liners over multi-bullet explanations.

```
# <Topic> (internal guidance)

This file provides guidance to Claude Code (claude.ai/code) when working on anything related to **<topic>**. It is referenced from the root `CLAUDE.md`; all <topic> context lives here so it doesn't clutter unrelated sessions.

## What this is

2-3 lines: what the feature is, which component(s)/service(s) it lives in, stack/how it runs if relevant.

Status: <concept only | placeholder | in progress | implemented>. State honestly what exists. If nothing is built, say so, and tell future sessions not to assume or invent tables, fields, endpoints or names without asking the user.

Separate what is decided (behavior, UI/UX) from what is planned or undecided (technical design).

## Commands

Topic-specific build/run/test/lint commands, or a pointer to where tooling is documented ("Nothing topic-specific"). "None yet" only if genuinely none.

## Definition of done

A <topic> task is done only when:

1. Tests/linters pass, with new or changed behavior covered by tests.
2. The feature works in the running app (check it, don't just assume).
3. This file is updated for anything a future session needs to know (see "Keeping this file current"). Do not touch `README.md`.
4. No secrets committed. If a secret is needed, ask the user where it should live.

## Architecture

Short entries: key files/classes, routes, env vars, data/storage conventions, and non-obvious decisions (the *why*). Prefer pointers to files over descriptions of their contents. "Nothing yet" only if genuinely empty.

## Keeping this file current

**This file is a jumpstart for future sessions, not documentation or version control.** Update it in the same change whenever you add or change a <topic> feature, so the next session doesn't have to re-explore. Specifically:

- Add or adjust the entry in "Architecture" with the key files/classes, routes, env vars, and non-obvious decisions (the *why*, not a file listing).
- Record new commands, scripts, services/ports, env vars, and data/schema conventions (how it is managed and where).
- Remove or correct anything that is no longer true. Replace "nothing yet" placeholders as they get filled in.
- Keep it concise; don't duplicate what the code makes obvious, and don't log history, changelogs or per-task details (that's what git is for). Prefer a pointer to a file over a description of its contents.
- **Default to adding nothing.** Most features (UI behavior, thresholds, prompts, labels, copy, styling) need no entry: a session finds them by reading the code. Only add what a fresh session would get wrong or waste time rediscovering: gotchas, cross-file invariants, env/infra quirks, non-obvious *why*. Before adding a line, ask "would reading the relevant file make this obvious?"; if yes, skip it. Before finishing, re-read the lines you added this task and delete any that fail that test.
- Before finishing any task, re-read this file and ask: would a fresh session be misled by anything here, or missing something it can't cheaply discover? Fix it.
- **Never edit `README.md`**; the user maintains it themselves. Put anything a future session needs in this file instead.
```

Keep the self-updating rules in "Keeping this file current" and "Definition of done": they are what keeps the doc accurate over time. If the repo has its own conventions (e.g. different quality-check command, secrets policy), reflect them in the doc instead of the generic wording.

## Rules

- Make no changes before the user confirms the step 2 plan.
- Don't edit `README.md` while doing this; the doc's own rules cover it afterwards.
- Don't commit unless the user asks.
