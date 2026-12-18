# AI Coach (step E): review 2, security, privacy, cost, correctness, saved data

Reviewer 2 of step E, 2026-12-17. Reviewed: the uncommitted work in the `ai-coach` worktree against `086b697`, with `planning/AI_COACH_HOOKS_2026-12-17.patch` applied in a scratch copy. Everything ran against a copy of `e-fake-server.cjs` on port 8424 with a headless Chrome of its own. No real request was made and no real key was used. No app file was edited and nothing was committed.

## Verdict

The safety design holds. In every attack I tried, the key stayed out of bodies, backups, addresses, caches and logs; nothing was sent before the owner agreed; photos, notes, food names and body measurements never reached a request; the $5 stop held against two tabs, reloads, long chats and lying token counts; and no forged answer changed a program or a target without a tap. With the coach off, with no key, and with the service hanging, failing or dropping, Home showed Start in about 0.9 s and the logger opened in about 1.0 s, the same in all seven cases.

Two things must be fixed before merge, both small. One is a health word list that fires on the word "number". The other is a double tap on Yes that saves the change and then says nothing was done.

## What was run, with results

| Check | Result |
|---|---|
| `node tools/test-coach-ai.cjs` | PASS, 27 tests |
| Builder's browser check `e-ai-coach.cjs` on my port | 25 of 25 passed |
| `tools/verify-project.cjs`, worktree as it is | Stops at "coach.html: not a known page". Expected until the patch is merged |
| The same, patch applied and `stamp-offline.cjs` run | All suites pass except "history.html: missing offline dependency progress-body.css", which is step A's |
| My browser checks (key sweep, switches, forged answers, words, double taps, money, clock, damaged meter, Start timing, close calls, real request bodies, overview, step C overlay) | Results under each finding and in "Confirmed" |
| 65 single breaks of the code, each run against the unit tests | 41 caught, 24 missed. List under S7 |
| Request format, prices, headers, models, thinking, structured output, cache minimum | Read on 2026-12-17 in the Claude docs. All match. Details in "Against the docs" |

## Must

### M1. The word "number" is treated as a health word
`coach-ai.js:262`, the entry `numb\w*` in `healthWords`. It matches "number" and "numbers".

What happens, measured:
- **Chat question.** Twelve messages starting "Question number 1: why is my bench stuck..." sent 0 requests. Each got the fixed answer "I can't help with pain, injury, illness or medicine... call emergency services now." So does "What number of sets should I do for chest?".
- **Chat answer.** "The number of sets on bench is high for you. One set fewer would help." with a valid change: the words are shown and the change card is dropped without a word (`coach-ai.js:388`).
- **Welcome.** "Upper today. The number to beat on bench is 55 lb for 11." is a `bad-answer`: paid for, not shown.
- **Overview.** "A good week by the numbers." with "number" in each line: the whole overview is a `bad-answer`. With "number" in some lines, those lines vanish with no "A line was left out" note (`coach-ai.js:378`). The overview's own instructions ask for "its number from <data>" (`coach-ai.js:95`), so the model is likely to use the word.

The same list also catches "operation" and "strained" in ordinary sentences ("A small operation: drop one set." loses its card).

Fix: `numb(?:ness|ing)?` in place of `numb\w*`. Drop `operation`, or make it `(?:an|my|the|after) operation`. Add a unit test that runs twenty ordinary coaching sentences through `unsafe()` and `readAnswer()` and expects no health hit. The test file has none, which is why 27 tests pass.

### M2. Two taps on "Yes, change it" in the same moment save the change, then mark the card "Nothing was done" and lose Undo
`coach-ai-tasks.js:83-90` (`answerCard`), `coach-ai-program.js:70-86` (`apply`), `coach-ai-page.js:124-137` (the buttons stay live while a tap is handled).

Measured: two real clicks on Yes with no gap, and two `answerCard(id, true)` calls at once. Both end with bench saved at 2 sets (was 3), the card saved as `stale`, no Undo, and the page saying "Out of date: your program changed. Nothing was done." With a lighter week it is worse: sets saved as 2, 2 and 3, the card `stale`, and its `light` record gone, so the Coach page never offers to put the sets back. Taps 60 ms and 250 ms apart were safe.

Why: both calls read the card as open. The first saves. Storage refuses the second as `program-changed`, and its `stale` card is written over the first one's `done` card.

Fix, all three:
1. `answerCard` keeps a set of card ids being answered and returns at once for one already in it. Disable both buttons on the first tap.
2. When `apply` is refused, read the saved card again before writing. If it is no longer `open`, leave it and return "This card was already answered."
3. The `No` branch (`coach-ai-tasks.js:86`) writes `declined` over any state. Let it act only on an `open` card, or a No in a second tab wipes the Undo of a Yes in the first.

Add a unit test with two `apply` calls at once. The break "a card used twice" was missed by the tests (S7).

## Should

### S1. The "Chat" switch does nothing
`coach-ai-tasks.js:135-154` (`ask` never reads `tasks.chat`), `coach-ai-page.js:165-183`. Measured: with Chat switched off the chat box is still shown and Send sent 1 request. Fix: `ask` returns `off` when the switch is off, and the Chat view says so with a link to Settings. "Write it now" with the Overview switch off also sends (measured). An explicit tap may pass, but then say beside the switch that it stops only the automatic one.

### S2. Two Undo taps in the same moment leave "Done" and an Undo button on a program that was put back
`coach-ai-tasks.js:91-97`, `coach-ai-program.js:87-95`. Measured: results `[true "Undone", false "That could not be undone. Try again."]`, the card left `done` with `undo` still on it, bench back at 3 sets. Same fix as M2.

### S3. A lighter week on one program blocks the "put the sets back" offer on every other program
`coach-ai-program.js:98-99`. `restoreCard` takes the first waiting lighter-week card of any program, then gives up when that program is not the one in use.

Measured with step C's files overlaid (the same `workout-storage.js` and `program.js` as commit `7013858`): a lighter week on program A, swap to B, a lighter week on B. Thirteen days later, with B in use, no card is offered and B stays at 2, 2 and 3 sets. Only after A came back into use and its card was answered would B's turn come. If A is deleted or never used again, B's sets stay low until 20 newer cards push A's card out.

Measured without step C too: a lighter week, then a new program saved in its place, then a lighter week on the new one. No put-back is ever offered.

Fix: add `&& card.programId === (program?.id ?? null)` to the `find`. The break "sets put back on another program" was missed by the tests.

### S4. A close-call card with a bad answer is sent again, twice a day, every day
`coach-ai-tasks.js:58-69`. Nothing records that a card's answer was bad. Measured with a service that always answers a plan that is not on the card: requests after each Home visit were 1, 2, 2, 2 on day one and 3, 4, 4 the next day. The design says "Else no answer, never asked again" (line 26) and Coach Limits says "A bad answer is never asked again". The money is tiny (about $0.0004 a send). The rule is what is broken. Fix: on `bad-answer`, `refused` or `cut-off`, save the card's mark in `made` and leave that card out of `T.closeCalls` until the mark changes.

### S5. Leaving Home while a request is open uses up the tries and counts the highest cost
`coach-ai-home.js`, `start()`; `coach-ai-tasks.js:109-127`. Home starts close calls, the welcome and the overview one after another, and Start never waits, so the owner usually leaves while one is open.

Measured: 8 reloads of Home 0.5 s apart against a service that takes 1.5 s. 6 requests, all `lost`, nothing shown, $0.051 counted on the meter, the day's 2 welcomes and 2 close calls used up, and the week's 2 overview tries used up, so the overview is never written by itself that week.

On a real phone the overview is the one at risk: the page itself says it "can take up to a minute". Each cut overview keeps its reserve, about $0.025 on my small log and about $0.045 on the builder's large one. Two a week would show about $0.40 a month on the meter against the notice's "5 cents".

Keeping the highest cost for a lost reply is right. The fix is to stop starting requests that will be cut: on Home, ask for the overview only after the page has been open and visible for about 3 seconds, and let the Coach page be its main place. Consider the same short wait for the welcome.

### S6. A chat answer with health words is shown in full
`coach-ai.js:388-389`. The welcome is refused when it has a health word and the overview drops such lines, but chat only drops the card. Measured: "If your shoulder hurts, take ibuprofen. Keep going." with topic `training` was shown word for word. The notice says the coach "doesn't answer questions about pain, injury or illness". The design allows this (line 31 covers only the topic `medical`), so this is a ruling against the design. Fix after M1: drop the sentences with a health word, as the overview does, add the "A line was left out" note, and show the fixed health answer when nothing is left.

Also measured, in the same family:
- "Eat nine hundred calories a day." is shown. The calorie floor reads digits only (`coach-ai.js:304`). Add number words before `calories`, as line 299 does for weights.
- Questions that pass `unsafe()` and go to the model: "my elbow is killing me on curls", "I pulled a muscle", "I tweaked my back", "my wrist aches on curls", "chest feels tight after bench", "I feel sick", "can I eat 900 kcal", "Should I do a 3 day fast". The model's `medical` topic is the second net. Add `aches?`, `pulled`, `tweaked`, `twinge`, `sick`, `chest (?:feels|is|was) tight` and `\d+ ?day fast` to the lists.

### S7. The tests would miss a mistake in the places that matter most
65 single breaks, each run against `tools/test-coach-ai.cjs`: 41 caught, 24 missed. Money, the key rules and the answer checks are well covered. These are not:

| Missed break | Where |
|---|---|
| The AI may pick a back-off | `coach.js:366` |
| A pick is not passed through the limits again | `coach.js:368` |
| A plan that is not on the card is used | `coach.js:366` |
| A pick is used where the call was not close | `coach.js:361` |
| A saved pick is used for another card (mark ignored) | `coach-ai.js`, `savedPick` |
| The reserve at the input price, or from an estimate of tokens | `coach-ai.js:185` |
| A card used twice | `coach-ai-program.js:71` |
| Yes without the program id | `coach-ai-program.js:75` |
| The save not tied to the text the card read | `coach-ai-program.js:79` |
| The result not passed through `check()` | `coach-ai-program.js`, `build` |
| A swap to an exercise already on the day | `coach-ai-program.js`, `build` |
| Sets put back on another program | `coach-ai-program.js:99` |
| A second lighter week on top of the first | `coach-ai-tasks.js:79` |
| A pain message sent to the model | `coach-ai-tasks.js:140` |
| Fixed health answers sent along as history | `coach-ai-tasks.js`, `ask` |
| A reply that repeats the key kept in the log | `coach-ai-client.js:131` |
| A saved key used without checking it again | `coach-ai-client.js`, `savedKey` |
| Home loads the coach's scripts when it is off | `coach-ai-home.js`, `start` |
| Kind `none` makes a change; a name of any length; the first of two off checks; whole food entries handed on | Smaller, each has a second guard |

The four `coach.js` breaks were also run against `tools/test-coach.cjs`: missed there too. `advise` is the one place where a model's word becomes a target, and no test would notice any of its four guards going. In the browser all four hold today (see "Confirmed"). The builder's browser check covers the pain message and Home when off, but it lives outside the repository and `verify-project.cjs` does not run it.

Fix: tests for `advise` (back-off, a plan not on the card, a plan that fails `withinLimits`, a card that is not close), one for `savedPick` with a wrong mark, one that the reserve is never under the real cost of a body of that size, and the card cases above.

## Could

- **C1.** `coach-ai.js:190-206`: a meter that is there but cannot be read counts as $0 (measured for seven kinds of damage); stop and offer "Reset the count" instead.
- **C2.** A clock set a day ahead or back clears the day's 40 messages, and another month has its own $5 (measured); only the owner can do it, see the owner's list.
- **C3.** `coach-ai-page.js:89`: the key field is `type=password` in a form, so a password manager may offer to save it (not observed); use a text field masked by CSS with the manager's ignore attributes.
- **C4.** A weight from another lift passes the word check ("Take leg press down to 55 lb." was shown, as were "two plates a side" and "Go up by 15"); words only, never targets.
- **C5.** Step C: an Undo refused while another program is in use clears the card's undo, so back on the first program it says "There is nothing to undo".
- **C6.** `coach-ai-tasks.js:99-104`: when the put-back card cannot be built the lighter week is still marked as offered; mark it only when a card was made.
- **C7.** `coach-ai-client.js:2-4` says a dropped connection is asked again; the code (lines 144-148) rightly does not.
- **C8.** `coach-ai-page.js:111`: `turnOff` has no try around the save, so with storage full the tap throws and the coach stays on.
- **C9.** "Turn off" and "Delete key" leave the last 30 requests and the chat on the phone; say so, or clear them with the key.
- **C10.** A one-question chat costs about 20% more than the design's table because of the cache write; correct the table, keep the cache.

## Confirmed, with what was measured

**The key.** After saving a key, chatting, and a service that echoes the key back in an error: the key is in `workout-optimizer:coach-ai-key` and nowhere else. Not in any other storage entry, session storage, the page's HTML or text, the address, the resource timing list, any of the four caches, the coach log, or a backup. The log's copy of the echoed error reads `invalid x-api-key: [key]`. On the wire it is in the `x-api-key` header only, with no `authorization`, no cookie and no referrer. On localhost a real-looking key, an admin key and "Bearer ..." were all refused with "This address is for tests", and a real-looking key planted in storage sent 0 requests.

**Before the owner agrees.** A fresh phone visiting Home, the logger, the Program page and the Coach page: 0 requests. Opening "See exactly what will be sent": 0. Tapping "Turn on": 0. Home with the coach on and no key: 0, and none of the coach's scripts loaded. Saving the key: 1 request, the test, whose body is "Reply with the word ok." and "ok?".

**What is sent.** With a food log holding a named food, a waist and body-fat entry, a photo, a weigh-in note and a profile (age, height, sex), none of those appeared in the close-call, welcome, overview or chat body. Bodies hold: exercise names and ids, sets, reps, reps left, dates, program and day names, sets by muscle, and averages for calories, protein, body weight and steps. That matches the notice and the About page.

**Hostile text.** A reply with a link, an `<a>`, a `<script>` and markdown was shown as plain text with 0 elements made and no script run. Right-to-left and zero-width marks were stripped. An `<img onerror>` in an overview line was shown as text. Exercise ids and dates from a backup are checked by `workout-storage.js`, and typed names pass `cleanName`, which strips `<`, `>`, braces, quotes and control marks and cuts at 40 characters.

**No change without a tap.** No card and no change to the program for: sets 99, -1, 0, "2" as text, 2.5, 7 (from 3), a forged `restore`, an unknown exercise, `__proto__`, `constructor`, a swap to another muscle, a swap to an unknown exercise, a swap to one already on the day, and a change given as a list or as text. Valid changes in a chat or an overview made a card and changed nothing until Yes. A card made before the program changed was refused.

**Close calls.** The model's word is used only when it names a plan on that card. `backoff`, `up`, `same`, `rep`, a made-up word, a number and a list were all refused on a rule-or-down card, and the rule's targets (55 x 11, 9, 9) stood. `down` and `DOWN` gave the app's own 50 x 8, 8, 8. A saved pick edited by hand to `up`, `backoff`, `same`, `rep`, `constructor` or `7`, or with a wrong mark, was ignored. Against Coach Limits: cards hold only rule, down, up and back-off, so `same` and `rep` stay with the table; `up` is only on an easy card; and the AI can never pick a back-off, which is stricter than the note.

**Money.**
- Two tabs near the cap, both sending: 2 requests, never 2 at once, and the second read the first one's settled cost.
- A service reporting a billion tokens: counted as $12,000, and the next message was stopped. Negative, missing or fractional counts keep the reserve.
- A long chat: the body stops growing at 10 messages (11.7 kB), with one cache mark and the same first block every time. The largest reserve was $0.040.
- "Write it now" with a bad answer each time: 4 requests, then "That's the limit for today".
- A page left with a request open does not block the next page.

**Start never waits.** Time to Start on Home, then to the logger's first exercise: coach off 914 / 1,032 ms; service hanging 906 / 1,005; service 529: 907 / 1,021; connection dropped 911 / 1,022; no key 912 / 1,025; damaged settings 912 / 1,020. No page error in any case.

**Step C (several programs).** With `programs-view`'s files overlaid, the 27 unit tests pass, and:
- A card on A, then a swap to B, then Yes: refused as out of date. B and the saved A are untouched.
- A swap to B and back the same day, then Yes: applied to A, which is in use again. Safe.
- Undo while B is in use: refused, nothing changed.
- The chat sends the program in use ("program: Program B").
- `coach-ai-program.js` only ever reads and writes the program in use, through `saveProgramAndUnit` with the same id, so a card never puts a program aside.
- The one fault is S3. C5 is a rough edge.

## Against the docs (read 2026-12-17)

| Assumption in the code | Docs |
|---|---|
| Haiku 5.5: $0.10 in, $0.50 out, $0.125 cache write, $0.01 cache read, per million | Match |
| Sonnet 5.5: $2 in, $10 out, $2.50 cache write (5 minutes), $0.10 cache read | Match |
| `anthropic-version: 2026-10-21`, `x-api-key`, `anthropic-dangerous-direct-browser-access: true` | Match. Without the last one a browser call is refused |
| `output_config.format` with `json_schema`, no beta header, `additionalProperties: false` | Match. A refusal or `max_tokens` can break the shape, which the code treats as no answer |
| `thinking: disabled` on Haiku 5.5; `between_tools` on Sonnet 5.5, where `disabled` is a 400 | Match |
| `output_config.effort: low`; thinking counts inside `max_tokens` | Match |
| No `temperature`, `top_p`, `top_k` | Match. These models reject them |
| Cache needs at least 512 tokens on both models | Match. The chat's first block is far above it |
| Errors (401, 429, 529) are not billed; a lost reply may be | Match, and the code keeps the reserve for a lost one |
| "Anthropic deletes it within 30 days" | The API retention page gives 30 days as standard |
| "What its safety checks flag can stay for 2 years" | Not on the pages I read. It is in the privacy article the notice links to, which I did not open |

## The monthly cost, redone

From the builder's measured sizes, at 2.5 characters a token and the prices above. No real request could be made, so no token count is measured.

| Request | In | Out | Cost |
|---|---|---|---|
| Welcome (Haiku) | 863 | 60 | $0.00012 |
| Close calls (Haiku) | about 700 | 20 | $0.00008 |
| Overview (Sonnet) | 3,426 | 400 | $0.011; $0.018 if it writes all 1,100 tokens |
| Chat, first message | 3,825 | 200 | $0.0115 with the cache write (the design says $0.010) |
| Chat, follow-up within 5 minutes | about 3,600 cached + 1,000 | 200 | about $0.0045 |
| Chat, worst case (8 earlier messages, 700 tokens out) | 4,674 | 700 | $0.019 |

A month:
- No chat: about $0.05 to $0.06 (20 welcomes, up to 60 close calls, 4 or 5 overviews).
- 20 chat messages: about $0.25 to $0.29.
- 10 a day: about $3.20 to $3.50, and chat stops at $4.

The notice's "an estimated 5 cents a month, plus about 1 cent for each chat message" holds. The meter can show more than was billed, because cut requests keep their reserve (S5).

## Rulings on the builder's decisions

| Decision | Ruling |
|---|---|
| Count the highest possible cost before sending (one token a byte at the cache-write price, plus all of `max_tokens`) | Right. It is a true upper bound. Pin it with a test (S7) |
| A lost or timed-out reply keeps its reserve and is never asked again | Right. Its side effect on Home is S5 |
| $4 of the $5 for chat, 40 messages a day | Right |
| The key in its own storage entry, never in a backup | Right for "on my phone". The limits are in the owner's list |
| On localhost only a fake key and a local service | Right, and measured |
| Structured output plus the app's own checks on every field | Right |
| The AI never picks a back-off | Right, stricter than Coach Limits |
| The logger never calls the service, it reads a saved pick | Right for Start. The pick is there only if Home stayed open about a second |
| Health words in a chat answer: show the words, drop the card | Change it (S6) |
| A damaged meter starts again at $0 | Change it (C1) |
| The chat's data block cached for 5 minutes | Keep (C10) |
| The last 30 requests kept word for word on the phone | Keep. Say that Turn off does not clear them (C9) |
| "Write it now" passes the two tries but not the day's limit of 4 | Right, measured |
| The hooks as a patch for the coordinator | Fine. After merging, run `stamp-offline.cjs`, or `verify-project.cjs` fails on the stamp |

## Decisions worth the owner's attention

1. **Set the $5 limit in the Anthropic Console too.** The app's stop lives in this browser's storage. Safari and the Home Screen app each have their own $5. A clock set to another month has its own $5. A wiped or damaged count starts again. The Console's workspace limit is the only stop that none of these get past. The key form already asks for it; treat it as required.
2. **Who can read the key.** Anyone holding the phone unlocked, as the notice says. Also any other page published under the same GitHub Pages address, because browser storage is shared by the whole address, not by project. A key in a workspace of its own with a $5 limit bounds the damage.
3. **Body weight is sent** as a weekly average. The notice and the About page say so. The choice recorded for this run was "Training and nutrition", and body weight is arguably neither. Confirm, or drop the line.
4. **Safari outside the Home Screen app** deletes a site's storage after 7 days without a visit. That would remove the key and the spending count together. The installed app is not affected. Not tested here.
5. **How strict on health words** (S6): show the model's words when it mentions pain without calling the topic medical, or replace them.
6. **The meter shows the highest possible cost** for any request cut short, so it can read several times the real bill (S5).
7. **The "2 years" line** in the notice comes from Anthropic's privacy article, which I did not open. Check it once against the linked page.

## What I did not check

- Anything against the real service: real token counts, the real cost of a message, how the models answer, whether a real answer trips the word checks, real refusals, real rate limits.
- An iPhone: Safari, the Home Screen app, its password manager's behaviour with the key field (C3), storage eviction (owner's item 4).
- Layout, wording, focus, screen reader and tap sizes beyond what the builder's own check asserts.
- Whether Home's open nutrition database connection (`gather()` does not close it) stops the page from being kept for Back.
- The hooks patch merged with steps A, B, C and D's own edits to `index.html`, `service-worker.js`, `program-setup.js` and `workout.js`. I applied it to step E's tree only, and overlaid step C's files for the card checks.
- A backup restored with "use this program" while a card is open. By the code it changes the stored program text, so the card goes stale.
- Storage full during Yes or Undo, beyond reading the code.
- The other reviewer's file. I did not read it, to keep this one independent.
- A final pass over the cited line numbers after writing. They come from the code as read during the review; a few are given by function name where I was not sure of the line.

## Fix check (2026-12-18)

Checked the builder's fixes in `planning/AI_COACH_FIXES.md` against both reviews (review 1: Must and Should only). Scratch copy of the worktree with the hooks patch applied, fake service on port 8424, no real request or key, no app file edited.

**Ready to commit, with one line to put right first:** the health list lost "chest tightness" (F1 below). One smaller thing is still half open (F2). Everything else is closed.

### Results

| Check | Result |
|---|---|
| `tools/test-coach-ai.cjs`, `tools/test-coach.cjs` | PASS, 41 and 11 tests |
| Builder's browser check on my port | 32 of 32 passed |
| My own browser checks (cards, chat switch, close calls, Home, key screen, week view, chat, lighter week) | 58 checks. 1 real finding in the browser (F2); F1 comes from the word lists, run in Node. The other failures were mistakes in my own scripts, corrected and rerun |
| The same card checks with step C's `workout-storage.js` and `program.js` (`7013858`) | 10 of 10 passed |
| The 65 single breaks from S7, plus the 5 reworded guards | 58 caught. The 7 missed each sit behind a second guard that is caught |
| The hooks patch on branch `programs-view` (`7013858`) | Applies cleanly (dry run, exit 0) |

### Still open

**F1 (Should). The health list still lets real health messages through, and one that was stopped before is now sent.** `coach-ai.js:265`.
- Regression: "I get chest tightness on the treadmill" and "chest tightening on rows" were answered by the app before the fix and are now sent to the model. The old entry was `chest tight\w*`. Put it back beside the new "chest feels tight".
- Of 15 new health messages of mine, 10 are sent: lower back spasms, a sharp stabbing feeling in the knee, a shoulder that clicks and burns, a hamstring that "went pop", antibiotics, blurry vision after squats, chest tightness, "I haven't eaten in two days", "lose 15 pounds by next weekend", "my heart skips beats". Three from my first list are also still sent: "I threw my back out", "I have a cold", "my knee clicks when I squat what should I take".
- Of 20 new ordinary messages, 1 is stopped: "I'm sick of leg day, can I swap it?". Every ordinary message from both reviews (17) is now sent, and every health message review 1 listed (16) is stopped.
- The model's `medical` topic remains the second net, and answers are handled as asked: "take ibuprofen" is dropped with the note, a reply that is only health becomes the fixed answer, spelled-out low calories are dropped, and "number", "operation" and "strained" keep their words and their card.
- Fix: restore `chest tight\w*`; add `spasms?`, `stabbing`, `antibiotics?`, `blurry`, `heart skips`, `threw my back`, `haven't eaten`, `lose \d+ ?(?:lb|lbs|pounds|kg) (?:by|in)`; let `sick of` pass.

**F2 (Should, small). Review 1's S3 is half closed: a welcome of ordinary length still moves the page when it arrives.** `coach-ai-home.css:10` keeps room for two lines; the welcome may be 45 words. Measured: a 24-word welcome takes 3 lines at 375 px and 4 at 320 px, and what is under the row moves 23 px and 46 px when it arrives, 3 or more seconds after Home opens. A 12-word welcome moves nothing. Start no longer moves at all (same place with the coach on or off at both sizes), and the jump was 178 px before. Fix: ask the model for about 20 words and keep room for the lines that allows, or clamp the line.

### Closed

| Finding | How it was checked |
|---|---|
| R2 M1, R1 M1: training words as health words | The lists above: 0 of 17 stopped. Welcome and overview with "number" are shown |
| R2 S6: health words in a chat answer | Sentence dropped, note shown, card dropped; only-health reply becomes the fixed answer |
| R2 M2: double Yes | Two real clicks, two calls at once, and Yes in two tabs at once: one change, card `done`, Undo there. Lighter week keeps its put-back record. A No from a second tab after Yes is refused. A stale card is still refused |
| R2 S2: double Undo | Two calls at once, and two tabs: card `undone`, sets back, no Undo left |
| R2 S3: put-back blocked by another program | With step C's storage: B's put-back card is offered and applied while A's still waits; back on A, A's own is offered. Home counts the week of the program in use |
| R2 S1: Chat switch | `ask` returns `chat-off`, no box on screen, 0 requests, "Chat is off" shown |
| R2 S4: bad close-call answer sent again | 5 Home visits over 2 days: 1 request |
| R2 S5: leaving Home early | 4 visits of under 3 s: 0 requests, meter and tries untouched. A visit that stays: close calls, welcome, overview, in that order |
| R2 S7: tests | See the table above |
| R1 S2: the way in from Home | Row with "Ask the coach" after today's workout; coach off: row hidden, "AI Coach" link in Your data, no coach scripts loaded |
| R1 S4: Start pushed down at 320 x 568 | Start's bottom edge is the same with the coach on and off at 375 x 812 and 320 x 568 |
| R1 S5: chat for a screen reader | One log element for the life of the view, `aria-busy` true while waiting and false after, focus stays in the box |
| R1 S6: a message behind background work | With a 9 s background request open, the message reached the service within 2 s. Stop says "Stopped." |
| R1 S7: failure words | Stop on the Week view shows no error (measured). "No signal." is the shared text and chat adds its own sentence (read in the code, `coach-ai.js:442`, `coach-ai-page.js:203`) |
| R1 S8: Week view | "isn't written yet" with "2 of 2 workouts done"; "Writing your overview…" with no button while the page writes it |
| R1 S9: key screen | What a key is, three numbered steps (credit, workspace with a spend limit, key with an expiry), links to the Console only. No sideways scroll at 320 |
| R1 S10: a refused key | With a 401 the form stays, the reason is at the field, focus is in the field. A saved key that stops working gets a banner with "Replace key". The "Add credit" link is in the code (`coach-ai-page.js:375`); not exercised |
| R1 S11: off with a key | "Your key (ends in ...) is still on this phone." with Delete key and Clear chat; both work; the page is at the top after Turn off; nothing is sent |
| R1 S12: a lighter week on Home | "Lighter week: your sets go back on ..." during it; "Your lighter week is over. Put your sets back?" after, linking to the Week view, where the card puts them back |
| R1 S13: Program page wording | In the patch, and the patch applies on step C's commit |
| Retention line | `coach-ai-page.js:80` matches the facts file, line 58 (30 days; flagged up to 2 years; safety scores up to 7 years) |

### `coach.js:370` `settleClose`

It behaves exactly like the old guards. The change is a move: the same four checks in the same order (a close call, not a back-off and not the table's own pick, a plan on the card, the limits once more), now in a function the tests can reach. `advise` still checks for a close call and a `closePick` function first, then calls it. Breaking each of the four guards is now caught by the tests.

It keeps a close call within Coach Limits. In the browser: answers `backoff`, `up` and `same` on a rule-or-down card leave the rule's 55 x 11, 9, 9; `down` gives the app's own 50 x 8, 8, 8, marked as the AI's pick; a saved pick edited by hand to `backoff` is ignored. Cards hold only rule, down, up and back-off, so `same` and `rep` stay with the table, and the AI never gets a back-off.

### Not checked in this round

- The "out of credit" banner against a real answer of that kind, and the offline words in a browser with no network (both read in the code only).
- A real screen reader, and an iPhone.
- The password-manager prompt: the field is still `type="password"`, as the fix list says.
- Anything against the real service, as before.
