// Checks what the office makes of spoken words.  usage: node tests/orders.mjs
import { order, best } from '../web/orders.js';

const team = [
  ['marlo', 'Marlo', 'Office manager'], ['bex', 'Bex', 'Builder'], ['otto', 'Otto', 'Checker'], ['saga', 'Saga', 'Researcher'], ['pim', 'Pim', 'Designer'],
  ['dot', 'Dot', 'Writer'], ['iqbal', 'Iqbal', 'Numbers person'], ['wen', 'Wen', 'Customer care'], ['mary-ann', 'Mary Ann', 'Planner'], ['zoe', 'Zoë', 'Teacher'],
].map(([id, name, role]) => ({ id, name, role, was: id === 'saga' ? ['Nina'] : [] }));
const pets = [{ id: 1, kind: 'cat', name: 'Kopi' }, { id: 2, kind: 'dog', name: 'Biscuit' }, { id: 3, kind: 'rabbit', name: 'Dot' }];
const short = (o) => [o.do, o.what, o.on, o.to?.id, o.text].filter((x) => x !== undefined).join(' | ');

const cases = {
  // Talking to someone
  'Marlo, what should we do first today?': 'talk | marlo | What should we do first today?',
  'hey Marlow can you plan the week': 'talk | marlo | Can you plan the week',
  'Becks fix the web page': 'talk | bex | Fix the web page',
  'ask Ik ball to add up the takings': 'talk | iqbal | Add up the takings',
  'tell Dot that the shop is closed on Monday': 'talk | dot | The shop is closed on Monday',
  'ask auto to check the contract': 'talk | otto | Check the contract',
  'Talk to Pam.': 'talk | pim | ',
  'ask the writer to shorten this': 'talk | dot | Shorten this',
  'Mary Ann, are we ready?': 'talk | mary-ann | Are we ready?',
  'Zoe explain this to me': 'talk | zoe | Explain this to me',
  'Hi Saga': 'talk | saga | ',
  // Ordinary words that sound like a name
  'when do we open on Monday': 'unsure | when do we open on Monday',
  'date the contract for Friday': 'unsure | date the contract for Friday',
  'Marlo is late again': 'unsure | Marlo is late again',
  // Opening things
  'open the handbook': 'open | book', 'Show me the SOPs, please.': 'open | book', 'notice board': 'open | board', 'can you open settings': 'open | settings',
  'go to the meeting room': 'open | meet', 'open the filing cabinet': 'open | files', 'show me the files': 'open | files', 'open the shared folder': 'open | folder', 'new job': 'open | job', 'open the kanban board': 'open | kanban', 'show me the task board': 'open | kanban', 'Kanban.': 'open | kanban', 'open the can ban board': 'open | kanban', 'run the board': 'open | run', 'Please run the kanban board.': 'open | run', 'start the board': 'open | run', 'let the team work': 'open | run', 'let everyone work by themselves': 'open | run', 'stop the board': 'open | run', 'run the numbers again': 'unsure | run the numbers again', 'hire someone new': 'open | hire', 'add a co-worker': 'open | hire', 'voice settings': 'open | voice', 'open the to-do list': 'open | plan', 'show me the action plan': 'open | plan', 'to do list': 'open | plan', 'write an SOP': 'open | sop', 'close the chat': 'close',
  // How the office looks
  'walk around': 'open | walk', 'I want to walk around the office': 'open | walk', 'let\'s go for a walk': 'open | walk', 'stop walking': 'open | stay', 'stop walking around please': 'open | stay',
  'Marlo, walk me through the budget': 'talk | marlo | Walk me through the budget',
  'decorate the office': 'open | decorate', 'open decorate': 'open | decorate', 'make the office modern': 'look | modern', 'change the look to neon, please': 'look | neon', 'switch to the brick loft': 'look | loft',
  'can you make our office look Japanese': 'look | paper', 'play some music': 'music | true', 'turn off the jukebox': 'music | false', 'stop the music': 'music | false',
  'make the landing page modern': 'unsure | make the landing page modern', 'Pim, make the page look modern': 'talk | pim | Make the page look modern',
  // Screens
  'show me Dot\'s screen': 'watch | dot', 'look at marlow\u2019s laptop': 'watch | marlo', 'open the screens': 'open | screens', 'show me all screens': 'open | screens', 'show me everyone\'s screens': 'open | screens',
  // Saving what stands in front of you
  'save this as Word': 'save | docx', 'Save it as a PowerPoint file, please.': 'save | pptx', 'save the last answer as excel': 'save | xlsx', 'export as slides': 'save | pptx', 'save the date': 'unsure | save the date', 'save this as a promise': 'unsure | save this as a promise',
  // Names
  'change the names': 'open | names', 'names': 'open | names', 'rename Becks to Nina.': 'rename | bex | Nina', "change Otto's name to olive": 'rename | otto | Olive', 'change the name of the writer to Mia Wong': 'rename | dot | Mia Wong', 'rename Marlow': 'rename | marlo | ', 'rename the file to menu': 'unsure | rename the file to menu', 'Pim, change the name on the sign': 'talk | pim | Change the name on the sign', 'Nina, are you there?': 'talk | saga | Are you there?',
  // Pets, by name or by kind. Nobody is sent away by voice.
  'play with Kopi': 'pet | play | 1', 'Feed the cat, please.': 'pet | treat | 1', 'stroke Dot': 'pet | stroke | 3', 'pet the dog': 'pet | stroke | 2', 'throw the ball for Biscuit': 'pet | ball | 2',
  'ask someone to play with Kopi': 'pet | company | 1', 'have somebody look after the rabbit': 'pet | company | 3', 'play with the numbers': 'unsure | play with the numbers',
  'remove Kopi': 'never | pet | 1', 'let Kopi go': 'never | pet | 1', 'get rid of the dog': 'never | pet | 2', 'remove the last line': 'unsure | remove the last line', 'feed the fish': 'unsure | feed the fish',
  'ask Dot to feed the cat': 'talk | dot | Feed the cat',
  // Changes that wait
  'show me the changes': 'open | asks', 'what is waiting for me?': 'open | asks', 'open the waiting changes': 'open | asks', 'changes to the menu': 'unsure | changes to the menu',
  // Interns
  'hire an intern': 'intern', 'get another intern': 'intern', 'Find an intern for Bex.': 'intern | bex', 'get an intern for the writer': 'intern | dot', 'let Bex go': 'never | fire | bex',
  'end Bex\'s internship': 'never | fire | bex', 'ask Bex to get an intern': 'talk | bex | Get an intern',
  // Meetings
  'call a meeting about raising our prices': 'meet | Raising our prices', 'Start a team meeting to discuss the open day': 'meet | The open day', 'everyone, what went wrong this week?': 'meet | What went wrong this week?', 'call a meeting': 'meet | ',
  // Never by voice
  'fire Dot': 'never | fire | dot', 'fire marlow.': 'never | fire | marlo', 'reset the office': 'never | reset', 'delete everything': 'never | reset', 'clear the meeting room': 'never | reset', 'fire up the oven at five': 'unsure | fire up the oven at five',
  // Stopping
  'stop': 'stop', 'Never mind.': 'stop', "that's all, thanks": 'stop', 'stop the delivery on Friday': 'unsure | stop the delivery on Friday', '  ': 'nothing',
};
// What you say in someone's chat is for them, unless you clearly ask to go somewhere else.
const chat = {
  'save this as Word': 'save | docx', 'save our customers as a list': 'say | save our customers as a list',
  'ask Dot to write a poem': 'say | ask Dot to write a poem', 'Dot should write it': 'say | Dot should write it', 'fire Dot': 'say | fire Dot', 'call a meeting about prices': 'say | call a meeting about prices', 'write an SOP': 'say | write an SOP', 'find someone new': 'say | find someone new',
  'settings': 'say | settings', 'handbook': 'say | handbook', 'open the handbook': 'open | book', 'what is on the to-do list': 'say | what is on the to-do list', 'talk to Dot': 'talk | dot | ', 'talk to Dot about the menu': 'say | talk to Dot about the menu', 'go to Pim': 'talk | pim | ', 'close the chat': 'close', 'stop': 'stop', 'rename Dot to Mia': 'say | rename Dot to Mia', 'open the calendar': 'open | calendar',
};

let bad = 0;
const check = (said, got, want) => { if (got !== want) { bad++; console.log(`WRONG  ${JSON.stringify(said)}\n  got   ${got}\n  want  ${want}`); } };
for (const [said, want] of Object.entries(cases)) check(said, short(order(said, team, { pets })), want);
for (const [said, want] of Object.entries(chat)) check(said, short(order(said, team, { strict: true, pets })), want);
check('readings', short(best(['more low what is next', 'Marlow what is next'], team)), 'talk | marlo | What is next');
check('readings', short(best(['when do we open', 'Wen do we open'], team)), 'unsure | when do we open');
const twins = [{ id: 'jon', name: 'Jon', role: 'A' }, { id: 'john', name: 'Jan', role: 'B' }];
check('twins', short(order('hey Jen are you there', twins)), 'unsure | hey Jen are you there');
const total = Object.keys(cases).length + Object.keys(chat).length + 3;
console.log(bad ? `${bad} of ${total} wrong` : `${total} spoken lines understood`);
process.exit(bad ? 1 : 0);
