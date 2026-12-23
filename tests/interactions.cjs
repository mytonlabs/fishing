// Run the real engine, shop, and input handlers with deterministic events.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
class Element {
  constructor() {
    this.dataset = {}; this.style = { setProperty() {} }; this.classList = { toggle() {} };
    this.parentElement = { style: this.style }; this.children = new Map(); this.listeners = new Map();
    this.attributes = new Map(); this.textContent = ''; this.hidden = false; this.open = false; this.disabled = false;
  }
  querySelector(selector) { if (!this.children.has(selector)) this.children.set(selector, new Element()); return this.children.get(selector); }
  querySelectorAll(selector) { return selector === '[role="tab"]' ? [byId('pier-rod-tab'), byId('pier-lure-tab')] : []; }
  appendChild(child) { this.firstElementChild = child; return child; }
  getContext() { return { scale() {}, stroke() {} }; }
  setAttribute(key, value) { this.attributes.set(key, value); }
  getAttribute(key) { return this.attributes.get(key); }
  insertAdjacentHTML() {}
  closest() { return this; }
  focus() { doc.activeElement = this; }
  showModal() { this.open = true; }
  close() { this.open = false; }
  setPointerCapture(id) { this.pointer = id; }
  addEventListener(type, callback) { if (!this.listeners.has(type)) this.listeners.set(type, []); this.listeners.get(type).push(callback); }
  emit(type, properties = {}) {
    const event = { target: this, button: 0, isPrimary: true, pointerId: 1, pointerType: 'touch', detail: 1,
      preventDefault() { this.defaultPrevented = true; }, ...properties };
    for (const callback of this.listeners.get(type) ?? []) callback(event);
    return event;
  }
}
const nodes = new Map();
const byId = id => { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); };
const doc = new Element();
Object.assign(doc, { getElementById: byId, createElement: () => new Element(), activeElement: null,
  querySelector: selector => selector === 'dialog[open]' ? (byId('pier-market').open ? byId('pier-market') : null) : byId(selector),
  querySelectorAll: () => [], hidden: false,
});
doc.body = new Element();
byId('pier-rod-tab').dataset.kind = 'rod'; byId('pier-lure-tab').dataset.kind = 'lure';
let now = 0, timerId = 0;
const timers = new Map(), storage = new Map([['breakwater.fishing.v2', JSON.stringify({
  coins: 500, rodId: 'wooden-rod', lureId: 'plain-hook',
  ownedRods: ['worn-rod', 'wooden-rod'], ownedLures: ['plain-hook', 'copper-spinner'],
})]]);
const win = new Element();
win.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
win.PierAudio = { cue() {} }; win.PierScene = { create: () => ({ onEvent() {} }) };
const context = vm.createContext({ window: win, document: doc, Element, Path2D: class {},
  getComputedStyle: () => ({ color: '#fff' }), performance: { now: () => now },
  setTimeout: (fn, ms) => { const id = ++timerId; timers.set(id, { fn, time: now + ms }); return id; },
  clearTimeout: id => timers.delete(id), setInterval: () => ++timerId, clearInterval() {},
});
vm.runInContext(scripts[0], context);
const game = win.PierFishing.createGame(); win.PierFishing.createGame = () => game;
vm.runInContext(scripts[3], context); vm.runInContext(scripts[4], context);
const clickGear = (id, gearAction) => {
  const button = new Element(); button.dataset = { item: id, gearAction };
  byId('pier-market-gear').emit('click', { target: button });
};
byId('fishing-location').value = 'gull-cove'; byId('fishing-location').emit('change');
assert.equal(game.getState().locationId, 'gull-cove');
assert.equal(byId('location-name').textContent, 'Gull Rock Cove');
assert.ok(byId('location-detail').textContent.includes('42 species'));
byId('fishing-location').value = 'cedar-pier'; byId('fishing-location').emit('change');
byId('fishing-location').value = 'lille-oyungen'; byId('fishing-location').emit('change');
assert.equal(byId('location-name').textContent, 'Lille Øyungen, Trøndelag');
assert.ok(byId('location-detail').textContent.includes('Freshwater'));
assert.ok(byId('location-detail').textContent.includes('2 species'));
assert.ok(byId('species-mackerel').querySelector('p').textContent.includes('Found at'));
byId('fishing-location').value = 'willowmere-lake'; byId('fishing-location').emit('change');
assert.ok(byId('location-detail').textContent.includes('8 species'));
assert.ok(byId('lure-info').textContent.includes('Starter lure'));
byId('fishing-location').value = 'cedar-pier'; byId('fishing-location').emit('change');
byId('open-gear').emit('click');
assert.ok(byId('pier-market-gear').innerHTML.includes('???'));
assert.ok(!byId('pier-market-gear').innerHTML.includes('Leviathan Elite'));
assert.ok(byId('pier-market-gear').innerHTML.includes('Sell · 180 VicCoin'));
clickGear('wooden-rod', 'sell');
assert.equal(game.getState().rodId, 'worn-rod');
assert.equal(byId('rod-name').textContent, 'Basic Rod');
assert.equal(byId('vic-balance').textContent, '680');
assert.ok(byId('pier-market-feedback').textContent.includes('Basic Rod equipped.'));
assert.ok(byId('pier-market-gear').innerHTML.includes('Keep last rod'));
clickGear('worn-rod', 'sell'); assert.equal(game.getState().coins, 680);
byId('pier-lure-tab').emit('click'); clickGear('copper-spinner', 'sell');
assert.equal(game.getState().coins, 760);
assert.ok(byId('pier-market-gear').innerHTML.includes('Keep last lure'));
byId('pier-rod-tab').emit('click'); clickGear('bamboo-rod', 'equip'); clickGear('worn-rod', 'sell');
assert.equal(game.getState().rodId, 'bamboo-rod');
assert.equal(byId('rod-name').textContent, 'Bamboo Rod');
byId('pier-market').close();
console.log('PASS: shop sell buttons, wallet/loadout updates, last-item labels, and automatic replacement');

const action = byId('action');
function nextTimer() {
  const [id, timer] = [...timers.entries()].sort((a, b) => a[1].time - b[1].time)[0];
  timers.delete(id); now = timer.time; timer.fn();
}
assert.equal(action.emit('pointerdown').defaultPrevented, true);
assert.equal(game.getState().phase, 'casting');
assert.equal(byId('fishing-location').disabled, true);
action.emit('pointerup'); action.emit('click');
nextTimer(); assert.equal(game.getState().phase, 'waiting');
action.emit('click'); assert.equal(game.getState().phase, 'waiting', 'Do not act again on a compatibility click');
action.emit('pointerdown'); action.emit('pointerup'); action.emit('click');
assert.equal(game.getState().phase, 'ready', 'Tap retrieves exactly once');
action.emit('pointerdown'); action.emit('pointerup'); nextTimer(); nextTimer();
assert.equal(game.getState().phase, 'biting');
action.emit('pointerdown'); assert.equal(game.getState().fight.reeling, true, 'The hooking press also starts reeling');
action.emit('pointerup', { pointerId: 2 }); assert.equal(game.getState().fight.reeling, true);
action.emit('pointerup'); assert.equal(game.getState().fight.reeling, false);
action.emit('click'); assert.equal(game.getState().fight.reeling, false);
for (const cancel of ['pointercancel', 'lostpointercapture']) {
  action.emit('pointerdown'); assert.equal(game.getState().fight.reeling, true);
  action.emit(cancel); assert.equal(game.getState().fight.reeling, false);
}
action.emit('pointerdown'); win.emit('blur'); assert.equal(game.getState().fight.reeling, false);
action.emit('pointerdown'); doc.hidden = true; doc.emit('visibilitychange');
assert.equal(game.getState().fight.reeling, false); doc.hidden = false;
for (const type of ['contextmenu', 'selectstart', 'dragstart']) assert.equal(action.emit(type).defaultPrevented, true);
action.emit('click', { detail: 0, pointerType: '' }); assert.equal(game.getState().fight.reeling, true, 'Assistive clicks still work');
action.emit('click', { detail: 0, pointerType: '' }); assert.equal(game.getState().fight.reeling, false);
doc.emit('keydown', { target: action, code: 'Space', key: ' ', repeat: false });
assert.equal(game.getState().fight.reeling, true);
action.emit('pointerdown'); doc.emit('keyup', { code: 'Space' });
assert.equal(game.getState().fight.reeling, true, 'Pointer and keyboard can overlap');
action.emit('pointerup'); assert.equal(game.getState().fight.reeling, false);
console.log('PASS: touch cast/hook/hold/release, no duplicate clicks, cancellation, blur, selection suppression, keyboard, and assistive input');
