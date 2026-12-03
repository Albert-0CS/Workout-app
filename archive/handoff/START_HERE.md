# Start here

Snapshot prepared November 21, 2026 (America/Chicago), after the library rotation rollout completed. This archive contains the complete project file snapshot, including source, all local artwork, existing preview/reference assets, standing instructions, and these handoff notes. It is a portable copy; later changes to the original folder do not update it.

## Run the app

1. Extract the archive, preserving filenames and directory structure.
2. Open a terminal in the extracted `Workout app` folder.
3. With Node.js installed, run `node tools/serve.cjs`.
4. Open `http://127.0.0.1:8000/library.html` in a browser. The Stiff-Legged Deadlift template is `http://127.0.0.1:8000/stiff-legged-deadlift.html`.
5. Stop the server with Ctrl+C. No npm install or build is needed.

Alternatively, if Python is available, run `python -m http.server 8000 --bind 127.0.0.1`. Directly opening HTML may work, but local HTTP is more reliable for preview tools that block file URLs.

## Read in this order

1. `CLAUDE.md`: agent entry point.
2. `AGENTS.md`: standing exercise and library rules.
3. `handoff/PROJECT_CONTEXT.md`: architecture and approved decisions.
4. `WORKOUT_LIBRARY_HANDOFF.md`: detailed exercise authoring workflow.
5. `handoff/EXERCISE_INVENTORY.json`: generated list of all linked profiles.
6. `handoff/VALIDATION.md`: what was checked and what remains unverified.

`handoff/FILE_MANIFEST.json` records each packaged file's relative path, byte count, and SHA-256, excluding the manifest itself. All original project files are included, even older artwork and previews. No Git repository existed in the source folder at packaging time; this is a file snapshot, not a commit-history export.

## Prompt to give Claude with the files

> This is my Workout Optimizer project. Extract the attached archive and read CLAUDE.md, AGENTS.md, handoff/START_HERE.md, handoff/PROJECT_CONTEXT.md, WORKOUT_LIBRARY_HANDOFF.md, and handoff/VALIDATION.md before making changes. The completed current design has 47 profiles, each with a movement illustration and drag-to-rotate anatomy figure, matching visual heights and baselines. Keep the approved design and existing anatomy model. Explain your understanding of the current state, then work on the specific task I give you. If I have not assigned a task yet, ask which area to take on. Validate your work and return changed files (or a patch), a concise change summary, and any remaining limitations. Coordinate ownership of shared files if Codex is working at the same time.

## Splitting work

Give each agent a bounded task and named files. Useful separate areas are catalog/filter behavior (`library.*`), history (`history.*`), anatomy interactions (`anatomy*.js` and `anatomy-rotation.css`), or specified profile pages and their movement assets. These are suggestions for division, not authorized feature requests. Shared styles, the catalog, and shared anatomy scripts affect many pages; avoid simultaneous edits to those files. Bring Claude's changed files or patch back for review before replacing the original project wholesale.

A text-only chat needs access to the extracted files through its supported attachment/workspace mechanism. A local coding agent can open the extracted folder directly. These notes carry forward development context; they are not an export of every message or internal tool trace.
