(() => {
  'use strict';

  const rarities = {
    common: { name: 'Common', minValue: 8, maxValue: 58, rank: 0 },
    uncommon: { name: 'Uncommon', minValue: 62, maxValue: 145, rank: 1 },
    rare: { name: 'Rare', minValue: 150, maxValue: 320, rank: 2 },
    epic: { name: 'Epic', minValue: 330, maxValue: 700, rank: 3 },
    legendary: { name: 'Legendary', minValue: 740, maxValue: 1500, rank: 4 },
  };

  const fish = /*__FISH__*/ [];

  // The build embeds the shared shop catalog and its artwork from gear.json.
  const { rods, lures } = /*__GEAR__*/ {};
  const locations = /*__LOCATIONS__*/ [];

  const catalog = items => Object.fromEntries(items.map(item => [item.id, item]));
  const fishById = catalog(fish);
  const rodsById = catalog(rods);
  const luresById = catalog(lures);
  const locationsById = catalog(locations);
  const gear = {
    rod: { catalog: rodsById, ownedKey: 'ownedRods', equippedKey: 'rodId', starter: rods[0].id },
    lure: { catalog: luresById, ownedKey: 'ownedLures', equippedKey: 'lureId', starter: lures[0].id },
  };
  const storageKey = 'breakwater.fishing.v2';
  const legacyStorageKey = 'breakwater.fishing.v1';
  const biteMs = 4000;
  const castMs = 850;
  const logSize = 8;
  const fightTickMs = 80;
  const clamp = value => Math.max(0, Math.min(1, value));

  function validCatch(entry) {
    return entry && typeof entry.fishId === 'string' && Object.hasOwn(fishById, entry.fishId)
      && Number.isFinite(entry.weight) && entry.weight > 0;
  }

  function weightFraction(species, weight) {
    return clamp((weight - species.minKg) / (species.maxKg - species.minKg));
  }

  function saleValue(entry) {
    const species = fishById[entry.fishId];
    const { minValue, maxValue } = rarities[species.rarity];
    return Math.round(minValue + weightFraction(species, entry.weight) * (maxValue - minValue));
  }

  function getStats(saved) {
    const records = Object.fromEntries(fish.map(({ id }) => {
      const record = saved?.fish?.[id];
      const count = Number.isSafeInteger(record?.count) && record.count > 0 ? record.count : 0;
      const best = count && Number.isFinite(record?.best) && record.best > 0 ? record.best : 0;
      return [id, { count, best }];
    }));
    const recent = Array.isArray(saved?.recent) ? saved.recent.filter(validCatch).slice(0, logSize) : [];
    return {
      total: Object.values(records).reduce((total, record) => total + record.count, 0),
      fish: records,
      recent,
    };
  }

  function load(key) {
    try {
      return JSON.parse(window.localStorage.getItem(key));
    } catch {
      return null;
    }
  }

  function save(state) {
    const { rodId, lureId, coins, ownedRods, ownedLures, inventory, stats, gearLevels, locationId } = state;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify({
        rodId, lureId, coins, ownedRods, ownedLures, inventory, stats, gearLevels, locationId,
      }));
    } catch {
      // The pier also works with browser storage disabled.
    }
  }

  function loadState() {
    const saved = load(storageKey);
    const legacy = saved ? null : load(legacyStorageKey);
    const stats = getStats(saved?.stats ?? legacy?.stats);
    const inventory = Array.isArray(saved?.inventory) ? saved.inventory.filter(validCatch).map(entry => ({
      fishId: entry.fishId,
      weight: entry.weight,
      value: saleValue(entry),
    })) : [];
    const coins = Number.isSafeInteger(saved?.coins) && saved.coins >= 0 ? saved.coins : 0;
    const state = {
      phase: 'ready', result: null, stats, biteMs, coins, inventory, fight: null, waitMs: 0,
      locationId: Object.hasOwn(locationsById, saved?.locationId) ? saved.locationId : locations[0].id,
      gearLevels: {},
    };
    for (const { ownedKey, equippedKey, starter, catalog: items } of Object.values(gear)) {
      const owned = Array.isArray(saved?.[ownedKey])
        ? saved[ownedKey].filter(id => typeof id === 'string' && Object.hasOwn(items, id))
        : [];
      state[ownedKey] = [...new Set(owned.length ? owned : [starter])];
      state[equippedKey] = state[ownedKey].includes(saved?.[equippedKey]) ? saved[equippedKey] : state[ownedKey][0];
    }
    for (const [kind, category] of Object.entries(gear)) {
      const ownedLevel = Math.max(...state[category.ownedKey].map(id => category.catalog[id].tier));
      const savedLevel = saved?.gearLevels?.[kind];
      state.gearLevels[kind] = Math.max(ownedLevel, Number.isInteger(savedLevel) && savedLevel >= 1 && savedLevel <= 5 ? savedLevel : 1);
    }
    return state;
  }

  function targetAt(lure, location) {
    const target = location.lureTargets?.[lure.id] ?? lure.target;
    return location.fishWeights[target] > 0 ? target : null;
  }

  function drawFish(rod, lure, location) {
    const eligible = fish.filter(species => location.fishWeights[species.id] > 0 && species.minRod <= rod.tier && species.minLure <= lure.tier);
    const weights = eligible.map(species => {
      const depth = Math.max(species.minRod, species.minLure);
      const rank = rarities[species.rarity].rank;
      const matchesRod = Math.max(1, 4 - (rod.tier - depth) * 2);
      return (8 - rank) * matchesRod * location.fishWeights[species.id];
    });
    let total = weights.reduce((sum, weight) => sum + weight, 0);
    const favorite = eligible.findIndex(species => species.id === targetAt(lure, location));
    if (favorite >= 0) {
      const bonus = Math.ceil(total * lure.attraction);
      total += bonus;
      weights[favorite] += bonus;
    }
    let roll = Math.random() * total;
    const selected = eligible.find((_, index) => {
      roll -= weights[index];
      return roll < 0;
    });
    const kg = selected.minKg + Math.random() ** 1.5 * (selected.maxKg - selected.minKg);
    const entry = { fishId: selected.id, weight: Math.round(kg * 10) / 10 };
    return { ...entry, value: saleValue(entry) };
  }

  function createGame() {
    let state = loadState();
    const listeners = new Set();
    let stageTimer;
    let fightTimer;
    let hooked;

    function transition(patch, event, persist = false) {
      state = { ...state, ...patch };
      if (persist) save(state);
      listeners.forEach(listener => listener(state, event));
    }

    function purchase(kind, id) {
      const category = Object.hasOwn(gear, kind) ? gear[kind] : null;
      const item = category && Object.hasOwn(category.catalog, id) ? category.catalog[id] : null;
      if (!item || state.phase !== 'ready' || !isGearRevealed(kind, id) || state[category.ownedKey].includes(id) || state.coins < item.price) return false;
      transition({
        coins: state.coins - item.price,
        [category.ownedKey]: [...state[category.ownedKey], id],
        gearLevels: { ...state.gearLevels, [kind]: Math.max(state.gearLevels[kind], item.tier) },
      }, 'purchase', true);
      return true;
    }

    function isGearRevealed(kind, id) {
      const category = Object.hasOwn(gear, kind) ? gear[kind] : null;
      const item = category && Object.hasOwn(category.catalog, id) ? category.catalog[id] : null;
      return Boolean(item && (state[category.ownedKey].includes(id) || item.tier <= state.gearLevels[kind] + 1));
    }

    function setLocation(id) {
      if (state.phase !== 'ready' || !Object.hasOwn(locationsById, id)) return false;
      if (state.locationId !== id) transition({ locationId: id, result: null }, 'location', true);
      return true;
    }

    function getLureTarget(id = state.lureId) {
      return Object.hasOwn(luresById, id) ? targetAt(luresById[id], locationsById[state.locationId]) : null;
    }

    function equip(kind, id) {
      const category = Object.hasOwn(gear, kind) ? gear[kind] : null;
      if (!category || state.phase !== 'ready' || !state[category.ownedKey].includes(id)) return false;
      if (state[category.equippedKey] !== id) {
        transition({ [category.equippedKey]: id }, kind === 'lure' ? 'lure' : 'rod', true);
      }
      return true;
    }

    function gearResaleValue(kind, id) {
      const category = Object.hasOwn(gear, kind) ? gear[kind] : null;
      const item = category && Object.hasOwn(category.catalog, id) ? category.catalog[id] : null;
      return item ? Math.floor(item.price / 2) : null;
    }

    function sellGear(kind, id) {
      const category = Object.hasOwn(gear, kind) ? gear[kind] : null;
      if (!category || state.phase !== 'ready') return null;
      const owned = state[category.ownedKey];
      if (!owned.includes(id) || owned.length <= 1) return null;
      const remaining = owned.filter(ownedId => ownedId !== id);
      const wasEquipped = state[category.equippedKey] === id;
      const replacementId = wasEquipped ? remaining.reduce((bestId, candidateId) => {
        const best = category.catalog[bestId], candidate = category.catalog[candidateId];
        return candidate.tier > best.tier || (candidate.tier === best.tier && candidate.price > best.price) ? candidateId : bestId;
      }) : state[category.equippedKey];
      const value = gearResaleValue(kind, id);
      transition({
        coins: state.coins + value,
        [category.ownedKey]: remaining,
        [category.equippedKey]: replacementId,
      }, 'gear-sale', true);
      return { kind, id, value, wasEquipped, replacementId };
    }

    function sell(fishId) {
      const retained = [];
      let count = 0;
      let value = 0;
      for (const entry of state.inventory) {
        if (fishId === undefined || entry.fishId === fishId) {
          count++;
          value += entry.value;
        } else {
          retained.push(entry);
        }
      }
      if (!count) return null;
      transition({ coins: state.coins + value, inventory: retained }, 'sell', true);
      return { count, value };
    }

    function clearTimers() {
      clearTimeout(stageTimer);
      clearInterval(fightTimer);
      hooked = null;
    }

    function finish(type, reason) {
      clearTimers();
      transition({
        phase: 'ready',
        fight: null,
        waitMs: 0,
        result: reason ? { type, reason } : { type },
      }, type);
    }

    function cast() {
      const location = locationsById[state.locationId];
      const waitMs = location.minWaitMs + Math.floor(Math.random() * (location.maxWaitMs - location.minWaitMs + 1));
      stageTimer = setTimeout(() => {
        stageTimer = setTimeout(() => {
          stageTimer = setTimeout(() => finish('miss', 'bite'), biteMs);
          transition({ phase: 'biting' }, 'bite');
        }, waitMs - castMs);
        transition({ phase: 'waiting' }, 'splash');
      }, castMs);
      transition({ phase: 'casting', result: null, waitMs }, 'cast');
    }

    function landCatch(entry) {
      clearTimers();
      const previous = state.stats.fish[entry.fishId];
      const stats = {
        total: state.stats.total + 1,
        fish: {
          ...state.stats.fish,
          [entry.fishId]: { count: previous.count + 1, best: Math.max(previous.best, entry.weight) },
        },
        recent: [entry, ...state.stats.recent].slice(0, logSize),
      };
      transition({
        phase: 'ready', result: { type: 'catch', ...entry }, stats,
        fight: null, waitMs: 0, inventory: [...state.inventory, entry],
      }, 'catch', true);
    }

    function fightTick() {
      const now = performance.now();
      const dt = Math.min(0.20, (now - hooked.lastTick) / 1000);
      hooked.lastTick = now;
      if (now >= hooked.nextSurge) {
        hooked.surgeEnds = now + 950 + Math.random() * 750;
        hooked.nextSurge = hooked.surgeEnds + 950 + Math.random() * 1500;
      }

      const { progress, tension, reeling } = state.fight;
      const surge = now < hooked.surgeEnds;
      const surgeSoon = !surge && hooked.nextSurge - now <= 500;
      const { rod, rank, size, mass } = hooked;
      // Longer battles reward deliberate bursts of reeling. Even the best rod
      // cannot safely hold through a whole fight with a legendary fish.
      const fatigue = 1 - Math.min(0.16, (now - hooked.started) / 250000);
      const pull = (0.30 + 0.035 * rank + 0.07 * size + (surge ? 0.34 + 0.025 * rank : 0)) * fatigue * (0.42 + 0.58 * mass) / rod.control;
      const nextTension = clamp(tension + dt * (reeling ? pull : -0.42));
      const recovery = (0.055 + 0.012 * rank) * (surge ? 1.6 : 1) * (!reeling && tension < 0.08 ? 1.35 : 1) * (0.5 + 0.5 * mass);
      const winding = 0.21 * rod.power / (1.10 + 0.13 * rank + 0.10 * size) * (surge ? 0.40 : 1) * (1.65 - 0.65 * mass);
      const nextProgress = clamp(progress + dt * (reeling ? winding : -recovery));
      if (nextTension >= 1) {
        finish('miss', 'snap');
        return;
      }
      if (nextProgress >= 1) {
        landCatch(hooked.entry);
        return;
      }
      if (now - hooked.lastReel > 6000 || now - hooked.started > 75000) {
        finish('miss', 'escape');
        return;
      }
      if (reeling) hooked.lastReel = now;
      transition({ fight: { ...state.fight, tension: nextTension, progress: nextProgress, surge, surgeSoon } }, 'fight');
    }

    function hookFish() {
      clearTimeout(stageTimer);
      const rod = rodsById[state.rodId];
      const entry = drawFish(rod, luresById[state.lureId], locationsById[state.locationId]);
      const species = fishById[entry.fishId];
      const started = performance.now();
      hooked = {
        entry, rod, started, lastReel: started, lastTick: started,
        size: weightFraction(species, entry.weight),
        mass: clamp(Math.log2(entry.weight + 1) / Math.log2(61)),
        rank: rarities[species.rarity].rank,
        surgeEnds: 0,
        nextSurge: started + 1600 + Math.random() * 1000,
      };
      fightTimer = setInterval(fightTick, fightTickMs);
      transition({
        phase: 'fighting',
        fight: { fishId: entry.fishId, tension: 0.19, progress: 0.04, surge: false, surgeSoon: false, reeling: false },
      }, 'hook');
    }

    function setReeling(reeling) {
      if (state.phase !== 'fighting') return false;
      if (Boolean(reeling) !== state.fight.reeling) {
        transition({ fight: { ...state.fight, reeling: Boolean(reeling) } }, 'reeling');
      }
      return true;
    }

    function action() {
      switch (state.phase) {
        case 'ready': cast(); return true;
        case 'waiting': finish('retrieve'); return true;
        case 'biting': hookFish(); return true;
        default: return false;
      }
    }

    return {
      action, purchase, equip, sell, sellGear, gearResaleValue, setReeling, isGearRevealed, setLocation, getLureTarget,
      getState: () => state,
      selectLure: id => equip('lure', id),
      subscribe(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
    };
  }

  window.PierFishing = { fish, lures, rods, rarities, locations, createGame };
})();
