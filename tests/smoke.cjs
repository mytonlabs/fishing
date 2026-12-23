const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
assert.equal(html, fs.readFileSync(path.join(root, 'Breakwater.html'), 'utf8'), 'The Pages homepage and offline game must stay identical');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
assert.equal(scripts.length, 5);
for (const script of scripts) new vm.Script(script);
assert.ok(!/\/\*__[A-Z_]+__\*\/|<!--__[A-Z_]+__-->|__SCENE__/.test(html), 'Build must resolve all asset placeholders');
const art = JSON.parse(scripts[4].match(/const art = (\{[^\n]+\});/)[1]);

function setup({ seed = 1, saved, legacy } = {}) {
  let now = 0, nextId = 0, randomSeed = seed;
  const timers = new Map(), storage = new Map();
  if (saved) storage.set('breakwater.fishing.v2', JSON.stringify(saved));
  if (legacy) storage.set('breakwater.fishing.v1', JSON.stringify(legacy));
  const math = Object.create(Math);
  math.random = () => ((randomSeed = randomSeed * 16807 % 2147483647) - 1) / 2147483646;
  const context = vm.createContext({
    window: { localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) } },
    Math: math, performance: { now: () => now },
    setTimeout: (fn, ms) => { const id = ++nextId; timers.set(id, { fn, at: now + ms }); return id; },
    setInterval: (fn, ms) => { const id = ++nextId; timers.set(id, { fn, at: now + ms, interval: ms }); return id; },
    clearTimeout: id => timers.delete(id), clearInterval: id => timers.delete(id),
  });
  vm.runInContext(scripts[0], context);
  const api = context.window.PierFishing;
  const game = api.createGame();
  function step() {
    const first = [...timers.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    assert.ok(first, 'The game must schedule its next event');
    const [id, timer] = first;
    now = timer.at;
    if (timer.interval) timer.at += timer.interval; else timers.delete(id);
    timer.fn();
  }
  function hook() {
    assert.ok(game.action());
    step(); assert.equal(game.getState().phase, 'waiting');
    step(); assert.equal(game.getState().phase, 'biting');
    assert.ok(game.action());
    assert.equal(game.getState().phase, 'fighting');
  }
  function battle(strategy = 'paced') {
    const start = now;
    let reeling = true, warning = false, surges = 0;
    for (let ticks = 0; game.getState().phase === 'fighting' && ticks < 1000; ticks++) {
      const fight = game.getState().fight;
      assert.ok(fight.progress >= 0 && fight.progress <= 1);
      assert.ok(fight.tension >= 0 && fight.tension <= 1);
      warning ||= fight.surgeSoon;
      surges += Number(fight.surge);
      if (strategy === 'paced') {
        if (fight.tension > (fight.surge ? .42 : .65)) reeling = false;
        if (fight.tension < (fight.surge ? .14 : .26)) reeling = true;
      }
      game.setReeling(strategy === 'hold' ? true : strategy === 'idle' ? false : reeling);
      step();
    }
    assert.equal(game.getState().phase, 'ready');
    return { ...game.getState().result, seconds: (now - start) / 1000, warning, surges };
  }
  return { api, game, hook, battle, step };
}

const initial = setup();
assert.equal(initial.api.rods.length, 14);
assert.equal(initial.api.lures.length, 21);
assert.equal(initial.api.fish.length, 66);
assert.equal(new Set(initial.api.fish.map(species => species.id)).size, 66);
assert.equal(initial.api.fish.filter(species => species.waterType === 'freshwater').length, 10);
for (const species of initial.api.fish) {
  assert.ok(species.minKg > 0 && species.maxKg > species.minKg);
  assert.ok(initial.api.rarities[species.rarity]);
  assert.ok(initial.api.rods.some(rod => rod.tier >= species.minRod));
  assert.ok(initial.api.lures.some(lure => lure.tier >= species.minLure));
}
assert.equal(initial.game.getState().coins, 0);
assert.equal(initial.game.getState().rodId, 'worn-rod');
assert.equal(initial.game.getState().lureId, 'plain-hook');
assert.equal(initial.api.rods[0].price, 0);
assert.equal(initial.api.lures[0].price, 0);
assert.equal(initial.api.rods[0].name, 'Basic Rod');
assert.equal(initial.api.lures[0].name, 'Basic Lure');
for (const item of [...initial.api.rods, ...initial.api.lures]) {
  assert.ok(art[item.id]?.[0].startsWith('data:image/'), `Missing embedded art for ${item.id}`);
  assert.ok(Number.isInteger(item.tier) && item.tier >= 1 && item.tier <= 5);
  assert.ok(Number.isSafeInteger(item.price) && item.price >= 0);
}
assert.equal(new Set([...initial.api.rods, ...initial.api.lures].map(item => item.id)).size, 35);
for (const lure of initial.api.lures) {
  assert.ok(Number.isFinite(lure.attraction) && lure.attraction >= 0);
  if (lure.target) assert.ok(initial.api.fish.some(species => species.id === lure.target && species.minLure <= lure.tier));
}
for (const species of initial.api.fish) assert.ok(art[species.id]);
assert.equal(initial.game.purchase('rod', 'wooden-rod'), false);
assert.equal(initial.game.equip('rod', 'leviathan-rod'), false);
console.log('PASS: 66 fish, 14 rods, 21 lures, free basic loadout, embedded artwork, and purchase restrictions');

let shortest = Infinity, longest = 0;
const smallBattles = [], largeBattles = [];
let easyHeldCatches = 0, hardHeldSnaps = 0;
for (const [rodId, lureId] of [
  ['worn-rod', 'plain-hook'], ['wooden-rod', 'shrimp-jig'],
  ['fiberglass-rod', 'blue-minnow'], ['carbon-rod', 'squid-skirt'],
  ['deepwater-rod', 'deep-glow'], ['leviathan-rod', 'sail-dancer'],
]) {
  for (let seed = 1; seed <= 12; seed++) {
    const saved = { rodId, lureId, ownedRods: [rodId], ownedLures: [lureId],
      locationId: ['carbon-rod', 'deepwater-rod', 'leviathan-rod'].includes(rodId) ? 'gull-cove' : 'cedar-pier' };
    const paced = setup({ seed: seed * 617, saved });
    paced.hook();
    assert.equal(paced.game.equip('rod', 'worn-rod'), false, 'Cannot change gear during a fight');
    const result = paced.battle();
    assert.equal(result.type, 'catch', `${rodId}/${lureId}, seed ${seed}: ${result.reason}`);
    if (result.seconds > 5) assert.ok(result.warning && result.surges > 0, 'Longer battles must telegraph and include surges');
    assert.ok(result.seconds > 1, 'Catches still require reeling');
    const place = paced.api.locations.find(location => location.id === saved.locationId);
    assert.ok(place.fishWeights[result.fishId] > 0, 'Only local species may bite');
    if (result.weight < 1) smallBattles.push(result.seconds);
    if (result.weight >= 30) largeBattles.push(result.seconds);
    shortest = Math.min(shortest, result.seconds); longest = Math.max(longest, result.seconds);
    const held = setup({ seed: seed * 617, saved }); held.hook();
    const heldResult = held.battle('hold');
    const species = paced.api.fish.find(fish => fish.id === result.fishId);
    if (result.weight >= 30 && paced.api.rarities[species.rarity].rank >= 3) {
      assert.equal(heldResult.reason, 'snap', 'Holding through a challenging fight must snap the line');
      hardHeldSnaps++;
    }
    if (result.weight < 1 && heldResult.type === 'catch') easyHeldCatches++;
  }
}
const abandoned = setup(); abandoned.hook();
assert.equal(abandoned.battle('idle').reason, 'escape');
const missed = setup(); missed.game.action(); missed.step(); missed.step(); missed.step();
assert.equal(missed.game.getState().result.reason, 'bite');
assert.ok(smallBattles.length > 0 && largeBattles.length > 0);
const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;
assert.ok(average(smallBattles) < average(largeBattles) * .6, 'Small fish should land much faster than large fish');
assert.ok(easyHeldCatches > 0 && hardHeldSnaps > 0, 'Small fish allow simple reeling while large fish still need tension control');
console.log(`PASS: 72 paced battles land local fish (${shortest.toFixed(1)}–${longest.toFixed(1)} seconds); small fish are easier, large fish still resist, and idle/missed fish escape`);

initial.hook();
const firstCatch = initial.battle();
const savedCatch = initial.api.createGame().getState();
assert.equal(savedCatch.inventory.length, 1);
assert.equal(savedCatch.inventory[0].fishId, firstCatch.fishId);
assert.equal(savedCatch.stats.total, 1);
assert.equal(savedCatch.stats.fish[firstCatch.fishId].best, firstCatch.weight);

const trading = setup({ saved: { coins: 500, inventory: [{ fishId: 'mackerel', weight: 2.2 }] } });
assert.ok(trading.game.purchase('rod', 'wooden-rod'));
assert.equal(trading.game.getState().coins, 140);
assert.equal(trading.game.purchase('rod', 'wooden-rod'), false);
assert.ok(trading.game.equip('rod', 'wooden-rod'));
const sale = trading.game.sell();
assert.equal(sale.count, 1); assert.equal(sale.value, 58);
assert.equal(trading.game.getState().coins, 198);
assert.equal(trading.game.sell(), null);
const restored = trading.api.createGame().getState();
assert.equal(restored.rodId, 'wooden-rod'); assert.equal(restored.coins, 198);
assert.equal(restored.inventory.length, 0);
const oldSave = setup({ saved: {
  coins: 1234, rodId: 'carbon-rod', lureId: 'prism-jig',
  ownedRods: ['worn-rod', 'wooden-rod', 'fiberglass-rod', 'carbon-rod', 'deepwater-rod'],
  ownedLures: ['plain-hook', 'silver-spoon', 'shrimp-jig', 'blue-minnow', 'squid-skirt', 'prism-jig', 'deep-glow'],
  stats: { fish: { tuna: { count: 4, best: 40 } } },
} }).game.getState();
assert.equal(oldSave.coins, 1234); assert.equal(oldSave.rodId, 'carbon-rod');
assert.equal(oldSave.lureId, 'prism-jig'); assert.equal(oldSave.ownedRods.length, 5);
assert.equal(oldSave.ownedLures.length, 7); assert.equal(oldSave.stats.fish.tuna.best, 40);
const legacy = setup({ legacy: { stats: { fish: { cod: { count: 2, best: 8 } } } } }).game.getState();
assert.equal(legacy.stats.fish.cod.count, 2);
console.log('PASS: buy/equip/sell/reload, existing gear and coin preservation, and legacy catch log migration');

assert.equal(initial.game.sellGear('rod', 'worn-rod'), null, 'Keep the last rod');
assert.equal(initial.game.sellGear('lure', 'plain-hook'), null, 'Keep the last lure');
const reselling = setup({ saved: {
  coins: 1000, rodId: 'wooden-rod', lureId: 'silver-spoon',
  ownedRods: ['worn-rod', 'wooden-rod', 'fiberglass-rod'],
  ownedLures: ['plain-hook', 'silver-spoon'],
} });
assert.equal(reselling.game.gearResaleValue('rod', 'wooden-rod'), 180);
assert.equal(reselling.game.sellGear('unknown', 'wooden-rod'), null);
assert.equal(reselling.game.sellGear('rod', 'leviathan-rod'), null);
const rodSale = reselling.game.sellGear('rod', 'wooden-rod');
assert.equal(rodSale.value, 180);
assert.equal(rodSale.replacementId, 'fiberglass-rod');
assert.equal(reselling.game.getState().coins, 1180);
assert.equal(reselling.game.sellGear('rod', 'wooden-rod'), null, 'Cannot sell the same item twice');
assert.equal(reselling.game.sellGear('rod', 'worn-rod').value, 0);
let reloadedGear = reselling.api.createGame().getState();
assert.equal(reloadedGear.ownedRods.length, 1);
assert.equal(reloadedGear.ownedRods[0], 'fiberglass-rod');
assert.equal(reloadedGear.rodId, 'fiberglass-rod');
assert.equal(reselling.game.sellGear('rod', 'fiberglass-rod'), null);
assert.equal(reselling.game.sellGear('lure', 'plain-hook').value, 0);
reloadedGear = reselling.api.createGame().getState();
assert.equal(reloadedGear.ownedLures.length, 1);
assert.equal(reloadedGear.ownedLures[0], 'silver-spoon');
assert.equal(reselling.game.sellGear('lure', 'silver-spoon'), null);
assert.ok(reselling.game.purchase('rod', 'wooden-rod'));
assert.equal(reselling.game.sellGear('rod', 'wooden-rod').value, 180);
assert.equal(reselling.game.getState().coins, 1000, 'Buying and selling back loses half the purchase price');
reselling.hook();
assert.equal(reselling.game.sellGear('rod', 'fiberglass-rod'), null, 'No gear sales while fishing');
assert.equal(reselling.game.purchase('rod', 'wooden-rod'), false, 'No purchases while fishing');
const malformed = setup({ saved: { ownedRods: ['missing'], ownedLures: [] } }).game.getState();
assert.equal(malformed.rodId, 'worn-rod');
assert.equal(malformed.lureId, 'plain-hook');
console.log('PASS: half-price gear sales, equipped-item replacement, last-item protection, no repeat sales, and sold gear stays sold after reload');

const explorer = setup({ saved: { coins: 100000 } });
assert.equal(explorer.api.locations.length, 4);
assert.equal(Object.keys(explorer.api.locations[0].fishWeights).length, 37);
assert.equal(Object.keys(explorer.api.locations[1].fishWeights).length, 42);
assert.equal(new Set(explorer.api.locations.flatMap(place => Object.keys(place.fishWeights))).size, 66);
assert.equal(explorer.game.isGearRevealed('rod', 'leviathan-rod'), false);
assert.equal(explorer.game.purchase('rod', 'leviathan-rod'), false, 'Coins alone cannot bypass discovery');
assert.ok(explorer.game.purchase('rod', 'wooden-rod'));
assert.ok(explorer.game.isGearRevealed('rod', 'fiberglass-rod'));
assert.equal(explorer.game.isGearRevealed('rod', 'carbon-rod'), false);
assert.ok(explorer.game.purchase('rod', 'fiberglass-rod'));
assert.ok(explorer.game.purchase('rod', 'carbon-rod'));
assert.ok(explorer.game.isGearRevealed('rod', 'leviathan-rod'));
assert.ok(explorer.game.sellGear('rod', 'carbon-rod'));
assert.ok(explorer.api.createGame().isGearRevealed('rod', 'leviathan-rod'), 'Discoveries survive selling and reloading');
assert.equal(explorer.game.isGearRevealed('lure', 'abyss-squid'), false, 'Rod and lure discoveries progress independently');
assert.ok(explorer.game.purchase('lure', 'silver-spoon'));
assert.ok(explorer.game.purchase('lure', 'blue-minnow'));
assert.ok(explorer.game.purchase('lure', 'squid-skirt'));
assert.ok(explorer.game.purchase('lure', 'abyss-squid'));
assert.ok(Math.max(...explorer.api.rods.map(item => item.price)) <= 10000);
assert.ok(Math.max(...explorer.api.lures.map(item => item.price)) <= 8500);
assert.ok(explorer.game.setLocation('gull-cove'));
assert.equal(explorer.api.createGame().getState().locationId, 'gull-cove');
assert.equal(explorer.game.setLocation('missing'), false);
explorer.game.action();
assert.ok(explorer.game.getState().waitMs >= 4000 && explorer.game.getState().waitMs <= 22000);
assert.equal(explorer.game.setLocation('cedar-pier'), false, 'Cannot travel during a cast');
console.log('PASS: distinct fish populations, spot persistence, travel guards, gradual gear discovery, permanent unlocks, and lower top prices');

const speciesById = Object.fromEntries(initial.api.fish.map(species => [species.id, species]));
for (const place of initial.api.locations) {
  for (const id of [...Object.keys(place.fishWeights), ...place.ambientFish, ...place.jumpFish, ...Object.values(place.lureTargets ?? {})]) {
    assert.ok(speciesById[id], `Unknown species ${id} at ${place.name}`);
    assert.ok(place.fishWeights[id] > 0, `Ambient/jumping/target fish must belong to ${place.name}`);
    assert.equal(speciesById[id].waterType, place.waterType, `Keep sea and freshwater fish separate at ${place.name}`);
  }
  assert.ok(Object.keys(place.fishWeights).some(id => speciesById[id].minRod === 1 && speciesById[id].minLure === 1), 'Every spot must work with starter gear');
}
for (const locationId of ['lille-oyungen', 'willowmere-lake']) {
  const place = initial.api.locations.find(candidate => candidate.id === locationId);
  assert.equal(place.waterType, 'freshwater');
  assert.equal(Object.keys(place.fishWeights).length, locationId === 'lille-oyungen' ? 2 : 8);
  const seen = new Set();
  for (let seed = 1; seed <= 80; seed++) {
    const lake = setup({ seed: seed * 617, saved: {
      locationId, rodId: 'leviathan-rod', lureId: 'prism-jig', ownedRods: ['leviathan-rod'], ownedLures: ['prism-jig'],
    } });
    lake.hook();
    assert.equal(lake.game.setLocation('cedar-pier'), false);
    const result = lake.battle();
    assert.equal(result.type, 'catch');
    assert.ok(place.fishWeights[result.fishId] > 0);
    assert.equal(speciesById[result.fishId].waterType, 'freshwater');
    seen.add(result.fishId);
    const reloadedLake = lake.api.createGame().getState();
    assert.equal(reloadedLake.locationId, locationId);
    assert.equal(reloadedLake.stats.fish[result.fishId].count, 1);
    assert.equal(reloadedLake.inventory[0].fishId, result.fishId);
  }
  assert.equal(seen.size, Object.keys(place.fishWeights).length, `All species must be catchable at ${place.name}`);
}
const lakeLures = setup();
lakeLures.game.setLocation('lille-oyungen');
assert.equal(lakeLures.game.getLureTarget('silver-spoon'), 'brown-trout');
assert.equal(lakeLures.game.getLureTarget('copper-spinner'), 'arctic-char');
assert.equal(lakeLures.game.getLureTarget('prism-jig'), null, 'No marlin preference in a lake');
lakeLures.game.setLocation('willowmere-lake');
assert.equal(lakeLures.game.getLureTarget('blue-minnow'), 'northern-pike');
lakeLures.game.setLocation('cedar-pier');
assert.equal(lakeLures.game.getLureTarget('silver-spoon'), 'mackerel');
console.log('PASS: freshwater populations and all ten new species, 160 lake battles, starter access, lake saves, local lure preferences, and no sea fish in lakes');
