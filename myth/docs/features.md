# What Myth does, feature by feature

## What's new — two tabs on the home bar, Myth AI everywhere, a Planner that researches

**The home bar has two tabs.** Two folder-style tabs rest on the bar — Myth AI and Planner — the
active one filled with its mode's colour and running straight into the bar. Press `Ctrl+.` to flip,
or type `/chat`, `/plan` or `/trip` straight into the bar. There is no separate Capture mode any
more: Myth AI does the sorting itself, and today's plan lives inside the Myth AI box under the bar.

| Mode | What typing does |
|---|---|
| **Myth AI** | Plain sentences get sorted into tasks, meetings, money, habits, ideas…; questions get answers; instructions get done (below). Paperclip / paste / drop to hand it files. The box under the bar carries today's plan pills and the conversation, over a living animated backdrop. |
| **Planner** | Myth Planner lives here now. A strip of plan types — trip, event, study, fitness, food & diet, money goal, business, website, writing, home, career, routine, anything — each with a short form (the trip one has From / To place autocomplete: type "ko" and pick Kodaikanal) and one-tap examples. The plan opens right under the bar; short follow-ups typed in the bar edit it ("budget 40k", "move it to March", "start trip"). |

Every non-trip plan gets a dated milestone schedule **plus a playbook for that kind of plan**: an
offline widget that works with no model (a training week sized to your sessions and level, a 7-day
Indian meal rotation for the diet and goal, a month-by-month savings schedule against your income, a
study-hours budget, an event budget split with per-head cost, an hour-by-hour routine day) and, from the
AI brain, mode-specific sections — weekly syllabus tables, mock-test schedules, grocery lists,
vendor checklists and run-of-show, startup costs, sitemaps and launch checklists, skills-gap tables,
habit stacks — rendered as lists, tickable checklists, tables and schedules
([`src/ai/planner/planGuide.js`](../src/ai/planner/planGuide.js)).

**Myth AI can do everything in the platform, from anywhere.** A floating Myth button follows you into
every module on desktop (`Ctrl+J`; phones use the centre tab). Ask, or tell it what to do — it runs real
actions and reports each one with a ✅ line:

- "Add task pay rent on the 1st", "log 250 for lunch", "habit: read 20 pages", "meeting with Ravi Friday 3pm"
- Hand it a PDF and say **"add this file to learning"** — the file lands on a Learning card (with its notes),
  or "…to project Acme", "…to drive"
- **"Make a cheat sheet on SQL joins and add it to learning"** — it writes the document and saves it as a
  real file (PDF, Markdown, text, CSV, HTML or JSON) where you asked
- "Create project portfolio website with a plan", "move React hooks to applied", "plan a trip to Goa in Dec"

The model asks for actions with a small fenced block at the end of its answer (see
[`src/ai/assistant/actions.js`](../src/ai/assistant/actions.js) for the catalogue); the everyday file sentences also work with no
model at all. Learning cards now hold notes, attached files and links, with an "ask Myth for a study
sheet" button on each.

**Myth Planner researches the destination.** A trip now comes back with every road option (OSRM
alternatives, named by highway), every way to get there with time and cost, areas to stay in, stays across
budget / mid / luxury, must-sees and hidden gems, what to eat, events around your dates, tips — plus
itineraries for all seven styles and several themed ones (nature, heritage, food…), each with a map link
per stop. The research runs on the same model as the chat, set in **Settings → AI brain**.

## The modules

| Module | What it does |
|---|---|
| **Tasks** | Four views. **Dashboard**: weekly goal, on-time rate and focus time as bars; open, due today, overdue and day streak; a 30-day chart of tasks finished; the one task to do now with Start and Done; a time-tracker ring for the running timer (or focus hours per day); progress cards per project with days left and the next task; this week's timeline (drag a task to another day); who you are waiting on; recently finished; quick wins (15 minutes or less). The weekly goal is set on the Overview card or by telling Myth AI. **Week**: Monday to Sunday with tasks and calendar events. Then a list grouped by Overdue, Today, Next 7 days, Later and No date, or a board by status (drag cards between To do, Doing, Review, Blocked and Done). Smart quick add: `pay rent friday #home !5 @bills ~30m every month` sets the date, project (created if new), priority, tags, time needed and repeat. Each task has notes, checklist steps, status, project, priority, tags, time needed, "waiting on" and an optional repeat (the next one appears when you finish). Search, filters (project, priority, tag, waiting on), four sort orders, select many at once (done, due date, priority, project, delete), one click to move everything overdue to today, add to today's plan, a timer that logs to Track and adds the time to the task, "break into steps with Myth", duplicate. |
| **Finance** | Month by month, with income, spending and net compared with last month. Spending by category, monthly budgets per category or for the whole month (warns when over), search, edit any entry, and CSV export. |
| **Habits** | Tick the last 7 days, a weekly goal ("5 days a week"), current and best streak, a 12-week history, edit, archive. |
| **Calendar** | Month grid with events, tasks due and reminders. Pick a day for its agenda (or the next 7 days); click anything to edit it. Events can repeat daily, on weekdays, weekly, monthly or yearly, and carry an end time, a location and notes. |
| **Learning** | Four stages (want to learn, learning, applied, taught). Each card holds notes, files, links, a progress percentage and a target date; 100% moves it to Applied. |
| **Journal** | Entries with a mood, a writing streak, a 30-day mood chart, search, edit, and "on this day" (a month ago and earlier years). |
| **Today's plan** | The pills under the home bar. A day's plan is deleted automatically once the day ends. |

## The chat can do everything

Everything in the modules can be done by talking to Myth AI: add, change, rename, reschedule, delete,
tick off and list. Examples: "move the team sync to Friday 3pm and make it weekly", "add steps to the
invoice task: export PDF, email client", "set a food budget of 6000", "I walked today", "how much did
I spend last month", "mark rust as 60% done, target end of January". The full list of actions is in
`src/ai/assistant/actions.js` and `src/ai/assistant/manageActions.js`.

Say **"undo"** to take back the last change the chat made. Drive passwords are never handled in chat.

## How capture works

Type (or tap the mic and speak) into the home bar in Myth AI mode:

| You type | What happens |
|---|---|
| `Design review with client tomorrow 3pm` | Meeting note + calendar event |
| `Renew insurance by friday urgent` | Task, due Friday, priority 5 |
| `idea: dark mode for reports` | Saved to the idea vault |
| `spent 250 on lunch` | Expense under Food |
| `received 85000 salary` | Income entry |
| `habit: morning walk` | New tracked habit |
| `Amma's birthday June 12` | Yearly birthday reminder |
| `What's overdue?` | Answered inline by Myth AI |

Anything phrased as a question or request goes to the assistant and streams its answer
below the bar. Click the sparkle icon to force Ask mode. Work and personal share one
flow — there is no mode to switch.


## The home screen — Life Command Center

The landing page does not list modules; it answers **"what matters right now?"**

```
GOOD AFTERNOON, BOSS
Your day is 64% complete            5 of 8 commitments done · 2.5 hours of focus time left

NEEDS ATTENTION          TODAY                       MYTH SAYS
Submit proposal          09:30  Client meeting        "You have 2.5 hours of focused time
  due today              11:00  Focus — Proposal       left. I'd finish 'Submit proposal'
Expense report           13:00  Lunch                  before starting anything new."
  3 days overdue         ——— 14:00 ———                11:00–12:00  Submit proposal
[Handle these]           15:30  Review GIS project     16:00–16:45  Expense report
                         18:30  Gym                    [Follow Myth's plan]
```

- **Day progress** counts today's commitments — tasks due by today, plan pills, habits and
  timed events — and how many are already done or behind you.
- **Needs attention** ranks overdue tasks, things due today, blocked tasks, meetings starting
  within 90 minutes, bills, project deadlines and (after 6 pm) habits still open.
  **Handle these** opens a triage sheet where each item is decided on the spot: done, start
  now, move to tomorrow / next week, tick the habit, mark the bill paid.
- **Today** is the clock view: events, meetings and focus blocks with a live now-marker.
- **Myth says** looks at the free gaps between your events until 9 pm, ranks open tasks
  (overdue → due today → in progress → high priority), fits up to four focus blocks into
  those gaps and explains the order in one line. **Follow Myth's plan** writes the blocks
  onto today's calendar (kind `focus`, linked to the task), marks the first task *doing*
  and mirrors them into today's plan pills. When a model is reachable it rephrases the line
  in its own voice; the schedule itself never depends on the AI.

The assistant reads the same data: ask *"what matters right now?"*, say *"follow the plan"*
or *"clear the plan"* in the capture bar. The logic is pure (`src/ai/day/commandCenter.js`) and
covered by `npm test`.


## Myth Daily Brief — the status card

The hero tile on the home screen is a brief that rewrites itself from live data every minute
(`src/ai/day/dailyBrief.js`):

```
Good morning, Mukil.
Today               7 tasks · 2 meetings · 1 deadline
Your focus          Finish homepage design.
Potential problem   Project X is 2 days behind.
Personal            Electricity bill due tomorrow.
Learning            30 min React practice.
Suggested schedule  09:00 → Deep work — Finish homepage design
                    11:00 → Design review
                    12:00 → Admin & inbox
                    14:00 → Project time
```

- **Today** counts tasks due by today, meetings and events on the calendar, deadlines (projects
  and milestones due today or tomorrow, priority-5 tasks due today) and reminders.
- **Your focus** is what MITH NOW would pick for the current window, else the top "needs
  attention" item, else the highest-priority open task.
- **Potential problem** looks for a project behind the calendar (task progress vs. time
  elapsed, or a slipped milestone), then overdue tasks, an overbooked day, missed reminders, a
  project due tomorrow with open work, and — in the evening — habits not ticked.
- **Personal** reads bills and birthdays due today or tomorrow and personal reminders; with
  none of those it shows the habits still open.
- **Learning** takes the item currently in the "learning" stage (30 minutes, 20 when several
  are active), or invites you to start one from "want to learn".
- **Suggested schedule** merges today's timed events, Myth's focus blocks and — when the
  calendar is nearly empty — a morning deep-work slot, an admin slot at noon and project time
  in the afternoon. Past items are struck through; the current one is highlighted.

Each line opens the module it came from. Myth AI carries the same brief (`DATA.dailyBrief`),
answers "brief me" / "how does my day look" from it offline, and the first open of the day
before noon shows it as a toast.

## MITH NOW — "What should I do now?"

The big button under the greeting is real-time decision support. It measures the minutes
until the next thing on the clock, picks the one task that best fits that window and fills
what is left with quick wins:

```
MITH NOW                                   2:03 PM
You have 47 minutes before your next meeting.
  Meeting: Design review at 2:50 PM                 [Prep]

MITH RECOMMENDS
  BEST USE OF THIS TIME                    Estimated
  Finish Project X task                      35 min
  Client Dashboard · due today
  [Start now · 35 min]  [Already done]  [Not this one]

  THEN
  12 minutes remaining.
  ✓ Quick win  Reply to 2 pending messages    10 min

  ✨ "Boss, the dashboard task is due today and fits cleanly; the twelve
      minutes after are enough to clear the two replies."   llama-3.3-70b
  OR INSTEAD  [Wireframes for reports 60m] [Book dentist 15m] …
```

- **The window** (`currentWindow`) is measured to the next timed event or meeting, minus a
  3-minute buffer; inside an event it starts when that event ends; with nothing on the
  clock it runs until 9 pm.
- **Best use** ranks open tasks — overdue, due today/tomorrow, in progress, priority — and
  prefers the highest-ranked one whose estimate fits. If nothing fits, the top task is
  offered as a *partial* sprint ("make a dent in"). Under 10 minutes only quick wins are shown.
- **Quick wins** (≤ 15 min each, up to three) come from small tasks, today's plan pills,
  unresolved action items for meetings in the next two days, meetings that still need a
  follow-up and (after noon) habits still open. Each has a one-tap tick.
- **Start now** creates a focus block on today's calendar linked to the task, marks it
  *doing* and starts a countdown in the sheet (and in the button itself). **Done** completes
  the task; **Stop** keeps it open and trims the block to the time actually used.
- **It learns.** Mith keeps a small model of your behaviour (`nowLearn`, persisted):
  suggestions you skip are demoted (strongly for the rest of the day), projects you start
  work on at a given hour get a boost at that hour, and the real duration of every sprint
  you finish calibrates future estimates for tasks of that priority (an exponential moving
  average per priority bucket). An explicit estimate on a task always wins.
- **The model gets a second look.** When an AI is reachable, the rule-based answer is sent
  as a decision brief (window, pick, alternatives, quick wins — no private contents). The
  model may keep the pick or swap in one of the listed alternatives, and writes one line
  explaining the call. Anything outside the candidate list is ignored, so the model can
  steer but never invent work. Offline, the rule-based answer stands on its own.

Ask the assistant *"what should I do now?"* for the same answer in text. The engine is pure
(`src/ai/day/mithNow.js`) and covered by `tests/mithNow.test.mjs`.


## Automatic project creation

Say what you're setting out to do and Myth turns it into a project — but asks first.

```
You:   I need to launch my portfolio website next month.

Myth:  I drafted a plan for "Portfolio Website" — 6 milestones, 25 tasks, finishing Sat, Oct 31

       1. Research      4 tasks   by Sep 14
       2. Content       4 tasks   by Sep 24
       3. Design        4 tasks   by Oct 4
       4. Development   5 tasks   by Oct 21
       5. Testing       4 tasks   by Oct 28
       6. Launch        4 tasks   by Oct 31

       Nothing is created yet.            [Not now]  [Create project]
```

- **Detection** looks for an undertaking, not an errand: an intention opener ("I need to",
  "I want to", "let's", "help me"), a verb like *launch / build / organise / renovate /
  write / start*, and a deliverable (website, app, wedding, bakery, book, trip, exam, job,
  marathon…). "Buy milk tomorrow" and "finish the report by Friday" stay ordinary tasks.
  Explicit forms work too: `new project: Acme dashboard redesign`, `project: bakery`.
- **Deadline** comes from the sentence — *next month* means the end of next month, *in
  December* the end of December, *by end of year*, *in 6 weeks*, *by Oct 15*. Without one,
  the template's horizon is assumed and the sheet says so.
- **The plan** comes from a template for the kind of project (website, event, writing,
  business, home, learning, travel, campaign, career, fitness, generic): 5-6 milestones
  with 3-5 tasks each, spread across the runway so every task has a due date and the last
  milestone lands on the deadline. When a model is reachable it tailors the task names to
  your specific project in the background; the schedule never depends on it.
- **Ask before creating 30 tasks.** The proposal sheet lets you rename the project, move
  the deadline (everything reschedules), untick tasks or whole milestones, then press
  **Create project**. Only then are the project, its milestones and the ticked tasks
  written. In chat, *"create project"* or *"yes"* confirms, *"discard the proposal"* drops it.

Logic lives in `src/ai/planner/projectPlanner.js` (pure, covered by `npm test`); the sheet is
`src/features/projects/ProjectProposal.jsx`.


## Myth Planner (compass icon at the right end of the dock)

One chat, many kinds of plans. Type a sentence; the Planner works out the **mode** and opens
the right sheet. Every plan moves **draft → planned → confirmed → live**.

**Trip mode** — `Trip from Chennai to Goa 20–24 Dec for 2, budget 30k, relaxed`

- The sentence fills the form (from, to, dates, travellers, budget, style, transport); edit
  anything, then **Plan**. The engine geocodes both places, routes them (OSRM), pulls the
  forecast for the dates (Open-Meteo, 16 days ahead), finds sights, restaurants and stays
  around the destination and fuel stations along the route (OpenStreetMap via Overpass) —
  all free, keyless services called straight from the browser.
- You get several itineraries — *Classic highlights*, *Slow & easy*, *Explorer*, *Budget
  saver* (the style you asked for comes first) — each a day-by-day schedule built from real
  places: departure, fuel stops, arrival and check-in, sights per day (indoor first on rainy
  days), lunch and dinner picks, the drive home. Plus a map, a budget estimate (fuel/tolls or
  tickets, stays, food, activities) against your budget, stays and restaurants with
  navigate links, and a packing list driven by the forecast. When a model is reachable it
  re-orders the days using only the places found; the plan never depends on it.
- **Confirm this plan** creates a project *Trip: Goa* (pre-trip checklist, one milestone per
  day, an after-trip wrap-up) and one calendar entry per trip day. Asked first, as always.
- **Start trip — go live** turns on location: it follows the device (or a typed place when
  there is no GPS), shows where you are, the weather now and the next hours, what is nearby
  in tabs — fuel, food, stays, hospitals/pharmacies, ATMs — with distance, direction and a
  navigate link, your progress along the route with km remaining and the next fuel stop,
  today's itinerary as tick boxes, a check-in log, and a "Myth says" strip of advice that
  updates as you move: rain coming, lunch spots at lunchtime, the nearest stay after dark.

**Other modes** — event, study/exam, fitness, business, website, writing, home, career:
the sentence becomes a dated milestone plan (tailored by the model when available) with
mode extras — a study-hours budget per phase, an event budget split, a training week —
**Confirm** creates the project, **Go live** shows what the plan asks of you today.

Inside a session the chat edits the plan: *"make it 3 people"*, *"budget 40k"*, *"relaxed"*,
*"start trip"*, *"I'm at Tindivanam"*, *"end trip"*. Logic: `src/ai/planner/planner.js` (pure,
tested), `src/ai/planner/geo.js` (services), `src/ai/planner/tripEngine.js` (orchestration).


## Reminders — nudges at the right time

*More → Reminders*, or just say it anywhere: **"remind me to call Ravi tomorrow at 5"**,
**"pay rent every 1st"**, **"water the plants every evening"**, **"don't forget the dentist on Friday"**.
The engine (`src/ai/reminders/reminders.js`) reads the date, the time and the repeat out of the sentence
and guesses a category (people, money, health, work, errand, home); the panel previews what it
understood before you press *Remind me*.

- **Repeats** — daily, weekdays, weekly (on a named day), monthly (on a day of the month), yearly.
  Marking a repeat done rolls it to its next date and counts the streak; a one-off closes.
- **Snooze** — 10 min, 1 h, 3 h, this evening, tomorrow 09:00, next Monday. Move a reminder
  a day or a week, change its repeat, or edit everything in a small form.
- **Sections** — overdue, today, tomorrow, this week, later; done stays collapsed underneath.
- **Notifications** — a reminder fires as a system notification at its minute, with a *Done*
  action, plus a heads-up 30 minutes before a timed one and a morning rundown when the day
  carries several. Reminders are exempt from the notification budget and the delivery windows;
  quiet hours only hold back the heads-up, never the alarm itself.
- **Myth suggests** — reminders proposed from the rest of your data: a 30-minute heads-up before
  today's meetings, tasks due today or tomorrow, bills and birthdays in the next three days.
  One tap adds them.
- **Myth AI** — the assistant sees every reminder (`DATA.reminders`), answers "what are my
  reminders" / "anything overdue" offline, and can add, complete, snooze, delete and list them
  through actions. "done with the dentist reminder" and "snooze rent for 2 hours" work without
  a model too.

Reminders sync with everything else and show up in the bridge's search.

## Smart notifications — the Notification Intelligence Engine

Myth does not send "Task due tomorrow". `src/ai/reminders/notifications.js` reasons over the same
live data as the Command Center, and only speaks when it can say why:

> **You should handle this today.**
> Proposal is due tomorrow and needs ~2 hours.
> Your calendar is already full tomorrow (3 meetings).
> You have 3 hours free today — the 14:00–16:00 slot fits it.
> **Block 14:00–16:00 today →**

What it reasons about: a task due tomorrow that tomorrow cannot absorb (estimate vs. free
time, with a slot today), a day that is overbooked (and which tasks to move), overdue work
as one notification instead of one per task, a project deadline the remaining free time
cannot cover,
bills with what they cost last time, habit streaks that end at midnight, a birthday with
nothing planned, work stuck "in progress", and a morning with no plan.

**No spam, by policy** (`selectForDelivery`): quiet hours (default 22:00–07:00), a
lock-screen budget per day (default 4), at most two per check, "fyi" items only around
8:30 / 13:00 / 18:30, and never the same situation twice unless it changed or got worse.
Every notification carries an action (block time, move tasks, add a follow-up, prepare…),
plus snooze (until tomorrow 08:00) and dismiss (comes back only if the situation changes).

| Where | What you get |
|---|---|
| Bell (top right) | Every notification with its reasoning and its action, snooze, dismiss |
| Lock screen / system | Only what passes the delivery policy, through the service worker |
| Background push | The scheduled digest (`netlify/lib/digest.mjs`) runs the same engine on your synced data |
| Settings → Notification intelligence | Daily budget, quiet hours, and a live preview of what Myth would say now |
| Myth AI | "What should I handle today?", "anything urgent?", "why did I get that notification?" |
