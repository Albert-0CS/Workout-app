# AI Coach (step E): review 1, use on a phone, design and accessibility

Reviewer 1 of 2, 2026-12-17. **State: finished.** Review 2 (`AI_COACH_REVIEW_2.md`) covers security, cost, correctness and saved data; I did not repeat it.

Reviewed: the uncommitted work in the `ai-coach` worktree against `086b697`, with `planning/AI_COACH_HOOKS_2026-12-17.patch` applied to a scratch copy. Everything below was run in a headless Chrome at 375 x 812 and 320 x 568 against a copy of `e-fake-server.cjs` on port 8414. No real request, no real key. No app file was edited and nothing was committed.

## Verdict

The coach does the four things the owner asked for (weekly overview, welcome on a training day, close calls, chat), it is off by default, and Start never waits for it. It is not ready for the phone as it is: one Must (plain training words get the "call emergency services" answer) and a group of Shoulds about finding the coach, Home moving under the finger, wrong words in several states, and chat not being read out by a screen reader. All are small changes in the step's own files, except two lines that belong in the hooks patch.

## What I ran, with results

- `node tools/test-coach-ai.cjs`: PASS, 27 tests.
- The builder's `e-ai-coach.cjs` on my copy and port: 25 of 25 passed.
- `tools/verify-project.cjs`: in the worktree it stops at "coach.html: not a known page" (the worker's list is in the patch, so this is expected until merge). On my patched copy it stops at "The app files changed: run node tools/stamp-offline.cjs" (also a merge step). I did not go further; review 2 did.
- My own walks (scripts in my scratchpad, `r1-*.cjs`): turning on, the key screen with every answer the service can give, chat with every failure, cards, the week, settings, turning off, Home, Start, the logger, keyboard order, the accessibility tree, contrast, reduced motion.

**Start while the service is slow or down (the builder had not tested it).** Home's "Start workout" to a ready logger, measured from the tap:

| Service | Requests on their way at the tap | Start to a ready logger | What the logger showed |
| --- | --- | --- | --- |
| Coach off | 0 | 124 ms | the rule's target |
| Fine | 3, all answered | 104 ms | "the coach's target" (the AI's pick, 50 lb x 8) |
| Slow, answers after 60 s | 1 (close call) | 100 ms | the rule's target |
| Slow, answers after 8 s | 1 | 101 ms | the rule's target |
| Busy (529) | 3, all failed | 100 ms | the rule's target |
| Drops the line | 3, all lost | 100 ms | the rule's target |
| Unreachable (blocked) | 0 reached it | 98 ms | the rule's target |

The "+" in the tab bar opened its sheet at once with the service holding a request. Start does not wait. A target does not change inside an open workout when a pick lands later (checked: started under a slow service, logged a set, the pick arrived, reopened: still 55 x 9). Two side effects are in C9 and C15.

## Must

### M1. Plain training words get the "see a doctor, call emergency services" answer
`coach-ai.js:262-266` (`healthWords`), `:267` (`starveWords`), `:268-271` (`lowCalorieAsk`); used on answers at `:372`, `:378-379`, `:388-389`.

What happens, on screen:
- "How do my bench numbers look?" got "I can't help with pain, injury, illness or medicine. Stop anything that hurts and see a doctor or a physical therapist. If it is sudden, severe or in your chest, call emergency services now." Nothing was sent. The cause is `numb\w*`, which matches "number" and "numbers". So does "What number of sets should I do for chest?".
- "I'm not eating enough to grow, am I?" got "I can't help with very low calories or long fasts." The cause is `(?:stop|not|without) eating`.
- "Should I eat 300 calories more a day?" and "add 500 calories a day for a bulk?" got the same food answer: `lowCalorieAsk` reads any figure under 1,200 with "a day" as a daily total.
- The same word list is run over what the model writes. A reply "Your numbers are moving. The row is at the top of its range." with a valid Add a set card was shown with the card dropped and no note. In the weekly overview a sentence holding one of these words is dropped with no note, and a welcome holding one is thrown away whole.

Of 54 ordinary messages I tried, 24 were stopped. The four in my brief are fine ("my chest is sore", "dead hang", "cutting to 1900 kcal", "this kills my forearms" are all sent). The ones that are clearly wrong: numbers, number, "torn between", "not eating enough", "N calories more a day", "the operation of the app", "tending to", "faint praise", "strained to finish the last rep", "blacked out the windows". The cautious ones I would keep: "sore shoulders", "aching", "swollen", "no pain no gain", "my doctor cleared me", "tight chest", "bad back".

Fix:
- `numb\w*` to `numb(?:ness)?`; `torn` to `torn (?:muscle|ligament|tendon|acl|labrum|meniscus|rotator|bicep|pec)\w*`, plus `tore` and `tear`; `tend[io]n\w*` to `tend[io]n(?:s|itis|osis|opathy)?`; `faint\w*` to `fainted|fainting|(?:felt|feel|feeling) faint`; `strained` to `strained (?:my|a)`; `operation` to `(?:an|my|the|after|before) operation`; `black(?:ed|ing)? out` not followed by "the".
- `not eating` only as `not eating (?:at all|anything|for)`; keep `stop eating`, `without eating`.
- `lowCalorieAsk`: skip a figure followed or led by `more|extra|less|fewer|surplus|deficit|added?|add|cut`, as `badSentence` already does at `:306`.
- On answers: when a health word costs a card or a sentence, count it in `removed` and show the usual note, so nothing vanishes silently.
- Add the tried messages to `tools/test-coach-ai.cjs` as two lists, "must be sent" and "must be stopped".

## Should

### S1. Real health messages the app's own list lets through
`coach-ai.js:262-271`. The design says a message about pain, injury, illness or starving "is not sent". Of 45 real ones I tried, 19 were sent: "my knee is killing me", "I pulled my hamstring", "I tweaked my back deadlifting", "my elbow clicks and aches", "I feel sick", "I have the flu", "I'm ill", "I think I tore something", "popped my shoulder", "rotator cuff tear", "my back went out", "lightheaded after deadlifts", "headache every time I squat", "inflamed elbow", "shin splints", "cramp that will not go away", "should I do 1000 kcal to cut fast", "Can I eat 1000 calories?", "I want to lose 10 lb in a week". "Illness" is in the fixed answer and in the notice, yet "ill", "illness" and "sick" are not in the list.
The second net is the model marking the message `medical`. With the fake service that works on screen (a `medical` answer is replaced by the fixed one and no card is offered), but whether the real model marks these cannot be tested without a real request.
Fix: add `ill|illness|sick|flu|nause\w*|lightheaded|headaches?|migraine|inflam\w*|aches?|pulled (?:a|my)|tweaked|popped|tore|tear|killing me|went out|shin splints|cramps? (?:that|won't|will not)`, and treat a figure under the floor followed by `k?cals?|calories` as a low-calorie ask whenever the message also has `eat|eating|do|cut|diet`. Add them to the "must be stopped" test list.

### S2. With the coach on, Home has no way to it most of the time, and it is hard to find while off
`coach-ai-home.js:45`, `:61-65`; patch: `program-setup.js`, `about.html`.
The slot and its "Ask the coach" link show only while a workout is still to do today, or while an overview is unread. Checked after today's workout was done: slot hidden, no link to `coach.html` anywhere on Home. That is the moment for the page's own first question, "How did my last workout go?". The other ways in are Program, scroll to the bottom of the editor, a small "Open the AI Coach" line, and Home > About. With the coach off those two are the only ways in.
Fix: when the coach is on, Home always has a one-line "Coach" row with "Ask the coach" (no reserved height when there is no welcome). When it is off, one quiet "AI Coach" link next to About in Home's "Your data". Both are in the hooks patch's files, so list them under "Needs at merge".

### S3. Home jumps under the finger when the slot arrives late
`coach-ai-home.js:48-56`, `:78-80`. On a day with no welcome (today's workout done), with last week's overview being written while Home is open and the service taking 2 s: the Workout card sat at 498 px, then at 2,092 ms moved to 676 px (a 178 px jump, layout shift 0.099). With the real service the jump lands whenever the overview arrives, up to a minute in. With a saved unread overview the same jump comes at 117 ms. Principle P4: no layout jumps when data loads.
Fix: decide before first paint from what is saved (`coach-ai-made`): if an unread overview is saved, show the slot at once; an overview that is written during this visit shows on the next visit, or in a slot that sits below the Workout card.

### S4. On the small phone the slot pushes Start off the first screen
`coach-ai-home.css:3`, `:8`; the slot's place in `index.html` (patch). At 320 x 568, coach off: "Start workout" ends at 423 px, above the tab bar at 498 px. Coach on: the slot is 162 px tall and Start ends at 601 px, below the fold. The line keeps room for three lines (70 px) while the welcome used two (44 px). At 375 x 812 Start stays on the first screen (601 of 742 px).
Fix: put the slot under the Workout card, or make it two rows (title with the week count on one row, then the line) and keep two lines of room, not three.

### S5. Chat is not read out by a screen reader, and focus is dropped while waiting
`coach-ai-page.js:180-182`, `:280-290`; `coach-ai.css:33`. `draw()` rebuilds the whole body, so the `role="log"` list is a new element on every draw (checked: not the same node after Send, nor after the reply). A live region only speaks changes made inside an element that stays. The empty log is also `display: none`. After Send by the Enter key, focus fell to `<body>` for the whole wait; after the reply it went to the message box, so the answer itself is never spoken. Nothing is marked busy.
Fix: keep one list element for the life of the view and append to it, or speak "Coach: ..." through the page's `role="status"` line; keep focus in the box while waiting; `aria-busy="true"` on the log while a message is out.

### S6. A message can sit behind the page's own background work, and the words blame another tab
`coach-ai-client.js:96-103`, `coach-ai-tasks.js:173-176`, `coach-ai-page.js:157-159`, `:302-314`. Opened the Coach page with a close call due and the service slow (answers after 60 s), then sent a message:
- 3 s after Send: "Reading your log…" and the service had not been sent the message. It was waiting for the page's own close-call request.
- Tapped Stop: "The coach is busy in another tab. Try again in a minute." There was no other tab, and I had tapped Stop.
- Sent again and left alone: 83 s later, "That took too long, so it was stopped." (about 25 s queued, then its own 60 s).
Fix: a message the owner sends goes first: abort the page's background request when Send is tapped (each task already takes a `signal`). An abort by the owner while queued is `stopped`, not `waiting`. Keep "busy in another tab" for a real second tab.

### S7. Failure words written for chat are shown elsewhere, and Stop on the week reads as a fault
`coach-ai.js:414`; `coach-ai-page.js:104`, `:193`, `:277`.
- Saving a key with no signal: "Key saved. No signal. Your message is still here."
- Week view with no signal: "No signal. Your message is still here."
- Week view after tapping Stop: "The service couldn't take that request." (`makeWeek` has no case for `stopped`; chat says "Stopped.").
Fix: `offline: 'No signal.'` as the shared text, with chat adding "Your message is still here."; `stopped` in `makeWeek` shows no error.

### S8. The Week view says the week has not ended when it has, and shows nothing while it is written
`coach-ai-page.js:209-212`. With a finished week not yet written: "Last week. Your overview is written once the week ends on Sunday." and a "Write it now" button. The week has ended. While the page is writing it in the background the same text stands, and tapping "Write it now" then only waits for that one. The card shows none of the app's own numbers, though the design says they stay.
Fix: "Last week's overview isn't written yet." with the app's own line for the week (`facts.week`, for example "2 of 2 workouts done"); while `start()` is awaiting the background task, show "Writing your overview…" and no button.

### S9. The key screen assumes you know what an API key and a workspace are
`coach-ai-page.js:107-109`. The whole help is "Paste an API key from your Anthropic Console ... Give the key a workspace of its own with a $5 monthly limit." Nothing says what a key is, that an Anthropic account with bought credit comes first, or where the limit is set. The builder's own facts file has the steps (`planning/research/claude-api-facts-2026-12-17.txt:61-67`).
Fix: one line on what it is ("A key is a long password that lets this app use your Anthropic credit.") and numbered steps with their links: 1. Make an account at the Console and buy $5 of credit. 2. Optional but wise: make a workspace for this app and set its monthly limit to $5. 3. Create a key, copy it, paste it here.

### S10. A rejected key is "saved" and you are moved on with no way to replace it in reach
`coach-ai-page.js:94-106`, `:269-279`. With the service answering 401: toast "Key saved. Your key was rejected. Replace it.", the form is gone, you are on Chat under a banner whose only button is "Check again". Replacing takes Settings > Your key > Replace. Same for no credit: "Your key is out of credit or over its limit." with no next step. After "Check again" fails, focus falls to `<body>`.
Fix: when the check answers `key`, `permission` or `blocked`, stay on the form with the reason at the field (the key can stay saved or not; the form must stay). Give the banner a "Replace key" button, and for `credit` a link to the Console's billing page with "Add credit, then tap Check again". Return focus to the button.

### S11. Turned off, the key cannot be deleted
`coach-ai-page.js:111-116`, `:283-287`. Off shows only the notice (Turn on, Not now). "Delete key" and "Clear chat" are in Settings, which is hidden while off, so deleting the key means turning the coach on again. After "Turn off" the page stays scrolled part-way down the notice (scrollY 264) with the toast over the Turn on button.
Fix: when off with a key saved, a short card under the notice: "Your key (ends in XXXX) is still on this phone." with Delete key, and Clear chat when there is one. Scroll to the top on Turn off.

### S12. A lighter week ends only if you open the Coach page
`coach-ai-page.js:308`, `coach-ai-home.js`. Eight days after a lighter week was accepted, Home showed its normal line and nothing about the sets. The "End the lighter week" card is only at the top of Chat (not in the Week view either). An owner who does not open the Coach page stays on fewer sets with no reminder.
Fix: Home's row says "Your lighter week is over. Put your sets back?" linking to the card, on any day; also show the card in the Week view.

### S13. The Program page still says "Nothing is sent anywhere" one line above "Open the AI Coach"
`program-setup.js:160` (step C's file; the hooks patch adds the link right under it). With the AI coach on, close calls of that same coach are sent.
Fix, for "Needs at merge": "Nothing is sent anywhere, unless you turn on the AI coach."

## Could

- C1. `coach-ai-page.js:167`: at 320 px the placeholder "Ask about your training or food" wraps to two lines and is cut. Use "Ask about your log".
- C2. `coach-ai.css:77`: the toast sits over the message box for 5 s when the chat is short, and over Turn on after Turn off. Put it above the box (as `nutrition.css:303` does for its dock).
- C3. `coach-ai-page.js:46`, `:236`: `aria-label` on a `<pre>` with no role is not read. Add `role="group"`. The same blocks have their own scroll (320 px) inside a scrolling page, which traps a thumb; let an opened block grow.
- C4. `coach-ai-page.js:242-247`: "Delete key" turns into "Tap again to delete" with no announcement. Put the words in the status line too.
- C5. `coach-ai-page.js:212`: "Write it now" becomes "Stop" and focus falls to `<body>`; "Writing your overview" is in no live region.
- C6. `coach-ai-tasks.js:79`: a second lighter week asked for while one runs gets "It suggested a change that doesn't fit your program". Say "A lighter week is already running."
- C7. `coach-ai-page.js:181`: "Reading your log…" is still text. Principle P6 asks for something that shows work after 300 ms: three pulsing dots inside `prefers-reduced-motion: no-preference`.
- C8. `coach-ai-home.js:70-75`: the app's richer line ("Upper today. Going up: Seated Row to 105 lb." with "0 of 2 workouts done") waits for the close-call request, up to 30 s on a slow service. Show it before awaiting `closeCalls`.
- C9. `coach-ai-tasks.js:58-59`: with a workout open, Home still sent a close-call request for that workout (seen: `close` with the draft open). The pick cannot be used, since targets in an open workout do not change. Skip close calls while a draft is open.
- C10. The logger's row says "the coach's target" for the table's pick and the AI's alike; only the sheet says "The AI coach picked". "the AI coach's target" on the row would tell them apart.
- C11. `coach-ai.js:40`: "If something is not there, say the app has no record of it." The app does hold notes, food names and measurements; the coach is just not shown them. "say you are not shown that" is truer.
- C12. `coach-ai.js:46-51`, `:90`, `:101`: the instructions say "he" and "his". Fine for the owner; change to "the user" if anyone else ever gets this.
- C13. `coach-ai-page.js:167`: no count for the 500-character limit; a long paste is cut silently.
- C14. At 320 px the lighter-week card breaks "Upper: 6 sets" over two lines (`coach-ai.css:46-47`). Stack Now over After under 360 px.
- C15. After a request that never left the phone (address blocked), the meter still counted three requests "at most" 2.56 cents and used the day's tries. It is the safe side and bounded; the meter's note already says so. Review 2 owns the numbers.

## Checked and fine

- **Off by default.** Nothing was sent before Turn on; the preview opened with the keyboard, listed all four tasks word for word and sent nothing; Home's slot stayed hidden and loaded none of the coach's scripts.
- **Key screen.** Focus lands in the field; a wrong key gets a line under the field with `role="alert"` and `aria-invalid`; the field is 16 px and 48 px tall; nothing is under the tab bar at either size. Slow check: the button reads "Checking…" and is disabled, then "Key saved. It works." Busy, dropped and too slow each say so in plain words.
- **Chat failures.** Busy (529 and 429), dropped, too slow, offline, rejected, forbidden, no credit, refusal, cut off, unreadable, a web page in place of an answer, the month's cap, chat's cap and the day's cap each showed one plain line, kept the message in the box and put focus back in it. Stop while a request is out says "Stopped." and keeps the message.
- **Cards.** Sets, swap and lighter week fit at 320 px. Yes moves focus to Undo; Undo and No move it to the card's title; Enter works on all three. A stale card and a stale undo are refused in plain words. A refused suggestion says so under the reply.
- **Fixed answers.** Pain typed: the app's answer, nothing sent, marked "A fixed answer from the app." The model answering `medical`: its words are replaced. `other`: one line. Every sentence removed: "That answer named a number the app has not checked, so it isn't shown."
- **Settings.** Switches work by a tap on the box, a tap on the words and Space; rows are 56 px; the meter has a spoken name ("less than 1 cent of $5.00 used this month"); the key shows as its last four characters; Delete key asks twice; Replace and Cancel return focus where it was.
- **Logger.** "A close call. The AI coach picked one step lighter: 50 lb." with "The rule alone would ask for 55 lb x 11, 9, 9" and the way back, at both sizes with no sideways scroll.
- **Keyboard and names.** Tab order follows the screen; every focused control showed the 2 px ring; the accessibility tree names the group "Coach sections", the log "Chat", each card by its title, each checkbox by its label, the progress bar by its amount.
- **Contrast and size.** Lowest text contrast on the notice, chat, a card and settings: 6.76 to 1 (muted text on the raised card). Smallest text 12 px (the labels over "what was sent"), which the design system allows for supporting lines. No control under 44 px.
- **Reduced motion.** With reduce: no animation on the view switch, no transition on the toast or the fold arrows. All motion is inside `prefers-reduced-motion: no-preference`. Scrolling is instant.
- **No sideways scroll** on any screen at 375 or 320 px.

## The fixed instructions (tone, length, narrowness)

Read whole in `coach-ai.js:38-120`. Narrow and plain: one job each, "use only the facts in <data>", weights only as written, no percentages, no markdown, no hype, "no praise that the numbers do not support". Lengths suit a phone: welcome 45 words, overview headline 14 words with up to three short lines a list, chat 90 words with the answer first. The change rules make "none" the normal answer, which keeps cards rare. Two wording points are C11 and C12. I could not judge the real model's tone: the fake service answers with fixed text.

Nothing the owner asked for is missing: weekly overviews, welcomes, close calls and chat are all there. Limits worth knowing: the welcome shows only before that day's workout; close calls need the Program page's coach on (Settings says so when it is off).

## Rulings on the builder's decisions

| Decision | Ruling |
| --- | --- |
| The coach is a page of its own, in no tab | Keep, with a way in from Home at all times (S2) |
| Chat, Week, Settings as three views, Chat first | Keep |
| Home's slot above the calendar, with room for three lines | Change (S3, S4) |
| A welcome only on a training day before the workout, one a day | Keep |
| Close calls are asked from Home and the Coach page, never from the logger | Keep: Start took about 100 ms in every case |
| The app answers health and low-calorie messages itself from a word list | Keep the idea; fix the list both ways (M1, S1) |
| Sentences with an unchecked number are left out, with a note | Keep; do the same when a health word costs a line or a card (M1) |
| Saving a key sends one tiny check | Keep; a rejected key stays on the form (S10) |
| Turn off keeps the key, chat and overviews | Keep, with Delete key reachable while off (S11) |
| A lighter week is put back by a card after 7 days | Keep the card; show it on Home (S12) |
| Enter sends, Shift+Enter makes a new line | Keep |
| Money shown as "less than 1 cent", rounded up | Keep |
| A change card is one set more or fewer, a swap, or a lighter week | Keep |
| The last 30 requests are kept for "See what was sent" | Keep |

## Decisions worth the owner's attention

1. **Where the coach lives on Home.** Today it is a card above the calendar, only before training. Do you want a small Coach row on Home every day, and should the welcome sit above or below the Workout card? On a small phone the card pushes Start below the first screen.
2. **How cautious the health filter is.** "Sore shoulders", "aching quads" and "my doctor cleared me" get the fixed "see a professional" answer. I left those as they are and only removed the plainly wrong ones (numbers, torn between, not eating enough). Say if you want soreness to go to the coach.
3. **The same morning can give two different targets.** If the service answers before you tap Start, the logger shows the AI's pick; if it has not, the rule's. Nothing changes once the workout is open. That is the price of Start never waiting.
4. **The key field is a password field.** A phone may offer to save it in its password manager, which can copy it to iCloud. I could not test that on a real iPhone.
5. **A lighter week does not end by itself.** You are asked with a card. Today that card is only on the Coach page.
6. **Try it on the real phone before release.** The keyboard over the message box, the link out to the Console and back in the Home Screen app, and VoiceOver were not testable here.

## What I did not check

- A real iPhone or the Home Screen app: the on-screen keyboard over the sticky message box, safe-area insets, the password manager's offer, VoiceOver and Voice Control. The accessibility findings come from the page's structure and Chrome's accessibility tree.
- The real model: tone, length, whether it marks health messages `medical`, how often it offers a card. Fake service only.
- Text at 200 %, landscape, forced colors, a tablet or desktop width.
- The words of the privacy notice against Anthropic's terms, the cost figures, saved data, backups, the key's safety, two tabs. Review 2 owns those.
- The `unsupported` and full-storage screens were read in the code, not produced.
- A program with many days or long exercise names in a lighter-week card.

## Where my evidence is

Scripts, logs and screenshots are in my scratchpad and will not outlive it: `/private/tmp/claude-501/s/432179624025/scratchpad/e-r1/` (`checks/r1-*.cjs`, `r1-*.log`, `shots/r1-*.png`).
