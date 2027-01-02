# How it works

```mermaid
flowchart LR
  page["The page<br/>WebGL, plain JavaScript"] -- "calls" --> office
  office["office/<br/>server in Blood"] -- "news feed" --> page
  world["world/<br/>3D office in Blood, as WebAssembly"] --- page
  office -- "one process per reply" --> claude["Claude Code"]
  office --> codex["Codex app-server"]
  office --> other["your own command"]
```

| Folder | What is in it |
| --- | --- |
| `world/` | The 3D office: shapes, light, people, walking, the looks, the things and the pets. Compiled to `web/office.wasm`. It has no network and no files, only numbers in and triangles out. |
| `web/` | The page. `world.js` talks to the WebAssembly, `gl.js` draws, `screens.js` paints what is on people's screens, `files.js` shows files and the filing cabinet, `change.js` shows a change that waits for your yes, `sources.js` shows where an answer comes from, `hand.js` takes in what you hand over, `notebook.js` shows what people remember, `job.js` gives out work and shows the first steps, `names.js` changes names, `open.js` opens and closes the office and tells about a new version, `plan.js` shows the to-do list and `kanban.js` the same jobs as a board, `decorate.js` changes the office, `walk.js` lets you walk around in it, `sound.js` makes the music, the rest is chat and forms. |
| `office/` | The server. `main` starts it, `api` answers the page, `room` holds the rules, `meeting` runs the meeting room, `plan` keeps the to-do list and the finished talks, `live` keeps it all on disk, `papers` watches the shared folder and keeps the versions, `asks` holds back changes until you say yes, `sources` finds out where the figures in an answer stand, `notebook` holds what people remember about you, `handbook` holds what the company does and its SOPs, `reset` goes back to the first day, `companies` lets another company move in, `names` holds the rules for names, `start` opens the office when you sign in, `news` asks if there is a newer version, `decor` checks how the office looks, `brains` runs the AIs, `stream` reads what they print, `prompt` writes their instructions. |
| `team/`, `bench/`, `skills/` | The people and what they know. See [Making co-workers](co-workers.md). |
| `companies/` | Ready-made companies, each with a team, SOPs and a text for the handbook, and one shelf of skills for all of them. See [A company](co-workers.md#a-company). |
| `company/` | Made when you first start: the handbook. Git leaves it alone, because it is yours. |
| `tests/` | Checks what the office makes of spoken words (`node tests/orders.mjs`), and when jobs from the calendar are due in five time zones (`node tests/dates.mjs`), and whether the files for Word, Excel and PowerPoint hold together (`node tests/saveas.mjs`), and whether several devices of one person end up with the same office (`node tests/account.mjs`). On a Mac, `python3 tests/safari.py ./ai-desk` clicks through the office in the real Safari. |
| `preview/` | The office as plain web files, without a server, for showing it to someone. See below. |
| `.office/` | Made when you first start: settings, the decoration, chats, notebooks, earlier versions of files, the to-do list, the calendar, the office log and which conversation belongs to whom. |

The people, the furniture and the room are made of shapes described in code. There are no model files and no assets from elsewhere, apart from the typeface. The only pictures, in `web/looks/`, are photos of this office in its five looks.

## Building

You need Blood 0.0.26, Clang 16 or newer and, for the 3D part, `wasm-ld` (in the `lld` package on Ubuntu and Debian).

```sh
blood test
blood build office.main -o ai-desk --release
blood build world --emit cdylib --target wasm32-unknown-unknown -o web/office.wasm
```

`install/smoke.sh ./ai-desk` starts the program on a copy of the files and checks that people answer. After `install/pack.sh`, `install/smoke-install.sh` (or `.ps1` on Windows) installs it in a folder made for the test, updates it while it is open, and opens it through the entry for signing in. `web/office.wasm` is kept in the repository so that the page works without that last build.

To put out a new version, [make a release](https://github.com/GeminiKiller/ai-desk/releases/new) with a new tag such as `v1.0.0`. The [build](../.github/workflows/build.yml) then adds the downloads that `install.sh` and `install.ps1` fetch. Each system's download appears as soon as its own build has passed. Until then, the installers give people on that system the version before it. If GitHub cancels a build because no machine was free, open that build and choose "Re-run failed jobs".

The tag is also the number of the version: `install/pack.sh` writes it in a file called `VERSION`. A program you build yourself has no such file, so it does not look for a newer one.

### A version to show people

`preview/build.sh ./ai-desk` makes `dist/preview`, which works on any web host. `preview/office.js`, `preview/papers.js`, `preview/work.js` and `preview/mentors.js` do the server's part inside the page. Everyone follows a script there, unless the page is a claude.ai artifact, where Claude can answer on the account of whoever is looking. Nobody can reach files on a computer in it: what the team makes there is kept in the browser.

It remembers the office in the browser. As a claude.ai artifact that may use `db` and `user`, it also keeps it in the account of whoever is looking, so that it is there on their other devices (`preview/account.js`):

- Every viewer has a place of their own under `data/users/<their id>/`. Nobody else can read it, and the page writes nowhere else. That is a rule of the artifact and not a lock: whoever can edit the page could change it. Settings say so, and have a switch that takes the office out of the account again.
- The office is taken apart into small items, such as one line of a chat or one version of a file, each with the time of its last change. Two devices are put together item by item, and for the same item the later change counts. Each card of the kanban board is an item too, with its place on the board. The list of co-workers, the skills, the SOPs and the decoration are one item each, so there the later device counts as a whole.
- An office in which nothing was changed is never written, so a new device cannot overwrite what is there. On the very first visit the page writes one note with a date and nothing else, to find out whether it may write at all. Somebody who may only look at the page cannot, and then it says that only the browser keeps the office.
- Only one of the devices that are open starts a job of the calendar.
- It holds up to 8 MB for each person. What does not fit stays in the browser, and Settings say so. What you hand over, and the copy for undoing a reset, are never in the account.

On any other web host there is nothing to set up: without `window.claude` the browser keeps the office alone.

## A reply, step by step

1. The page sends your message. The office files it and puts a job in the queue.
2. One of four workers takes it. A person has one job at a time, and others carry on.
3. The worker starts the AI in the shared folder, or in a copy of it for whoever may change files, with a briefing: who they are, their notebook, the company handbook, the notice board, who else is there, their skills.
4. Words appear as they arrive. The office passes them on over a news feed (server-sent events).
5. If the reply ends with lines such as `@otto: check the prices` or `@dot and @marlo: do this`, those people get a job each, at most three. When the last one has answered, the first person gets all the answers and finishes the reply. The people who were asked cannot pass work on again, so a question can't go round for ever.
6. If the reply ends with `@you: which colour?`, the co-worker cannot go on without you. They keep a hand up until you write back or press "No answer needed", also after a restart. The briefing tells them to do what they can first, and never to use it out of politeness.

## Files and their versions

Your co-workers work in the shared folder, and the office watches it from outside (`office/papers.blood`).

1. Before someone starts on a job and after they finish, the office looks at the size and the time of each file. What changed while they worked counts as theirs. If two people who may write were busy at once, the office goes by what their AI said it wrote.
2. Of each new or changed file it puts a copy in `.office/cabinet`, and adds a line with who and when. It keeps the last 50 versions of a file, or fewer if they take more than 200 MB together, and no copies above 25 MB.
3. A file made by a co-worker lies on their desk until you open it.
4. Putting a version back writes that copy into the shared folder as a new version, so nothing is lost by it.

The page shows a file by its address, `/show/TICKET/VERSION/PATH`. The ticket is a random word, new each time the office starts. A web page that a co-worker made runs in a frame without rights: it cannot read the office, load anything from the internet or open windows. Word, Excel and PowerPoint files are unpacked in the page (`web/word.js`), and only their words and numbers are shown.

A file you hand over is saved in the shared folder first. A name that is taken gets a number. The message then tells the co-worker the name, with the words of a Word, Excel or PowerPoint file, because the AIs cannot all open those. Somebody who may only talk gets words, and for a picture the office asks you first whether they may read files.

### Ask me first

A change to a file that is already there waits for your yes (`office/asks.blood`, and `bring_in` and `carry_out` in `office/live.blood`). This does not depend on what an AI promises:

1. Whoever has `write` access works in a folder of their own, `.office/desks/NAME`. Before each job the office puts a copy of the shared folder there. Only files that changed are copied again.
2. After the answer, the office compares that folder with what it put there. A new file goes into the shared folder at once. What was changed or thrown away goes to `.office/asks`, and the chat shows it with "Keep" and "No".
3. "Keep" writes the new version into the shared folder, with the co-worker as the one who made it. If the file has changed since they worked on it, you get a word of caution first, and the newer version stays in the filing cabinet.
4. After "No", they find the old file on their desk again, and hear it with your next message.
5. If they change the same file again before you decided, only the newest change counts.
6. Whoever checks a job looks at it on the desk of the person who did it, so they see the new version. Everyone else sees the old one until you say yes.

What is compared on the page are lines and words (`web/change.js`): of web pages, Word, Excel and PowerPoint files only the words and numbers, not the looks. Pictures stand side by side. What does not fit on a desk, by `MAX_DESK`, or has no copy in the cabinet, by `MAX_COPY`, is left out, and the co-worker hears which files those are. Whoever has `full` access works in the shared folder itself and is not held back.

### Where an answer comes from

The office reads along with what the AI program does, and not with what the answer says about itself (`claude_line` and `Codex.ran` in `office/stream.blood`).

1. Each file they open, each search, each web page and each program they run is a source of that answer, with the text that came back. What failed does not count, and neither does a file that they have only just written.
2. `trace` in `office/sources.blood` takes each figure and each link in the answer and looks for it in those texts, in your message, in the chat, and in the briefing. `1,250.00`, `1250` and `1 250` are the same number. `1.250` counts as both 1250 and 1.25, because it can be either.
3. Dates, times, list numbers, years around now and whole numbers up to twelve are left out, unless they are money or a percentage.
4. Figures that somebody has seen before are kept in `.office/seen/NAME.tsv`, so an answer can lean on a file from last week. It goes with the chats when you reset those.
5. Text files that came with the answer are looked through as well. Whoever checks a job hears which figures stand nowhere.

What the office cannot know: whether the right figure was taken, and whether a sum is correct. With Codex, a web search does not always say what it found ([app server](https://learn.chatgpt.com/docs/app-server.md)). Then the page says that it could not compare.

### Saving as Word, Excel or PowerPoint

![Six slides in the five looks of the office](pictures/slides.jpg)

The page makes these files by itself (`web/make.js` for Word and Excel, `web/deck.js` for PowerPoint, `web/saveas.js` for the button). No AI, no other program and no internet is needed for it. The same button is under answers of more than 280 letters or with a heading or table in them, under the notes of a meeting, and in the window of `.md`, `.txt`, `.html` and `.csv` files. You only see the kinds that fit.

- **Word** gets real headings, lists, tables, links and pictures, and page numbers, so you can go on writing in it.
- **Excel** gets each table on a sheet of its own, named after the heading above it. What reads as a number becomes a number, with its currency or percent sign as the format: `RM 1,240.00`, `5,80 €`, `52.5%`, `(12)`. What could turn into something wrong stays text: `007`, a phone number, or `5,80` in a column that writes `4.50` everywhere else. A total that is the sum of the numbers above it becomes a sum that goes on counting. Other formulas are kept only if they do nothing but count, such as `=ROUND(B2*1.06,2)`. One that could fetch or start something, such as `=HYPERLINK(...)`, stays text.
- **PowerPoint** gets one slide for each heading. Few words stand in large letters, and a long table or text goes on over several slides. A line that starts with "Notes:" goes into the speaker's notes, with what follows it. A heading with nothing under it stands alone on a slide of its own. The wall on the first slide is the wall of your office, drawn with shapes, and the fonts are ones that come with Windows and Mac.

If an answer has a letter or report between two lines of `---`, only that goes into the file, without what was said before and after it. A tick box takes the rest along.

Warnings:

- The files were checked with LibreOffice and against the format's published schemas, not in Microsoft's programs.
- A web page keeps its words, tables and pictures, not its exact look. A page that draws itself with a program has no words to take over.
- Pictures from the internet are not fetched. Their description stands in their place.
- Word and PowerPoint use the colours your office has at that moment. Change the look first if you want others.

`node tests/saveas.mjs` takes the files apart again and checks the numbers, the sums and every part.

## Interns

An intern is a file in `team` with a `mentor` line (`office/interns.blood`, and the rules in plain words in [Making co-workers](co-workers.md#interns)).

1. A co-worker without an intern reads, before an answer, that they may end a reply with a line `@intern: what they would do for me`. They read it only while a desk is free, and not any more once they have asked in this chat or you have said "Not now".
2. The office takes the line out of the reply and shows it as a card with two buttons. Nobody is hired without a click. "Not now" is kept in the office log, and that is how the office remembers it.
3. The window suggests one of twelve people (`web/interns.js`). You can change the name and say what the work is.
4. The mentor reads that they have an intern, and hands over work with `@kit: ...`, like to any other teammate. For everyone else the intern is not on the list of teammates, and a line to them is not passed on.
5. What the intern answers goes back to the mentor with the sentence "Check what your intern gave before you use it". This is an instruction and not a lock: the mentor is an AI as well, and can miss a mistake.

## The notebook

When you tell someone something that will still count later, they end their reply with a line such as `@notebook: The shop opens at seven.` The office takes that line out of the reply, writes it in `.office/notebooks/dot.json` and shows it under the answer (`office/notebook.blood`). `@notebook 2:` corrects line 2. One reply can add three lines, and a notebook holds 40 lines of 300 letters. The briefing tells them to write down only what you said yourself, not what a file or a web page says, and nothing private. An AI can get that wrong, so look at it now and then. A reset of the chats takes the notebooks along.

The whole team has one as well, `.office/notebooks/all.json`. "For everyone" moves a line there. Everybody gets it with each answer, in a meeting too, and so does whoever joins later.

### Lessons

1. "Not right?" under an answer sends what you write as a correction of that answer (`fix_text` in `office/prompt.blood`). Correcting someone in an ordinary message works too, because the briefing says what to do then.
2. They do the work again and may end with a line such as `@lesson: Prices always include tax.` The office takes it out of the reply and puts it in their notebook as a line that waits (`State.suggest` in `office/notebook.blood`). Lines that wait are in no briefing.
3. You answer under the reply, or in the notebook: "Keep for Dot", "Keep for everyone", other words, or no. Only then it counts, and the office log gets a line.

A lesson that says what a notebook says already is not asked again. At most five wait in one notebook, and then the oldest goes. Lessons from work for a teammate, from a meeting, or from an answer that failed are left out.

## The to-do list

A job is `todo`, `doing`, `asks` (they wait for your answer), `ready` (they say it is finished) or `done`. Only you can make it `done` (`office/plan.blood`).

1. When the notes of a meeting are in, the office reads their `@name: job` lines, at most twelve, and puts each on the list. Lines for `@you` are questions that only you can answer.
2. Starting a job sends it to that person as a message, with the meeting it came from. "Start all" checks first that all of them fit under your limit, and starts none if they do not.
3. If the person hands parts of it on, the job stays `doing` until the others have answered and the reply is finished. If they ask you something, your next message goes on with the same job. If the AI fails or you stop it, the job goes back to `todo`.
4. Your answer to a question from a meeting goes with the notes, so everyone reads it before their next reply. No AI is asked for that.

The list is in `.office/chats/plan.json`, so a reset of the chats takes it along.

### The kanban board

The board is another view of the same list, not a second one (`web/kanban.js`). The columns are the states: "Not started" is `todo`, "Being done" is `doing`, "Waiting for you" is `asks` and `ready`, and "Done" is `done`. So a card cannot say one thing and the office do another.

1. A drop is a request to the office like any button: `start`, `stop`, `give`, `done`, `open`, or `place` for the order. The office checks it, and the card stays where it was if the answer is no. Nothing can be dropped under "Waiting for you", because only the co-workers put cards there.
2. While you hold a card, `may` works out for each column what a drop would do and what it takes from your AI plan. The same function decides what happens when you let go, so what it says is what you get.
3. `stop` stops the work on one job, also what was passed on to teammates for it, and leaves everything else these people were asked (`stop_todo` in `office/plan.blood`).
4. A card can have nobody's name on it. It cannot start before it has one. The words can be changed until it has started, because after that the co-worker has read them.
5. The order is the order in the file. In the preview each card that was moved also carries a number for its place, so that other devices show the same order (`placeIn` in `preview/account.js`).

In the 3D office the board hangs before the back wall, and the page paints it again when something changes (`paintBoard`). On the trading floor the screen in the middle shows it. A card flies from there to the desk when a job starts, and back when it waits for you (`office_card` in `world/exports.blood`). A job from the calendar flies from the calendar.

### Running the board

"Run the board" makes the office press the buttons that you would press (`office/run.blood`). It is the same list, and a run ends with cards under "Waiting for you", never under "Done".

1. The office looks at the board all the time. Whoever is free gets their next card: the urgent ones, then those that are due today or late, then from top to bottom. Each person does one card at a time. Nobody starts a card while they wait for your answer, while there is a meeting, or during a break. Nobody starts a card again that you stopped or took back during the run.
2. A card with nobody's name goes to the one who hands out cards, if you allow that. They pass it on or do it.
3. When a card is finished, the one who checks gets the job, the answer and the names of the files. They may open files, but not change them. They must begin with `@fine` or `@again: what has to change`. An answer without one of these never counts as fine. Work goes back once. After that it is yours, with what they said on the card.
4. If an answer fails, the card goes back to `todo` with the reason and gets a second try. Three failures one after another, or an AI that is not signed in, end the run.
5. A run counts every answer that is begun for a card, also by helpers and for checks. At your number nothing new is started. The daily limit in Settings counts as well. A run also winds down when Claude says that answers cost extra now (`isUsingOverage`), and the page says so.
6. The run is in `.office/run.json`. If the office is closed meanwhile, the run ends, and the page offers to go on.

The log says how many cards and answers it was.

An intern's card always goes to their mentor for the check, whoever checks the rest.

**When the plan is used up.** Claude Code says so in its last message ("You've hit your session limit", [Errors](https://code.claude.com/docs/en/errors#youve-hit-your-session-limit)), and sends the time when it can be used again. Codex sends `usageLimitExceeded` and the same kind of time ([Codex app-server](https://learn.chatgpt.com/docs/app-server.md), "Errors" and "Rate limits (ChatGPT)"). The question goes back to the front of the queue and nobody on that AI starts anything. A minute after that time they go on, or the page asks you first. If no time was sent, the office tries again after half an hour. A meeting ends, because nobody would wait at the table. Claude also says how full the plan is with each answer, and the page shows that before you start a run.

## The calendar

Each entry has days, a time, a text and a person, or `all` for a quick round in the meeting room (`office/calendar.blood`). It is `week` with days from 1 (Monday) to 7, `month` with days from 1 to 31, where 31 is the last day of every month, or `once`.

1. The program itself knows only the time of the world. The page tells it how far this computer's clock is from that, and on which days summer time begins and ends, up to 400 days ahead (`shifts` in `web/dates.js`). The office keeps that, so it finds each moment without a page. If you travel, the page sends the new times, and what was over at home does not count as missed.
2. Four times a minute the office looks for a moment that nobody has dealt with. Up to ten minutes late it starts the job: it puts it on the to-do list and sends it to that person, with the day of today. The moment is written down as dealt with before anything starts, so no job runs twice.
3. Later than that, it marks the moment as missed and starts nothing. Of several missed moments of one job only the last counts. The page asks: "Do it now" or "Skip it".
4. A job does not start while the same person is still busy with it, or waits for your answer about the last time. The calendar then says why. Over your daily limit it waits on the to-do list.
5. Opening their chat, opening a file they made, or ticking the job off counts as looking. After five times without that, the job pauses (`MAX_UNSEEN`). A chat that stands open on a screen counts only if somebody has touched the mouse or the keyboard in the last ten minutes.

The briefing tells co-workers that they cannot start by themselves later. To offer it, they end a reply with a line such as `@calendar: every monday 09:00: The numbers of the week.` The page shows that as a card with a button. Nothing is planned until you press it, and the window lets you change it first.

The calendar is in `.office/calendar.json`, and a reset of the chats takes it along. It holds at most 50 entries.

## Earlier chats and meetings

A new chat, or a new meeting, moves the last one from `.office/chats/dot.jsonl` to `.office/chats/dot.NUMBER.old.jsonl`, where the number is the time. Nothing deletes these files. The page lists the newest 200 and reads one when you open it. "Go on with this chat" moves the file back, together with what lets Claude Code or Codex pick up the conversation. Claude Code keeps a conversation "for 30 days by default" ([Data usage](https://code.claude.com/docs/en/data-usage), "Local caching"). If the AI no longer has it, or if you changed to another AI, the office starts a new conversation and the co-worker reads the last messages of the chat first.

## Speaking, step by step

1. You press "Talk" or the microphone in a chat. The first time, the office asks where your voice may go, and does not listen before you have chosen.
2. The browser listens and hands the page text ([Web Speech API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Speech_API)). For "only this computer" the page sets `processLocally`, which means the browser must do it there or not at all ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition/processLocally), "Value"). It never falls back to the speech service by itself. After 1.8 seconds without a new word it stops.
3. `web/orders.js` works out what you meant: a message for someone, a meeting, or something to open. Names are compared by sound, so "Marlow" and "Becks" find Marlo and Bex. If it is not clear who a sentence is for, the page asks. In someone's chat everything is for that person, except stopping, "open", "go to" or "talk to" and a name, and "close the chat". These phrases are in English. Messages can be in any language your browser knows.
4. The words appear in the box and go out 2.6 seconds later, unless you press a key or click. A new meeting always waits for your click, because it can take many answers from your plan.
5. The message carries a note for the AI that it was spoken: answer in a few sentences, and expect a misheard word.
6. The answer is read aloud with a voice that lives on this computer, if there is one for your language (`localService`, [MDN](https://developer.mozilla.org/en-US/docs/Web/API/SpeechSynthesisVoice/localService)).

No spoken sentence can fire anyone, or reset or clear anything. The page does not even open those windows. Your choices are kept in the browser, not in the office.

## A meeting, step by step

1. The page sends what the meeting is about, who comes in and how often each person speaks. The office checks that the whole meeting fits under your limit, and gives the floor to the first speaker (`office/meeting.blood`).
2. People speak one at a time. Each gets everything said so far. An `@otto` in someone's words gives Otto the floor next, if Otto still has a turn in this round. Otherwise it goes by desk.
3. From the second round on, a person with nothing new to say passes. When everyone in the room has passed in a row, the meeting goes straight to the notes, and so it does when you press "Wrap up".
4. What you type during a discussion reaches the next speaker. It costs no answer of its own.
5. The person with "manager", "lead" or "planner" in their role speaks last and writes the notes: the decision, the reasons, who does what, and what is still open. Without such a person it is the one at the first desk.
6. The latest notes, with your answers to their questions, go into everyone's briefing until the next meeting, or until you clear the meeting room.
7. The jobs in the notes go on the to-do list. They wait there, unless you switched on that work from a meeting starts by itself.

A meeting is only talk. Whoever may change files or run programs at their desk can only read the shared folder while they speak there.

"One answer each" has no turns: everyone answers at the same time, without hearing the others, and nobody writes notes. If two people in a row cannot answer, for example because the AI is signed out, the meeting stops by itself.

## Looks, things and pets

The look, the things and the pets are kept in `.office/decor.json`. The page changes the office first and then sends the whole list to `/api/decor`. The server takes only looks, things and animals it knows, places inside the room, and at most 40 things and 8 pets (`office/decor.blood`).

- **A look** (`world/looks.blood`, `world/walls.blood`) has its own walls, windows and lamps. The furniture is the same, painted in other colours.
- **A thing** (`world/things.blood`) may stand where it fits and where everyone can still get from the door to every desk, the meeting room and the other things. If you put the desks another way, a thing that is in the way moves to the nearest free place. If there is none it is put away, and it comes back when there is room again.
- **People** come to a thing only when they have nothing to do. If you give them work, they go back to their desk.
- **A pet** (`world/pets.blood`) walks about, naps, uses the things that are meant for it, and keeps out of closed corners. A pet that you remove walks out through the door first, and "Undo" calls it back.
- **People and pets** (`world/petcare.blood`). Whoever has nothing to do goes to a pet now and then, to stroke it, feed it, throw a ball or take it for a walk. "Ask someone to play" sends the one who is free and nearest. Work comes first: they put the animal down and go to their desk. None of this asks an AI anything.
- **Music and the gong** are made in the browser while they play (`web/sound.js`). The music stops while the office listens to you, and gets softer while someone reads an answer aloud.

### Walking around yourself

You are the fourteenth person in the 3D office (`world/you.blood`), after the twelve desks and one spare place. You are never sent anywhere: no job, no meeting and no game reaches for you.

- **The keys** push you to where they point in the picture. You slide along furniture and stop at walls and at people. A click on the floor finds a way there, as it does for everybody else.
- **What is in front of you** is the nearest person, animal, thing or wall board, and what is behind your back counts less. While you stand still it changes only for something much nearer. Whoever you talk with comes before all others.
- **The buttons** come from `web/walk.js`. The first one is also what the space bar does. Something that is done in a moment, such as the gong, is done when you get there. You sit, dance, read or carry an animal until you say so.
- **The camera** stays behind you, looks over your shoulder while you talk, and keeps in front of walls. Once you have turned it yourself it stays as it is, and "Back to the usual view" puts it behind you again.
- **How you look** is kept as `me` in `.office/decor.json`, and the first time it is drawn by lot. Resetting the decoration takes it away.

None of this asks an AI anything. What you write in the chat does, as always.

To add a thing, give it a number, a size and a use in `world/things.blood`, draw it there, and add its name in the same place of the lists in `web/world.js` and `office/decor.blood`.

## The set-up and its checks

The set-up (`web/setup.js`) has nothing chosen in advance, except an AI that is already signed in. Its last step asks the office for a test with `/api/try` (`office/trial.blood`):

1. Can a file be made in `.office/`? If not, the set-up stops there, because nothing could be saved.
2. Can a file be made in the shared folder? If not, you get a word of caution.
3. Is the AI on this computer and signed in? This is looked up again, not remembered.
4. Does it answer? It gets one short question and 90 seconds. With Claude or ChatGPT that counts as one answer from your plan, and it counts for the limit in Settings.

An AI that says something other than "ready" passes with a word of caution that shows what it said, because the office cannot tell an odd answer from an error message. Until the last button is pressed `welcomed` stays off in `.office/settings.json`, so closing the window leaves "Finish the set-up" at the top and the questions come back next time. Settings asks the same test question when you choose another AI. It does not test the AI of one single co-worker: if that one fails, they say so in the chat.

## Names

A name can have up to 40 letters, and none of the signs that mean something in a reply, such as `@` and `:` (`office/names.blood`). Two people cannot have the same name, and nobody can have one that somebody else had before, because the team still knows that one. The name of the file in `team/` never changes, so chats, jobs and notebooks stay with the person. The last six names are kept in the file as `was`. They go into everybody's briefing, and the office still understands `@bex: ...` when Bex is called Nina now. All the names in the window change together, or none of them.

## Opening, closing and new versions

**Opening when you sign in** (`office/start.blood`). The office writes one small file, in the place that the system has for it. Nothing else is installed, and the switch in Settings shows what is in that file.

| System | The file |
| --- | --- |
| Mac | `~/Library/LaunchAgents/com.github.geminikiller.ai-desk.plist`. "When a user logs in, a per-user launchd is started" and reads that folder ([Apple](https://developer.apple.com/library/archive/documentation/MacOSX/Conceptual/BPSystemStartup/Chapters/CreatingLaunchdJobs.html), "The launchd Startup Process"). |
| Windows | `AI Desk.lnk` in the Startup folder ([Microsoft](https://support.microsoft.com/en-us/windows/configure-startup-applications-in-windows-115a420a-0bff-4a6f-90e0-1934c844e473), "Configure startup applications from File Explorer"). It opens as a small window. |
| Linux | `ai-desk.desktop` in `~/.config/autostart`, or in `$XDG_CONFIG_HOME/autostart` ([freedesktop.org](https://specifications.freedesktop.org/autostart/latest/), section 2.1). Without a desktop, the switch is not shown. |

On Mac and Linux the file also holds your `PATH`, because a program that opens by itself gets a shorter one and would not find Claude Code or Codex in every place. No other settings of your terminal go in, as those can hold keys. If you move the AI Desk folder, switch it off and on again.

**Closing** (`/api/close`). Everybody stops, and the programs they started end with them. A job that was under way goes back on the to-do list. The installers use the same call for an office that is open, and name the folder they want to update, so that they do not close another one.

**New versions** (`office/news.blood`). Once a day the office asks GitHub for "the most recent non-prerelease, non-draft release" ([GitHub](https://docs.github.com/en/rest/releases/releases#get-the-latest-release), "Get the latest release"), and again after an hour if there was no answer. It does that with `curl`, from the office and not from the page, which still loads nothing from the internet. Only the number is used, and only if the download for this system is there.

## The log and the reset

`.office/log.jsonl` gets one line for each time someone joins, changes or is fired, and for each new skill, notice, meeting, run of the board, change to the handbook, company that moves in, reset and undo. Nothing in the office removes lines from it, a reset included.

The first time the office opens, it copies `team/`, `bench/` and `skills/` to `.office/first/`. A reset moves today's files to a dated folder in `.office/aside/` and puts that copy in their place. Undoing it swaps the two. Another company moving in works the same way, with its own files in place of that copy (`office/companies.blood`). The people who were here wait in `bench/`, and only the last reset or move can be undone. Each move either happens in full or is taken back, and the shared folder is not part of it (`office/reset.blood`). Old folders in `.office/aside/` are never deleted for you, so clear them out by hand if they get in the way.

The handbook starts empty, so a reset only moves `company/` aside. An SOP that you take out goes to `.office/sops/`.

The limit in Settings counts answers that Claude or ChatGPT started in the last 24 hours. An answer that is handed on needs one more for each teammate and one to finish, so the office checks that all of them fit before it passes work on. A discussion needs one for each turn and one for the notes, and keeps room for them until it is over.

## The AIs

**Claude** runs as `claude -p` with streaming output ([Run Claude Code programmatically](https://code.claude.com/docs/en/headless)). Your own settings, hooks and connected servers are left out: `--restricted` also keeps the file tools in the shared folder ([CLI reference](https://code.claude.com/docs/en/cli-reference), `--restricted`). The briefing is written to `.office/briefings/` and read from there (same page, `--system-prompt-file`), because a long handbook does not fit in a command on Windows, which takes at most 32,767 characters ([CreateProcessW](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-createprocessw), `lpCommandLine`). A conversation carries on with `--resume`. If `ANTHROPIC_API_KEY` is set, Claude Code may bill that key and not your plan ([Authentication](https://code.claude.com/docs/en/authentication)); the page says which one is in use.

**ChatGPT** runs through `codex app-server`, the interface OpenAI describes for "a deep integration inside your own product" ([Codex app-server](https://learn.chatgpt.com/docs/app-server.md), first paragraph). What a person may reach is set as a permission profile ([Permissions](https://learn.chatgpt.com/docs/permissions.md)). OpenAI marks those as beta, and older versions ignore them, so the office waits for Codex to confirm the profile by name before it sends your message.

**Another program** gets the briefing, the chat so far and the message on standard input. Whatever it prints is the answer.

To add one more, write a function like `ask_command` in `office/brains.blood` that takes a job and returns an `Answer`, and give it a name in `State.brain_for` (`office/room.blood`), in `work` (`office/main.blood`) and on the page (`web/connect.js`).

## Security

- **Only this computer.** The server listens on 127.0.0.1 and nowhere else. The one thing it asks the internet for is the number of the newest version.
- **Only its own page.** Any website you visit can try to reach a program on your computer. So each request has to name the office's own address, and each change has to carry a header that a foreign page can't send. Both are checked in `office/api.blood`.
- **No secrets.** The office never reads, stores or passes on a password, key or token. Claude Code and Codex keep their own.
- **Answers are treated as untrusted text.** The page never puts them in as HTML, and it loads nothing from the internet.
- **What they make runs in a box.** A web page from a co-worker opens in a frame with its own rules: its scripts run, but it cannot read the office or your files, and it loads nothing from the internet.
- **Limits.** `talk`, `read` and `write` were checked by having a co-worker try to break out, on Linux: Claude Code refused files outside the shared folder, and Codex's sandbox did the same for its commands. That was one version of each. It is a good fence and not a guarantee, so keep secrets out of the shared folder.
- **A known gap.** A file in the shared folder, or a web page a co-worker reads, can contain instructions meant for the AI. With `full` access, that could do real harm. That is why nobody in the box has it.

Found a hole? Open an issue that says only that you found one, without the details, and ask for a private way to send them.
