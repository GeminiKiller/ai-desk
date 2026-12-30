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
| `world/` | The 3D office: shapes, light, people, walking, the cat. Compiled to `web/office.wasm`. It has no network and no files, only numbers in and triangles out. |
| `web/` | The page. `world.js` talks to the WebAssembly, `gl.js` draws, the rest is chat and forms. |
| `office/` | The server. `main` starts it, `api` answers the page, `room` holds the rules, `meeting` runs the meeting room, `live` keeps the files, `handbook` holds what the company does and its SOPs, `reset` goes back to the first day, `brains` runs the AIs, `stream` reads what they print, `prompt` writes their instructions. |
| `team/`, `bench/`, `skills/` | The people and what they know. See [Making co-workers](co-workers.md). |
| `company/` | Made when you first start: the handbook. Git leaves it alone, because it is yours. |
| `preview/` | The office as plain web files, without a server, for showing it to someone. See below. |
| `.office/` | Made when you first start: settings, chats, the office log and which conversation belongs to whom. |

The people, the furniture and the room are made of shapes described in code. There are no model files, no pictures and no assets from elsewhere, apart from the typeface.

## Building

You need Blood 0.0.26, Clang 16 or newer and, for the 3D part, `wasm-ld` (in the `lld` package on Ubuntu and Debian).

```sh
blood test
blood build office.main -o ai-desk --release
blood build world --emit cdylib --target wasm32-unknown-unknown -o web/office.wasm
```

`install/smoke.sh ./ai-desk` starts the program on a copy of the files and checks that people answer. `web/office.wasm` is kept in the repository so that the page works without that last build.

To put out a new version, [make a release](https://github.com/GeminiKiller/ai-desk/releases/new) with a new tag such as `v1.0.0`. The [build](../.github/workflows/build.yml) then adds the downloads that `install.sh` and `install.ps1` fetch. Each system's download appears as soon as its own build has passed. Until then, the installers give people on that system the version before it. If GitHub cancels a build because no machine was free, open that build and choose "Re-run failed jobs".

### A version to show people

`preview/build.sh ./ai-desk` makes `dist/preview`, which works on any web host. `preview/office.js` does the server's part inside the page. Everyone follows a script there, unless the page is a claude.ai artifact, where Claude can answer on the account of whoever is looking. Nobody can reach files in it.

## A reply, step by step

1. The page sends your message. The office files it and puts a job in the queue.
2. One of four workers takes it. A person has one job at a time, and others carry on.
3. The worker starts the AI in the shared folder, with a briefing: who they are, the company handbook, the notice board, who else is there, their skills.
4. Words appear as they arrive. The office passes them on over a news feed (server-sent events).
5. If the reply ends with lines such as `@otto: check the prices` or `@dot and @marlo: do this`, those people get a job each, at most three. When the last one has answered, the first person gets all the answers and finishes the reply. The people who were asked cannot pass work on again, so a question can't go round for ever.

## A meeting, step by step

1. The page sends what the meeting is about, who comes in and how often each person speaks. The office checks that the whole meeting fits under your limit, and gives the floor to the first speaker (`office/meeting.blood`).
2. People speak one at a time. Each gets everything said so far. An `@otto` in someone's words gives Otto the floor next, if Otto still has a turn in this round. Otherwise it goes by desk.
3. From the second round on, a person with nothing new to say passes. When everyone in the room has passed in a row, the meeting goes straight to the notes, and so it does when you press "Wrap up".
4. What you type during a discussion reaches the next speaker. It costs no answer of its own.
5. The person with "manager", "lead" or "planner" in their role speaks last and writes the notes: the decision, the reasons, who does what, and what is still open. Without such a person it is the one at the first desk.
6. The latest notes go into everyone's briefing until the next meeting, or until you clear the meeting room.

A meeting is only talk. Whoever may change files or run programs at their desk can only read the shared folder while they speak there.

"One answer each" has no turns: everyone answers at the same time, without hearing the others, and nobody writes notes. If two people in a row cannot answer, for example because the AI is signed out, the meeting stops by itself.

## The log and the reset

`.office/log.jsonl` gets one line for each time someone joins, changes or is fired, and for each new skill, notice, meeting, change to the handbook, reset and undo. Nothing in the office removes lines from it, a reset included.

The first time the office opens, it copies `team/`, `bench/` and `skills/` to `.office/first/`. A reset moves today's files to a dated folder in `.office/aside/` and puts that copy in their place. Undoing it swaps the two. Each move either happens in full or is taken back, and the shared folder is not part of it (`office/reset.blood`). Old folders in `.office/aside/` are never deleted for you, so clear them out by hand if they get in the way.

The handbook starts empty, so a reset only moves `company/` aside. An SOP that you take out goes to `.office/sops/`.

The limit in Settings counts answers that Claude or ChatGPT started in the last 24 hours. An answer that is handed on needs one more for each teammate and one to finish, so the office checks that all of them fit before it passes work on. A discussion needs one for each turn and one for the notes, and keeps room for them until it is over.

## The AIs

**Claude** runs as `claude -p` with streaming output ([Run Claude Code programmatically](https://code.claude.com/docs/en/headless)). Your own settings, hooks and connected servers are left out: `--restricted` also keeps the file tools in the shared folder ([CLI reference](https://code.claude.com/docs/en/cli-reference), `--restricted`). The briefing is written to `.office/briefings/` and read from there (same page, `--system-prompt-file`), because a long handbook does not fit in a command on Windows, which takes at most 32,767 characters ([CreateProcessW](https://learn.microsoft.com/en-us/windows/win32/api/processthreadsapi/nf-processthreadsapi-createprocessw), `lpCommandLine`). A conversation carries on with `--resume`. If `ANTHROPIC_API_KEY` is set, Claude Code may bill that key and not your plan ([Authentication](https://code.claude.com/docs/en/authentication)); the page says which one is in use.

**ChatGPT** runs through `codex app-server`, the interface OpenAI describes for "a deep integration inside your own product" ([Codex app-server](https://learn.chatgpt.com/docs/app-server.md), first paragraph). What a person may reach is set as a permission profile ([Permissions](https://learn.chatgpt.com/docs/permissions.md)). OpenAI marks those as beta, and older versions ignore them, so the office waits for Codex to confirm the profile by name before it sends your message.

**Another program** gets the briefing, the chat so far and the message on standard input. Whatever it prints is the answer.

To add one more, write a function like `ask_command` in `office/brains.blood` that takes a job and returns an `Answer`, and give it a name in `State.brain_for` (`office/room.blood`), in `work` (`office/main.blood`) and on the page (`web/connect.js`).

## Security

- **Only this computer.** The server listens on 127.0.0.1 and nowhere else.
- **Only its own page.** Any website you visit can try to reach a program on your computer. So each request has to name the office's own address, and each change has to carry a header that a foreign page can't send. Both are checked in `office/api.blood`.
- **No secrets.** The office never reads, stores or passes on a password, key or token. Claude Code and Codex keep their own.
- **Answers are treated as untrusted text.** The page never puts them in as HTML, and it loads nothing from the internet.
- **Limits.** `talk`, `read` and `write` were checked by having a co-worker try to break out, on Linux: Claude Code refused files outside the shared folder, and Codex's sandbox did the same for its commands. That was one version of each. It is a good fence and not a guarantee, so keep secrets out of the shared folder.
- **A known gap.** A file in the shared folder, or a web page a co-worker reads, can contain instructions meant for the AI. With `full` access, that could do real harm. That is why nobody in the box has it.

Found a hole? Open an issue that says only that you found one, without the details, and ask for a private way to send them.
