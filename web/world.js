// Loads the office simulation, which is written in Blood and compiled to WebAssembly, and gives its
// functions plain names. The page lends buffers to the module and reads the results out of them.

export const DESKS = 12;
// The ways the desks can stand, in the order of `desk_place` in world/cast.blood.
export const LAYOUTS = [
  { id: 'groups', name: 'In groups', about: 'Three groups of four who look at each other.' },
  { id: 'horseshoe', name: 'Horseshoe', about: 'Round an open floor, so everyone sees everyone.' },
  { id: 'table', name: 'One long table', about: 'Everybody together, six on each side.' },
  { id: 'scattered', name: 'Scattered', about: 'Everyone on their own, each turned their own way.' },
  { id: 'rows', name: 'In rows', about: 'Pairs, all looking the same way.' },
];
export const layoutOf = (id) => Math.max(0, LAYOUTS.findIndex((l) => l.id === id));
export const INSTANCE_FLOATS = 16;
const PARTS = 49;
const MAX_INSTANCES = 4096;

export const HIT = { none: 255, freeDesk: 100, cat: 200, table: 201, board: 202, shelf: 203 };
export const DOING = { idle: 0, thinking: 1, working: 2, talking: 3, ready: 4, stuck: 5, asks: 6 };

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
    this.pScene = this.#lend(56 * 4);
    this.pAnchors = this.#lend((DESKS + 1) * 16);
    this.pLook = this.#lend(8 * 4);
    this.pPlan = this.#lend(DESKS * 12);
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
    this.w.office_scene(this.h, this.pScene, 56);
    this.w.office_anchors(this.h, this.pAnchors, (DESKS + 1) * 4);
  }

  get instances() { return this.#f32(this.pInst, this.total * INSTANCE_FLOATS); }
  get counts() { return this.#u32(this.pCounts, PARTS); }
  get scene() { return this.#f32(this.pScene, 56); }
  get anchors() { return this.#f32(this.pAnchors, (DESKS + 1) * 4); }

  #look(look) {
    this.#u32(this.pLook, 8).set([look.hair, look.hairColor, look.skin, look.top, look.bottom, look.wears, look.wearColor, look.keepsake]);
  }

  // Fills the frame lists with one person instead of the office. The next frame() puts it back.
  portrait(look, backdrop, { t = 0, turn = 0, tall = 0.62, part = 1, aspect = 1 } = {}) {
    this.#look(look);
    this.total = this.w.office_portrait(this.pLook, 8, backdrop, t, turn, tall, part, aspect, this.pInst, MAX_INSTANCES * INSTANCE_FLOATS, this.pCounts, PARTS, this.pScene, 56);
  }

  add(desk, look, arriving) {
    this.#look(look);
    this.w.office_add(this.h, desk, this.pLook, 8, arriving ? 1 : 0);
  }
  // Where the desks stand in a layout: x, z and the way they face, for each desk.
  plan(layout) { this.w.office_plan(layout, this.pPlan, DESKS * 3); return this.#f32(this.pPlan, DESKS * 3).slice(); }
  arrange(layout) { this.w.office_arrange(this.h, layout); }
  dismiss(desk) { this.w.office_dismiss(this.h, desk); }
  doing(desk, what) { this.w.office_doing(this.h, desk, what); }
  visit(from, to) { this.w.office_visit(this.h, from, to); }
  // Calls the people at these desks to the meeting room. An empty list lets everyone go.
  meet(desks) { this.w.office_meet(this.h, desks.reduce((bits, d) => bits | 1 << d, 0)); }
  mark(desk) { this.w.office_mark(this.h, desk); }
  // The company handbook on its shelf, one binder for each part of it.
  binders(n) { this.w.office_binders(this.h, n); }
  focus(desk) { this.w.office_focus(this.h, desk ?? HIT.none); }
  pet() { this.w.office_pet(this.h); }
  orbit(dx, dy) { this.w.office_orbit(this.h, dx, dy); }
  zoom(by) { this.w.office_zoom(this.h, by); }
  pan(dx, dy) { this.w.office_pan(this.h, dx, dy); }
  // Moves the picture out from under the panels. `room` is the part of the width they leave free.
  inset(x, y, room) { this.w.office_inset(this.h, x, y, room); }
  pick(x, y) { return this.w.office_pick(this.h, x, y) >>> 0; }
}
