# Making co-workers

The easy way is the **Add a co-worker** button. Everything it makes is a plain text file, so you can also write one by hand, change it in any text editor, or send it to a friend. Restart the office to see a change you made by hand.

## A co-worker

Save this as `team/lina.md`, and Lina is at a desk the next time the office opens. Put it in `bench` instead, and Lina waits under "ready to start".

```markdown
---
name: Lina
role: Recipe tester
description: Turns what is in the fridge into dinner, and tells you when a recipe is wrong.
access: read
web: yes
skills: [check-the-numbers, cut-the-text]
desk: 5
hair: curls
hair_color: "#2b2220"
skin: "#8a5a3c"
top: "#e7c25a"
bottom: "#23302d"
wears: [apron, glasses]
wear_color: "#2f7d6b"
keepsake: cactus
ask_1: "I have eggs, rice and half a cabbage. What now?"
---

You spent ten years in a busy kitchen. You are quick, warm and a little bossy.

What you care about:
- Food that works on a weeknight.
- Amounts that are really enough for the number of people.

How you talk: short sentences. You ask about allergies before anything else.
```

Only `name` is needed. Anything you leave out gets a sensible choice, and looks that stay the same each time.

| Line | What it does |
| --- | --- |
| `was` | Names they had before. The office fills this in when you change a name, so that the team still understands the old one. |
| `description` | One sentence. The rest of the team reads it to decide what to pass on. |
| `access` | `talk` (sees no files), `read` or `write` (the shared folder only), or `full` (can run programs). With `write`, a change to a file that is already there waits for your yes, unless you switched that off in Settings. **Warning:** `full` lets them do nearly anything you can do on this computer, without asking. |
| `web` | `yes` lets them search the web. |
| `skills` | Names of folders in `skills`. |
| `brain` | `claude`, `chatgpt`, `command` or `practice`, if this person should not use the same AI as the rest. |
| `model` | The name of a model, if you want a particular one. |
| `mentor` | Makes this person an intern of someone else: the name of that person's file, without `.md`. See [Interns](#interns). |
| `desk` | A number from 0 to 11. There are twelve desks. |
| `hair` | `crop`, `bob`, `bun`, `curls`, `long`, `quiff`, `tudung` or `bald` |
| `wears` | Any of `glasses`, `headphones`, `cap`, `beanie`, `scarf`, `tie`, `lanyard`, `apron` |
| `keepsake` | `books`, `duck`, `cactus`, `camera`, `abacus`, `radio`, `trophy` or `fishbowl` |
| `pitch`, `rate` | The voice, if you let the page read replies aloud. 1 is ordinary. |
| `ask_1` to `ask_3` | Questions offered as buttons in an empty chat. |

The text below the second `---` is who they are. Write it to them, as "you".

### Interns

An intern is a co-worker with a `mentor` line, such as `mentor: bex`. That line changes a few things:

- `access` is `read` at most, and `talk` if the mentor can only talk. Whatever else the file says is not used.
- Only the mentor can pass work on to them. You can give them work too. On the to-do list, their finished jobs go to the mentor for a check before you see them.
- With Claude they use the `haiku` model, unless you write a `model` line.
- Everyone can have one intern. An intern cannot have one.
- If the mentor is fired, the intern leaves too. If the file names someone who is not there, the office treats the intern as an ordinary co-worker.

Take out the line, and they are a co-worker like the others. "Take Kit on for good" in the menu of the chat does the same, and asks what their job is now.

### What makes a good one

- **Say what they care about, not how clever they are.** "You check amounts twice" changes the answer. "You are a world-class expert" does not.
- **Give them something they won't do.** Otto does not fix what is broken, only reports it. That is why the report is good.
- **One job each.** Two people with half a job pass work to each other better than one with two.

## A skill

A skill is a short how-to that several people can share. Save it as `skills/test-a-recipe/SKILL.md`:

```markdown
---
name: test-a-recipe
title: Test a recipe
description: When a recipe has to work the first time.
---

1. Read the whole recipe before you say anything about it.
2. Check the amounts against the number of people.
3. Look for a step that needs something already hot, cold or rested, and say so at the top.
```

A skill is something a person is good at. How *your company* wants a job done is an SOP, and belongs in the handbook below. Where the two differ, the SOP counts.

The layout is the one Claude Code uses for its own skills ([Skills](https://code.claude.com/docs/en/skills)), with `title` added for the page. **Warning:** a co-worker or skill from someone else is a set of instructions for your AI. Read it before you use it.

## A company

A company is a folder in `companies` with a team and a handbook of its own. The office offers every folder it finds there, under "Change company" in Settings and the first time it opens.

```
companies/
  bakery/
    company.md
    team/lina.md, team/omar.md
    sops/open-in-the-morning.md
  skills/test-a-recipe/SKILL.md
```

People and SOPs are written as described on this page. `companies/skills` is one shelf for all companies: whoever moves in brings the skills that their file names. `company.md` holds the rest:

```markdown
---
name: Bakery
order: 6
description: "Plans the week, tests recipes and answers the cafes."
careful: "Check allergies yourself. The team only knows what you tell it."
desks: horseshoe
---

We are [name], a bakery in [town]. We open at [time].
```

| Line | What it does |
| --- | --- |
| `order` | Where it stands in the list. The small office is always first. |
| `careful` | What people should know before they choose it. Leave it out if there is nothing. |
| `desks` | What the office looks like: desks in `groups`, a `horseshoe`, one long `table`, `scattered` or in `rows`, or a room with its own furniture: `trading` (trading floor) or `studio` (content studio) |

The text below the second `---` goes in the handbook. Words in `[square brackets]` become fields to fill in, and the words are the hint. What stays empty stays in brackets, and the team is told to ask instead of guessing. A company has at most twelve people, one for each desk.

## The company handbook

The page writes it for you, behind the "Handbook" button. The files are plain text as well. What the company does is in `company/about.md`. Each SOP is a file such as `company/sops/give-a-refund.md`:

```markdown
---
name: "Give a refund"
when: "Someone asks for their money back."
for: [dot, marlo]
---

1. Ask for the order number and the date.
2. Up to 30 days after they bought it: say yes, without asking why.
3. After 30 days: ask the boss first.
4. Say when the money arrives.
```

| Line | What it does |
| --- | --- |
| `name` | What it is called |
| `when` | When the team follows it, in one sentence |
| `for` | The file names of the people who follow it, without `.md`. Leave it empty for everyone. |

People get their own SOPs in full. Of the others they get the name, the occasion and who does it, so they can pass the work on. If everyone in `for` has left, the whole team follows it, so that it is not forgotten. Use small letters, digits and hyphens in the file name, and start the office again after you change a file by hand.

### What makes a good SOP

- **One job each.** "Give a refund", not "Customer service".
- **Numbers and names.** "Up to 30 days" and "ask the boss first" can be followed. "Be reasonable" cannot.
- **Say what to do when it goes wrong.** That is the part people ask about.
- **Keep it short.** The whole handbook goes along with every answer. It holds 40,000 bytes, about one byte for each letter in English (`MAX_HANDBOOK` in `office/handbook.blood`). Put long documents in the shared folder, and say in the handbook what they are called.
