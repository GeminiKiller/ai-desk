// Loads the office simulation, which is written in Blood and compiled to WebAssembly, and gives its
// functions plain names. The page lends buffers to the module and reads the results out of them.

export const DESKS = 12;
// What the office can look like, in the order of `desk_place` in world/cast.blood. The rooms bring
// furniture of their own.
export const LAYOUTS = [
  { id: 'groups', name: 'In groups', about: 'Three groups of four who look at each other.' },
  { id: 'horseshoe', name: 'Horseshoe', about: 'Round an open floor, so everyone sees everyone.' },
  { id: 'table', name: 'One long table', about: 'Everybody together, six on each side.' },
  { id: 'scattered', name: 'Scattered', about: 'Everyone on their own, each turned their own way.' },
  { id: 'rows', name: 'In rows', about: 'Pairs, all looking the same way.' },
  { id: 'trading', room: true, name: 'Trading floor', about: 'Standing desks in two rings, before a wall of screens with everyone’s work on it.' },
  { id: 'studio', room: true, name: 'Content studio', about: 'A film set with lights and a camera, a sofa, beanbags and a high table.' },
];
// How the office is painted, in the order of world/looks.blood.
export const LOOKS = [
  { id: 'tropical', name: 'Tropical', about: 'White walls, terrazzo, rattan and ceiling fans.' },
  { id: 'modern', name: 'Modern', about: 'Tall windows, oak, black steel and one strong blue.' },
  { id: 'loft', name: 'Loft', about: 'Red brick, concrete and factory lamps.' },
  { id: 'paper', name: 'Paper house', about: 'Paper screens, cedar and round lanterns.' },
  { id: 'neon', name: 'Neon night', about: 'Always night, and everything glows.' },
];
export const lookOf = (id) => Math.max(0, LOOKS.findIndex((l) => l.id === id));
// What people can put in the office, in the order of world/things.blood. `use` is what its button
// says, for those that do something, `on` is what it says while it is on, and `pet` is for the pets'.
export const THINGS = [
  { id: 'monstera', name: 'Monstera', use: 'Water it' },
  { id: 'palm', name: 'Palm', use: 'Water it' },
  { id: 'snakeplant', name: 'Snake plant', use: 'Water it' },
  { id: 'chair', name: 'Lounge chair', use: 'Offer a seat' },
  { id: 'table', name: 'Side table' },
  { id: 'rug', name: 'Round rug' },
  { id: 'sofa', name: 'Sofa', use: 'Offer a seat' },
  { id: 'beanbag', name: 'Beanbag', use: 'Offer a seat' },
  { id: 'bookshelf', name: 'Bookshelf', use: 'Lend a book' },
  { id: 'divider', name: 'Room divider' },
  { id: 'lamp', name: 'Floor lamp', use: 'Switch on', on: 'Switch off' },
  { id: 'jukebox', name: 'Jukebox', use: 'Play music', on: 'Stop music' },
  { id: 'coffee', name: 'Coffee cart', use: 'Ask for a coffee' },
  { id: 'tennis', name: 'Table tennis', use: 'Start a game' },
  { id: 'arcade', name: 'Arcade machine', use: 'Let someone play' },
  { id: 'aquarium', name: 'Aquarium', use: 'Feed the fish' },
  { id: 'gong', name: 'Gong', use: 'Strike it' },
  { id: 'petbed', name: 'Pet bed', use: 'Call a pet', pet: true },
  { id: 'feedingmat', name: 'Feeding mat', use: 'Fill the bowls', pet: true },
  { id: 'cattree', name: 'Cat tree', use: 'Call a pet', pet: true },
  { id: 'tunnel', name: 'Play tunnel', use: 'Call a pet', pet: true },
  { id: 'pool', name: 'Paddling pool', use: 'Call a pet', pet: true },
  { id: 'toybasket', name: 'Toy basket', use: 'Throw a ball', pet: true },
  { id: 'grass', name: 'Patch of grass', use: 'Call a pet', pet: true },
];
export const thingOf = (id) => THINGS.findIndex((t) => t.id === id);
export const MOST_THINGS = 40;
// Why a thing cannot stand somewhere, by the number that `carry` and `drop` give.
export const NO_ROOM = ['', 'That is outside the office.', 'Something is in the way there.', 'That would shut someone in.'];
// The pets, in the order of world/pets.blood, with their coats in the order of world/animals.blood.
export const PETS = [
  { id: 'cat', name: 'Cat', coats: ['Ginger', 'Grey', 'Black', 'Cream'], inks: ['#df8f3f', '#8b9096', '#2c2b30', '#f3e6d0'], trick: 'Jump and spin', called: ['Kopi', 'Mochi', 'Milo', 'Luna'] },
  { id: 'dog', name: 'Dog', coats: ['Golden', 'Brown and white', 'Black and tan', 'White'], inks: ['#d9a45c', '#8a5532', '#2e2a2b', '#f5f1e8'], trick: 'Roll over', called: ['Biscuit', 'Rusty', 'Bao', 'Coco'] },
  { id: 'rabbit', name: 'Rabbit', coats: ['White', 'Brown', 'Grey', 'Spotted'], inks: ['#f6f3ee', '#a87850', '#9a9ba3', '#d9cfc6'], trick: 'Big hop', called: ['Tofu', 'Hazel', 'Pepper', 'Dot'] },
  { id: 'tortoise', name: 'Tortoise', coats: ['Olive', 'Green', 'Amber', 'Blue'], inks: ['#7a6a3a', '#4f7a4a', '#a9713c', '#3f6d86'], trick: 'Hide', called: ['Turbo', 'Basil', 'Sunny', 'Dash'] },
  { id: 'duck', name: 'Duck', coats: ['White', 'Mallard', 'Yellow', 'Black'], inks: ['#f8f6ef', '#1f6b4a', '#f6cf4a', '#34343c'], trick: 'Flap', called: ['Nugget', 'Drake', 'Butter', 'Ink'] },
  { id: 'parrot', name: 'Parrot', coats: ['Green', 'Scarlet', 'Blue and gold', 'Grey'], inks: ['#4fae3e', '#d8392f', '#f2b92e', '#9aa0a8'], trick: 'Dance', called: ['Mango', 'Rio', 'Captain', 'Echo'] },
  { id: 'hedgehog', name: 'Hedgehog', coats: ['Brown', 'Grey', 'Cinnamon', 'Snow'], inks: ['#6a4f3a', '#55575f', '#a8663a', '#e9e2d6'], trick: 'Roll up', called: ['Rambutan', 'Spike', 'Cinnamon', 'Durian'] },
];
export const petOf = (id) => PETS.findIndex((p) => p.id === id);
export const MOST_PETS = 8;
export const ASK = { stroke: 1, treat: 2, ball: 3, trick: 4 };
// You, when you walk around, and what you are busy with then.
export const YOU = 13;
export const BUSY = { no: 0, way: 1, at: 2, carries: 3, out: 4 };
// How you look after a pet yourself.
export const CARE = { stroke: 0, carry: 1, play: 2, walk: 3 };
// What `use` came to when nobody is sent anywhere.
export const USED = { not: 0, on: 1, off: 2, nobody: 3, needsTwo: 4, already: 5, noPet: 6 };
// The office as it comes, before anyone has changed it.
export const DECOR = {
  look: 'tropical',
  things: [
    ['rug', -6.75, 4.75, 0], ['monstera', -9.25, -3.55, 0], ['palm', 4.375, -5.875, 0], ['monstera', 9.25, 5.55, 0],
    ['snakeplant', -9.3, 1.15, 0], ['snakeplant', 9.35, -4.9, 0], ['palm', -9.125, 5.625, 0],
    ['chair', -7.55, 4.3, 0.95], ['chair', -5.95, 4.13, -0.55], ['table', -6.625, 3.625, 0],
    ['feedingmat', -3, 5.625, 0],
  ].map(([kind, x, z, turn], i) => ({ id: i + 1, kind, x, z, turn, on: false })),
  pets: [{ id: 1, kind: 'cat', coat: 0, name: 'Kopi' }],
};
export const layoutOf = (id) => Math.max(0, LAYOUTS.findIndex((l) => l.id === id));
export const INSTANCE_FLOATS = 16;
const PARTS = 89;
// Numbers for each place in a plan.
export const PLACE = 5;
const MAX_INSTANCES = 4096;
// A frame's matrices and colours, and ten lamps of seven numbers.
const SCENE = 56 + 70;

export const HIT = { none: 255, freeDesk: 100, thing: 300, pet: 400, table: 201, board: 202, shelf: 203, wall: 204, plan: 205, cabinet: 206, page: 207, kopi: 208, paper: 500, screen: 120 };
// `screen` is someone's own, and after the twelve of those come their pictures on the wall.
// The kinds of place in world/sets.blood.
export const POST = { chair: 0, stand: 1, sofa: 2, bean: 3, mark: 4, camera: 5 };
export const DOING = { idle: 0, thinking: 1, working: 2, talking: 3, ready: 4, stuck: 5, asks: 6, coffee: 7 };

export async function loadWorld(url) {
  const reply = await fetch(url);
  if (!reply.ok) throw new Error(`office.wasm did not load (${reply.status})`);
  const { instance } = await WebAssembly.instantiate(await reply.arrayBuffer(), {});
  return new World(instance.exports);
}

class World {
  constructor(wasm) {
    this.w = wasm;
    wasm.__wasm_call_ctors?.();
    this.h = wasm.office_new();
    if (!this.h) throw new Error('The office could not be built.');
    this.pInst = this.#lend(MAX_INSTANCES * INSTANCE_FLOATS * 4);
    this.pCounts = this.#lend(PARTS * 4);
    this.pScene = this.#lend(SCENE * 4);
    this.pAnchors = this.#lend((DESKS + 2) * 16);
    this.pLook = this.#lend(8 * 4);
    this.pPlan = this.#lend(DESKS * PLACE * 4);
    this.pList = this.#lend(MOST_THINGS * 6 * 4);
    this.total = 0;
  }

  #lend(bytes) {
    const at = this.w.blood_alloc(bytes, 16) >>> 0;
    if (!at) throw new Error('Out of memory while building the office.');
    return at;
  }

  // Views are made fresh each time because the module's memory can move when it grows.
  #f32(at, n) { return new Float32Array(this.w.memory.buffer, at, n); }
  #u32(at, n) { return new Uint32Array(this.w.memory.buffer, at, n); }

  mesh() {
    const size = BigInt.asUintN(64, this.w.office_mesh_size(this.h));
    const words = Number(size >> 32n), indices = Number(size & 0xffffffffn);
    const pv = this.#lend(words * 4), pi = this.#lend(indices * 4), ps = this.#lend(PARTS * 8);
    this.w.office_mesh(this.h, pv, words, pi, indices, ps, PARTS * 2);
    const out = {
      verts: this.#u32(pv, words).slice(),
      index: this.#u32(pi, indices).slice(),
      spans: this.#u32(ps, PARTS * 2).slice(),
    };
    this.w.blood_free(pv, words * 4, 16);
    this.w.blood_free(pi, indices * 4, 16);
    this.w.blood_free(ps, PARTS * 8, 16);
    return out;
  }

  frame(dt, hour, aspect) {
    this.total = this.w.office_frame(this.h, dt, hour, aspect, this.pInst, MAX_INSTANCES * INSTANCE_FLOATS, this.pCounts, PARTS);
    this.w.office_scene(this.h, this.pScene, SCENE);
    this.w.office_anchors(this.h, this.pAnchors, (DESKS + 2) * 4);
  }

  get instances() { return this.#f32(this.pInst, this.total * INSTANCE_FLOATS); }
  get counts() { return this.#u32(this.pCounts, PARTS); }
  get scene() { return this.#f32(this.pScene, SCENE); }
  // Over each desk, then the meeting room, and then you.
  get anchors() { return this.#f32(this.pAnchors, (DESKS + 2) * 4); }

  #look(look) {
    this.#u32(this.pLook, 8).set([look.hair, look.hairColor, look.skin, look.top, look.bottom, look.wears, look.wearColor, look.keepsake]);
  }

  // Fills the frame lists with one person instead of the office. The next frame() puts it back.
  portrait(look, backdrop, { t = 0, turn = 0, tall = 0.62, part = 1, aspect = 1 } = {}) {
    this.#look(look);
    this.total = this.w.office_portrait(this.pLook, 8, backdrop, t, turn, tall, part, aspect, this.pInst, MAX_INSTANCES * INSTANCE_FLOATS, this.pCounts, PARTS, this.pScene, SCENE);
  }

  add(desk, look, arriving) {
    this.#look(look);
    this.w.office_add(this.h, desk, this.pLook, 8, arriving ? 1 : 0);
  }
  // Where people work in a layout: x, z, the way they face, the kind of place, and how high the
  // screen is, for each desk.
  plan(layout) { this.w.office_plan(layout, this.pPlan, DESKS * PLACE); return this.#f32(this.pPlan, DESKS * PLACE).slice(); }
  arrange(layout) { this.w.office_arrange(this.h, layout); }
  // Paints the office in another look. True if the shapes have changed.
  look(n) { return !!this.w.office_look(this.h, n); }
  dismiss(desk) { this.w.office_dismiss(this.h, desk); }
  doing(desk, what) { this.w.office_doing(this.h, desk, what); }
  visit(from, to) { this.w.office_visit(this.h, from, to); }
  // Calls the people at these desks to the meeting room. An empty list lets everyone go.
  meet(desks) { this.w.office_meet(this.h, desks.reduce((bits, d) => bits | 1 << d, 0)); }
  mark(desk) { this.w.office_mark(this.h, desk); }
  papers(desk, n) { this.w.office_papers(this.h, desk, n); }
  toss(desk) { this.w.office_toss(this.h, desk); }
  // A page of the calendar flies to this desk.
  due(desk) { this.w.office_due(this.h, desk); }
  // A card flies from the kanban board to this desk, or back.
  card(desk, back) { this.w.office_card(this.h, desk, back ? 1 : 0); }
  drawer(open) { this.w.office_drawer(this.h, open); }
  // The company handbook on its shelf, one binder for each part of it.
  binders(n) { this.w.office_binders(this.h, n); }
  focus(desk) { this.w.office_focus(this.h, desk ?? HIT.none); }
  // Up to someone's screen, or to their picture on the wall.
  watch(desk, wall) { this.w.office_watch(this.h, desk, wall ? 1 : 0); }

  // The things in the office, as `DECOR.things` has them. What has moved goes there at once.
  furnish(things) {
    const list = things.slice(0, MOST_THINGS).flatMap((t) => [t.id, thingOf(t.kind), t.x, t.z, t.turn, t.on ? 1 : 0]);
    this.#f32(this.pList, list.length).set(list);
    this.w.office_furnish(this.h, this.pList, list.length);
  }
  // Does what a thing is for: { said: one of USED } or { who: [desks that are on their way] }.
  use(id) { return this.#came(this.w.office_use(this.h, id)); }
  #came(got) {
    const n = got >>> 0;
    return n < 100 ? { said: n, who: [] } : { said: USED.on, who: [(n & 255) - 100, (n >> 8) - 100].filter((d) => d >= 0) };
  }
  // Where a new one of this kind would go, or null if there is no room for it.
  roomFor(kind) {
    if (!this.w.office_room_for(this.h, thingOf(kind), this.pLook, 3)) return null;
    const [x, z, turn] = this.#f32(this.pLook, 3);
    return { x, z, turn };
  }
  ring(id) { this.w.office_ring(this.h, id ?? 0xffff); }
  hold(id) { this.w.office_hold(this.h, id); }
  carry(x, y) { return this.w.office_carry(this.h, x, y) >>> 0; }
  drop() { return this.w.office_drop(this.h) >>> 0; }
  shift(id, dx, dz) { return this.w.office_shift(this.h, id, dx, dz) >>> 0; }
  turnThing(id) { return !!this.w.office_turn(this.h, id); }
  near(id) { this.w.office_near_thing(this.h, id); }
  // Where a thing was put, whether there is no room for it just now, and the point over it.
  thing(id) {
    if (!this.w.office_thing(this.h, id, this.pLook, 8)) return null;
    const [x, z, turn, away, px, py, far] = this.#f32(this.pLook, 7);
    return { x, z, turn, away: away > 0.5, px, py, far };
  }
  pets(pets) {
    const list = pets.slice(0, MOST_PETS).flatMap((p) => [p.id, petOf(p.kind), p.coat]);
    this.#f32(this.pList, list.length).set(list);
    this.w.office_pets(this.h, this.pList, list.length);
  }
  askPet(id, what) { return !!this.w.office_ask_pet(this.h, id, what); }
  // Has someone who is free play with a pet. Answers like `use`.
  mindPet(id) { return this.#came(this.w.office_mind_pet(this.h, id)); }
  // Whose intern the person at a desk is: that one's desk, or nobody's.
  mentor(desk, of) { this.w.office_mentor(this.h, desk, of ?? DESKS); }
  // Down to a pet, or up again.
  withPet(id) { this.w.office_with_pet(this.h, id ?? 0xffff); }
  // The picture of one kind of thing (its number) or pet (100 and its number). The next frame()
  // puts the office back.
  still(what, { coat = 0, look = 0, backdrop = 0xf1ece0, t = 0, part = 1, aspect = 1 } = {}) {
    this.total = this.w.office_still(what, coat, look, backdrop, t, part, aspect, this.pInst, MAX_INSTANCES * INSTANCE_FLOATS, this.pCounts, PARTS, this.pScene, SCENE);
  }
  // You, walking around. `youIn` also changes how you look.
  youIn(look) { this.#look(look); this.w.office_you_in(this.h, this.pLook, 8); }
  youOut() { this.w.office_you_out(this.h); }
  // To the right of the picture and up into it, as the keys say.
  youPush(x, y) { this.w.office_you_push(this.h, x, y); }
  // To the floor under the pointer. False if there is none.
  youWalk(x, y) { return !!this.w.office_you_walk(this.h, x, y); }
  // Something with who or what is at `hit`. Answers like `use`.
  youDo(hit, what = 0) { return this.#came(this.w.office_you_do(this.h, hit, what)); }
  youStop() { this.w.office_you_do(this.h, HIT.none, 0); }
  youSay(seconds) { this.w.office_you_say(this.h, seconds); }
  youTrail() { this.w.office_you_trail(this.h); }
  you() {
    this.w.office_you(this.h, this.pLook, 4);
    const [busy, hit, did, mug] = this.#u32(this.pLook, 4);
    return { busy, hit, did: did === 0xffff ? null : did, mug: !!mug };
  }
  orbit(dx, dy) { this.w.office_orbit(this.h, dx, dy); }
  zoom(by) { this.w.office_zoom(this.h, by); }
  pan(dx, dy) { this.w.office_pan(this.h, dx, dy); }
  // Moves the picture out from under the panels. `room` is the part of the width they leave free.
  inset(x, y, room) { this.w.office_inset(this.h, x, y, room); }
  pick(x, y) { return this.w.office_pick(this.h, x, y) >>> 0; }
}
