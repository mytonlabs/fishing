// Exercise the real UI renderer with a small in-memory DOM, without a browser.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const html = fs.readFileSync(path.join(__dirname, '..', 'Breakwater.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
class Element {
  constructor() {
    this.dataset = {}; this.style = { setProperty() {} }; this.classList = { toggle() {} };
    this.parentElement = { style: this.style };
    this.children = new Map(); this.textContent = ''; this.hidden = false;
  }
  querySelector(selector) { if (!this.children.has(selector)) this.children.set(selector, new Element()); return this.children.get(selector); }
  appendChild(child) { this.firstElementChild = child; return child; }
  getContext() { return { scale() {}, stroke() {} }; }
  addEventListener() {} setAttribute() {} insertAdjacentHTML() {}
}
const nodes = new Map();
const byId = id => { if (!nodes.has(id)) nodes.set(id, new Element()); return nodes.get(id); };
const context = vm.createContext({
  window: { localStorage: { getItem: () => null, setItem() {} }, addEventListener() {} },
  document: { getElementById: byId, querySelector: byId, querySelectorAll: () => [], createElement: () => new Element(), addEventListener() {} },
  getComputedStyle: () => ({ color: '#ffffff' }), Path2D: class {}, Element,
});
vm.runInContext(scripts[0], context);
let state = context.window.PierFishing.createGame().getState(), listener;
context.window.PierFishing.createGame = () => ({ getState: () => state, subscribe: fn => { listener = fn; } });
context.window.PierAudio = { cue() {} };
context.window.PierMarket = { create: () => ({}) };
context.window.PierScene = { create: () => ({ onEvent() {} }) };
vm.runInContext(scripts[4], context);
assert.equal(byId('log-count').textContent, '0 / 56 species caught');
assert.equal(byId('log-progress').max, 56);
function land(fishId, weight, value) {
  const prior = state.stats.fish[fishId];
  const result = { type: 'catch', fishId, weight, value };
  state = { ...state, result, inventory: [...state.inventory, result], stats: {
    ...state.stats, total: state.stats.total + 1,
    fish: { ...state.stats.fish, [fishId]: { count: prior.count + 1, best: Math.max(prior.best, weight) } },
  } };
  listener(state, 'catch');
}
land('mackerel', 1.2, 32);
assert.equal(byId('catch-name').textContent, 'You caught a Mackerel');
assert.equal(byId('catch-weight').textContent, 'that is 1.2 kg. Well done! Worth 32 VicCoin.');
assert.equal(byId('catch-record').textContent, 'New record for a Mackerel — weight 1.2 kg!');
assert.equal(byId('catch-record').hidden, false);
assert.ok(byId('status-detail').textContent.includes('New record for a Mackerel'));
land('mackerel', 1.1, 29);
assert.equal(byId('catch-record').hidden, true);
assert.ok(!byId('status-detail').textContent.includes('New record'));
land('mackerel', 1.8, 47);
assert.equal(byId('catch-record').textContent, 'New record for a Mackerel — weight 1.8 kg!');
land('mackerel', 1.8, 47);
assert.equal(byId('catch-record').hidden, true, 'Ties must not announce a new record');
land('salmon', 8.1, 220);
assert.equal(byId('catch-name').textContent, 'You caught an Atlantic Salmon');
land('hammerhead-shark', 212.3, 1250);
assert.equal(byId('catch-record').textContent, 'New record for a Great Hammerhead — weight 212.3 kg!');
assert.ok(byId('catch-weight').textContent.includes('1,250 VicCoin'));
assert.equal(byId('log-count').textContent, '3 / 56 species caught');
console.log('PASS: catch name/weight/value, first records, improved records, ties, smaller catches, new species, and the 56-species catch log');
