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
| `description` | One sentence. The rest of the team reads it to decide what to pass on. |
| `access` | `talk` (sees no files), `read` or `write` (the shared folder only), or `full` (can run programs). **Warning:** `full` lets them do nearly anything you can do on this computer, without asking. |
| `web` | `yes` lets them search the web. |
| `skills` | Names of folders in `skills`. |
| `brain` | `claude`, `chatgpt`, `command` or `practice`, if this person should not use the same AI as the rest. |
| `model` | The name of a model, if you want a particular one. |
| `desk` | A number from 0 to 11. There are twelve desks. |
| `hair` | `crop`, `bob`, `bun`, `curls`, `long`, `quiff`, `tudung` or `bald` |
| `wears` | Any of `glasses`, `headphones`, `cap`, `beanie`, `scarf`, `tie`, `lanyard`, `apron` |
| `keepsake` | `books`, `duck`, `cactus`, `camera`, `abacus`, `radio`, `trophy` or `fishbowl` |
| `pitch`, `rate` | The voice, if you let the page read replies aloud. 1 is ordinary. |
| `ask_1` to `ask_3` | Questions offered as buttons in an empty chat. |

The text below the second `---` is who they are. Write it to them, as "you".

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

The layout is the one Claude Code uses for its own skills ([Skills](https://code.claude.com/docs/en/skills)), with `title` added for the page. **Warning:** a co-worker or skill from someone else is a set of instructions for your AI. Read it before you use it.
