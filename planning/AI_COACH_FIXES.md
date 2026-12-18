# AI Coach: review fixes (2026-12-18)

Fixes for `planning/AI_COACH_REVIEW.md` (review 1) and `planning/AI_COACH_REVIEW_2.md` (review 2), with the lead's rulings. Nothing committed; fake local service only, no real request or key.

## Findings

| Finding | Fixed | Where |
|---|---|---|
| R1 M1, R2 M1: training words taken as health words | Yes | `coach-ai.js:265` word list (`numb(?:ness\|ing)?`, `torn` only with a body part, `operation` only as "an/my/after/had operation", `strained my/a`, `faint` only fainted/feel faint, "blacked out" not before "the"), `:285` calorie ask skips changes ("300 calories more", "add 500", "cut 300", "eat back"). 121 ordinary messages are sent, none stopped (`tools/test-coach-ai.cjs`, test "121 ordinary messages...") |
| R1 S1, R2 S6: real health messages let through | Yes | `coach-ai.js:265` adds ill, sick, flu, nausea, lightheaded, headache, migraine, inflamed, aches, pulled, tweaked, popped, tore, tears, "killing me", "went out", shin splints, cramps, twinge, "chest feels tight", racing heart; `:276` starving adds "3 day fast", "lose 10 lb in a week", "not eating anything"; number words ("nine hundred calories") read as digits. 75 health and starving messages are all answered by the app |
| Health on answers | Yes | `coach-ai.js:352` a health sentence is dropped like an unchecked number and counted, so the note shows; the card goes with it; `:416` a chat answer left empty becomes the fixed health answer. Medicine advice is never shown. 20 ordinary coaching sentences keep their words and their card (test "ordinary coaching words...") |
| R2 M2, R2 S2: double tap on Yes or Undo | Yes | `coach-ai-tasks.js:88` one answer at a time per card (in-tab set plus a Web Lock across tabs), the card is read again inside, and a result is written only while the saved card is as it was read; No acts only on an open card. `coach-ai-page.js:159` the card's buttons go off on the first tap |
| R2 S3: put-back offer blocked by another program | Yes | `coach-ai-program.js:99` each program finds its own lighter week. Step C's `readProgram()` is the program in use (branch programs-view, `7013858`), so cards keep `programId` and nothing of step C is copied |
| R1 S2: no way to the coach from Home | Yes | `coach-ai-home.js:59` the row shows whenever the coach is on, with "Ask the coach"; patch adds an "AI Coach" link next to "About this app" in Home's Your data (`home-data.js`) |
| R1 S3: Home jumps | Yes | `coach-ai-home.js:59` everything visible is decided from saved data before the first paint; a welcome keeps two lines of room; an overview written during the visit changes only the link's words. The row is under the Workout card (patch, `index.html`). Browser check: the section below does not move when the model's line arrives |
| R1 S4: Start pushed off the first screen at 320 x 568 | Yes | Row under the Workout card. Browser check: Start's bottom is the same with the coach on and off at 320 x 568 |
| R1 S12: a lighter week ends only on the Coach page | Yes | `coach-ai-home.js:36` Home says "Lighter week: your sets go back on Mon, Dec 21." and then "Your lighter week is over. Put your sets back?" (link to the Week view); `coach-ai-page.js:288` the put-back card also shows in Week |
| R1 S5: chat not read out, focus dropped | Yes | `coach-ai-page.js:231` the chat's nodes live as long as the view; the log only grows (same element after Send and reply), `aria-busy` while waiting, focus stays in the box. Browser-checked |
| R1 S6: a message waits behind background work; wrong words on Stop | Yes | `coach-ai-page.js:193` Send stops the page's own background request; `coach-ai-tasks.js:194` it takes a signal; `coach-ai-client.js:81` stopped while queued is "Stopped.", "busy in another tab" only when the wait runs out |
| R1 S7: chat words shown elsewhere | Yes | `coach-ai.js:442` offline is "No signal." everywhere, chat adds "Your message is still here."; a failed key check shows its own words; `coach-ai-page.js:277` Stop on the Week view is no error |
| R1 S8: Week view wording, no "being written" | Yes | `coach-ai-page.js:288` "Last week's overview isn't written yet." with the app's own line (for example "2 of 2 workouts done"); "Writing your overview…" with no button while the page writes it (`:410`) |
| R1 S9: key screen too thin | Yes | `coach-ai-page.js:92` what a key is, then three numbered steps with links (account and $5 credit at Billing; optional workspace with a $5 spend limit; key with an expiry), checked against `planning/research/claude-api-facts-2026-12-17.txt:62-67` |
| R1 S10: rejected key called saved | Yes | `coach-ai-page.js:92` a key the check refuses (key, permission, blocked) keeps the form, with the reason at the field and focus in it; `:361` the banner has "Replace key", and for credit a link "Add credit, then tap Check again"; focus returns to Check again |
| R1 S11: key can't be deleted while off | Yes | `coach-ai-page.js:132` off with a key or chat kept: "Your key (ends in XXXX) is still on this phone." with Delete key and Clear chat; `:148` Turn off scrolls to the top |
| Password-manager prompt | Partly | `coach-ai-page.js:92` `autocomplete="off"` and the 1Password, LastPass and Bitwarden ignore marks. No way works reliably in every browser, so the field stays `type="password"` |
| R1 S13: Program page says "Nothing is sent anywhere" | Yes | Patch, `program-setup.js`: "Nothing is sent anywhere, unless you turn on the AI coach." Applies to step C's committed file too (dry run, exit 0) |
| R2 S1: Chat switch ignored | Yes | `coach-ai-tasks.js:157` `ask` returns `chat-off`; the Chat view says "Chat is off" with Open Settings, no box. The Overview switch says "Off stops only the automatic one: Write it now still works" (`coach-ai-page.js:309`) |
| R2 S4: bad close-call answer sent again | Yes | `coach-ai-tasks.js:66` a bad, refused or cut-off answer saves the card's mark with no pick; `coach-ai.js:503` a pick that isn't a word is never used |
| R2 S5: leaving Home uses tries and keeps the reserve | Yes | `coach-ai-home.js:97` Home starts requests only after 3 seconds on screen, and stops the wait when hidden. Browser check: four quick visits send nothing |
| R2 S7: 24 breaks the tests missed | Yes | `coach.js:370` the four guards are now `settleClose`, tested one by one; new tests for a wrong mark, the reserve, cards (used twice, wrong program id, the save names the text read, `check()`, swap onto the same day, other program, a second lighter week), pain never sent, fixed answers not sent along, the key in a reply, a saved key checked again, Home loading nothing when off. Mutation run: 23 of 23 reachable breaks caught |
| Retention line | Corrected | `coach-ai-page.js:80`: flagged data up to 2 years "and their safety scores up to 7" (facts file line 58) |

## Results after the last edit
- `node tools/test-coach-ai.cjs`: PASS, 41 tests. `node tools/test-coach.cjs`: PASS, 11.
- Worktree, every `tools/test-*.cjs`: all pass except `test-app-shell` and `test-offline`, which don't know `coach.html` until the hooks patch is applied.
- Scratch copy with the patch: `verify-project.cjs` fails only on step A's `history.html` files missing from the offline list; with those 7 listed it passes (exit 0).
- Browser, 375 x 812 and 320 x 568, fake service: 32 of 32 pass.

## Later (Coulds)
- The chat's live region is re-inserted when you switch views and come back.
- A model welcome longer than two lines still lengthens the row; it sits under Start, so Start never moves.
