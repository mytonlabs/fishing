(() => {
  'use strict';

  const formatCoins = new Intl.NumberFormat().format;

  function create({ game, fish, rods, lures, rarities, art }) {
    const byId = id => document.getElementById(id);
    const dialog = byId('pier-market');
    const openMarket = byId('open-market');
    const openGear = byId('open-gear');
    const headerBalance = byId('vic-balance');
    const saleView = byId('pier-sell-view');
    const shopView = byId('pier-shop-view');
    const fishList = byId('pier-market-fish');
    const gearList = byId('pier-market-gear');
    const sellAll = byId('pier-sell-all');
    const switchView = byId('pier-market-switch');
    const feedback = byId('pier-market-feedback');
    const shopTabs = [...dialog.querySelectorAll('[role="tab"]')];
    const fishById = Object.fromEntries(fish.map(species => [species.id, species]));
    const items = { rod: rods, lure: lures };
    let mode = 'sell';
    let category = 'rod';

    function coins(value) {
      return `${formatCoins(value)} VicCoin`;
    }

    function rarityLabel(id, prefix = '') {
      return `<span class="pier-market-rank ${id}">${prefix}${rarities[id].name}</span>`;
    }

    function artwork(id, kind) {
      const image = art?.[id];
      const [source, wash = '#53695d'] = Array.isArray(image) ? image : [image];
      if (!source) return `<span class="pier-market-art ${kind}" aria-hidden="true"></span>`;
      return `<span class="pier-market-art" style="--market-wash:${wash}"><img src="${source}" alt=""></span>`;
    }

    function renderSales(inventory) {
      const groups = new Map();
      let total = 0;
      for (const { fishId, value, weight } of inventory) {
        const group = groups.get(fishId) ?? { count: 0, value: 0, weight: 0 };
        group.count += 1;
        group.value += value;
        group.weight += weight;
        total += value;
        groups.set(fishId, group);
      }
      const priorFocus = document.activeElement?.dataset.sell;
      fishList.innerHTML = fish.filter(species => groups.has(species.id)).map(species => {
        const { count, value, weight } = groups.get(species.id);
        return `
          <article class="pier-market-row">
            ${artwork(species.id, 'fish')}
            <div>
              <div class="pier-market-name"><strong>${species.name}</strong>${rarityLabel(species.rarity)}</div>
              <p class="pier-market-meta">${count} fish · ${weight.toFixed(1)} kg</p>
            </div>
            <button type="button" class="pier-market-button" data-sell="${species.id}" aria-label="Sell ${species.name} for ${coins(value)}">Sell · ${coins(value)}</button>
          </article>`;
      }).join('');
      byId('pier-market-total').textContent = coins(total);
      byId('pier-market-empty').hidden = inventory.length > 0;
      sellAll.disabled = !inventory.length;
      if (priorFocus) (fishList.querySelector('[data-sell]') ?? (sellAll.disabled ? switchView : sellAll)).focus();
    }

    function gearRarity(item) {
      const minimum = category === 'rod' ? 'minRod' : 'minLure';
      return fish.reduce((best, candidate) => (
        candidate[minimum] <= item.tier && rarities[candidate.rarity].rank > rarities[best].rank
          ? candidate.rarity : best
      ), 'common');
    }

    function renderGear(state) {
      const owned = category === 'rod' ? state.ownedRods : state.ownedLures;
      const equipped = category === 'rod' ? state.rodId : state.lureId;
      const activeId = document.activeElement?.dataset.item;
      const activeAction = document.activeElement?.dataset.gearAction;
      gearList.innerHTML = items[category].map(item => {
        if (!game.isGearRevealed(category, item.id)) return `
          <article class="pier-market-row mystery-gear" aria-label="Unrevealed level ${item.tier} ${category}">
            <span class="mystery-art" aria-hidden="true">?</span>
            <div><strong>???</strong><p class="pier-market-meta">Level ${item.tier} ${category} · Get a level ${item.tier - 1} ${category} to reveal.</p></div>
            <span class="mystery-lock">Undiscovered</span>
          </article>`;
        const isEquipped = item.id === equipped;
        const isOwned = owned.includes(item.id);
        const cost = coins(item.price);
        const afford = state.coins >= item.price;
        const label = isEquipped ? 'Equipped' : isOwned ? 'Equip' : afford ? `Buy · ${cost}` : cost;
        const extra = !isOwned && !afford ? ` · ${coins(item.price - state.coins)} short` : '';
        const favorite = category === 'lure' && fishById[game.getLureTarget(item.id)];
        const context = favorite ? ` · Favors ${favorite.name.toLowerCase()}` : '';
        const rodStats = category === 'rod'
          ? `<p class="pier-market-stats">Power ×${item.power.toFixed(2)} · Control ×${item.control.toFixed(2)}</p>` : '';
        const canSell = owned.length > 1;
        const resale = coins(game.gearResaleValue(category, item.id));
        const sellLabel = canSell ? `Sell · ${resale}` : `Keep last ${category}`;
        return `
          <article class="pier-market-row ${isEquipped ? 'active is-equipped' : ''}">
            ${artwork(item.id, category)}
            <div>
              <div class="pier-market-name"><strong>${item.name}</strong>${rarityLabel(gearRarity(item), 'Up to ')}</div>
              <p class="pier-market-meta">Level ${item.tier} · ${item.detail}${context}${extra}</p>
              ${rodStats}
            </div>
            <div class="pier-gear-actions">
              <button type="button" class="pier-market-button ${isOwned ? 'secondary' : ''}" data-item="${item.id}" data-gear-action="equip"
                ${isEquipped ? 'aria-disabled="true"' : !isOwned && !afford ? 'disabled' : ''}
                aria-label="${label} ${item.name}">${label}</button>
              ${isOwned ? `<button type="button" class="pier-market-button sell-gear" data-item="${item.id}" data-gear-action="sell"
                ${canSell ? '' : 'disabled'} aria-label="${canSell ? `Sell ${item.name} for ${resale}` : `Keep at least one ${category}`}">${sellLabel}</button>` : ''}
            </div>
          </article>`;
      }).join('');
      byId('pier-gear-progress').textContent = `Your ${category} collection: level ${state.gearLevels[category]} · Buying higher-level gear reveals the next level.`;
      if (activeId) {
        const priorButton = gearList.querySelector(`[data-item="${activeId}"][data-gear-action="${activeAction}"]`);
        const nextButton = priorButton && !priorButton.disabled ? priorButton : gearList.querySelector('button[data-item]:not(:disabled):not([aria-disabled="true"])');
        nextButton?.focus();
      }
    }

    function render(state) {
      const available = state.phase === 'ready';
      openMarket.setAttribute('aria-disabled', String(!available));
      openGear.setAttribute('aria-disabled', String(!available));
      headerBalance.textContent = formatCoins(state.coins);
      byId('pier-market-coins').textContent = formatCoins(state.coins);
      if (dialog.open) {
        if (mode === 'sell') renderSales(state.inventory);
        else renderGear(state);
      }
    }

    function selectCategory(next) {
      category = next;
      for (const tab of shopTabs) {
        const selected = tab.dataset.kind === category;
        tab.setAttribute('aria-selected', String(selected));
        tab.tabIndex = selected ? 0 : -1;
        if (selected) gearList.setAttribute('aria-labelledby', tab.id);
      }
      feedback.textContent = '';
      renderGear(game.getState());
    }

    function open(next, kind = category) {
      const state = game.getState();
      if (state.phase !== 'ready') return;
      mode = next;
      const selling = mode === 'sell';
      if (!dialog.open) dialog.showModal();
      byId('pier-market-title').textContent = selling ? 'Fishmonger' : 'Tackle shop';
      byId('pier-market-subtitle').textContent = selling ? 'Sell your catch for VicCoin.' : 'Pair stronger rods and lures to reach rarer fish.';
      byId('pier-market-summary').hidden = !selling;
      sellAll.hidden = !selling;
      saleView.hidden = !selling;
      shopView.hidden = selling;
      switchView.textContent = selling ? 'Browse tackle' : 'Visit fishmonger';
      feedback.textContent = '';
      if (selling) renderSales(state.inventory);
      else selectCategory(kind);
    }

    function sell(id) {
      const sale = game.sell(id);
      if (!sale) return;
      const description = id ? fishById[id].name.toLowerCase() : 'fish';
      feedback.textContent = `Sold ${sale.count} ${description} for ${coins(sale.value)}.`;
      if (sellAll.disabled && document.activeElement === document.body) switchView.focus();
    }

    openMarket.addEventListener('click', () => open('sell'));
    for (const tab of shopTabs) tab.textContent = `${tab.dataset.kind === 'rod' ? 'Rods' : 'Lures'} (${items[tab.dataset.kind].length})`;
    openGear.addEventListener('click', () => open('gear', 'rod'));
    switchView.addEventListener('click', () => open(mode === 'sell' ? 'gear' : 'sell'));
    sellAll.addEventListener('click', () => sell());
    fishList.addEventListener('click', event => {
      const id = event.target.closest('[data-sell]')?.dataset.sell;
      if (id) sell(id);
    });
    gearList.addEventListener('click', event => {
      const button = event.target.closest('button[data-item]');
      if (!button || button.disabled || button.getAttribute('aria-disabled') === 'true') return;
      const item = items[category].find(candidate => candidate.id === button.dataset.item);
      if (!item) return;
      if (button.dataset.gearAction === 'sell') {
        const sale = game.sellGear(category, item.id);
        if (sale) {
          const replacement = items[category].find(candidate => candidate.id === sale.replacementId);
          feedback.textContent = `Sold ${item.name} for ${coins(sale.value)}.${sale.wasEquipped ? ` ${replacement.name} equipped.` : ''}`;
        }
        return;
      }
      const state = game.getState();
      const owned = category === 'rod' ? state.ownedRods : state.ownedLures;
      if (owned.includes(item.id)) {
        if (game.equip(category, item.id)) feedback.textContent = `${item.name} equipped.`;
      } else if (game.purchase(category, item.id)) {
        feedback.textContent = `Bought ${item.name} for ${coins(item.price)}.`;
      }
    });
    for (const tab of shopTabs) {
      tab.addEventListener('click', () => selectCategory(tab.dataset.kind));
      tab.addEventListener('keydown', event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
        event.preventDefault();
        const next = event.key === 'Home' ? shopTabs[0] : event.key === 'End' ? shopTabs[1]
          : shopTabs.find(other => other !== tab);
        selectCategory(next.dataset.kind);
        next.focus();
      });
    }
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });
    game.subscribe((state, event) => {
      if (event !== 'fight' && event !== 'reeling') render(state);
    });
    render(game.getState());
    return {
      openSell: () => open('sell'),
      openGear: (kind = 'rod') => open('gear', kind),
    };
  }

  window.PierMarket = { create };
})();
