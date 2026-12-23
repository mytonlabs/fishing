(() => {
  'use strict';

  const { fish, lures, rods, rarities, locations, createGame } = window.PierFishing;
  const audio = window.PierAudio;
  const game = createGame();
  const byId = id => document.getElementById(id);
  const scene = byId('scene');
  const action = byId('action');
  const biteCallout = byId('bite-callout');
  const catchCard = byId('catch-card');
  const music = byId('music');
  const battle = byId('battle');
  const fightPrompt = byId('battle-prompt');
  const progress = byId('battle-progress');
  const tension = byId('battle-tension');
  const rodLoadout = byId('rod-loadout');
  const lureLoadout = byId('lure-loadout');
  const visitMarket = byId('visit-market');
  const fishById = Object.fromEntries(fish.map(item => [item.id, item]));
  const art = /*__ART__*/ {};
  const angler = /*__ANGLER_ART__*/ {};
  const locationArt = /*__LOCATION_ART__*/ {};
  const locationSelect = byId('fishing-location');
  const locationsById = Object.fromEntries(locations.map(place => [place.id, place]));
  locationSelect.innerHTML = locations.map(place => `<option value="${place.id}">${place.name}</option>`).join('');
  locationSelect.addEventListener('change', () => {
    if (!game.setLocation(locationSelect.value)) locationSelect.value = game.getState().locationId;
  });
  const icons = {
    hook: ['M14 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0z M12 6v11a4.5 4.5 0 1 1-9 0v-3 M3 14l3 3 M16 12h5 M18.5 9.5v5', 25],
    pin: ['M19 10c0 5-7 10-7 10S5 15 5 10a7 7 0 0 1 14 0z M14.5 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z', 15],
    sun: ['M3 17h18 M7 14a5 5 0 0 1 10 0 M12 4v3 M4.5 7.5l2 2 M19.5 7.5l-2 2', 17],
    music: ['M9 17V5l12-2v12 M9 9l12-2 M9 17a3 2 0 1 1-6 0 3 2 0 0 1 6 0z M21 15a3 2 0 1 1-6 0 3 2 0 0 1 6 0z', 16],
    'music-off': ['M9 10V5l12-2v12 M9 9l12-2 M9 15v2a3 2 0 1 1-3-2 M21 15a3 2 0 1 1-6 0 3 2 0 0 1 6 0z M3 3l18 18', 16],
    waves: ['M3 8c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2c1.4 0 2.2.7 3 1.4 M3 13c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2c1.4 0 2.2.7 3 1.4 M3 18c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2c1.4 0 2.2.7 3 1.4', 19],
    cast: ['M3 21l5-6 M8 15c4.5-5.8 7.5-8.8 11-11 M19 4c2.4 3.2 2.3 7.1 1.5 10 M20.5 15v2.2a1.8 1.8 0 0 1-3.6 0v-.7 M9 15a2 2 0 1 1-4 0 2 2 0 0 1 4 0z', 19],
    tackle: ['M4 6h16a1 1 0 0 1 1 1v12H3V7a1 1 0 0 1 1-1z M8 6V3h8v3 M3 11h18 M10 10v4h4v-4', 17],
    info: ['M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z M12 11v5 M12 8h.02', 15],
    book: ['M12 6C8.5 3.5 5.2 4 3 4.8V19c3-1.1 5.7-.7 9 1.4 3.3-2.1 6-2.5 9-1.4V4.8c-2.2-.8-5.5-1.3-9 1.2z M12 6v14.4', 20],
    fish: ['M19 9l3-2v10l-3-2c-5.6 6.7-12.6 3.6-16-3 3.4-6.6 10.4-9.7 16-3z M8 12h.02', 21],
    bite: ['M12 3v11 M12 19h.02 M5 7l-2 4 M19 7l2 4', 21],
    basket: ['M3 10h18l-2 10H5L3 10z M7 10l3-6 M17 10l-3-6 M9 13l1 4 M15 13l-1 4', 17]
  };

  function drawIcon(element, name = element.dataset.icon) {
    const [path, size] = icons[name];
    const canvas = element.firstElementChild || element.appendChild(document.createElement('canvas'));
    const scale = Math.min(3, window.devicePixelRatio || 1);
    canvas.width = canvas.height = Math.ceil(size * scale);
    canvas.style.width = canvas.style.height = `${size}px`;
    const drawing = canvas.getContext('2d');
    drawing.scale(canvas.width / 24, canvas.height / 24);
    drawing.strokeStyle = getComputedStyle(element).color;
    drawing.lineWidth = name === 'hook' ? 1.4 : 1.65;
    drawing.lineCap = drawing.lineJoin = 'round';
    drawing.stroke(new Path2D(path));
  }

  const log = byId('species-list');
  const orderedFish = [...fish].sort((a, b) => rarities[a.rarity].rank - rarities[b.rarity].rank);
  for (const species of orderedFish) {
    const [src, wash] = art[species.id];
    log.insertAdjacentHTML('beforeend', `
      <article class="species" id="species-${species.id}" data-rarity="${species.rarity}" style="--wash:${wash}">
        <img src="${src}" alt=""><div><span class="rarity">${rarities[species.rarity].name}</span><h3>${species.name}</h3><p>Uncaught</p></div>
      </article>`);
  }
  document.querySelectorAll('[data-icon]').forEach(icon => drawIcon(icon));
  const statusIcon = document.querySelector('.status-icon');
  const castIcon = action.querySelector('[data-icon]');
  const weightText = value => `${value.toFixed(1)} kg`;
  const number = new Intl.NumberFormat();
  const market = window.PierMarket.create({ game, fish, rods, lures, rarities, art });
  const visual = window.PierScene.create({
    canvas: byId('water'), scene, image: scene.querySelector('img'), angler,
    fish: Object.fromEntries(fish.map(item => [item.id, art[item.id][0]])),
    rods, lures, art, locations,
    getState: game.getState,
  });
  let previousState;
  let previousPrompt = '';

  function updateLocation(state) {
    const place = locationsById[state.locationId];
    locationSelect.value = place.id;
    locationSelect.disabled = state.phase !== 'ready';
    if (!previousState || previousState.locationId !== place.id) {
      const background = scene.querySelector('img');
      background.src = locationArt[place.id];
      background.alt = place.sceneAlt;
      scene.dataset.location = place.id;
      byId('location-name').textContent = place.name;
      byId('location-time').textContent = place.timeLabel;
      byId('location-detail').textContent = `${place.waterType === 'freshwater' ? 'Freshwater' : 'Saltwater'} · ${place.description} ${Object.keys(place.fishWeights).length} species · ${place.abundance} · Bites in ${place.minWaitMs / 1000}–${place.maxWaitMs / 1000}s`;
    }
  }

  function updateLog(state) {
    let discovered = 0;
    const rod = rods.find(item => item.id === state.rodId);
    const lure = lures.find(item => item.id === state.lureId);
    for (const species of fish) {
      const card = byId(`species-${species.id}`);
      const { count, best } = state.stats.fish[species.id];
      card.classList.toggle('caught', count > 0);
      if (count) {
        discovered++;
        card.querySelector('p').textContent = `${count} caught · Best ${weightText(best)}`;
      } else {
        const present = locationsById[state.locationId].fishWeights[species.id] > 0;
        const needed = [
          rod.tier < species.minRod && `rod Lv. ${species.minRod}`,
          lure.tier < species.minLure && `lure Lv. ${species.minLure}`,
        ].filter(Boolean);
        card.querySelector('p').textContent = !present ? `Found at ${locations.find(place => place.fishWeights[species.id] > 0).name}` : needed.length ? `Needs ${needed.join(' + ')}` : 'Uncaught';
      }
    }
    byId('log-count').textContent = `${discovered} / ${fish.length} species caught`;
    byId('log-progress').max = fish.length;
    byId('log-progress').value = discovered;
  }

  function updateGear(state) {
    const rod = rods.find(item => item.id === state.rodId);
    const lure = lures.find(item => item.id === state.lureId);
    const put = (kind, item, extra) => {
      const image = byId(`${kind}-image`);
      const [src, wash] = art[item.id];
      image.src = src;
      image.parentElement.style.setProperty('--wash', wash);
      byId(`${kind}-name`).textContent = item.name;
      byId(`${kind}-info`).textContent = `Level ${item.tier} · ${extra}`;
    };
    put('rod', rod, rod.tier === 1 ? 'Starter rod' : `+${Math.round((rod.control - 1) * 100)}% control`);
    const target = game.getLureTarget(lure.id);
    put('lure', lure, target ? `Favors ${fishById[target].name.toLowerCase()}` : lure.tier === 1 ? 'Starter lure' : 'All-round lure here');
  }

  function updateCrate(inventory) {
    const count = inventory.length;
    const value = inventory.reduce((sum, item) => sum + item.value, 0);
    byId('crate-count').textContent = count ? `${count} fish · Worth ${number.format(value)} VicCoin` : 'No fish to sell yet.';
  }

  function updateFight(fight) {
    const danger = fight.tension >= 0.68;
    const adviseRelease = danger || (fight.surge && fight.tension >= 0.38);
    const prompt = adviseRelease ? 'Release to ease tension' : fight.surge ? 'Fish is surging!' : fight.surgeSoon ? 'Turning… get ready' : 'Reel in short bursts';
    progress.value = Math.round(fight.progress * 100);
    tension.value = Math.round(fight.tension * 100);
    battle.dataset.danger = String(adviseRelease);
    battle.dataset.turning = String(fight.surgeSoon);
    action.dataset.danger = String(adviseRelease);
    action.dataset.reeling = String(fight.reeling);
    if (prompt !== previousPrompt) {
      fightPrompt.textContent = prompt;
      previousPrompt = prompt;
    }
    const label = adviseRelease && fight.reeling ? 'Let go' : fight.reeling ? 'Reeling…' : 'Hold to reel';
    if (byId('action-label').textContent !== label) byId('action-label').textContent = label;
    byId('action-hint').textContent = adviseRelease ? 'Lift your finger to ease tension' : fight.reeling ? 'Release to ease tension' : 'Press and hold to reel';
  }

  function render(state, event) {
    const { phase, result, stats, biteMs, fight } = state;
    updateLocation(state);
    visual.onEvent(state, event);
    if (event === 'fight' || event === 'reeling') {
      updateFight(fight);
      return;
    }
    const ready = phase === 'ready';
    const gearChanged = !previousState || event === 'rod' || event === 'lure' || event === 'gear-sale' || event === 'location';
    if (gearChanged) updateGear(state);
    if (gearChanged || event === 'catch' || event === 'location') updateLog(state);
    if (!previousState || event === 'catch' || event === 'sell') updateCrate(state.inventory);
    if (event === 'purchase' || event === 'sell' || event === 'gear-sale') {
      previousState = state;
      return;
    }
    if (['cast', 'bite', 'catch', 'miss'].includes(event)) audio.cue(event);
    if (event === 'hook') audio.cue('bite');

    let title = 'Ready to fish';
    let detail = 'Cast your line and watch for a bite.';
    let label = 'Cast line';
    let icon = 'waves';
    if (phase === 'casting') {
      title = 'Casting…';
      detail = 'Your lure is on its way.';
      label = 'Casting…';
    } else if (phase === 'waiting') {
      title = 'Line in the water';
      detail = `A bite can take up to ${locationsById[state.locationId].maxWaitMs / 1000} seconds here.`;
      label = 'Retrieve line';
    } else if (phase === 'biting') {
      title = 'Fish on!';
      detail = 'Press Space or tap Hook fish.';
      label = 'Hook fish';
      icon = 'bite';
    } else if (phase === 'fighting') {
      const species = fishById[fight.fishId];
      title = `${species.name} on the line`;
      detail = 'Reel in short bursts. Ease off during surges.';
      label = 'Hold to reel';
      icon = 'fish';
      battle.dataset.rarity = species.rarity;
      byId('battle-rarity').textContent = rarities[species.rarity].name;
      byId('battle-fish').textContent = species.name;
      updateFight(fight);
    } else if (event === 'catch') {
      const species = fishById[result.fishId];
      const prior = previousState.stats.fish[species.id];
      const article = /^[aeiou]/i.test(species.name) && !/^european/i.test(species.name) ? 'an' : 'a';
      const newRecord = result.weight > prior.best;
      const recordMessage = newRecord ? `New record for ${article} ${species.name} — weight ${weightText(result.weight)}!` : '';
      title = `You caught ${article} ${species.name}`;
      detail = `that is ${weightText(result.weight)}. Well done! Worth ${number.format(result.value)} VicCoin.`;
      icon = 'fish';
      byId('catch-image').src = art[species.id][0];
      byId('catch-name').textContent = title;
      byId('catch-weight').textContent = detail;
      byId('catch-record').textContent = recordMessage;
      byId('catch-record').hidden = !newRecord;
      byId('catch-note').textContent = !prior.count ? 'New species' : newRecord ? 'New record!' : rarities[species.rarity].name;
      if (recordMessage) detail += ` ${recordMessage}`;
    } else if (event === 'miss') {
      title = result.reason === 'snap' ? 'The line snapped' : 'The fish got away';
      detail = result.reason === 'snap' ? 'Let go when tension builds on your next fight.' : 'Cast again when you’re ready.';
    } else if (event === 'retrieve') {
      title = 'Line reeled in';
      detail = 'Change gear or cast again.';
    }
    byId('status-title').textContent = title;
    byId('status-detail').textContent = detail;
    byId('action-label').textContent = label;
    if (phase !== 'fighting') byId('action-hint').textContent = {
      ready: 'Tap to cast', casting: 'Your lure is on its way',
      waiting: 'Tap to retrieve', biting: 'Press and hold to hook and reel',
    }[phase];
    action.dataset.phase = phase;
    if (phase !== 'fighting') {
      action.dataset.danger = 'false';
      action.dataset.reeling = 'false';
      previousPrompt = '';
    }
    action.setAttribute('aria-disabled', String(phase === 'casting'));
    drawIcon(castIcon, phase === 'biting' || phase === 'fighting' ? 'hook' : 'cast');
    drawIcon(statusIcon, icon);
    catchCard.hidden = event !== 'catch';
    biteCallout.hidden = phase !== 'biting';
    biteCallout.style.setProperty('--bite-ms', `${biteMs}ms`);
    battle.hidden = phase !== 'fighting';
    for (const button of [rodLoadout, lureLoadout, visitMarket]) button.setAttribute('aria-disabled', String(!ready));
    previousState = state;
  }

  let reelKey;
  let reelPointer;
  action.addEventListener('click', event => {
    // Physical presses are handled immediately on pointerdown. Keep zero-detail
    // clicks for assistive technology without triggering the action twice.
    if (event.detail > 0 || event.pointerType) return;
    const state = game.getState();
    if (state.phase !== 'fighting') game.action();
    else game.setReeling(!state.fight.reeling);
  });
  action.addEventListener('pointerdown', event => {
    if (event.button !== 0 || !event.isPrimary || reelPointer !== undefined || game.getState().phase === 'casting') return;
    event.preventDefault();
    action.focus({ preventScroll: true });
    reelPointer = event.pointerId;
    action.setPointerCapture(reelPointer);
    if (game.getState().phase !== 'fighting') game.action();
    if (game.getState().phase === 'fighting') game.setReeling(true);
  });
  for (const type of ['contextmenu', 'selectstart', 'dragstart']) {
    action.addEventListener(type, event => event.preventDefault());
  }
  function releasePointer(event) {
    if (event.pointerId !== reelPointer) return;
    reelPointer = undefined;
    if (!reelKey) game.setReeling(false);
  }
  action.addEventListener('pointerup', releasePointer);
  action.addEventListener('pointercancel', releasePointer);
  action.addEventListener('lostpointercapture', releasePointer);
  document.addEventListener('keydown', event => {
    const space = event.code === 'Space';
    const onAction = event.target === action;
    if ((!space && !(onAction && event.key === 'Enter')) || event.metaKey || event.ctrlKey || event.altKey || document.querySelector('dialog[open]')) return;
    if (!onAction && event.target instanceof Element && event.target.closest('button, input, select, textarea, a, [contenteditable="true"]')) return;
    const { phase } = game.getState();
    event.preventDefault();
    if (event.repeat) return;
    if (phase === 'ready' || phase === 'biting' || (phase === 'waiting' && !space)) game.action();
    if (game.getState().phase === 'fighting') {
      reelKey = event.code;
      game.setReeling(true);
    }
  });
  document.addEventListener('keyup', event => {
    if (event.code !== reelKey) return;
    reelKey = undefined;
    if (reelPointer === undefined) game.setReeling(false);
  });
  function releaseInputs() {
    reelKey = reelPointer = undefined;
    game.setReeling(false);
  }
  window.addEventListener('blur', releaseInputs);
  document.addEventListener('visibilitychange', () => { if (document.hidden) releaseInputs(); });
  rodLoadout.addEventListener('click', () => market.openGear('rod'));
  lureLoadout.addEventListener('click', () => market.openGear('lure'));
  visitMarket.addEventListener('click', () => market.openSell());

  let togglingSound = false;
  music.addEventListener('click', async () => {
    if (togglingSound) return;
    togglingSound = true;
    try {
      const enabled = await audio.toggle();
      music.setAttribute('aria-pressed', String(enabled));
      byId('music-label').textContent = enabled ? 'Sound on' : 'Sound off';
      drawIcon(music.querySelector('[data-icon]'), enabled ? 'music' : 'music-off');
    } finally {
      togglingSound = false;
    }
  });

  game.subscribe(render);
  render(game.getState());
})();
