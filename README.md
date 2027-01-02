# AI Desk

A small 3D office for AI co-workers, on your own computer. You see them at their desks, click one, and talk. Need someone new? Give them a name, a job and a few skills, and they walk in through the door.

![The office, seen from above, with seven co-workers at their desks](docs/pictures/office.jpg)

## Get it

**Mac** (Apple chip, macOS 15 or newer) **or Linux.** Open the Terminal app, paste this line and press Return:

```sh
curl -fsSL https://raw.githubusercontent.com/GeminiKiller/ai-desk/main/install.sh | sh
```

**Windows** (experimental). Open PowerShell, paste this line and press Enter:

```powershell
irm https://raw.githubusercontent.com/GeminiKiller/ai-desk/main/install.ps1 | iex
```

The office opens in your browser. Nothing else to install, and no account to make.

**To update,** run the same line again. It closes the office, puts the new version in and opens it again. Your team, chats and files stay as they are. AI Desk tells you when there is a new version. If you have 1.0.1 or older, close the office yourself first.

The first time, the office takes you through three steps: which company moves in, your name and your AI, and a check that it all works. The check saves a file in the office and in the shared folder, and asks your AI a test question. If something fails, it says what and how to put it right, and it does not go on as if all is well. No AI yet? Choose practice mode to look around. Everyone follows a script there, so nobody can do real work.

| Choose | You need |
| --- | --- |
| **Claude** | A paid Claude plan or a Claude Console account. The free plan does not include Claude Code, the program that does the work ([Claude Code setup](https://code.claude.com/docs/en/setup)). |
| **ChatGPT** | A ChatGPT account, or an OpenAI API key ([Codex authentication](https://learn.chatgpt.com/docs/auth.md), first list). |
| **Another program** | Any command that reads a question and prints an answer, such as `ollama run llama3.2` for an AI that works offline. |

If a program is missing, the office shows the one line to copy. You sign in on Anthropic's or OpenAI's own page, so the office never sees your password.

## What you can do

- **Start with a whole company.** Pick a trading desk, a social media studio, a training company, an online shop, an app studio, or the small office. Each brings its own people, skills and SOPs, and a short text about the company where you fill in the blanks. Change company in Settings, and undo it on the notice board.
- **Give a job.** Press "Give a job", write what you need, and pick who does it. Not sure who? Marlo, the office manager, passes the parts to the right people and brings the results back.
- **Look at finished work in the office.** What someone makes lands as paper on their desk, and in the chat. Click it to read it, print it, save a copy or ask for a change. Web pages, pictures, tables, texts, Word, Excel and PowerPoint files open right there. Of Word, Excel and PowerPoint files you see the words and numbers, not the layout. A PDF opens in its own program.
- **Save it as Word, Excel or PowerPoint.** Press "Save as ..." under a longer answer, under the notes of a meeting, or in the window of a file, or say "Save this as Word". Tables become Excel sheets with real numbers, and a text with headings becomes slides in the colours of your office, with the speaker's notes in their place. Your browser makes the file, so nothing is sent anywhere. Warning: I have checked these files with LibreOffice and against the rules of the format, but not yet in Microsoft's own programs, so look through a file before you send it ([what goes in, and what does not](docs/how-it-works.md#saving-as-word-excel-or-powerpoint)).
- **See where an answer comes from.** Under an answer stands which files they opened and what they looked up, with the links. Open it, and you see where each figure stands. A figure or a link that stands in nothing they opened or were told gets a dotted line, so you know what to check first.
- **Say yes before a file changes.** When someone wants to change a file that is already there, you see what was and what it becomes, and press "Keep" or "No". Until then the real file stays as it is. New files come straight in. You can switch this off in Settings.
- **Go back to an earlier version.** The filing cabinet keeps a copy each time a file changes. Look at an older one and put it back with one click. What was there before is kept as well.
- **Hand over a photo or a document.** Drop it on someone in the office and they catch it, drop it on their chat, or press the paperclip.
- **They remember you.** Each person has a notebook for what you tell them about yourself and how you like things done. It stays when you start a new chat. You can read it, correct it, cross lines out, or move one to the notebook of the whole team, which everyone reads.
- **They learn from corrections, if you say so.** Press "Not right?" under an answer and say what was wrong. They do it again, and may suggest a lesson, such as "Prices always include tax". Nobody goes by it until you press "Keep": for that person, or for everyone, also for who joins later. You can change the words first, or say no. The office log shows who learned what, and when.
- **Talk to one person.** Click them, or pick them from the list.
- **Speak instead of typing.** Press "Talk" and say "Marlo, what should we do first?", "Call a meeting about our prices", "Show me Dot's screen", "Open the handbook", "Make the office modern", "Save this as Word", "Show me the changes" or "Play some music". Each chat has a microphone too. You see your words before they go out, and people read their answer aloud when you asked by voice. Your voice can't fire anyone, or reset or clear anything, because computers mishear.
- **Call a meeting.** Pick who comes in and say what it is about. They walk into the meeting room, sit down and talk it through: they react to each other, and whoever is asked something goes next. You can speak up while they talk. At the end one of them writes down what was decided and who does what, and the whole team remembers it. For something small, choose "One answer each".
- **Follow the work.** What a meeting decided lands on the to-do list by itself, with a name on each job. Start one, start all of them, or write your own. You see what is being done and what waits for you, and only you tick a job off. If you want, the work starts as soon as a meeting ends.
- **See all the work on one kanban board.** Press "Kanban board", or click the board on the office wall. Every job is a card, in one of four columns: Not started, Being done, Waiting for you, and Done. Drag a card to "Being done" and that person starts. Drag it back and they stop. Drop it on a face to give it to someone else, or write a card now and decide later who does it. Click a face to see only that person's cards. On a phone, hold a card for a moment before you drag it. All of it also works with buttons and with the keyboard. It is the same list as "To do", so nothing has to be kept up twice.
- **Let the team work through the board by itself.** Press "Run the board". Everyone takes their next card, the urgent ones first. Otto, or whoever you choose, looks at each result before you do, and sends it back once if something is wrong. A card that fails gets a second try. You say after how many answers nothing new is started, and you can stop it at any moment. What needs you waits in the red column, and only you tick work off.
- **Say what is urgent, and until when.** Open a card to give it a day or mark it urgent. Late cards turn red. If you remove a card by mistake, press Undo.
- **Let them have a coffee.** When your AI plan is used up, the team goes for coffee. You see until when, and what you asked stays on their desks. They ask you before they go on, or go on by themselves if you allow it.
- **Plan work for later, or for every week.** Click the calendar on the wall, or ask someone: "Write me the news of my trade every weekday at half past eight" gives you a button that puts it on the calendar. When the time comes, the page flies from the wall to whoever does it, and they start. A job can also be for everyone: then they walk into the meeting room and each answer once. If nobody looks at the last five results, the job pauses, so it cannot quietly eat your AI plan.
- **See who needs you.** A co-worker who cannot go on without your answer waves, and gets a red "Needs you" on their card. Settings can also send you a message on your computer when you are looking at something else. What a meeting could not answer without you is on the to-do list: your answer reaches the whole team and takes nothing from your AI plan.
- **Look back.** Every meeting and every chat is kept. Open "Past meetings" or "Earlier chats" at the top of the panel, read what was said, or go on with an old chat. "Start a new chat" gives someone a clean page.
- **Tell them how your company works.** The handbook says what the company does and holds your SOPs (standard operating procedures: one job, step by step). The team reads it before each answer, follows the steps, and tells you when a request goes against them. An SOP can be for everyone or for the people you pick. Paste it, bring in a Word file, or let Marlo ask you questions and write it. On the wall, every SOP is a binder on the shelf.
- **Share files.** Everything in the filing cabinet is in one folder on your computer, the shared folder. You choose, for each person, whether they may read or change what is in it. A change to a file that is already there waits for your yes.
- **Add co-workers.** Five are ready to start, any one person from another company can join, or make your own, looks included. You can also write new skills.
- **Take on interns.** Each co-worker can have one, for small routine jobs such as sorting, adding up and first drafts. Choose "Get Bex an intern" in the "..." menu of a chat, say "Get an intern for Bex", or wait: someone with a lot of routine work can ask you for one, and it happens only if you say yes. The mentor hands out the work and checks it. An intern wears a backpack, sits nearby, reads files at most and never changes one. You can end the internship, or take them on for good.
- **Walk around yourself.** Press "Walk around" and you stand in the office as your own person. Walk with the arrow keys, or click the floor, or tap it on a phone. Whoever or whatever is in front of you gets buttons at the bottom: talk to Bex, wave, give away your coffee, pick up Kopi and carry the cat about, take the dog for a walk, dance at the jukebox, or sit down in the red chair at the meeting table. What you write in a chat stands over your head. "How you look" changes your hair and clothes. Co-workers who are free wave when you come by, and nobody stops working for it.
- **Watch their screens.** Click a laptop to see someone's work appear while they write it, with the steps they took. "All screens" shows everyone at once, and on the trading floor that is a whole wall. It is their real work and nothing else: the wall has no live prices.
- **Choose your kind of office.** A trading floor with standing desks before a wall of screens. A content studio with a film set, a sofa, beanbags and a high table. Or an ordinary office with the desks in groups, in a horseshoe, at one long table, scattered, or in rows. Settings shows a small floor plan of each, and the trading and social media companies bring their own room.
- **Decorate it.** Press "Decorate" and pick a look: Tropical, Modern, Loft, Paper house or Neon night. Then add things and drag them where you want them. A red ring shows where something cannot stand, because it would block a desk or a door.
- **Play with what is in it.** Many things do something when you click them. The jukebox plays music and someone comes to dance, the coffee cart gets you a coffee, two people play table tennis, the gong makes everyone cheer. Only people who are free join in, and none of it uses your AI plan.
- **Keep pets.** Kopi the cat is there from the start. Add a cat, a dog, a rabbit, a tortoise, a duck, a parrot or a hedgehog, up to eight, and give them a colour and a name. Click one to stroke it, give it a treat, throw a ball or see its trick. "Ask someone to play" sends over a co-worker who is free, and now and then somebody goes by themselves: they stroke the cat, fill the bowl or walk the dog. Give the animals a cat tree, a tunnel, a paddling pool, a toy basket, a patch of grass or a feeding mat, and they use them. "Remove" is on the same card. The pet walks out through the door, and "Undo" calls it back.
- **Change any name.** Click the pencil beside someone's name in their chat. Or click the name of the office, and change all names in one window: the office, you, the co-workers and the pets. The team still knows the old names, so older notes and SOPs keep making sense.
- **Let it open by itself.** Settings can open AI Desk when you sign in to your computer, with or without the page. It is off until you switch it on.
- **Fire them, too.** Open the "..." menu in someone's chat. They pack a box and walk out, the office log keeps the date and your reason, and you can hire them back.
- **Pin up a notice.** Everyone reads the notice board before each answer, so it is the place for what matters this week. The office log hangs there as well.
- **Keep what is useful.** Copy a reply, or save a whole chat as a file.
- **Start over, carefully.** Settings has "Reset the office". You choose what goes back to the first day, you have to type the word *reset*, and you can undo it. It never touches your shared folder.

| Finished work opens in the office | Drop a file on someone, and they catch it |
| --- | --- |
| ![A price list in large letters that Bex made, with buttons to print it, save a copy, or ask for a change](docs/pictures/work.jpg) | ![Dot looks up with open hands as a sheet of paper flies over the desk](docs/pictures/catch.jpg) |

| Every answer shows where it comes from | A change waits for your yes |
| --- | --- |
| ![An answer from Iqbal with the line From prices.txt and 1 web search. Below it, the figure 16.10 is marked as worked out, or from memory](docs/pictures/sources.jpg) | ![Dot wants to change prices.txt. It says: Was, rye loaf 6.50. Becomes, rye loaf 6.90. Below are the buttons Keep and No](docs/pictures/asks.jpg) |

| Drag a card, and the work starts | The card flies from the wall to whoever does it |
| --- | --- |
| ![The kanban board with four columns. A card for Dot is being dragged to Being done, and the column says: Drop, and Dot starts](docs/pictures/kanban.jpg) | ![The board on the office wall, and a yellow card on its way to Dot](docs/pictures/kanban-wall.jpg) |

| The team works by itself, and Otto checks | The AI plan is used up, so it is time for coffee |
| --- | --- |
| ![The kanban board with a green bar: The team is working by itself, 5 of 20 answers, 1 sent back by Otto. One card says: Otto checks it](docs/pictures/run.jpg) | ![The whole team stands at the coffee counter, and a note says: Coffee break until 3:46 PM](docs/pictures/coffee.jpg) |

| Plan work on the calendar | When it is time, the page flies to whoever does it |
| --- | --- |
| ![The month with small faces on the days that have a job, and a list of four planned jobs](docs/pictures/calendar.jpg) | ![A page leaves the calendar on the wall and flies to Bex, who looks up with open hands](docs/pictures/wall-calendar.jpg) |

| Walk around yourself, with or without a cat | Walk up to someone and talk |
| --- | --- |
| ![A person with glasses and a yellow jumper carries Kopi the cat past the kitchen. The card below says: You have Kopi in your arms, with the button Put Kopi down](docs/pictures/walk-kopi.jpg) | ![You stand at Dot's desk, and over your head is what you wrote in the chat: Can you shorten the menu text?](docs/pictures/walk-talk.jpg) |

| Whoever is free looks after the pets | Someone with a lot of routine work gets an intern |
| --- | --- |
| ![Otto kneels down and strokes Kopi the cat. The card below has the buttons Ask someone to play and Remove](docs/pictures/pets.jpg) | ![A window with a young person in headphones who says: Done. Was there more? Below are their name and what they should help with](docs/pictures/intern.jpg) |

![Marlo at a desk, passing parts of a job to Dot and Iqbal](docs/pictures/talk.jpg)

![The Decorate panel beside an office with a jukebox, a sofa, table tennis and a coffee cart](docs/pictures/decorate.jpg)

| Tropical | Modern | Loft | Paper house | Neon night |
| --- | --- | --- | --- | --- |
| ![White walls, terrazzo and ceiling fans](web/looks/tropical.jpg) | ![Tall windows, oak and black steel](web/looks/modern.jpg) | ![Red brick, concrete and factory lamps](web/looks/loft.jpg) | ![Paper screens, cedar and round lanterns](web/looks/paper.jpg) | ![A dark office with glowing lines](web/looks/neon.jpg) |

## Ready-made companies

![Six companies to choose from, with the faces of the people in each](docs/pictures/companies.jpg)

| Trading floor | Content studio |
| --- | --- |
| ![Traders at standing desks in front of a wall of screens that shows what each of them wrote](docs/pictures/trading.jpg) | ![A presenter and a camera operator on a yellow film set, and others on a sofa, a beanbag and at a high table](docs/pictures/studio.jpg) |

| Company | Who moves in | SOPs they bring |
| --- | --- | --- |
| **Small office** | The mixed team below, for a bit of everything | None yet |
| **Trading desk** | Desk manager, market researcher, trade planner, risk officer, strategy tester, journal keeper | Take an idea through the desk, morning brief, close the week |
| **Social media studio** | Campaign manager, trend scout, caption writer, post designer, video writer, community host, ad and numbers person | Make a week of posts, check before it goes out, when someone is angry in public |
| **Training company** | Training manager, course designer, slide maker, trainer, exercise maker, quotes and money, course coordinator | Make a new course, send a quote, the week before a course |
| **Online shop** | Shop manager, product writer, customer care, stock keeper, prices and profit, shop window | Put a new product online, give a refund, Monday stock check |
| **App studio** | Product lead, app builder, screen designer, tester, help writer, security checker | Build something new, fix a problem, before it goes online |

They write, plan, calculate and check. They cannot place a trade, post on your accounts, send an email or take a payment: you do that yourself. Look through slides in PowerPoint before you show them.

A company is a folder with text files, so you can make your own. See [Making a company](docs/co-workers.md#a-company).

## The team

| At their desks | Job | Good at |
| --- | --- | --- |
| Marlo | Office manager | Splitting up a job and bringing it back finished |
| Bex | Builder | Code, web pages and formulas, in small steps |
| Otto | Checker | Finding what could go wrong before it does |
| Saga | Researcher | Finding things out, with the links |
| Pim | Designer | Pages, slides, signs and colours |
| Dot | Writer | Emails, posts and speeches, mostly by cutting |
| Iqbal | Numbers person | Budgets, prices and "out of how many?" |

Ready to start: **Wen** (customer care), **Rafa** (marketer), **Juno** (planner), **Tunde** (teacher) and **Mika** (small-print reader).

Each co-worker is one text file, so you can send a friend yours. See [Making co-workers](docs/co-workers.md).

![The to-do list: two things wait for you, and two jobs have not been started](docs/pictures/todo.jpg)

![The company handbook, with what the company does and a list of SOPs](docs/pictures/handbook.jpg)

![The whole team in the meeting room, with the discussion in the panel beside it](docs/pictures/meeting.jpg)

## Good to know first

**Answers can be wrong.** They come from an AI. Check anything that matters. The people in a meeting usually think with the same AI, so when seven of them agree, that is not seven opinions. "Has finished" on the to-do list, and a card under "Waiting for you", mean that the co-worker says so, and nobody has checked it. "Otto checked it: fine" means that a colleague read it and found nothing. That colleague is an AI too, and usually the same one, so it can miss the same things. Look at the work before you tick it off.

**The line under an answer shows where they looked, not that they are right.** The office compares the figures in an answer with what stood in the files and searches that the AI program opened (`trace` in `office/sources.blood`). A figure can stand in a file and still be the wrong one, and a sum that is worked out correctly stands nowhere, so it gets a mark too. Only figures and links are compared, not names or claims in words. Of pictures, PDFs and some searches the office sees only that they were opened. With "another program" as your AI, it sees nothing and shows no line. I have tried this with Claude, but not with a signed-in ChatGPT account.

**"Ask me first" does not hold back everyone.** Whoever may run programs on this computer can change files without the office in between. Nobody in the box may do that. For the others it holds also if they forget what they were told, because they work on a copy of the shared folder (`office/asks.blood`). A copy takes room on your disk: at most 400 MB for each person who may change files (`MAX_DESK`), and what does not fit, they cannot open.

**The trading desk is not financial advice.** It can be wrong, it does not see live prices unless it finds them on the web, and trading can lose you money. The CFTC, which watches over futures markets in the United States, warns that this kind of technology cannot predict the future or sudden market changes ([customer advisory](https://www.cftc.gov/LearnAndProtect/AdvisoriesAndArticles/AITradingBots.html), first paragraph).

**A lesson is a note, not training.** The AI itself does not change. Your co-workers read their notebook again before each answer, and can still miss a line in it. A lesson that is too wide does harm as well: "Never use numbers" is easily kept and hard to find back. So read it before you press "Keep", and look through the notebooks now and then.

**An intern costs answers.** An intern takes one of the twelve desks. Each job for an intern is an answer of its own, and the check by the mentor is another one. Claude Code's manual says the same of its own helpers: each "sends its own requests" ([Manage costs](https://code.claude.com/docs/en/costs), "Why usage climbs in a long session"). With Claude, an intern therefore uses Haiku, which the manual calls the "fast and efficient" model "for simple tasks" ([Model configuration](https://code.claude.com/docs/en/model-config), "Model aliases"). So for one short question it is cheaper to ask the co-worker, and for a hard one it is better. With ChatGPT, an intern uses the same AI as the others.

**An SOP is an instruction, not a lock.** An AI can skip a step or read it wrong. Each SOP has a "Test" button that asks someone to walk you through it: use it, and keep a person on anything about money, safety or the law.

**The handbook, the notebooks and what you hand over leave your computer.** The handbook and a person's notebook go along with each of their answers to the AI you chose, like your messages do. So do the files you hand over, and the files in the shared folder that they open for a job. Keep passwords and private details of customers or staff out of them.

**The calendar works only while the office is open.** At the time of a job, AI Desk has to be running and the computer has to be awake. The page in the browser may be closed. Settings can open AI Desk when you sign in, but it cannot wake a computer that is asleep. What was due while the office was closed, or more than ten minutes ago, does not start by itself: the office asks you whether it is still wanted (`LATE_MS` and `turn_page` in `office/calendar.blood`).

**Once a day, AI Desk asks GitHub if there is a newer version.** GitHub then sees your internet address, as it does for any visitor: it counts such questions by address ([GitHub](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api#primary-rate-limit-for-unauthenticated-users), "Primary rate limit for unauthenticated users"). It learns nothing else about you, and nothing is fetched or changed by itself (`ask_for_news` in `office/news.blood`). Switch it off in Settings, under "Tell me when there is a new version".

**Switch off "Open AI Desk when I sign in" before you delete the AI Desk folder.** Otherwise your computer keeps an entry for a program that is gone. You can also take it out by hand:

- *Mac:* System Settings, General, Login Items & Extensions ([Apple](https://support.apple.com/guide/mac-help/mtusr003/mac)).
- *Windows:* Settings, Apps, Startup ([Microsoft](https://support.microsoft.com/en-us/windows/configure-startup-applications-in-windows-115a420a-0bff-4a6f-90e0-1934c844e473)).
- *Linux:* delete `ai-desk.desktop` in `~/.config/autostart` ([freedesktop.org](https://specifications.freedesktop.org/autostart/latest/), section 2.1).

**The filing cabinet is not a backup.** It is on the same computer as the files. Of each file it keeps the last 50 versions, or fewer if they take more than 200 MB together, and no copies of files over 25 MB (`MAX_VERSIONS`, `MAX_COPIES` and `MAX_COPY` in `office/papers.blood`). A change that you make yourself is seen when someone starts a job or when you open the cabinet, so two quick changes of your own can count as one.

**Your voice may leave your computer.** The browser turns speech into text, and AI Desk only gets the text. The office asks you to choose before it listens for the first time:

- *Only this computer.* Works in Chrome 139 or newer ([release notes](https://developer.chrome.com/release-notes/139#on-device_web_speech_api), "On-device Web Speech API") and in Firefox 160 or newer ([release notes](https://developer.mozilla.org/en-US/docs/Mozilla/Firefox/Releases/160)), both on a computer and not for every language. In December 2026 Edge had it only in its test versions ([Microsoft](https://learn.microsoft.com/en-us/microsoft-edge/web-platform/speech-recognition-api#availability-of-the-local-speech-recognition-model), "Availability of the local speech recognition model").
- *Your browser's speech service.* On some browsers "your audio is sent to a web service" ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/SpeechRecognition), first note). Edge sends it to Microsoft ([Edge privacy](https://learn.microsoft.com/en-us/legal/microsoft-edge/privacy#speech-recognition), "Speech recognition"). Safari needs Siri turned on ([WebKit](https://webkit.org/blog/11648/new-webkit-features-in-safari-14-1/), on speech recognition).

It never listens all the time. It starts when you press the button and stops when you are quiet. Only if you tick "Then listen again" does it open again by itself after an answer.

**It uses up your AI plan.** Every reply is a message on your own plan. A job for Marlo that involves two others takes four replies. A meeting of seven people who each speak twice takes up to 15: 7 x 2, and one for the notes. The meeting room shows the number before you start. A job on the to-do list takes one answer, and more if it is handed on. That is why jobs wait for you, unless you switch on "Start the work from a meeting by itself". On the kanban board, letting go of a card over "Being done" is such a start. While you hold it, the column says what will happen and how many answers it takes at least, and Escape puts it back. Stopping a job does not bring back an answer that was already begun. What you put on the calendar starts without asking, and the calendar says how many answers that takes in the next seven days. You can set the most answers in 24 hours under Settings.

**"Run the board" uses it up faster, because nobody waits for you.** A card takes at least two answers, one for the work and one for the check, and four if it is sent back. Work that is passed on takes more. At the number you set, nothing new is started, but what has begun is still finished, so it can end a few answers later. When your plan is used up, the work waits. It is different if you have switched on that you can go on after that: then Claude charges extra ("Usage credits let you keep working past your plan's usage limit", [Manage costs](https://code.claude.com/docs/en/costs), "Add usage credits to your subscription"). Claude tells the office when that begins, and the run starts nothing new until you say so. ChatGPT does not tell it, so look at your OpenAI account if you have bought extra use there.

**Your own computer, your own account.** What the companies' rules say today:

- *Claude.* Anthropic does not let other developers offer Claude.ai login in their apps or route requests through a plan "on behalf of their users". It also says this does not stop you "signing in to the unmodified Claude Code binary with their own Claude subscription", which is how AI Desk works: it starts the Claude Code you installed. Plan limits "assume ordinary, individual usage". Source: [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance), "Authentication and credential use" and "Acceptable use".
- *ChatGPT.* AI Desk talks to the Codex you installed through its app-server. OpenAI says a "local or open-source application" that already uses this sign-in may continue, recommends the newer [Sign in with ChatGPT](https://developers.openai.com/siwc), and says it "has never been permitted for commercial or hosted services". Source: [Codex app-server](https://learn.chatgpt.com/docs/app-server.md), "Auth endpoints".

So do not put AI Desk on a server for other people, or sell access to it, with either kind of plan. This is my reading of those pages and not legal advice, and the rules can change.

**What your co-workers can reach.** Nobody starts with more than the shared folder.

| Setting | Claude | ChatGPT |
| --- | --- | --- |
| Only talk | No file tools | An empty folder |
| Read the shared folder | Reading, in that folder only | The same, enforced by Codex's sandbox |
| Read and change files there | Changing too, in that folder only | The same |
| Run programs | **Nearly anything you can do, without asking** | **The same** |

If your version of Claude Code or Codex is too old to keep to these limits, the office gives them no files (Claude) or sends nothing (ChatGPT), and tells you. "Another program" has no such limits: it can do whatever that command can do.

**What has been tested.** By hand: Linux on ordinary PCs, with real Claude answers (a co-worker who needed a date and an address asked for them, a meeting left its jobs and questions on the list, and another made a price list, put a picture in it and noted that the owner wants large letters, one offered to put a job for every Monday and Thursday on the calendar, and did it when it was started, a job from the kanban board was stopped half way, changed and started again, and the team worked through three cards by itself: the total was right, but Otto found a mistake in the rough check next to it and sent it back, and Dot asked for a phone number instead of making one up, and an intern sorted five receipts and added them up, and the mentor checked the sum before answering), and with the real Codex program against a stand-in model. By machine, on [every change](https://github.com/GeminiKiller/ai-desk/actions): the program starts on Mac, Windows and two kinds of Linux, the check of the set-up notices an AI program that is not there, a file is handed over, changed and put back, a job from the calendar is started, and people answer in practice mode, meet, finish a job from the list, get another name, get hired and fired, and survive a reset. The rules for interns are among the tests of the program. In the real Safari on a Mac, a card is dragged across the kanban board and the team works through it. Nobody has tried that yet with a finger on a real phone. Each system also installs AI Desk, updates it while it is open, and opens it through the same entry that is used when you sign in. Nobody has signed in to a real desktop to see it happen. A used-up plan, and answers that cost extra, were tested with a stand-in for Claude that gives the same messages as the real one, not with a plan that was really used up. Speaking was tested with a stand-in for the browser's speech service, not with a real microphone. The jukebox and the gong were checked by measuring the sound, and nobody has listened to them yet. Nobody has yet tried a signed-in ChatGPT account, or used the office on a Mac or Windows computer of their own. If you do, please [say how it went](https://github.com/GeminiKiller/ai-desk/issues).

## For developers

AI Desk is written in [Blood](https://github.com/anomalyco/blood): the server, and the 3D world, which runs in the browser as WebAssembly. There is no JavaScript framework and no build step for the page.

```sh
curl -fsSL https://blood-lang.org/install.sh | sh
git clone https://github.com/GeminiKiller/ai-desk && cd ai-desk
blood test
blood build office.main -o ai-desk --release
./ai-desk
```

[How it works](docs/how-it-works.md) covers the parts, adding another AI, and the security model.

AI Desk is an independent project, not made or endorsed by Anthropic or OpenAI. [MIT licence](LICENSE). Work by others is listed in [NOTICES.txt](NOTICES.txt).
