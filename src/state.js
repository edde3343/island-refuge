// Игровое состояние, сохранения, двойной лимит рюкзака, FIFO-очередь крафта и офлайн-прогресс
import { ITEMS, HOUSE_LEVELS, OUTPOSTS, ORDER_TEMPLATES } from './data.js';

export const SAVE_KEY = 'island_refuge_25d_v1';

export function createInitialState() {
  return {
    version: 1,
    started: false,
    won: false,
    lastSavedAt: Date.now(),
    day: 1,
    timeOfDay: 0.28, // 0..1 (0.25 рассвет, 0.5 день, 0.78 закат, 0.9+ ночь)
    coins: 10,
    player: {
      x: 92,
      y: 108,
      facing: 1,
      hp: 100,
      maxHp: 100,
      energy: 100,
      maxEnergy: 100,
      lanternOn: false,
      lanternFuel: 100,
      hasArmor: false,
      armorEquipped: false,
      mineAnim: 0,
      teleportCooldown: 0,
      walkPhase: 0,
      invuln: 0,
    },
    houseLevel: 1,
    inventory: [
      { id: 'wood_pickaxe', qty: 1 },
      { id: 'berries', qty: 2 },
      { id: 'wood', qty: 2 },
    ],
    storage: {
      wood: 3,
      stone: 2,
      fiber: 2,
    },
    hotbar: ['wood_pickaxe', 'berries', 'fish', 'tea', 'fried_fish', 'lantern'],
    selectedHotbar: 0,
    craftQueue: [], // [{ recipeId, remaining, total, station, out, qty }]
    outposts: OUTPOSTS.reduce((acc, o) => {
      acc[o.id] = {
        guardiansLeft: o.guardianCount,
        level: 0, // 0 = не построен, 1..3 = автосборочный
        buffer: 0,
        timer: 60,
      };
      return acc;
    }, {}),
    droppedCrates: [], // [{ id, x, y, items: { [itemId]: qty } }]
    lostBag: null, // { x, y, items: { [itemId]: qty } }
    shopSlots: [null, null, null, null], // [{ itemId, qty, price, timer }]
    orders: pickDailyOrders(1),
    furniture: [
      { id: 'bed', x: 1, y: 1 },
      { id: 'rug', x: 4, y: 2 },
    ],
    cat: { x: 4.5, y: 2.8, targetX: 4.5, targetY: 2.8, wait: 1.5 },
    garden: { stage: 2, timer: 0 }, // 0 пусто, 1 растёт, 2 готово
    stats: { mined: 0, crafted: 0, enemiesDefeated: 0, daysSurvived: 1 },
    questStep: 0,
    campfireUsed: false,
    craftStarted: false,
    fishCaught: 0,
    storageOpened: false,
    unlockedTech: [],
    trackedGoal: null,
  };
}

export function pickDailyOrders(daySeed, houseLevel = 1) {
  // Награда за заказы снижена в ~2.7 раза (0.6× базовой ценности)
  const tiers = ['Простой', 'Средний', 'Сложный'].slice(0, houseLevel);
  const pool = ORDER_TEMPLATES.filter(t => tiers.includes(t.tier));
  const out = [];
  for (let i = 0; i < 3; i++) {
    const t = pool[(daySeed * 3 + i) % pool.length];
    const worth = Object.entries(t.need).reduce((sum, [id, q]) => sum + ITEMS[id].value * q, 0);
    out.push({ ...t, rewardCoins: Math.max(4, Math.ceil(worth * 0.6)), uid: `${t.id}_d${daySeed}_${i}`, done: false });
  }
  return out;
}

export function getHouseInfo(state) {
  return HOUSE_LEVELS[Math.max(0, Math.min(HOUSE_LEVELS.length - 1, state.houseLevel - 1))];
}

export function getBackpackLimits(state) {
  const h = getHouseInfo(state);
  const armorBonus = state.player.armorEquipped ? 6000 : 0;
  const up = Array.isArray(state.shopUpgrades) ? state.shopUpgrades : [];
  const slotBonus = up.includes('bag_slots') ? 2 : 0;
  const weightBonus = up.includes('bag_weight') ? 6000 : 0;
  return {
    maxSlots: h.slots + slotBonus,
    maxWeight: h.maxWeight + armorBonus + weightBonus,
  };
}

export function getInventoryWeight(state) {
  let total = 0;
  for (const s of state.inventory) {
    const item = ITEMS[s.id];
    if (item) total += item.weight * s.qty;
  }
  return total;
}

export function isOnBelt(state, itemId) {
  return Array.isArray(state.hotbar) && state.hotbar.includes(itemId);
}

export function getInventorySlotsUsed(state) {
  let used = 0;
  for (const s of state.inventory) {
    if (!isOnBelt(state, s.id)) used++;
  }
  return used;
}

export function getBestToolTier(state) {
  let best = 0;
  for (const s of state.inventory) {
    const t = ITEMS[s.id]?.toolTier || 0;
    if (t > best) best = t;
  }
  return best;
}

export function countInInventory(state, itemId) {
  let sum = 0;
  for (const s of state.inventory) if (s.id === itemId) sum += s.qty;
  return sum;
}

export function countTotal(state, itemId) {
  return countInInventory(state, itemId) + (state.storage[itemId] || 0);
}

export function canAddToInventory(state, itemId, qty = 1, allowOverload = false) {
  const item = ITEMS[itemId];
  if (!item) return false;
  const limits = getBackpackLimits(state);
  const curWeight = getInventoryWeight(state);
  if (!allowOverload && curWeight + item.weight * qty > limits.maxWeight) return false;

  // Предметы с пояса не занимают слоты рюкзака
  if (isOnBelt(state, itemId)) return true;

  // Сколько слотов потребуется
  let remaining = qty;
  for (const s of state.inventory) {
    if (s.id === itemId && s.qty < item.maxStack) {
      remaining -= Math.min(remaining, item.maxStack - s.qty);
    }
  }
  if (remaining <= 0) return true;
  const newSlotsNeeded = Math.ceil(remaining / item.maxStack);
  return getInventorySlotsUsed(state) + newSlotsNeeded <= limits.maxSlots;
}

export function addToInventory(state, itemId, qty = 1) {
  const item = ITEMS[itemId];
  if (!item || qty <= 0) return 0;
  const limits = getBackpackLimits(state);
  let remaining = qty;

  // Сначала в существующие стаки
  for (const s of state.inventory) {
    if (s.id === itemId && s.qty < item.maxStack && remaining > 0) {
      const add = Math.min(remaining, item.maxStack - s.qty);
      s.qty += add;
      remaining -= add;
    }
  }
  // Затем в новые слоты (предметы с пояса не занимают слоты рюкзака)
  const onBelt = isOnBelt(state, itemId);
  while (remaining > 0 && (onBelt || getInventorySlotsUsed(state) < limits.maxSlots)) {
    const add = Math.min(remaining, item.maxStack);
    state.inventory.push({ id: itemId, qty: add });
    remaining -= add;
  }
  return qty - remaining;
}

export function removeFromInventory(state, itemId, qty = 1) {
  let rem = qty;
  for (let i = state.inventory.length - 1; i >= 0 && rem > 0; i--) {
    const s = state.inventory[i];
    if (s.id === itemId) {
      const take = Math.min(rem, s.qty);
      s.qty -= take;
      rem -= take;
      if (s.qty <= 0) state.inventory.splice(i, 1);
    }
  }
  return qty - rem;
}

export function consumeFromTotal(state, costObj) {
  // Проверяем наличие
  for (const [id, need] of Object.entries(costObj || {})) {
    if (countTotal(state, id) < need) return false;
  }
  // Сначала забираем из рюкзака, затем со склада
  for (const [id, need] of Object.entries(costObj || {})) {
    const takenInv = removeFromInventory(state, id, need);
    const left = need - takenInv;
    if (left > 0) {
      state.storage[id] = Math.max(0, (state.storage[id] || 0) - left);
      if (state.storage[id] === 0) delete state.storage[id];
    }
  }
  return true;
}

export function addToStorage(state, itemId, qty = 1) {
  state.storage[itemId] = (state.storage[itemId] || 0) + qty;
}

export function dropHeaviestStack(state) {
  if (state.inventory.length === 0) return null;
  let bestIdx = -1;
  let bestWeight = -1;
  for (let i = 0; i < state.inventory.length; i++) {
    const s = state.inventory[i];
    const item = ITEMS[s.id];
    if (!item || item.cat === 'tool' || item.cat === 'armor') continue;
    const w = item.weight * s.qty;
    if (w > bestWeight) {
      bestWeight = w;
      bestIdx = i;
    }
  }
  if (bestIdx === -1) return null;
  const dropped = state.inventory.splice(bestIdx, 1)[0];
  state.droppedCrates.push({
    id: `crate_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    x: state.player.x + state.player.facing * 0.9,
    y: state.player.y + 0.3,
    items: { [dropped.id]: dropped.qty },
  });
  return dropped;
}

export function saveState(state) {
  try {
    state.lastSavedAt = Date.now();
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (e) {
    // ignore quota errors
  }
}

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return createInitialState();
    const base = createInitialState();
    const num = (v, fallback, min = -Infinity, max = Infinity) =>
      Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback;
    const mergedOutposts = { ...base.outposts };
    if (parsed.outposts && typeof parsed.outposts === 'object') {
      for (const o of OUTPOSTS) {
        if (parsed.outposts[o.id]) {
          const op = parsed.outposts[o.id];
          mergedOutposts[o.id] = {
            ...base.outposts[o.id],
            ...op,
            level: num(op.level, 0, 0, 3),
            buffer: num(op.buffer, 0, 0, 90),
            timer: num(op.timer, 60, 0, 120),
          };
        }
      }
    }
    const cleanQueue = Array.isArray(parsed.craftQueue)
      ? parsed.craftQueue.filter(j => j && ITEMS[j.out] && Number.isFinite(j.qty) && j.qty > 0 && Number.isFinite(j.remaining) && j.remaining >= 0)
      : [];
    const pIn = parsed.player || {};
    const mergedPlayer = {
      ...base.player,
      ...pIn,
      x: num(pIn.x, base.player.x, 1, 167),
      y: num(pIn.y, base.player.y, 1, 167),
      hp: num(pIn.hp, base.player.hp, 0, 999),
      maxHp: num(pIn.maxHp, base.player.maxHp, 1, 999),
      energy: num(pIn.energy, base.player.energy, 0, 999),
      maxEnergy: num(pIn.maxEnergy, base.player.maxEnergy, 1, 999),
      lanternFuel: num(pIn.lanternFuel, 100, 0, 100),
    };
    const cleanInventory = Array.isArray(parsed.inventory)
      ? parsed.inventory.filter(s => s && typeof s.id === 'string' && ITEMS[s.id] && Number.isFinite(s.qty) && s.qty > 0).map(s => ({ id: s.id, qty: Math.floor(s.qty) })).filter(s => s.qty > 0)
      : base.inventory;
    const cleanStorage = (parsed.storage && typeof parsed.storage === 'object' && !Array.isArray(parsed.storage))
      ? Object.fromEntries(Object.entries(parsed.storage).filter(([k, v]) => ITEMS[k] && Number.isFinite(v) && v > 0).map(([k, v]) => [k, Math.floor(v)]).filter(([, v]) => v > 0))
      : base.storage;
    const merged = {
      ...base,
      ...parsed,
      inventory: cleanInventory,
      storage: cleanStorage,
      coins: Math.max(0, Number.isFinite(parsed.coins) ? Math.floor(parsed.coins) : base.coins),
      day: Math.floor(num(parsed.day, base.day, 1, 99999)),
      timeOfDay: num(parsed.timeOfDay, base.timeOfDay, 0, 1),
      houseLevel: Math.floor(num(parsed.houseLevel, base.houseLevel, 1, HOUSE_LEVELS.length)),
      player: mergedPlayer,
      outposts: mergedOutposts,
      stats: { ...base.stats, ...(parsed.stats || {}) },
      garden: {
        ...base.garden,
        ...(parsed.garden || {}),
        timer: num(parsed.garden?.timer, 0, 0, 600),
      },
      cat: { ...base.cat, ...(parsed.cat || {}) },
      craftQueue: cleanQueue,
      shopSlots: Array.isArray(parsed.shopSlots) && parsed.shopSlots.length === 4 ? parsed.shopSlots : base.shopSlots,
      orders: Array.isArray(parsed.orders) && parsed.orders.length > 0 ? parsed.orders : pickDailyOrders(parsed.day || 1, parsed.houseLevel || 1),
      unlockedTech: Array.isArray(parsed.unlockedTech) ? parsed.unlockedTech : [],
      hotbar: Array.isArray(parsed.hotbar) && parsed.hotbar.length === 6 ? parsed.hotbar : base.hotbar,
      shopUpgrades: Array.isArray(parsed.shopUpgrades) ? parsed.shopUpgrades : [],
      questIronMigrated: true,
      map168Migrated: true,
    };
    if (!parsed.map168Migrated) {
      merged.player.x = num(merged.player.x * 1.75, base.player.x, 1, 167);
      merged.player.y = num(merged.player.y * 1.75, base.player.y, 1, 167);
      if (merged.lostBag && Number.isFinite(merged.lostBag.x) && Number.isFinite(merged.lostBag.y)) {
        merged.lostBag.x = num(merged.lostBag.x * 1.75, base.player.x, 1, 167);
        merged.lostBag.y = num(merged.lostBag.y * 1.75, base.player.y, 1, 167);
      }
    }
    if (!parsed.questIronMigrated && Number.isFinite(merged.questStep) && merged.questStep >= 11) {
      merged.questStep += 1;
    }
    applyOfflineProgress(merged);
    return merged;
  } catch (e) {
    return createInitialState();
  }
}

export function applyOfflineProgress(state) {
  const now = Date.now();
  const last = Number.isFinite(state.lastSavedAt) ? state.lastSavedAt : now;
  const elapsedSec = Math.min(3600 * 6, Math.max(0, (now - last) / 1000));
  if (!Number.isFinite(elapsedSec) || elapsedSec < 2) {
    state.lastSavedAt = now;
    return;
  }

  // Прогресс очереди крафта (FIFO)
  let rem = elapsedSec;
  while (rem > 0 && state.craftQueue.length > 0) {
    const job = state.craftQueue[0];
    if (!job || !ITEMS[job.out] || !Number.isFinite(job.remaining) || !Number.isFinite(job.qty)) {
      state.craftQueue.shift();
      continue;
    }
    if (rem >= job.remaining) {
      rem -= job.remaining;
      if (ITEMS[job.out]?.cat !== 'tool' || !addToInventory(state, job.out, job.qty)) addToStorage(state, job.out, job.qty);
      state.stats.crafted += job.qty;
      state.craftQueue.shift();
    } else {
      job.remaining -= rem;
      rem = 0;
    }
  }

  // Прогресс автосборочных аванпостов
  for (const o of OUTPOSTS) {
    const op = state.outposts[o.id];
    if (!op || op.level <= 0) continue;
    const interval = op.level === 3 ? 30 : op.level === 2 ? 45 : 60;
    const prevTimer = Number.isFinite(op.timer) ? Math.max(0, op.timer) : 0;
    const total = prevTimer + elapsedSec;
    const gained = Math.floor(total / interval);
    op.timer = total % interval;
    if (gained > 0) {
      op.buffer = Math.min(30 * op.level, op.buffer + gained);
    }
  }

  // Грядка
  if (state.garden.stage === 1) {
    state.garden.timer -= elapsedSec;
    if (state.garden.timer <= 0) {
      state.garden.stage = 2;
      state.garden.timer = 0;
    }
  }
  state.lastSavedAt = now;
}
