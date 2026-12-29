import {
  MAP_SIZE, TILE_SIZE, BIOMES, ITEMS, STATIONS, RECIPES, HOUSE_LEVELS,
  OUTPOSTS, BARTER_OFFERS, FURNITURE_ITEMS, FINAL_REQUIREMENT, TECH_TREE,
} from './data.js?v=83';
import { generateWorld, isInsideSafeZone } from './world.js?v=83';
import {
  SAVE_KEY, loadState, saveState, getHouseInfo, getBackpackLimits, getInventoryWeight,
  getInventorySlotsUsed, getBestToolTier, countInInventory, countTotal,
  canAddToInventory, addToInventory, removeFromInventory, consumeFromTotal,
  addToStorage, dropHeaviestStack, pickDailyOrders, isOnBelt,
} from './state.js?v=83';
import { Renderer } from './renderer.js?v=126';
import { sfx } from './audio.js';
import { createGuide } from './guide.js?v=83';
import {
  isYandexAvailable, isPlayerAuthorized, initYandexSDK,
  signalGameReady, gameplayStart, gameplayStop,
  requestAuth, loadCloudSave, saveCloudSaveNow, scheduleCloudSave,
  showInterstitial, showRewarded,
} from './yandex-sdk.js';

const CONTROLS_KEY = 'island_refuge_controls_v1';
const DEFAULT_CONTROLS = {
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'],
  mine: ['Space', null],
  interact: ['KeyE', null],
  lantern: ['KeyF', null],
  backpack: ['KeyI', 'KeyB'],
  slot1: ['Digit1', null],
  slot2: ['Digit2', null],
  slot3: ['Digit3', null],
  slot4: ['Digit4', null],
  slot5: ['Digit5', null],
  slot6: ['Digit6', null],
};
const ACTION_LABELS = {
  up: 'Вверх', down: 'Вниз', left: 'Влево', right: 'Вправо',
  run: 'Бег', mine: 'Удар / Сбор', interact: 'Взаимодействие',
  lantern: 'Фонарь', backpack: 'Рюкзак',
  slot1: 'Слот 1', slot2: 'Слот 2', slot3: 'Слот 3', slot4: 'Слот 4',
  slot5: 'Слот 5', slot6: 'Слот 6',
};

function loadControls() {
  try {
    const raw = localStorage.getItem(CONTROLS_KEY);
    if (!raw) return structuredClone(DEFAULT_CONTROLS);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return structuredClone(DEFAULT_CONTROLS);
    const out = {};
    for (const k of Object.keys(DEFAULT_CONTROLS)) {
      const v = parsed[k];
      if (Array.isArray(v) && v.length === 2) {
        out[k] = [typeof v[0] === 'string' ? v[0] : null, typeof v[1] === 'string' ? v[1] : null];
      } else {
        out[k] = [...DEFAULT_CONTROLS[k]];
      }
    }
    return out;
  } catch {
    return structuredClone(DEFAULT_CONTROLS);
  }
}

let controls = loadControls();
function saveControls() {
  try { localStorage.setItem(CONTROLS_KEY, JSON.stringify(controls)); } catch {}
}
function isCodeBound(action, code) {
  const pair = controls[action];
  return !!pair && (pair[0] === code || pair[1] === code);
}
function formatCode(code) {
  if (!code) return 'нет';
  if (code === 'Space') return 'Пробел';
  if (code === 'ShiftLeft') return 'лев. Shift';
  if (code === 'ShiftRight') return 'прав. Shift';
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  return code;
}
function primaryKey(action) {
  const pair = controls[action];
  return formatCode((pair && (pair[0] || pair[1])) || null);
}
const isCoarsePointer = () => window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
const actHint = () => (isCoarsePointer() ? '✊' : `[${primaryKey('interact')}]`);
const mineHint = () => (isCoarsePointer() ? '✊' : primaryKey('mine'));
let isResetting = false;
function safeSave() {
  if (!isResetting) {
    saveState(state);
    scheduleCloudSave(state);
  }
}

// Снятие фокуса с кнопок интерфейса после клика, чтобы Пробел не нажимал их повторно
document.addEventListener('click', (e) => {
  if (e.target && e.target.tagName === 'BUTTON') e.target.blur();
}, true);

// Своё окно подтверждения (Да / Отмена) вместо системного confirm()
const confirmOverlay = document.getElementById('confirm-overlay');
const confirmTitle = document.getElementById('confirm-title');
const confirmText = document.getElementById('confirm-text');
let confirmCallback = null;
function showConfirm(title, text, onYes) {
  if (!confirmOverlay) return;
  resetInputState();
  confirmTitle.textContent = title;
  confirmText.textContent = text;
  confirmCallback = onYes;
  confirmOverlay.classList.add('open');
}
function closeConfirm() {
  if (confirmOverlay) confirmOverlay.classList.remove('open');
  confirmCallback = null;
}
document.getElementById('confirm-yes')?.addEventListener('click', () => {
  const cb = confirmCallback;
  closeConfirm();
  if (cb) cb();
});
document.getElementById('confirm-no')?.addEventListener('click', closeConfirm);

let rebindTarget = null; // { action, slot }
function resetInputState() {
  for (const k of Object.keys(keys)) keys[k] = false;
  joyVec.x = 0;
  joyVec.y = 0;
}
window.addEventListener('blur', () => {
  resetInputState();
  gameplayStop();
  safeSave();
});
window.addEventListener('focus', () => {
  if (state.started && !document.hidden && !overlay?.classList.contains('open')) {
    gameplayStart();
  }
});

const canvas = document.getElementById('gameCanvas');
const minimapCanvas = document.getElementById('minimapCanvas');
const world = generateWorld();
const state = loadState();
const USE_BAKED_MAP = true;
const worldMeta = {
  mapW: 4800,
  mapH: 2400,
  cols: 120,
  rows: 60,
  spawn: { x: 2400, y: 1320 },
  grid: null,
  bakedImage: null,
  useBaked: false,
  loading: USE_BAKED_MAP,
};
const renderer = new Renderer(canvas, minimapCanvas, world, worldMeta);

// Пассивная загрузка запечённой карты (тихий откат на generateWorld, если файлов нет)
(async function loadBakedWorld() {
  if (!USE_BAKED_MAP) return;
  try {
    const res = await fetch('./assets/world_map_meta.json?v=131', { cache: 'no-cache' });
    if (!res.ok) return;
    const meta = await res.json();
    if (!meta || !meta.mapW || !meta.mapH || !meta.cols || !meta.rows) return;
    const tryImg = (src) => new Promise((resolve) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = src;
    });
    let loadedChunks = null;
    if (Array.isArray(meta.chunks) && meta.chunks.length > 0) {
      const arr = await Promise.all(meta.chunks.map(async (ch) => {
        const im = await tryImg(ch.url);
        return im ? { col: ch.col, row: ch.row, img: im } : null;
      }));
      if (arr.every(Boolean)) loadedChunks = arr;
    }
    const img = loadedChunks ? null : await tryImg('./assets/world_map.webp?v=126');
    if (!img && !loadedChunks) return;
    worldMeta.mapW = Number(meta.mapW) || worldMeta.mapW;
    worldMeta.mapH = Number(meta.mapH) || worldMeta.mapH;
    worldMeta.cols = Number(meta.cols) || worldMeta.cols;
    worldMeta.rows = Number(meta.rows) || worldMeta.rows;
    worldMeta.chunkCols = Number(meta.chunkCols) || 1;
    worldMeta.chunkRows = Number(meta.chunkRows) || 1;
    worldMeta.chunks = loadedChunks;
    if (meta.spawn && Number.isFinite(meta.spawn.x) && Number.isFinite(meta.spawn.y)) {
      worldMeta.spawn = { x: meta.spawn.x, y: meta.spawn.y };
    }
    worldMeta.grid = Array.isArray(meta.grid) ? meta.grid : null;
    worldMeta.bakedImage = img || (loadedChunks ? loadedChunks[0].img : null);
    worldMeta.useBaked = true;
    renderer.worldMeta = worldMeta;
    applyBakedWorldLayout();
  } catch {
    // Тихий откат на процедурную карту
  } finally {
    worldMeta.loading = false;
    if (window.__gameResizeReady) {
      renderer.render(state, cam, enemies, particles, popups, 0, inspectInfo);
    }
  }
})();

function applyBakedWorldLayout() {
  const b = getBakedBounds();
  const g2w = (gx, gy) => ({
    x: b.minX + ((gx + 0.5) / worldMeta.cols) * b.bw,
    y: b.minY + ((gy + 0.5) / worldMeta.rows) * b.bh,
  });
  const isCellLand = (gx, gy) => {
    const cell = worldMeta.grid?.[gy]?.[gx];
    return cell !== undefined && cell !== 'water' && cell !== 'rock';
  };
  const snapCell = (gx, gy) => {
    if (isCellLand(gx, gy)) return g2w(gx, gy);
    for (let r = 1; r <= 12; r++) {
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (isCellLand(gx + dx, gy + dy)) return g2w(gx + dx, gy + dy);
        }
      }
    }
    return g2w(59, 32);
  };

  // Размещаем постройки базы на широкой солнечной поляне в центре (col 46..72, row 44..56)
  const strSpots = {
    house: [52, 46],
    barn: [46, 48],
    campfire: [58, 48],
    kiln: [64, 46],
    workbench: [66, 49],
    smelter: [68, 52],
    loom: [48, 53],
    kitchen: [53, 54],
    engineering: [66, 55],
    lab: [72, 44],
    garden1: [60, 54],
    trader: [56, 56],
    ferryman: [64, 62],
    pier: [66, 65],
  };
  for (const st of world.structures) {
    const sp = strSpots[st.id];
    if (sp) {
      const pos = snapCell(sp[0], sp[1]);
      st.x = pos.x;
      st.y = pos.y;
    }
  }

  // Аванпосты в центрах своих биомов новой карты
  const opSpots = {
    outpost_pine: [22, 22],
    outpost_quarry: [68, 22],
    outpost_cliff: [102, 22],
  };
  for (const o of OUTPOSTS) {
    const sp = opSpots[o.id];
    if (sp) {
      const pos = snapCell(sp[0], sp[1]);
      o.x = pos.x;
      o.y = pos.y;
    }
  }

  // Переносим уже заспавненных кабанов/стражей к новым координатам аванпостов
  const guardIdxByOp = {};
  for (const e of enemies) {
    if (e.outpostId) {
      const o = OUTPOSTS.find(x => x.id === e.outpostId);
      if (o) {
        const gi = guardIdxByOp[o.id] || 0;
        guardIdxByOp[o.id] = gi + 1;
        e.x = o.x + (gi - 0.5) * 2.2;
        e.y = o.y + 1.8;
      }
    } else if (e.x < b.minX + 2 || e.x > b.maxX - 2 || e.y < b.minY + 2 || e.y > b.maxY - 2) {
      const pos = snapCell(
        18 + Math.floor(Math.random() * 90),
        16 + Math.floor(Math.random() * 44)
      );
      e.x = pos.x;
      e.y = pos.y;
    }
  }

  // Старт / проверка позиции игрока: в центре солнечной поляны
  const spawnPos = g2w(68, 42);
  worldMeta.spawn = { x: spawnPos.x, y: spawnPos.y };
  if (!isWalkable(state.player.x, state.player.y)) {
    state.player.x = spawnPos.x;
    state.player.y = spawnPos.y;
    cam.x = spawnPos.x;
    cam.y = spawnPos.y;
  }

  // Биомные зоны для осмысленного спавна ресурсов на новой карте
  const biomeBox = {
    pine:   [12, 42, 12, 34],
    quarry: [48, 82, 8, 28],
    cliff:  [84, 114, 10, 32],
    swamp:  [12, 42, 40, 64],
    city:   [92, 118, 32, 54],
    beach:  [52, 84, 58, 66],
  };
  const typeToBiome = {
    tree: 'pine', bush: 'pine', log: 'pine', mushroom: 'pine',
    rock: 'quarry', copper: 'quarry', iron: 'quarry', coal: 'quarry',
    gold: 'cliff', relic: 'cliff', sample: 'cliff',
    clay: 'swamp', spore: 'swamp',
    scrap: 'city', crate: 'city', battery: 'city',
    shell: 'beach',
  };

  // Переносим все ресурсные ноды в свои биомы на проходимую сушу
  const placed = [];
  for (const n of world.nodes) {
    const bKey = typeToBiome[n.type] || 'pine';
    const [x0, x1, y0, y1] = biomeBox[bKey];
    let ok = false;
    for (let attempt = 0; attempt < 60; attempt++) {
      const gx = x0 + Math.floor(Math.random() * (x1 - x0));
      const gy = y0 + Math.floor(Math.random() * (y1 - y0));
      if (!isCellLand(gx, gy)) continue;
      const pos = g2w(gx, gy);
      if (world.structures.some(st => Math.hypot(st.x - pos.x, st.y - pos.y) < 2.2)) continue;
      if (OUTPOSTS.some(o => Math.hypot(o.x - pos.x, o.y - pos.y) < 2.4)) continue;
      if (placed.some(q => Math.hypot(q.x - pos.x, q.y - pos.y) < 1.25)) continue;
      n.x = pos.x;
      n.y = pos.y;
      placed.push(pos);
      ok = true;
      break;
    }
    if (!ok) {
      const pos = snapCell(Math.floor((x0 + x1) / 2), Math.floor((y0 + y1) / 2));
      n.x = pos.x;
      n.y = pos.y;
    }
  }
}

function isMobileViewport() {
  return window.innerWidth <= 900 || (window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
}
function getZoomLimits() {
  return isMobileViewport() ? { min: 0.35, max: 0.85 } : { min: 0.55, max: 1.5 };
}
function clampCamZoom(z) {
  const { min, max } = getZoomLimits();
  return Math.max(min, Math.min(max, z));
}

const cam = { x: state.player.x, y: state.player.y, zoom: isMobileViewport() ? 0.55 : 0.9 };
const keys = {};
let moveTarget = null;
let enemies = [];
let particles = [];
let popups = [];
let activeTab = 'world';
let activeStation = 'hand';
let fpsFrames = 0;
let fpsTime = 0;
let fpsVal = 60;
let autosaveTimer = 0;
let smokeTimer = 0;
let joyVec = { x: 0, y: 0 };
let restMode = null; // 'campfire' | 'bed' | null
let restTimer = 0;
let restTotal = 1;

// Спавним стражей у непостроенных аванпостов
for (const o of OUTPOSTS) {
  const op = state.outposts[o.id];
  if (op && op.level === 0 && op.guardiansLeft > 0) {
    for (let i = 0; i < op.guardiansLeft; i++) {
      enemies.push({
        id: `guard_${o.id}_${i}`,
        type: o.guardian,
        outpostId: o.id,
        x: o.x + (i - 0.5) * 2.2,
        y: o.y + 1.8,
        hp: 45,
        maxHp: 45,
        speed: 1.9,
        telegraph: 0,
        cooldown: 1.0,
        hitTimer: 0,
      });
    }
  }
}

function resize() {
  renderer.resize(window.innerWidth, window.innerHeight);
  cam.zoom = clampCamZoom(cam.zoom);
  if (window.__gameResizeReady) {
    renderer.render(state, cam, enemies, particles, popups, 0, inspectInfo);
  }
}
window.addEventListener('resize', resize);
resize();

// UI Helpers
const toastBox = document.getElementById('toasts');
let toastTimer = null;
function toast(msg) {
  if (!toastBox) return;
  if (toastTimer) clearTimeout(toastTimer);
  toastBox.innerHTML = '';
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = msg;
  toastBox.appendChild(el);
  toastTimer = setTimeout(() => {
    toastBox.innerHTML = '';
    toastTimer = null;
  }, 1900);
}

function addPopup(x, y, text, color = '#f6ebd4') {
  popups.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
}

function spawnSparks(x, y, color = '#ffd266', count = 8) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = 0.8 + Math.random() * 2.2;
    particles.push({
      x, y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 1.2,
      color,
      size: 2 + Math.random() * 2.5,
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.6,
    });
  }
}

function getCurrentBiomeId() {
  const tx = Math.max(0, Math.min(MAP_SIZE - 1, Math.floor(state.player.x)));
  const ty = Math.max(0, Math.min(MAP_SIZE - 1, Math.floor(state.player.y)));
  return world.biomes[ty * MAP_SIZE + tx] || 'beach';
}

function getBakedBounds() {
  const im = worldMeta.bakedImage;
  const tileSize = 44;
  const wPx = Math.max(im?.width || worldMeta.mapW, MAP_SIZE * 26);
  const hPx = im ? wPx * (im.height / im.width) : wPx * (worldMeta.mapH / worldMeta.mapW);
  const bw = wPx / tileSize;
  const bh = hPx / tileSize;
  const cx = MAP_SIZE * 0.5;
  const cy = MAP_SIZE * 0.5;
  return { minX: cx - bw * 0.5, maxX: cx + bw * 0.5, minY: cy - bh * 0.5, maxY: cy + bh * 0.5, bw, bh };
}

const SOLID_STRUCT_RADII = {
  house: 1.55, barn: 1.35, campfire: 0.75, kiln: 0.9, workbench: 0.9,
  smelter: 1.0, loom: 0.85, kitchen: 0.9, engineering: 1.0, lab: 1.05,
};

function isWalkable(wx, wy) {
  if (worldMeta.useBaked) {
    const b = getBakedBounds();
    if (wx < b.minX + 1.0 || wx > b.maxX - 1.0 || wy < b.minY + 1.0 || wy > b.maxY - 1.0) return false;
    for (const st of world.structures) {
      const rad = SOLID_STRUCT_RADII[st.id];
      if (rad && Math.hypot(wx - st.x, wy - st.y) < rad) return false;
    }
    if (worldMeta.grid && worldMeta.cols > 0 && worldMeta.rows > 0) {
      const gx = Math.floor(((wx - b.minX) / b.bw) * worldMeta.cols);
      const gy = Math.floor(((wy - b.minY) / b.bh) * worldMeta.rows);
      const cell = worldMeta.grid[gy]?.[gx];
      if (cell === 'water' || cell === 'rock') return false;
    }
    return true;
  }
  for (const st of world.structures) {
    const rad = SOLID_STRUCT_RADII[st.id];
    if (rad && Math.hypot(wx - st.x, wy - st.y) < rad) return false;
  }
  const tx = Math.floor(wx);
  const ty = Math.floor(wy);
  if (tx < 1 || ty < 1 || tx >= MAP_SIZE - 1 || ty >= MAP_SIZE - 1) return false;
  return world.tiles[ty * MAP_SIZE + tx] !== 'water';
}

function formatCost(costObj) {
  return Object.entries(costObj || {}).map(([id, q]) => {
    const it = ITEMS[id];
    const have = countTotal(state, id);
    return `${it ? it.icon : ''} ${it ? it.name : id}: ${have}/${q}`;
  }).join(' · ');
}

function canAfford(costObj) {
  return Object.entries(costObj || {}).every(([id, q]) => countTotal(state, id) >= q);
}

// ---------- ДЕЙСТВИЯ ИГРОКА ----------
function getEnergyDiscount(kind) {
  let mult = 1;
  if (state.energyBuff && state.energyBuff.timer > 0) {
    mult *= Math.max(0.2, 1 - (state.energyBuff.discount || 0));
  }
  const key = kind === 'atk' ? 'atkDiscount' : 'mineDiscount';
  for (const s of state.inventory) {
    const it = ITEMS[s.id];
    if (it && it[key]) mult *= Math.max(0.2, 1 - it[key]);
  }
  return mult;
}

function giveItemOrStore(itemId, qty) {
  const added = addToInventory(state, itemId, qty);
  const rem = qty - added;
  if (rem > 0) {
    addToStorage(state, itemId, rem);
    const it = ITEMS[itemId];
    toast(`Рюкзак полон: +${rem} ${it ? it.name : itemId} отправлено на склад`);
  }
  return added;
}

function applyConsumableEffect(item) {
  const p = state.player;
  if (item.heal) p.hp = Math.min(p.maxHp, p.hp + item.heal);
  if (item.energy) p.energy = Math.min(p.maxEnergy, p.energy + item.energy);
  if (item.regenSec && item.regenRate) {
    state.regenBuff = { timer: item.regenSec, rate: item.regenRate };
  }
  if (item.buffSec && item.buffDiscount) {
    state.energyBuff = { timer: item.buffSec, discount: item.buffDiscount };
  }
}

function performMineOrAttack() {
  const p = state.player;
  if (p.mineAnim > 0) return;

  // Сначала проверяем врагов рядом
  let bestEnemy = null;
  let bestEDist = 2.4;
  for (const e of enemies) {
    const d = Math.hypot(e.x - p.x, e.y - p.y);
    if (d < bestEDist) { bestEDist = d; bestEnemy = e; }
  }
  if (bestEnemy) {
    const atkCost = Math.max(1, Math.round(8 * getEnergyDiscount('atk')));
    if (p.energy < atkCost) {
      toast(`Мало энергии для удара (нужно ${atkCost})! Отдохни у костра или на кровати.`);
      return;
    }
    p.mineAnim = 0.28;
    p.facing = bestEnemy.x >= p.x ? 1 : -1;
    p.energy = Math.max(0, p.energy - atkCost);
    sfx.hit();
    const dmg = 14 + getBestToolTier(state) * 6;
    bestEnemy.hp -= dmg;
    bestEnemy.hitTimer = 0.2;
    spawnSparks(bestEnemy.x, bestEnemy.y - 0.3, '#ff7b54', 7);
    addPopup(bestEnemy.x, bestEnemy.y - 0.8, `-${dmg}`, '#ff9473');
    if (bestEnemy.hp <= 0) {
      enemies = enemies.filter(x => x !== bestEnemy);
      state.stats.enemiesDefeated++;
      giveItemOrStore('hide', 1);
      addPopup(bestEnemy.x, bestEnemy.y - 1.1, '+1 Шкура', '#ffd966');
      if (bestEnemy.outpostId) {
        const op = state.outposts[bestEnemy.outpostId];
        if (op) op.guardiansLeft = Math.max(0, op.guardiansLeft - 1);
      }
      toast('Зверь побеждён! +1 Шкура');
    }
    return;
  }

  // Ищем ресурсную ноду
  let bestNode = null;
  let bestDist = 2.3;
  for (const n of world.nodes) {
    if (n.respawnTimer > 0) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d < bestDist) { bestDist = d; bestNode = n; }
  }
  if (!bestNode) {
    // Попытка порыбачить у причала
    const pier = world.structures.find(s => s.type === 'pier');
    if (pier && Math.hypot(pier.x - p.x, pier.y - p.y) < 3.2) {
      fishAtPier();
    }
    return;
  }

  // Строгая проверка ДО добычи: энергия, уровень инструмента, место и вес
  const mineCost = Math.max(1, Math.round(5 * getEnergyDiscount('mine')));
  if (p.energy < mineCost) {
    toast(`Мало энергии (нужно ${mineCost})! Поешь или отдохни у костра.`);
    return;
  }
  const toolTier = getBestToolTier(state);
  if (toolTier < bestNode.tier) {
    toast(`Нужна кирка уровня ${bestNode.tier} для «${bestNode.name}»!`);
    return;
  }
  const previewDrop = Object.entries(bestNode.drop).find(([, q]) => q > 0);
  if (previewDrop && !canAddToInventory(state, previewDrop[0], 1, false)) {
    toast('Рюкзак полон или перегружен! Сложи вещи на склад.');
    return;
  }

  p.mineAnim = 0.28;
  p.facing = bestNode.x >= p.x ? 1 : -1;
  p.energy = Math.max(0, p.energy - mineCost);
  bestNode.hp -= 1 + Math.max(0, toolTier - 1);
  bestNode.hitTimer = 0.22;
  sfx.hit();
  spawnSparks(bestNode.x, bestNode.y - 0.3, bestNode.type === 'tree' ? '#b88b5a' : '#ffd266', 8);

  if (bestNode.hp <= 0) {
    bestNode.respawnTimer = 45 + Math.random() * 25;
    bestNode.hp = bestNode.maxHp;
    state.stats.mined++;
    for (const [itemId, qty] of Object.entries(bestNode.drop)) {
      if (qty <= 0) continue;
      const added = addToInventory(state, itemId, qty);
      if (added > 0) {
        const it = ITEMS[itemId];
        addPopup(bestNode.x, bestNode.y - 0.9, `+${added} ${it ? it.icon : ''}`, '#ffe28a');
      } else {
        // Остаток в ящик
        state.droppedCrates.push({
          id: `crate_${Date.now()}`,
          x: bestNode.x, y: bestNode.y,
          items: { [itemId]: qty },
        });
      }
    }
    updateHud();
  }
}

function fishAtPier() {
  if ((state.fishCooldown || 0) > 0) { toast('Рыба пока не клюёт...'); return; }
  if (state.player.energy < 14) { toast('Мало энергии для рыбалки (нужно 14)!'); return; }
  if (!canAddToInventory(state, 'fish', 1, false)) { toast('Нет места в рюкзаке!'); return; }
  state.player.energy -= 14;
  state.fishCooldown = 30;
  addToInventory(state, 'fish', 1);
  state.fishCaught = (state.fishCaught || 0) + 1;
  addPopup(state.player.x, state.player.y - 1.0, '+1 🐟 Рыба', '#9ef0ff');
  toast('Поймана свежая рыба!');
  updateHud();
}

function performMobileAction() {
  const p = state.player;
  // 1. Враг в радиусе 2.4
  for (const e of enemies) {
    if (Math.hypot(e.x - p.x, e.y - p.y) <= 2.4) {
      performMineOrAttack();
      return;
    }
  }
  // 2. Потерянный мешок или ящик рядом
  if (state.lostBag && Math.hypot(state.lostBag.x - p.x, state.lostBag.y - p.y) <= 2.2) {
    performInteract();
    return;
  }
  for (const c of state.droppedCrates) {
    if (Math.hypot(c.x - p.x, c.y - p.y) <= 2.2) {
      performInteract();
      return;
    }
  }
  // 3. Ближайшее из двух: ресурс (2.3) или постройка/аванпост/персонаж (2.8)
  let bestNode = null, bestNodeD = 2.3;
  for (const n of world.nodes) {
    if (n.respawnTimer > 0) continue;
    const d = Math.hypot(n.x - p.x, n.y - p.y);
    if (d <= bestNodeD) { bestNodeD = d; bestNode = n; }
  }
  let bestObj = null, bestObjD = 2.8;
  for (const o of OUTPOSTS) {
    const d = Math.hypot(o.x - p.x, o.y - p.y);
    if (d <= bestObjD) { bestObjD = d; bestObj = o; }
  }
  for (const st of world.structures) {
    const d = Math.hypot(st.x - p.x, st.y - p.y);
    if (d <= bestObjD) { bestObjD = d; bestObj = st; }
  }
  if (bestNode && (!bestObj || bestNodeD <= bestObjD)) {
    performMineOrAttack();
    return;
  }
  if (bestObj) {
    performInteract();
    return;
  }
  // 4. Рыбалка, если рядом причал
  const pier = world.structures.find(s => s.type === 'pier');
  if (pier && Math.hypot(pier.x - p.x, pier.y - p.y) <= 3.2) {
    fishAtPier();
  }
}

function performInteract() {
  const p = state.player;
  // Потерянный мешок
  if (state.lostBag && Math.hypot(state.lostBag.x - p.x, state.lostBag.y - p.y) < 2.2) {
    for (const [id, q] of Object.entries(state.lostBag.items)) {
      const added = addToInventory(state, id, q);
      if (added < q) addToStorage(state, id, q - added);
    }
    state.lostBag = null;
    toast('Потерянный мешок возвращён!');
    updateHud();
    return;
  }
  // Ящики на земле
  for (let i = state.droppedCrates.length - 1; i >= 0; i--) {
    const c = state.droppedCrates[i];
    if (Math.hypot(c.x - p.x, c.y - p.y) < 2.2) {
      for (const [id, q] of Object.entries(c.items)) {
        const added = addToInventory(state, id, q);
        if (added < q) addToStorage(state, id, q - added);
      }
      state.droppedCrates.splice(i, 1);
      toast('Ящик подобран!');
      updateHud();
      return;
    }
  }
  // Аванпосты
  for (const o of OUTPOSTS) {
    if (Math.hypot(o.x - p.x, o.y - p.y) < 2.8) {
      openTab('outposts', true);
      return;
    }
  }
  // Постройки базы
  let near = null;
  let best = 2.8;
  for (const st of world.structures) {
    const d = Math.hypot(st.x - p.x, st.y - p.y);
    if (d < best) { best = d; near = st; }
  }
  if (!near) { performMineOrAttack(); return; }

  if (near.interact === 'campfire') {
    const hasKettle = countTotal(state, 'campfire_kettle') > 0;
    const dur = hasKettle ? 16 : 20;
    restMode = 'campfire';
    restTimer = dur;
    restTotal = dur;
    state.campfireUsed = true;
    sfx.campfire();
    toast(`Вы греетесь у костра (${dur} сек${hasKettle ? ', чайник +25%' : ''})... Не двигайтесь.`);
    spawnSparks(near.x, near.y - 0.5, '#ffd966', 10);
    updateHud();
  } else if (near.interact === 'garden') {
    if (state.garden.stage === 2) {
      giveItemOrStore('berries', 3);
      giveItemOrStore('herb', 1);
      state.garden.stage = 1;
      state.garden.timer = 75;
      toast('Урожай собран! +3 Ягоды, +1 Трава');
      updateHud();
    } else {
      toast('Грядка ещё растёт...');
    }
  } else if (near.interact === 'pier') {
    fishAtPier();
  } else if (near.interact === 'house') {
    openTab('house', true);
  } else if (near.interact === 'storage') {
    state.storageOpened = true;
    openTab('storage', true);
  } else if (near.interact === 'craft') {
    const targetSt = near.station || (near.id === 'workbench' ? 'workbench' : 'kiln');
    const stDef = STATIONS.find(s => s.id === targetSt);
    if (stDef && state.houseLevel < stDef.houseReq) {
      toast(`«${stDef.name}» откроется на Доме Ур. ${stDef.houseReq}!`);
      return;
    }
    activeStation = targetSt;
    prevTabBeforeInfo = null;
    openTab('craft', true);
  } else if (near.interact === 'market' || near.interact === 'ferryman') {
    openTab('market', true);
  }
}

function useHotbarSlot(index) {
  state.selectedHotbar = index;
  const itemId = state.hotbar[index];
  const item = ITEMS[itemId];
  if (!item) return;
  if (item.cat === 'food' || item.cat === 'buff') {
    if (countInInventory(state, itemId) > 0) {
      removeFromInventory(state, itemId, 1);
      applyConsumableEffect(item);
      if (item.heal || item.energy) {
        addPopup(state.player.x, state.player.y - 1.0, `+${item.heal || 0} HP / +${item.energy || 0} ⚡`, '#9effa1');
      }
      toast(`${item.cat === 'buff' ? 'Использовано' : 'Съедено'}: ${item.name}`);
    }
  } else if (itemId === 'lantern') {
    toggleLantern();
    return;
  }
  updateHud();
}

function refuelLantern() {
  const p = state.player;
  if (!Number.isFinite(p.lanternFuel)) p.lanternFuel = 100;
  if (p.lanternFuel >= 100) { toast('Фонарь уже полностью заправлен!'); return false; }
  const fuels = [
    { id: 'resin', add: 40, name: 'Смола' },
    { id: 'coal', add: 35, name: 'Уголь' },
    { id: 'spore', add: 100, name: 'Светящаяся спора' },
  ];
  for (const f of fuels) {
    if (countTotal(state, f.id) > 0 && consumeFromTotal(state, { [f.id]: 1 })) {
      p.lanternFuel = Math.min(100, p.lanternFuel + f.add);
      toast(`Фонарь заправлен: ${f.name} (+${f.add}% → ${Math.round(p.lanternFuel)}%)`);
      updateHud();
      return true;
    }
  }
  toast('Нет топлива! Нужна Смола, Уголь или Светящаяся спора.');
  return false;
}

function toggleLantern() {
  const p = state.player;
  if (!Number.isFinite(p.lanternFuel)) p.lanternFuel = 100;
  if (!p.lanternOn) {
    if (p.lanternFuel <= 0 && !refuelLantern()) return;
    p.lanternOn = true;
    toast(`Фонарь включён (заряд ${Math.round(p.lanternFuel)}%)`);
  } else {
    p.lanternOn = false;
    toast('Фонарь выключен');
  }
  updateHud();
}

// ---------- ВВОД (единый обработчик keydown) ----------
const FORBIDDEN_REBIND = (code) =>
  code === 'Escape' || code === 'Tab' ||
  code.startsWith('Control') || code.startsWith('Alt') || code.startsWith('Meta') ||
  /^F([1-9]|1[0-2])$/.test(code);

window.addEventListener('keydown', (e) => {
  // Режим переназначения клавиши
  if (rebindTarget) {
    e.preventDefault();
    if (e.code === 'Escape') {
      rebindTarget = null;
      openSettings();
      return;
    }
    if (e.code === 'Delete') {
      controls[rebindTarget.action][rebindTarget.slot] = null;
      saveControls();
      rebindTarget = null;
      openSettings();
      return;
    }
    if (FORBIDDEN_REBIND(e.code)) {
      toast('Эту клавишу нельзя назначить.');
      return;
    }
    // Если клавиша занята — забираем у старого действия
    let displaced = null;
    for (const act of Object.keys(controls)) {
      for (let s = 0; s < 2; s++) {
        if (controls[act][s] === e.code && !(act === rebindTarget.action && s === rebindTarget.slot)) {
          controls[act][s] = null;
          displaced = ACTION_LABELS[act] || act;
        }
      }
    }
    controls[rebindTarget.action][rebindTarget.slot] = e.code;
    saveControls();
    rebindTarget = null;
    if (displaced) toast(`Клавиша перенесена (снята с «${displaced}»).`);
    openSettings();
    return;
  }

  keys[e.code] = true;

  if (e.code === 'Escape') {
    if (confirmOverlay && confirmOverlay.classList.contains('open')) closeConfirm();
    else openTab('world');
    return;
  }

  if (!state.started) return;
  const paused = isGamePaused();

  if (!e.repeat && isCodeBound('backpack', e.code)) {
    if (activeTab === 'backpack' && overlay.classList.contains('open')) openTab('world');
    else openBackpack();
    return;
  }
  if (paused) return;

  if (isCodeBound('mine', e.code)) { e.preventDefault(); performMineOrAttack(); }
  if (isCodeBound('interact', e.code)) performInteract();
  if (!e.repeat && isCodeBound('lantern', e.code)) {
    toggleLantern();
  }
  for (let i = 1; i <= 8; i++) {
    if (isCodeBound(`slot${i}`, e.code)) { useHotbarSlot(i - 1); break; }
  }
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  cam.zoom = Math.max(0.65, Math.min(1.85, cam.zoom - e.deltaY * 0.001));
}, { passive: false });

let inspectInfo = null; // { obj, label, color, timer }
function findObjectAtWorld(wx, wy) {
  for (const st of world.structures) {
    if (Math.hypot(st.x - wx, st.y - wy) < 1.8) {
      return { obj: st, label: st.name, color: '#ffe07d' };
    }
  }
  for (const o of OUTPOSTS) {
    if (Math.hypot(o.x - wx, o.y - wy) < 1.8) {
      return { obj: o, label: o.name, color: '#ffe07d' };
    }
  }
  for (const e of enemies) {
    if (Math.hypot(e.x - wx, e.y - wy) < 1.2) {
      const enName = e.type === 'crab' ? 'Каменный краб' : e.type === 'wolf' ? 'Волк' : 'Лесной кабан';
      return { obj: e, label: enName, color: '#ff8a6b' };
    }
  }
  if (state.lostBag && Math.hypot(state.lostBag.x - wx, state.lostBag.y - wy) < 1.2) {
    return { obj: state.lostBag, label: 'Потерянный мешок', color: '#ff8a6b' };
  }
  for (const c of state.droppedCrates) {
    if (Math.hypot(c.x - wx, c.y - wy) < 1.2) {
      return { obj: c, label: 'Ящик с вещами', color: '#ffe07d' };
    }
  }
  for (const n of world.nodes) {
    if (n.respawnTimer > 0) continue;
    if (Math.hypot(n.x - wx, n.y - wy) < 1.35) {
      return { obj: n, label: n.name || n.type, color: '#9ef0ff' };
    }
  }
  return null;
}

canvas.addEventListener('pointermove', (e) => {
  if (!state.started || e.pointerType !== 'mouse') return;
  const rect = canvas.getBoundingClientRect();
  const w = renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top, cam);
  const found = findObjectAtWorld(w.x, w.y);
  if (found) {
    inspectInfo = { ...found, timer: 2.0 };
  }
});

let selectedObj = null;
let autoMineTarget = null;
let autoInteractTarget = null;
canvas.addEventListener('pointerdown', (e) => {
  if (!state.started) return;
  const rect = canvas.getBoundingClientRect();
  const w = renderer.screenToWorld(e.clientX - rect.left, e.clientY - rect.top, cam);
  const found = findObjectAtWorld(w.x, w.y);
  if (found) {
    if (selectedObj === found.obj) {
      // Второе нажатие на тот же объект — начинаем движение к нему
      inspectInfo = { ...found, timer: 2.0 };
      moveTarget = { x: found.obj.x, y: found.obj.y };
      if (found.obj.drop && !(found.obj.respawnTimer > 0)) {
        autoMineTarget = found.obj;
        autoInteractTarget = null;
        if (Math.hypot(found.obj.x - state.player.x, found.obj.y - state.player.y) < 2.2) {
          performMineOrAttack();
        }
      } else {
        autoMineTarget = null;
        autoInteractTarget = found.obj;
        if (Math.hypot(found.obj.x - state.player.x, found.obj.y - state.player.y) <= 2.6) {
          moveTarget = null;
          autoInteractTarget = null;
          performInteract();
        }
      }
    } else {
      // Первое нажатие — только выделение и подпись на 2 секунды
      selectedObj = found.obj;
      autoMineTarget = null;
      autoInteractTarget = null;
      inspectInfo = { ...found, timer: 2.0 };
    }
    return;
  }
  selectedObj = null;
  autoMineTarget = null;
  autoInteractTarget = null;
  moveTarget = { x: w.x, y: w.y };
});

// Мобильный джойстик (nipplejs)
const joyZone = document.getElementById('joystick-zone');
let joyManager = null;
function initJoystick() {
  if (!joyZone || !window.nipplejs) return;
  if (joyManager && typeof joyManager.destroy === 'function') {
    try { joyManager.destroy(); } catch {}
    joyManager = null;
  }
  joyZone.innerHTML = '';
  joyManager = window.nipplejs.create({
    zone: joyZone,
    mode: 'dynamic',
    color: '#f6ebd4',
    size: 100,
    multitouch: true,
  });
  joyManager.on('move', (_evt, data) => {
    if (!data || !data.vector) return;
    if (window.UILayout?.isPaused()) {
      joyVec.x = 0;
      joyVec.y = 0;
      return;
    }
    // nipplejs vector.y положительный вверх, в Canvas — вниз
    joyVec.x = Math.max(-1, Math.min(1, data.vector.x));
    joyVec.y = Math.max(-1, Math.min(1, -data.vector.y));
  });
  joyManager.on('end', () => {
    joyVec.x = 0;
    joyVec.y = 0;
  });
}
initJoystick();
let isRunning = false;
const mobRunBtn = document.getElementById('mob-run');
if (mobRunBtn) {
  mobRunBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    isRunning = !isRunning;
    mobRunBtn.classList.toggle('active', isRunning);
    if (isRunning && state.player.energy <= 1) {
      isRunning = false;
      mobRunBtn.classList.remove('active');
      toast('Мало энергии для бега!');
    }
  });
}
const mobActionBtn = document.getElementById('mob-action');
if (mobActionBtn) {
  mobActionBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    e.stopPropagation();
    performMobileAction();
  });
}

document.getElementById('btn-drop-heavy').onclick = () => {
  const dropped = dropHeaviestStack(state);
  if (dropped) {
    toast(`Сброшено: ${ITEMS[dropped.id].name} ×${dropped.qty} (ящик рядом)`);
    updateHud();
  }
};

document.getElementById('minimap-wrap').onclick = () => {
  const p = state.player;
  if (p.teleportCooldown <= 0) {
    showConfirm('Вернуться домой?', 'Телепортация к базе — бесплатно.', () => {
      const home = worldMeta.useBaked ? worldMeta.spawn : { x: 92, y: 108 };
      p.x = home.x; p.y = home.y; p.teleportCooldown = 120;
      toast('Телепорт домой выполнен!');
      updateHud();
    });
  } else if (state.coins >= 35) {
    showConfirm('Вернуться домой?', 'Бесплатный телепорт ещё не готов. Цена: 35 монет.', () => {
      const home = worldMeta.useBaked ? worldMeta.spawn : { x: 92, y: 108 };
      state.coins -= 35; p.x = home.x; p.y = home.y;
      toast('Мгновенный телепорт домой (-35🪙)');
      updateHud();
    });
  } else {
    toast(`Бесплатно через ${Math.ceil(p.teleportCooldown)}с (или 35 монет).`);
  }
};

let guide;
const QUESTS = [
  {
    title: '1/9 · Первый шаг',
    desc: () => `Добудь 1 любой ресурс (${mineHint()})`,
    progress: () => `${Math.min(1, state.stats.mined)} / 1`,
    done: () => state.stats.mined >= 1,
    rewardText: '+5🪙',
    reward: () => { state.coins += 5; },
    hint: () => `Подойди к ближайшему дереву, кусту или камню и нажми ${mineHint()}.`,
  },
  {
    title: '2/9 · Первые припасы',
    desc: 'Добудь 3 ресурса',
    progress: () => `${Math.min(3, state.stats.mined)} / 3`,
    done: () => state.stats.mined >= 3,
    rewardText: '+6🪙',
    reward: () => { state.coins += 6; },
    hint: 'Собери ещё немного дерева, камня или ягод рядом с базой.',
  },
  {
    title: '3/9 · Разведка берега',
    desc: () => `Поймай 1 рыбу на причале ${actHint()}`,
    progress: () => `${Math.min(1, state.fishCaught || 0)} / 1`,
    done: () => (state.fishCaught || 0) >= 1,
    rewardText: '+8🪙',
    reward: () => { state.coins += 8; },
    hint: () => `Иди к причалу с лодкой на юго-востоке берега и нажми ${actHint()}, чтобы поймать рыбу.`,
  },
  {
    title: '4/9 · Тепло очага',
    desc: () => `Подойди к костру и нажми ${actHint()}`,
    progress: () => state.campfireUsed ? '1 / 1' : '0 / 1',
    done: () => !!state.campfireUsed,
    rewardText: '+5🪙, +1 Ягода',
    reward: () => { state.coins += 5; giveItemOrStore('berries', 1); },
    hint: () => `Костёр находится рядом с домом. Нажми ${actHint()}, чтобы восстановить HP и энергию.`,
  },
  {
    title: '5/9 · Первый крафт',
    desc: () => `У Верстака / Печи ${actHint()} сделай 1 предмет`,
    progress: () => state.stats.crafted >= 1 || state.craftStarted ? '1 / 1' : '0 / 1',
    done: () => state.stats.crafted >= 1 || state.craftStarted,
    rewardText: '+10🪙',
    reward: () => { state.coins += 10; },
    tab: 'craft',
    hint: () => `Подойди вплотную к Верстаку или Печи, нажми ${actHint()} и поставь 1 предмет в очередь.`,
  },
  {
    title: '6/9 · Порядок на базе',
    desc: () => `Открой Склад-амбар ${actHint()}`,
    progress: () => state.storageOpened ? '1 / 1' : '0 / 1',
    done: () => !!state.storageOpened,
    rewardText: '+8🪙',
    reward: () => { state.coins += 8; },
    tab: 'storage',
    hint: () => `Подойди вплотную к Складу-амбару (левее дома) и нажми ${actHint()}, чтобы разгрузить рюкзак.`,
  },
  {
    title: '7/9 · Укрепление базы',
    desc: 'Улучши Дом до Ур. 2',
    progress: () => `Ур. ${state.houseLevel} / 2`,
    done: () => state.houseLevel >= 2,
    rewardText: '+20🪙',
    reward: () => { state.coins += 20; },
    tab: 'house',
    hint: () => `Подойди к Дому, нажми ${actHint()} и улучши его. Откроются Плавильня, Ткацкий станок и Кухня!`,
  },
  {
    title: '8/9 · Первый аванпост',
    desc: 'Построй любой аванпост в биоме',
    progress: () => `${Object.values(state.outposts).filter(o => o.level > 0).length} / 1`,
    done: () => Object.values(state.outposts).some(o => o.level > 0),
    rewardText: '+30🪙',
    reward: () => { state.coins += 30; },
    tab: 'outposts',
    hint: () => `Дойди до аванпоста, победи стражей и нажми ${actHint()} для постройки автодобычи.`,
  },
  { title: 'Медная кирка', desc: 'Открывает железо, золото и лабораторию', tool: 'copper_pickaxe', done: () => getBestToolTier(state) >= 2, coins: 20 },
  { title: 'Усадьба', desc: 'Дом ур. 3: инженерный стол', house: 3, coins: 40 },
  { title: 'Железная кирка', desc: 'Добыча втрое быстрее', tool: 'iron_pickaxe', done: () => getBestToolTier(state) >= 3, coins: 40 },
  {
    title: 'Запас железа',
    desc: 'Сплавь 6 железных слитков',
    need: { iron_ingot: 6 },
    progress: () => `${Math.min(6, countTotal(state, 'iron_ingot'))} / 6`,
    done: () => countTotal(state, 'iron_ingot') >= 6,
    rewardText: '+60🪙, +6 Стекло',
    reward: () => { state.coins += 60; addToStorage(state, 'glass', 6); },
    tab: 'craft',
    hint: 'Добудь железную руду и уголь в карьере, затем выплавь слитки в Плавильне.',
  },
  { title: 'Исследовательский дом', desc: 'Дом ур. 4: лаборатория', house: 4, coins: 60 },
  { title: 'Генератор', desc: 'Первая деталь радиостанции', need: { generator: 1 }, done: () => countTotal(state, 'generator') >= 1, coins: 60 },
  { title: 'Маяк-убежище', desc: 'Дом ур. 5', house: 5, coins: 100 },
  {
    title: '9/9 · Спасение!',
    desc: 'Дом Ур.5 + «Радиосигнал спасения»',
    progress: () => {
      const a = Math.min(1, countTotal(state, 'optical_module'));
      const b = Math.min(1, countTotal(state, 'generator'));
      const c = Math.min(2, countTotal(state, 'microchip'));
      return `${a + b + c} / 4 деталей`;
    },
    done: () => !!state.won,
    rewardText: 'Победа!',
    reward: () => {},
    tab: 'house',
    hint: 'Улучши Дом до Ур.5, скрафти Оптический модуль, Генератор и 2 Микросхемы, затем подай сигнал!',
  },
];

for (const q of QUESTS) {
  if (q.house) {
    q.need = HOUSE_LEVELS[q.house - 1].cost;
    q.furn = HOUSE_LEVELS[q.house - 1].reqFurn;
    q.done = () => state.houseLevel >= q.house;
    q.progress = () => `Ур. ${state.houseLevel} / ${q.house}`;
    q.tab = 'house';
  }
  if (q.tool) {
    const r = RECIPES.find(x => x.out === q.tool);
    if (r) {
      q.need = r.in;
      q.progress = () => {
        if (q.done()) return '1 / 1';
        const entries = Object.entries(r.in);
        const ready = entries.filter(([id, need]) => countTotal(state, id) >= need).length;
        return `${ready} / ${entries.length} мат.`;
      };
    } else {
      q.progress ||= () => q.done() ? '1 / 1' : '0 / 1';
    }
  }
  if (q.coins) {
    q.rewardText = `+${q.coins}🪙`;
    q.reward = () => { state.coins += q.coins; };
    q.progress ||= () => '';
    q.hint ||= 'Следуй за жёлтой стрелкой.';
  }
}
Object.assign(QUESTS[6], { house: 2, need: HOUSE_LEVELS[1].cost, furn: HOUSE_LEVELS[1].reqFurn });
QUESTS[7].outpost = true;
QUESTS[QUESTS.length - 1].need = FINAL_REQUIREMENT.items;
QUESTS.forEach((q, n) => { q.title = `${n + 1}/${QUESTS.length} · ${q.title.split('· ').pop()}`; });

function getQuestMaterials(q) {
  const reqObj = q.outpost ? (OUTPOSTS.find(o => !state.outposts[o.id].level) || OUTPOSTS[0]).cost : q.need;
  if (!reqObj) return [];
  return Object.entries(reqObj).map(([id, need]) => {
    const have = countTotal(state, id);
    const left = Math.max(0, need - have);
    const it = ITEMS[id];
    return { id, name: it ? it.name : id, icon: it ? it.icon : '📦', need, have, left };
  });
}

function checkQuests() {
  while (state.questStep < QUESTS.length) {
    const q = QUESTS[state.questStep];
    if (q.done()) {
      q.reward();
      sfx.quest();
      toast(`✅ Выполнено: ${q.title}! Награда: ${q.rewardText}`);
      addPopup(state.player.x, state.player.y - 1.3, `Цель! ${q.rewardText}`, '#ffe58f');
      state.questStep++;
    } else {
      break;
    }
  }
  const qt = document.getElementById('quest-title');
  const qd = document.getElementById('quest-desc');
  const qp = document.getElementById('quest-progress');
  if (!qt || !qd || !qp) return;
  if (state.questStep >= QUESTS.length) {
    qt.textContent = '🎉 Остров освоен!';
    qd.textContent = '';
    qp.innerHTML = '';
  } else {
    const q = QUESTS[state.questStep];
    qt.textContent = `🎯 ${q.title}`;
    qd.textContent = typeof q.desc === 'function' ? q.desc() : q.desc;
    qp.textContent = q.progress();
  }
}

document.getElementById('quest-tracker').onclick = () => {
  const q = QUESTS[state.questStep];
  if (!q) { toast('Все цели выполнены! Можно свободно обустраивать остров.'); return; }
  activeTab = 'quest';
  resetInputState();
  overlay.classList.add('open');
  window.UILayout?.setMenuOpen(true);
  panelTitle.textContent = `🎯 ${q.title}`;
  const descText = typeof q.desc === 'function' ? q.desc() : q.desc;
  const hintText = typeof q.hint === 'function' ? q.hint() : q.hint;
  const mats = getQuestMaterials(q);
  const matsHtml = mats.length
    ? `<div style="margin-top:10px;"><b>Необходимые материалы:</b></div>
       <div class="tile-grid" style="margin-top:6px;">
         ${mats.map(m => `
           <div class="item-tile">
             <span class="item-tile-qty">${m.have}/${m.need}</span>
             <div class="item-tile-icon">${m.icon}</div>
             <div class="item-tile-name">${m.name}</div>
             <div class="item-tile-weight">${m.left === 0 ? '✅ Готово' : `Осталось: ${m.left}`}</div>
           </div>`).join('')}
       </div>`
    : '';
  panelBody.innerHTML = `
    <div class="card">
      <div class="card-title">${descText}</div>
      <div class="card-sub">${hintText}</div>
      <div class="card-sub">Прогресс: <b>${q.progress()}</b> · Награда: <b>${q.rewardText}</b></div>
    </div>
    ${matsHtml}
  `;
};

// ---------- ОБУЧЕНИЕ НА 2 МИНУТЫ И НАСТРОЙКИ ----------
function getTutorialSteps() {
  if (isCoarsePointer()) {
    return [
      { maxT: 120, minT: 95, title: '📘 Шаг 1/5 · Движение', text: 'Используй джойстик слева, 🏃 для бега или двойное касание по объекту.' },
      { maxT: 95, minT: 70, title: '📘 Шаг 2/5 · Добыча ресурсов', text: 'Подойди к дереву, кусту или камню и нажми ✊. Следи за весом рюкзака и энергией!' },
      { maxT: 70, minT: 45, title: '📘 Шаг 3/5 · Костёр и еда', text: 'Подойди к костру и нажми ✊ для отдыха. Кровать в Доме восстанавливает силы быстрее.' },
      { maxT: 45, minT: 20, title: '📘 Шаг 4/5 · Постройки', text: 'Взаимодействовать с Домом, Складом, Верстаком, Печью и Менялой можно только вплотную через ✊.' },
      { maxT: 20, minT: 0, title: '📘 Шаг 5/5 · Ночь и цель', text: 'Ночью энергия тает быстрее, а вне базы ходят звери. Цель: улучши Дом до Ур.5 и подай «Радиосигнал»!' },
    ];
  }
  return [
    { maxT: 120, minT: 95, title: '📘 Шаг 1/5 · Движение', text: `Двигайся: ${primaryKey('up')}/${primaryKey('left')}/${primaryKey('down')}/${primaryKey('right')}. Бег: удерживай ${primaryKey('run')}. Колесо мыши — зум.` },
    { maxT: 95, minT: 70, title: '📘 Шаг 2/5 · Добыча ресурсов', text: `Подойди к дереву, кусту или камню и нажми ${primaryKey('mine')}. Следи за весом рюкзака и энергией!` },
    { maxT: 70, minT: 45, title: '📘 Шаг 3/5 · Костёр и еда', text: `Подойди к костру и нажми ${primaryKey('interact')} для отдыха. Кровать в Доме восстанавливает силы быстрее.` },
    { maxT: 45, minT: 20, title: '📘 Шаг 4/5 · Постройки', text: `Взаимодействовать с Домом, Складом, Верстаком, Печью и Менялой можно только вплотную через ${primaryKey('interact')}.` },
    { maxT: 20, minT: 0, title: '📘 Шаг 5/5 · Ночь и цель', text: `Ночью включай фонарь (${primaryKey('lantern')}) и беги на ${primaryKey('run')}. Цель: улучши Дом до Ур.5 и подай «Радиосигнал»!` },
  ];
}

let tutRemaining = state.tutorialDone ? 0 : 120;
const tutBanner = document.getElementById('tutorial-banner');
const tutTitle = document.getElementById('tut-step-title');
const tutTimer = document.getElementById('tut-timer');
const tutText = document.getElementById('tut-text');

document.getElementById('tut-skip').onclick = () => {
  tutRemaining = 0;
  state.tutorialDone = true;
  tutBanner.style.display = 'none';
  document.body.classList.remove('tut-active');
  safeSave();
  toast('Обучение пропущено. Его можно снова включить в настройках ⚙️.');
};

function updateTutorial(dt) {
  if (tutRemaining <= 0) {
    tutBanner.style.display = 'none';
    document.body.classList.remove('tut-active');
    return;
  }
  tutRemaining = Math.max(0, tutRemaining - dt);
  tutBanner.style.display = 'block';
  document.body.classList.add('tut-active');
  if (tutTimer) tutTimer.style.display = 'none';
  const steps = getTutorialSteps();
  const step = steps.find(st => tutRemaining <= st.maxT && tutRemaining > st.minT) || steps[steps.length - 1];
  tutTitle.textContent = step.title;
  tutText.textContent = step.text;
  if (tutRemaining <= 0) {
    state.tutorialDone = true;
    document.body.classList.remove('tut-active');
    safeSave();
    toast('Обучение завершено! Удачи на острове!');
  }
}

function openSettings() {
  activeTab = 'settings';
  resetInputState();
  overlay.classList.add('open');
  window.UILayout?.setMenuOpen(true);
  panelTitle.textContent = '⚙️ Настройки игры';

  const kbRows = Object.keys(ACTION_LABELS).map(act => {
    const p0 = controls[act][0];
    const p1 = controls[act][1];
    const l0 = rebindTarget && rebindTarget.action === act && rebindTarget.slot === 0 ? 'Нажмите клавишу…' : formatCode(p0);
    const l1 = rebindTarget && rebindTarget.action === act && rebindTarget.slot === 1 ? 'Нажмите клавишу…' : formatCode(p1);
    const c0 = rebindTarget && rebindTarget.action === act && rebindTarget.slot === 0 ? 'kb-btn listening' : 'kb-btn';
    const c1 = rebindTarget && rebindTarget.action === act && rebindTarget.slot === 1 ? 'kb-btn listening' : 'kb-btn';
    return `<div class="kb-row">
      <span>${ACTION_LABELS[act]}</span>
      <button class="${c0}" data-rebind="${act}" data-slot="0">${l0}</button>
      <button class="${c1}" data-rebind="${act}" data-slot="1">${l1}</button>
    </div>`;
  }).join('');

  const { min: zMin, max: zMax } = getZoomLimits();
  cam.zoom = clampCamZoom(cam.zoom);
  panelBody.innerHTML = `
    <div class="card" style="margin-bottom:10px;">
      <div class="card-title">🎥 Масштаб камеры</div>
      <div class="row">
        <input id="set-zoom" type="range" min="${zMin}" max="${zMax}" step="0.05" value="${cam.zoom.toFixed(2)}" style="flex:1;" />
        <b id="set-zoom-val">${Math.round(cam.zoom * 100)}%</b>
      </div>
    </div>
    <div class="card" style="margin-bottom:10px;">
      <div class="card-title">🔊 Звуки</div>
      <div class="row">
        <button class="btn ${sfx.enabled ? 'green' : ''}" id="btn-toggle-sfx">${sfx.enabled ? 'Звук: Вкл' : 'Звук: Выкл'}</button>
      </div>
    </div>
    <div id="controls-section" class="card" style="margin-bottom:10px;">
      <div class="row" style="justify-content:space-between;">
        <div class="card-title">⌨️ Управление</div>
        <button class="btn" id="btn-reset-controls" style="font-size:10px;padding:4px 8px;">Вернуть по умолчанию</button>
      </div>
      <div class="card-sub">Escape — отмена, Delete — очистить.</div>
      <div class="kb-grid">${kbRows}</div>
    </div>
    <div class="card" style="margin-bottom:10px;">
      <div class="card-title">🎛️ Настройка экрана</div>
      <div class="card-sub">Перетащите любые элементы интерфейса (жизни, цель, пояс, кнопки, джойстик) туда, где вам удобно.</div>
      <div class="row">
        <button class="btn gold" id="btn-hud-edit">Настроить интерфейс (HUD)</button>
        <button class="btn" id="btn-hud-reset">↺ Сбросить</button>
      </div>
    </div>
    <div class="card" style="margin-bottom:10px;">
      <div class="card-title">📘 Обучение</div>
      <div class="card-sub">Пошаговое обучение основным механикам.</div>
      <div class="row">
        <button class="btn green" id="btn-replay-tut">Запустить обучение</button>
      </div>
    </div>
    <div class="card">
      <div class="card-title">🔄 Рестарт игры</div>
      <div class="card-sub">Сбросить прогресс (настройки клавиш и звука сохранятся).</div>
      <div class="row">
        <button class="btn danger" id="btn-restart-game">Начать заново</button>
      </div>
    </div>
  `;
  const zInput = document.getElementById('set-zoom');
  const zVal = document.getElementById('set-zoom-val');
  zInput.oninput = () => {
    cam.zoom = parseFloat(zInput.value);
    zVal.textContent = `${Math.round(cam.zoom * 100)}%`;
  };
  document.getElementById('btn-toggle-sfx').onclick = () => {
    sfx.setEnabled(!sfx.enabled);
    if (sfx.enabled) sfx.ui();
    openSettings();
  };
  const rcBtn = document.getElementById('btn-reset-controls');
  if (rcBtn) rcBtn.onclick = () => {
    controls = structuredClone(DEFAULT_CONTROLS);
    saveControls();
    rebindTarget = null;
    toast('Управление сброшено по умолчанию.');
    openSettings();
  };
  panelBody.querySelectorAll('[data-rebind]').forEach(btn => {
    btn.onclick = () => {
      rebindTarget = { action: btn.dataset.rebind, slot: parseInt(btn.dataset.slot, 10) };
      openSettings();
    };
  });
  document.getElementById('btn-hud-edit').onclick = () => {
    openTab('world');
    if (window.UILayout?.openEditor) {
      window.UILayout.openEditor();
    } else {
      enterHudEditMode();
    }
  };
  document.getElementById('btn-hud-reset').onclick = () => {
    resetHudLayout();
    toast('Расположение элементов сброшено.');
  };
  document.getElementById('btn-replay-tut').onclick = () => {
    tutRemaining = 120;
    state.tutorialDone = false;
    openTab('world');
    toast('Обучение запущено!');
  };
  document.getElementById('btn-restart-game').onclick = () => {
    showConfirm('Начать заново?', 'Весь прогресс будет сброшен, кэш очищен. Настройки клавиш и звука сохранятся.', async () => {
      isResetting = true;
      try { localStorage.removeItem(SAVE_KEY); } catch {}
      try {
        if ('caches' in window) {
          const keys = await caches.keys();
          await Promise.all(keys.map(k => caches.delete(k)));
        }
      } catch {}
      location.replace(`${location.pathname}?t=${Date.now()}`);
    });
  };
}
document.getElementById('btn-settings').onclick = openSettings;

// ---------- НАСТРОЙКА РАСПОЛОЖЕНИЯ HUD (DRAG, МАСШТАБ, ПРОЗРАЧНОСТЬ, СКРЫТИЕ) ----------
const HUD_LAYOUT_KEY = 'island_refuge_hud_layout_v1';
const HUD_LABELS = {
  'hud-left': 'Жизни / Энергия',
  'hud-right': 'Карта / Кнопки',
  'hud-stats': 'Монеты / Рюкзак',
  'quest-tracker': 'Цель',
  'hud-bottom': 'Пояс',
  'mobile-actions': 'Кнопки',
  'joystick-zone': 'Джойстик',
};
const HUD_IDS = Object.keys(HUD_LABELS);
let hudLayout = {};
let hudEditActive = false;
let selectedHudId = 'quest-tracker';

function loadHudLayout() {
  try {
    const raw = localStorage.getItem(HUD_LAYOUT_KEY);
    hudLayout = raw ? JSON.parse(raw) : {};
  } catch {
    hudLayout = {};
  }
}

function saveHudLayout() {
  try { localStorage.setItem(HUD_LAYOUT_KEY, JSON.stringify(hudLayout)); } catch {}
}

function applyHudLayout() {
  for (const id of HUD_IDS) {
    const el = document.getElementById(id);
    if (!el) continue;
    const cfg = hudLayout[id] || {};
    if (Number.isFinite(cfg.left) && Number.isFinite(cfg.top)) {
      el.style.left = `${Math.max(0, Math.min(window.innerWidth - 40, cfg.left))}px`;
      el.style.top = `${Math.max(0, Math.min(window.innerHeight - 40, cfg.top))}px`;
      el.style.right = 'auto';
      el.style.bottom = 'auto';
      el.style.transform = '';
    } else {
      el.style.left = '';
      el.style.top = '';
      el.style.right = '';
      el.style.bottom = '';
      el.style.transform = '';
    }
    const scale = Number.isFinite(cfg.scale) ? cfg.scale : 1;
    if (scale !== 1) {
      el.style.transformOrigin = Number.isFinite(cfg.left) ? 'top left' : 'center bottom';
      const baseTx = (!Number.isFinite(cfg.left) && id === 'hud-bottom') ? 'translateX(-50%) ' : '';
      el.style.transform = `${baseTx}scale(${scale})`;
    } else if (Number.isFinite(cfg.left)) {
      el.style.transform = 'none';
    }
    el.style.opacity = Number.isFinite(cfg.opacity) ? String(cfg.opacity) : '';
    el.classList.toggle('hud-hidden', !!cfg.hidden);
    el.classList.toggle('hud-selected', hudEditActive && id === selectedHudId);
  }
}

function resetHudLayout() {
  hudLayout = {};
  try { localStorage.removeItem(HUD_LAYOUT_KEY); } catch {}
  applyHudLayout();
  syncHudEditControls();
}

function syncHudEditControls() {
  const lbl = document.getElementById('hud-edit-name');
  const sIn = document.getElementById('hud-edit-scale');
  const oIn = document.getElementById('hud-edit-opacity');
  if (!lbl || !sIn || !oIn) return;
  const cfg = hudLayout[selectedHudId] || {};
  lbl.textContent = HUD_LABELS[selectedHudId] || selectedHudId;
  sIn.value = String(Number.isFinite(cfg.scale) ? cfg.scale : 1);
  oIn.value = String(Number.isFinite(cfg.opacity) ? cfg.opacity : 1);
  const sVal = document.getElementById('hud-edit-scale-val');
  const oVal = document.getElementById('hud-edit-opacity-val');
  if (sVal) sVal.textContent = `${Math.round(parseFloat(sIn.value) * 100)}%`;
  if (oVal) oVal.textContent = `${Math.round(parseFloat(oIn.value) * 100)}%`;
}

function ensureHudEditBar() {
  let bar = document.getElementById('hud-edit-bar');
  if (bar) return bar;
  bar = document.createElement('div');
  bar.id = 'hud-edit-bar';
  bar.className = 'wood-panel';
  bar.innerHTML = `
    <div class="hud-edit-row">
      <span id="hud-edit-name" style="color:var(--gold);">Цель</span>
      <button class="btn danger" id="hud-edit-hide" style="padding:3px 8px;min-height:28px;">🙈 Скрыть</button>
      <button class="btn" id="hud-edit-showall" style="padding:3px 8px;min-height:28px;">👁 Все</button>
    </div>
    <div class="hud-edit-row">
      <label>Размер <input id="hud-edit-scale" type="range" min="0.5" max="1.3" step="0.05" value="1"> <span id="hud-edit-scale-val">100%</span></label>
      <label>Прозр. <input id="hud-edit-opacity" type="range" min="0.25" max="1" step="0.05" value="1"> <span id="hud-edit-opacity-val">100%</span></label>
    </div>
    <div class="hud-edit-row">
      <button class="btn green" id="hud-edit-done" style="padding:4px 10px;min-height:30px;">✅ Готово</button>
      <button class="btn" id="hud-edit-reset" style="padding:4px 10px;min-height:30px;">↺ Сброс</button>
    </div>`;
  document.body.appendChild(bar);
  document.getElementById('hud-edit-scale').oninput = (e) => {
    hudLayout[selectedHudId] = { ...(hudLayout[selectedHudId] || {}), scale: parseFloat(e.target.value) };
    applyHudLayout();
    syncHudEditControls();
  };
  document.getElementById('hud-edit-opacity').oninput = (e) => {
    hudLayout[selectedHudId] = { ...(hudLayout[selectedHudId] || {}), opacity: parseFloat(e.target.value) };
    applyHudLayout();
    syncHudEditControls();
  };
  document.getElementById('hud-edit-hide').onclick = () => {
    hudLayout[selectedHudId] = { ...(hudLayout[selectedHudId] || {}), hidden: true };
    applyHudLayout();
    toast(`Скрыто: ${HUD_LABELS[selectedHudId]}. Нажмите «👁 Все» чтобы вернуть.`);
  };
  document.getElementById('hud-edit-showall').onclick = () => {
    for (const id of HUD_IDS) {
      if (hudLayout[id]) hudLayout[id].hidden = false;
    }
    applyHudLayout();
    toast('Все блоки снова показаны.');
  };
  document.getElementById('hud-edit-done').onclick = exitHudEditMode;
  document.getElementById('hud-edit-reset').onclick = () => {
    resetHudLayout();
    toast('Позиции и настройки сброшены.');
  };
  return bar;
}

function enterHudEditMode() {
  ensureHudEditBar();
  hudEditActive = true;
  document.body.classList.add('hud-edit-mode');
  applyHudLayout();
  syncHudEditControls();
  resetInputState();
  toast('Нажмите на блок, чтобы изменить размер, прозрачность или скрыть его.');
}

function exitHudEditMode() {
  hudEditActive = false;
  activeHudDrag = null;
  document.body.classList.remove('hud-edit-mode');
  applyHudLayout();
  saveHudLayout();
  toast('Настройки экрана сохранены!');
}

let activeHudDrag = null;
for (const id of HUD_IDS) {
  const el = document.getElementById(id);
  if (!el) continue;
  el.addEventListener('pointerdown', (e) => {
    if (!hudEditActive) return;
    e.preventDefault();
    e.stopPropagation();
    selectedHudId = id;
    applyHudLayout();
    syncHudEditControls();
    const rect = el.getBoundingClientRect();
    activeHudDrag = { id, el, dx: e.clientX - rect.left, dy: e.clientY - rect.top };
    el.setPointerCapture?.(e.pointerId);
  });
  el.addEventListener('pointermove', (e) => {
    if (!hudEditActive || !activeHudDrag || activeHudDrag.id !== id) return;
    e.preventDefault();
    const left = Math.max(0, Math.min(window.innerWidth - 40, e.clientX - activeHudDrag.dx));
    const top = Math.max(0, Math.min(window.innerHeight - 40, e.clientY - activeHudDrag.dy));
    hudLayout[id] = { ...(hudLayout[id] || {}), left, top };
    applyHudLayout();
  });
  el.addEventListener('pointerup', () => {
    if (activeHudDrag && activeHudDrag.id === id) activeHudDrag = null;
  });
  el.addEventListener('pointercancel', () => {
    if (activeHudDrag && activeHudDrag.id === id) activeHudDrag = null;
  });
}

loadHudLayout();
applyHudLayout();

const CAT_NAMES = {
  res: 'Ресурс',
  mat: 'Материал / полуфабрикат',
  food: 'Еда / восстановление',
  buff: 'Усиление / бафф',
  gear: 'Снаряжение',
  upgrade: 'Улучшение',
  tool: 'Инструмент',
  armor: 'Броня',
  final: 'Деталь спасения',
};

const ITEM_SOURCES = {
  wood: 'Сосна (Берег, Сосновая роща), Болотная сосна, Лесной аванпост',
  twig: 'Доп. ресурс с Сосны (Берег, Сосновая роща)',
  resin: 'Редкий доп. ресурс с Сосны (Сосновая роща)',
  berries: 'Ягодный куст (Берег, Сосновая роща), Грядка',
  fiber: 'Доп. ресурс с Ягодного куста и Болотных трав',
  herb: 'Болотные травы (Туманные болота), доп. ресурс с Грядки',
  stone: 'Камни (Берег, Карьер), доп. ресурс с Угольного пласта',
  coal: 'Угольный пласт (кирка Ур.1+), доп. ресурс с Железной жилы',
  copper_ore: 'Медная жила (Карьер), Карьерный аванпост, бартер',
  iron_ore: 'Железная жила (Карьер, кирка Ур.2+), бартер',
  clay: 'Залежь глины (Туманные болота)',
  moss: 'Болотная сосна и Залежь глины (Туманные болота)',
  spore: 'Светящиеся споры (Туманные болота)',
  sulfur: 'Доп. ресурс со Светящихся спор (Туманные болота)',
  fish: 'Причал и лодка (справа внизу, нужен 1 своб. слот)',
  shell: 'Ракушки на берегу',
  sand: 'Берег (песчаные кучи)',
  gold_ore: 'Золотая жила (Скалистый утёс, кирка Ур.2+)',
  mineral: 'Редкий доп. ресурс с Золотой жилы (Скалистый утёс)',
  sample: 'Научный контейнер (Скалистый утёс, кирка Ур.1+)',
  relic_iron: 'Лабораторный блокпост (Скалистый утёс)',
  scrap: 'Заброшенный город',
  electronics: 'Заброшенный город',
  battery: 'Заброшенный город',
  hide: 'Добыча со зверей (волк, кабан, краб)',
  mushroom: 'Грибы (Сосновая роща)',
};

let prevTabBeforeInfo = null;

function resetPanelScroll() {
  const pc = document.getElementById('panel-card');
  if (pc) pc.scrollTop = 0;
}

function openItemInfo(itemId) {
  const it = ITEMS[itemId];
  if (!it) return;
  if (activeTab !== 'info' && activeTab !== 'world') prevTabBeforeInfo = activeTab;
  const recs = RECIPES.filter(r => r.out === itemId);
  const usedIn = RECIPES.filter(r => r.in && r.in[itemId]);
  const selfSource = ITEM_SOURCES[itemId];
  const recHtml = recs.length
    ? recs.map(r => {
        const st = STATIONS.find(s => s.id === r.station);
        const stLabel = st ? `${st.icon} ${st.name} (Дом Ур.${st.houseReq})` : r.station;
        const ingRows = Object.entries(r.in).map(([k, v]) => {
          const have = countTotal(state, k);
          const src = ITEM_SOURCES[k];
          return `<div class="card-sub" style="margin-top:4px;">${ITEMS[k]?.icon || ''} <b>${ITEMS[k]?.name || k}: ${have}/${v}</b>${src ? `<br><span style="opacity:0.85;">↳ Где добыть: ${src}</span>` : ''}</div>`;
        }).join('');
        return `<div class="card"><div class="card-title">🛠️ Крафт: ${stLabel}</div>
          <div class="card-sub">Выход: ×${r.qty} · Время: ${r.time}с</div>
          ${ingRows}</div>`;
      }).join('')
    : `<div class="card"><div class="card-title">📍 Где добыть</div><div class="card-sub">${selfSource || 'Добывается в мире, на грядке, причале или через бартер/аванпосты.'}</div></div>`;
  const usedHtml = usedIn.length
    ? `<div class="card" style="margin-top:8px;"><div class="card-title">🔗 Используется в рецептах</div>
        <div class="card-sub">${usedIn.map(r => `${ITEMS[r.out]?.icon || ''} ${ITEMS[r.out]?.name || r.out}`).join(' · ')}</div></div>`
    : '';
  const techEntry = TECH_TREE.find(t => t.id === itemId);
  const benefitParts = [];
  if (it.heal || it.energy) benefitParts.push(`❤️ +${it.heal || 0} · ⚡ +${it.energy || 0}`);
  if (it.regenSec && it.regenRate) benefitParts.push(`Реген: +${it.regenRate} ⚡/сек на ${it.regenSec}с`);
  if (it.buffDiscount && it.buffSec) benefitParts.push(`Бафф: −${Math.round(it.buffDiscount * 100)}% энергии на ${it.buffSec}с`);
  if (it.mineDiscount) benefitParts.push(`Добыча: −${Math.round(it.mineDiscount * 100)}% энергии`);
  if (it.atkDiscount) benefitParts.push(`Атака: −${Math.round(it.atkDiscount * 100)}% энергии`);
  if (itemId === 'campfire_kettle') benefitParts.push('Отдых у костра: +25% быстрее (20 → 16с)');
  const extra = benefitParts.length ? `<div class="card-sub"><b>Эффект:</b> ${benefitParts.join(' · ')}</div>` : '';
  const techInfoHtml = techEntry ? `<div class="card-sub" style="margin-top:4px;">💡 <b>Польза:</b> ${techEntry.desc}</div>` : '';
  const isTrackedCraft = state.trackedGoal && state.trackedGoal.type === 'craft' && state.trackedGoal.id === itemId;
  const trackCraftBtn = recs.length
    ? `<div style="margin-top:8px;"><button class="btn ${isTrackedCraft ? 'gold' : 'green'}" id="btn-track-craft">${isTrackedCraft ? '✕ Не вести к крафту' : '🧭 Вести к крафту'}</button></div>`
    : '';
  activeTab = 'info';
  resetInputState();
  overlay.classList.add('open');
  resetPanelScroll();
  panelTitle.textContent = `ℹ️ ${it.icon} ${it.name}`;
  panelBody.innerHTML = `
    <div class="card" style="margin-bottom:10px;">
      <div class="card-title">${it.icon} ${it.name}</div>
      <div class="card-sub">Тип: <b>${CAT_NAMES[it.cat] || 'Предмет'}</b> · Вес: <b>${(it.weight / 1000).toFixed(2)} кг</b> · Цена: <b>${it.value}🪙</b></div>
      <div class="card-sub">В рюкзаке: <b>${countInInventory(state, itemId)}</b> · На складе: <b>${state.storage[itemId] || 0}</b></div>
      ${extra}
      ${techInfoHtml}
      ${trackCraftBtn}
    </div>
    ${recHtml}
    ${usedHtml}
  `;
  const tcBtn = document.getElementById('btn-track-craft');
  if (tcBtn) tcBtn.onclick = () => {
    if (isTrackedCraft) {
      state.trackedGoal = null;
      toast('Стрелка снова ведёт по основному квесту.');
    } else {
      const targetQty = countTotal(state, itemId) + 1;
      state.trackedGoal = { type: 'craft', id: itemId, qty: targetQty };
      toast(`Стрелка ведёт к крафту: ${it.icon} ${it.name}!`);
    }
    openItemInfo(itemId);
  };
}

function openGuideModal() {
  activeTab = 'guide';
  resetInputState();
  overlay.classList.add('open');
  window.UILayout?.setMenuOpen(true);
  panelTitle.textContent = 'ℹ️ Справочник новичка';
  panelBody.innerHTML = `
    <div class="grid-cards">
      <div class="card">
        <div class="card-title">🎮 Управление</div>
        <div class="card-sub"><b>WASD</b> / джойстик — движение<br><b>Пробел</b> — добыча дерева, камня, ягод (несколько ударов)<br><b>E</b> / ✊ — действие у объекта<br><b>F</b> — фонарь ночью · <b>Shift</b> — бег</div>
      </div>
      <div class="card">
        <div class="card-title">🏠 Что есть на базе</div>
        <div class="card-sub"><b>Костёр</b> — отдых (HP и энергия)<br><b>Дом</b> — кровать, мебель и улучшение до Ур.5<br><b>Склад</b> — хранение ресурсов без лимита веса<br><b>Верстак / Печь</b> — крафт предметов (очередь уходит на склад)</div>
      </div>
      <div class="card">
        <div class="card-title">🎣 Рыба, рынок и цели</div>
        <div class="card-sub"><b>Причал</b> (справа внизу) — рыбалка (нужен 1 свободный слот)<br><b>Меняла / Лодочник</b> — обмен, продажа (комиссия 13%, 36с) и заказы<br><b>Мини-карта</b> — клик для бесплатного телепорта домой</div>
      </div>
      <div class="card">
        <div class="card-title">💡 Кнопка «i» на предметах</div>
        <div class="card-sub">Нажимайте жёлтый кружок <b>i</b> рядом с любым рецептом, чтобы узнать, <b>где предмет берётся, из чего крафтится и зачем нужен</b>.</div>
      </div>
    </div>
  `;
}

const infoBtnEl = document.getElementById('btn-info');
if (infoBtnEl) infoBtnEl.onclick = openGuideModal;

function isTechLocked(itemId) {
  const t = TECH_TREE.find(x => x.id === itemId);
  if (!t) return null;
  const unlocked = Array.isArray(state.unlockedTech) && state.unlockedTech.includes(itemId);
  return unlocked ? null : t;
}

function openTechModal() {
  activeTab = 'tech';
  resetInputState();
  overlay.classList.add('open');
  window.UILayout?.setMenuOpen(true);
  if (!Array.isArray(state.unlockedTech)) state.unlockedTech = [];
  const branches = [...new Set(TECH_TREE.map(t => t.branch))];
  const doneCount = TECH_TREE.filter(t => state.unlockedTech.includes(t.id)).length;
  panelTitle.textContent = `🧪 Ветка изучения (${doneCount}/${TECH_TREE.length}) · 🪙 ${state.coins}`;

  const sectionsHtml = branches.map(branch => {
    const nodes = TECH_TREE.filter(t => t.branch === branch);
    const cards = nodes.map(t => {
      const unlocked = state.unlockedTech.includes(t.id);
      const canBuy = state.coins >= t.cost;
      return `<div class="card">
        <div class="card-title">${t.icon} ${t.name} <button class="info-btn" data-info-item="${t.id}" title="О предмете и рецепте">i</button></div>
        <div class="card-sub">Станция: <b>${t.station}</b></div>
        <div class="card-sub">${t.desc}</div>
        ${unlocked
          ? `<button class="btn green" disabled>✅ Изучено</button>`
          : `<button class="btn gold" data-unlock-tech="${t.id}" ${canBuy ? '' : 'disabled'}>Изучить за ${t.cost}🪙</button>`}
      </div>`;
    }).join('');
    return `<div style="margin:10px 0 6px;"><b>▸ ${branch}</b></div><div class="grid-cards">${cards}</div>`;
  }).join('');

  panelBody.innerHTML = `
    <div class="card-sub" style="margin-bottom:6px;">Изучайте рецепты за монеты, чтобы открывать их создание на станциях. Нажмите <b>i</b> для просмотра нужных ресурсов.</div>
    ${sectionsHtml}
  `;

  panelBody.querySelectorAll('[data-info-item]').forEach(b => {
    b.onclick = () => openItemInfo(b.dataset.infoItem);
  });
  panelBody.querySelectorAll('[data-unlock-tech]').forEach(b => {
    b.onclick = () => {
      const t = TECH_TREE.find(x => x.id === b.dataset.unlockTech);
      if (!t || state.unlockedTech.includes(t.id)) return;
      if (state.coins < t.cost) { toast('Недостаточно монет для изучения!'); return; }
      state.coins -= t.cost;
      state.unlockedTech.push(t.id);
      sfx.quest();
      toast(`Изучено: ${t.icon} ${t.name}! Теперь доступно в крафте.`);
      updateHud();
      openTechModal();
    };
  });
}

const techBtnEl = document.getElementById('btn-tech');
if (techBtnEl) techBtnEl.onclick = openTechModal;

const BELT_CATS = new Set(['tool', 'food', 'buff', 'armor', 'gear']);
function canGoOnBelt(itemId) {
  const it = ITEMS[itemId];
  return !!(it && BELT_CATS.has(it.cat));
}

function assignToBelt(itemId, slotIndex) {
  if (!ITEMS[itemId] || slotIndex < 0 || slotIndex >= state.hotbar.length) return;
  if (!canGoOnBelt(itemId)) {
    toast('Ресурсы и материалы нельзя вешать на пояс!');
    return;
  }
  const existingIdx = state.hotbar.indexOf(itemId);
  if (existingIdx !== -1 && existingIdx !== slotIndex) {
    const tmp = state.hotbar[slotIndex];
    state.hotbar[slotIndex] = itemId;
    state.hotbar[existingIdx] = tmp;
  } else {
    state.hotbar[slotIndex] = itemId;
  }
  state.selectedHotbar = slotIndex;
  toast(`${ITEMS[itemId].icon} ${ITEMS[itemId].name} → слот ${slotIndex + 1} пояса`);
  updateHud();
  if (activeTab === 'backpack') openBackpack();
}

function openBackpack() {
  activeTab = 'backpack';
  overlay.classList.add('open');
  window.UILayout?.setMenuOpen(true);
  document.body.classList.add('backpack-open');
  const limits = getBackpackLimits(state);
  const wKg = (getInventoryWeight(state) / 1000).toFixed(1);
  const maxKg = (limits.maxWeight / 1000).toFixed(0);
  const slots = getInventorySlotsUsed(state);
  panelTitle.textContent = `🎒 Рюкзак (${slots}/${limits.maxSlots} слотов · ${wKg}/${maxKg} кг)`;

  const tiles = state.inventory.filter(s => !isOnBelt(state, s.id)).map(s => {
    const it = ITEMS[s.id];
    if (!it) return '';
    const stackKg = ((it.weight * s.qty) / 1000).toFixed(1);
    const beltAllowed = canGoOnBelt(s.id);
    const useBtn = (it.cat === 'food' || it.cat === 'buff')
      ? `<button class="btn green" data-bp-use="${s.id}" title="+${it.heal || 0} HP / +${it.energy || 0} ⚡">${it.cat === 'buff' ? 'Применить' : 'Съесть'}</button>`
      : s.id === 'lantern'
        ? `<button class="btn gold" data-bp-use="${s.id}">${state.player.lanternOn ? 'Выкл.' : 'Вкл.'}</button>`
        : '';
    const beltBtn = beltAllowed
      ? `<button class="btn gold" data-bp-belt="${s.id}" title="Поместить в выбранный слот пояса">На пояс</button>`
      : '';
    const dropBtn = (it.cat !== 'tool' && it.cat !== 'armor')
      ? `<button class="btn danger" data-bp-drop="${s.id}">Выбросить</button>`
      : '';
    return `<div class="item-tile" ${beltAllowed ? `draggable="true" data-drag-item="${s.id}"` : ''}>
      <span class="item-tile-qty">×${s.qty}</span>
      <div class="item-tile-icon">${it.icon}</div>
      <div class="item-tile-name">${it.name}</div>
      <div class="item-tile-weight">${stackKg} кг</div>
      <div class="item-tile-actions">${useBtn}${beltBtn}${dropBtn}</div>
    </div>`;
  }).join('') || '<div class="card-sub">Рюкзак пуст</div>';

  panelBody.innerHTML = `<div class="card-sub" style="margin-bottom:8px;">Еду, инструменты и снаряжение можно перетянуть на пояс или нажать <b>«На пояс»</b> (в слот ${state.selectedHotbar + 1}). Ресурсы на пояс не вешаются.</div><div class="tile-grid">${tiles}</div>`;

  panelBody.querySelectorAll('[data-drag-item]').forEach(el => {
    el.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', el.dataset.dragItem);
      e.dataTransfer.effectAllowed = 'move';
    });
  });
  panelBody.querySelectorAll('[data-bp-belt]').forEach(btn => {
    btn.onclick = () => assignToBelt(btn.dataset.bpBelt, state.selectedHotbar);
  });

  panelBody.querySelectorAll('[data-bp-use]').forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.bpUse;
      const it = ITEMS[id];
      if (!it) return;
      if ((it.cat === 'food' || it.cat === 'buff') && countInInventory(state, id) > 0) {
        removeFromInventory(state, id, 1);
        applyConsumableEffect(it);
        toast(`${it.cat === 'buff' ? 'Использовано' : 'Съедено'}: ${it.name}`);
      } else if (id === 'lantern') {
        toggleLantern();
      }
      updateHud();
      openBackpack();
    };
  });

  panelBody.querySelectorAll('[data-bp-drop]').forEach(btn => {
    btn.onclick = () => {
      const id = btn.dataset.bpDrop;
      const qty = countInInventory(state, id);
      if (qty > 0) {
        removeFromInventory(state, id, qty);
        state.droppedCrates.push({
          id: `crate_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          x: state.player.x + state.player.facing * 0.9,
          y: state.player.y + 0.3,
          items: { [id]: qty },
        });
        toast(`Выброшено в ящик: ${ITEMS[id].name} ×${qty}`);
      }
      updateHud();
      openBackpack();
    };
  });
}

document.getElementById('bag-text').onclick = openBackpack;

// ---------- HUD И ВКЛАДКИ ----------
function updateHud() {
  checkQuests();
  const p = state.player;
  document.getElementById('hp-fill').style.width = `${(p.hp / p.maxHp) * 100}%`;
  document.getElementById('hp-text').textContent = `HP ${Math.round(p.hp)}/${p.maxHp}`;
  document.getElementById('energy-fill').style.width = `${(p.energy / p.maxEnergy) * 100}%`;
  document.getElementById('energy-text').textContent = `⚡ ${Math.round(p.energy)}/${p.maxEnergy}`;

  const icon = state.timeOfDay > 0.85 || state.timeOfDay < 0.2 ? '🌙' : '☀';
  document.getElementById('day-badge').textContent = `${icon} День ${state.day}`;
  document.getElementById('biome-badge').textContent = BIOMES[getCurrentBiomeId()].name.split(' ')[0];
  document.getElementById('fps-badge').textContent = `${fpsVal} FPS`;
  document.getElementById('coins-text').textContent = `💰 ${state.coins}`;

  const limits = getBackpackLimits(state);
  const wKg = (getInventoryWeight(state) / 1000).toFixed(1);
  const maxKg = (limits.maxWeight / 1000).toFixed(0);
  const slots = getInventorySlotsUsed(state);
  const bagEl = document.getElementById('bag-text');
  bagEl.textContent = `🎒 ${slots}/${limits.maxSlots} · ${wKg}/${maxKg} кг`;
  const over = getInventoryWeight(state) > limits.maxWeight;
  bagEl.className = over ? 'overload' : '';
  document.getElementById('btn-drop-heavy').style.display = over ? 'block' : 'none';

  // Пояс быстрого доступа
  const hb = document.getElementById('hotbar');
  hb.title = 'Пояс быстрого доступа (1–6)';
  hb.innerHTML = '';
  state.hotbar.forEach((itemId, i) => {
    const it = ITEMS[itemId];
    const qty = countInInventory(state, itemId);
    const lanternActive = itemId === 'lantern' && state.player.lanternOn && (state.player.lanternFuel ?? 100) > 0;
    const fuelPct = Math.round(state.player.lanternFuel ?? 100);
    const slot = document.createElement('div');
    slot.className = `hotbar-slot ${qty > 0 ? 'has-item' : 'empty'} ${i === state.selectedHotbar ? 'active' : ''} ${lanternActive ? 'lantern-on' : ''}`;
    slot.draggable = true;
    if (it) slot.title = itemId === 'lantern'
      ? `Фонарь (${fuelPct}% заряда, клавиша ${i + 1})`
      : qty > 0 ? `${it.name} ×${qty} (на поясе, клавиша ${i + 1})` : `${it.name} (нет в рюкзаке)`;
    const badge = itemId === 'lantern'
      ? `<span class="qty" style="font-size:8px;">${fuelPct}%</span>`
      : (qty > 0 ? `<span class="qty">${qty}</span>` : '');
    slot.innerHTML = `<span class="key">${i + 1}</span><span>${it ? it.icon : ''}</span>${badge}`;
    slot.onclick = () => useHotbarSlot(i);
    slot.addEventListener('dragstart', (e) => {
      e.dataTransfer.setData('text/plain', itemId);
      e.dataTransfer.effectAllowed = 'move';
    });
    slot.addEventListener('dragover', (e) => {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      slot.classList.add('drag-over');
    });
    slot.addEventListener('dragleave', () => slot.classList.remove('drag-over'));
    slot.addEventListener('drop', (e) => {
      e.preventDefault();
      slot.classList.remove('drag-over');
      const droppedId = e.dataTransfer.getData('text/plain');
      if (droppedId) assignToBelt(droppedId, i);
    });
    hb.appendChild(slot);
  });
}

const overlay = document.getElementById('panel-overlay');
const panelTitle = document.getElementById('panel-title');
const panelBody = document.getElementById('panel-body');

document.getElementById('panel-close').onclick = () => {
  document.body.classList.remove('backpack-open');
  if (activeTab === 'info' && prevTabBeforeInfo) {
    const back = prevTabBeforeInfo;
    prevTabBeforeInfo = null;
    if (back === 'tech') openTechModal();
    else openTab(back, true);
    resetPanelScroll();
    return;
  }
  prevTabBeforeInfo = null;
  openTab('world');
};
document.querySelectorAll('.tab-btn').forEach(btn => {
  btn.onclick = () => openTab(btn.dataset.tab);
});

function isNearInteract(types, dist = 3.2) {
  const p = state.player;
  for (const st of world.structures) {
    if (types.includes(st.interact) && Math.hypot(st.x - p.x, st.y - p.y) <= dist) return true;
  }
  return false;
}

function openTab(tab, force = false) {
  if (tab !== 'world' && !force) {
    if (tab === 'house' && !isNearInteract(['house'])) {
      toast(`Подойди к Дому и нажми ${actHint()}, чтобы войти.`);
      return;
    }
    if (tab === 'storage' && !isNearInteract(['storage'])) {
      toast(`Подойди к Складу-амбару и нажми ${actHint()}.`);
      return;
    }
    if (tab === 'craft' && !isNearInteract(['craft'])) {
      toast(`Подойди к Верстаку или Плавильне и нажми ${actHint()}.`);
      return;
    }
    if ((tab === 'market' || tab === 'orders') && !isNearInteract(['market', 'ferryman'])) {
      toast(`Подойди к Меняле или Лодочнику и нажми ${actHint()}.`);
      return;
    }
    if (tab === 'outposts') {
      const nearOp = OUTPOSTS.some(o => Math.hypot(o.x - state.player.x, o.y - state.player.y) <= 3.2);
      if (!nearOp) {
        toast(`Подойди к нужному Аванпосту и нажми ${actHint()}.`);
        return;
      }
    }
  }
  activeTab = tab;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.tab === tab));
  if (tab === 'world') {
    prevTabBeforeInfo = null;
    overlay.classList.remove('open');
    window.UILayout?.setMenuOpen(false);
    return;
  }
  if (tab !== 'info') prevTabBeforeInfo = null;
  resetInputState();
  overlay.classList.add('open');
  window.UILayout?.setMenuOpen(true);
  renderTab();
}

function renderTab() {
  if (activeTab === 'house') {
    const h = getHouseInfo(state);
    const next = HOUSE_LEVELS[state.houseLevel];
    panelTitle.textContent = `🏠 Дом: ${h.name} (Ур. ${h.level}/5)`;
    const canWin = state.houseLevel >= FINAL_REQUIREMENT.houseLevel &&
      Object.entries(FINAL_REQUIREMENT.items).every(([id, q]) => countTotal(state, id) >= q);

    panelBody.innerHTML = `
      <div class="card" style="margin-bottom:10px;">
        <div class="card-title">${h.name}</div>
        <div class="card-sub">${h.desc}</div>
        <div class="card-sub">Рюкзак: <b>${h.slots} слотов / ${(h.maxWeight / 1000).toFixed(0)} кг</b> · Склад: <b>${h.storageSlots} слотов</b></div>
        ${next ? (() => {
          const furnCount = state.furniture.length;
          const furnReq = next.reqFurn || 0;
          const furnOk = furnCount >= furnReq;
          return `
          <div class="card-sub">Улучшение до «${next.name}»: ${formatCost(next.cost)}</div>
          <div class="card-sub">Уют (предметы в «Жилье»): <b>${furnCount}/${furnReq}</b> ${furnOk ? '✅' : `(нужно ещё ${furnReq - furnCount})`}</div>
          <div class="row">
            <button class="btn green" id="btn-upgrade-house" ${canAfford(next.cost) && furnOk ? '' : 'disabled'}>Улучшить дом</button>
          </div>`;
        })() : `<div class="card-sub"><b>Максимальный уровень дома достигнут!</b></div>`}
        <div class="row" style="margin-top:6px;">
          <button class="btn green" id="btn-rest-bed">🛏️ Прилечь на кровать (10 сек)</button>
          <button class="btn gold" id="btn-rescue-signal" ${canWin ? '' : 'disabled'}>
            📡 Подать «Радиосигнал спасения» (${formatCost(FINAL_REQUIREMENT.items)})
          </button>
        </div>
        ${countTotal(state, 'leather_armor') > 0 ? `
          <div class="row">
            <button class="btn" id="btn-toggle-armor">
              🦺 Кожаная броня: ${state.player.armorEquipped ? 'Надета (+6 кг, -50% урон)' : 'Снята'}
            </button>
          </div>` : ''}
      </div>
      <div class="card">
        <div class="card-title">🐾 Комната «Жильё»</div>
        <canvas id="room-canvas" width="420" height="220"></canvas>
        <div class="row">
          ${FURNITURE_ITEMS.map(f => {
            const owned = state.furniture.some(x => x.id === f.id);
            return `<button class="btn" data-buy-furn="${f.id}" ${owned || state.coins < f.cost ? 'disabled' : ''}>${f.icon} ${f.name} (${owned ? 'Есть' : f.cost + '🪙'})</button>`;
          }).join('')}
        </div>
      </div>
    `;

    drawRoomCanvas();
    const upBtn = document.getElementById('btn-upgrade-house');
    if (upBtn) upBtn.onclick = () => {
      if (state.furniture.length < (next.reqFurn || 0)) {
        toast(`Сначала купите предметы для уюта (${state.furniture.length}/${next.reqFurn}).`);
        return;
      }
      if (consumeFromTotal(state, next.cost)) {
        state.houseLevel++;
        toast(`Дом улучшен до уровня ${state.houseLevel}!`);
        renderTab(); updateHud();
      }
    };
    const bedBtn = document.getElementById('btn-rest-bed');
    if (bedBtn) bedBtn.onclick = () => {
      restMode = 'bed';
      restTimer = 10;
      restTotal = 10;
      sfx.campfire();
      openTab('world');
      toast('Вы прилегли на кровать (10 сек)... Не двигайтесь!');
    };
    const armorBtn = document.getElementById('btn-toggle-armor');
    if (armorBtn) armorBtn.onclick = () => {
      state.player.armorEquipped = !state.player.armorEquipped;
      renderTab(); updateHud();
    };
    const sigBtn = document.getElementById('btn-rescue-signal');
    if (sigBtn) sigBtn.onclick = () => {
      if (canWin) {
        state.won = true;
        showVictory();
      }
    };
    panelBody.querySelectorAll('[data-buy-furn]').forEach(btn => {
      btn.onclick = () => {
        const f = FURNITURE_ITEMS.find(x => x.id === btn.dataset.buyFurn);
        if (f && state.coins >= f.cost) {
          state.coins -= f.cost;
          state.furniture.push({ id: f.id, x: 1 + Math.floor(Math.random() * 6), y: 1 + Math.floor(Math.random() * 3) });
          toast(`Куплено в «Жильё»: ${f.name}`);
          renderTab(); updateHud();
        }
      };
    });
  } else if (activeTab === 'storage') {
    panelTitle.textContent = '📦 Рюкзак и Склад';
    const invHtml = state.inventory.map(s => {
      const it = ITEMS[s.id];
      if (!it) return '';
      return `<div class="item-tile">
        <span class="item-tile-qty">×${s.qty}</span>
        <div class="item-tile-icon">${it.icon}</div>
        <div class="item-tile-name">${it.name}</div>
        <div class="item-tile-weight">${((it.weight * s.qty) / 1000).toFixed(2)} кг</div>
        <div class="item-tile-actions"><button class="btn" data-to-storage="${s.id}">На склад ↓</button></div>
      </div>`;
    }).join('') || '<div class="card-sub">Рюкзак пуст</div>';

    const stHtml = Object.entries(state.storage).map(([id, q]) => {
      const it = ITEMS[id];
      if (!it) return '';
      return `<div class="item-tile">
        <span class="item-tile-qty">×${q}</span>
        <div class="item-tile-icon">${it.icon}</div>
        <div class="item-tile-name">${it.name}</div>
        <div class="item-tile-actions"><button class="btn green" data-to-inv="${id}">Взять ↑</button></div>
      </div>`;
    }).join('') || '<div class="card-sub">Склад пуст</div>';

    panelBody.innerHTML = `
      <div class="row" style="justify-content:space-between;margin-bottom:8px;">
        <b>Рюкзак</b>
        <button class="btn gold" id="btn-deposit-res">Сложить все ресурсы</button>
      </div>
      <div class="tile-grid" style="margin-bottom:14px;">${invHtml}</div>
      <div style="margin-bottom:8px;"><b>Склад-амбар</b></div>
      <div class="tile-grid">${stHtml}</div>
    `;
    document.getElementById('btn-deposit-res').onclick = () => {
      for (let i = state.inventory.length - 1; i >= 0; i--) {
        const s = state.inventory[i];
        const it = ITEMS[s.id];
        if (it && it.cat === 'res') {
          addToStorage(state, s.id, s.qty);
          state.inventory.splice(i, 1);
        }
      }
      toast('Все ресурсы перенесены на склад!');
      renderTab(); updateHud();
    };
    panelBody.querySelectorAll('[data-to-storage]').forEach(b => {
      b.onclick = () => {
        const id = b.dataset.toStorage;
        const q = countInInventory(state, id);
        if (q > 0) { removeFromInventory(state, id, q); addToStorage(state, id, q); }
        renderTab(); updateHud();
      };
    });
    panelBody.querySelectorAll('[data-to-inv]').forEach(b => {
      b.onclick = () => {
        const id = b.dataset.toInv;
        if (!canAddToInventory(state, id, 1, false)) { toast('Не хватает места или веса!'); return; }
        state.storage[id]--;
        if (state.storage[id] <= 0) delete state.storage[id];
        addToInventory(state, id, 1);
        renderTab(); updateHud();
      };
    });
  } else if (activeTab === 'craft') {
    panelTitle.textContent = '⚒️ Очередь крафта (до 4)';
    const stBtns = STATIONS.filter(st => st.id === activeStation || st.id === 'hand').map(st => {
      const locked = state.houseLevel < st.houseReq;
      return `<button class="btn ${activeStation === st.id ? 'gold' : ''}" data-station="${st.id}" ${locked ? 'disabled' : ''}>${st.icon} ${st.name}${locked ? ` (Дом ${st.houseReq})` : ''}</button>`;
    }).join('');
    const qHtml = state.craftQueue.map((j, i) => {
      const it = ITEMS[j.out];
      return `<span class="badge">${i === 0 ? '▶ ' : ''}${it.icon} ${it.name}</span>`;
    }).join(' ') || '<span class="card-sub">Очередь пуста</span>';

    const curQuest = QUESTS[state.questStep] || null;
    const questItemIds = new Set();
    if (state.trackedGoal && state.trackedGoal.type === 'craft') questItemIds.add(state.trackedGoal.id);
    if (curQuest) {
      if (curQuest.tool) questItemIds.add(curQuest.tool);
      if (curQuest.need) Object.keys(curQuest.need).forEach(k => questItemIds.add(k));
    }
    const recipePriority = (r) => {
      if (questItemIds.has(r.out)) return 0;
      if (!isTechLocked(r.out) && canAfford(r.in)) return 1;
      return 2;
    };
    const recs = RECIPES.filter(r => r.station === activeStation)
      .sort((a, b) => recipePriority(a) - recipePriority(b))
      .map(r => {
      const outIt = ITEMS[r.out];
      const lockedTech = isTechLocked(r.out);
      const isQuestItem = questItemIds.has(r.out);
      const ok = !lockedTech && canAfford(r.in) && state.craftQueue.length < 4;
      const actionBtn = lockedTech
        ? `<button class="btn gold" data-goto-tech="1">🔒 Изучить (${lockedTech.cost}🪙)</button>`
        : `<button class="btn green" data-craft="${r.id}" ${ok ? '' : 'disabled'}>В очередь</button>`;
      return `<div class="card">
        <div class="card-title">${isQuestItem ? '🎯 ' : ''}${outIt.icon} ${outIt.name} ×${r.qty} <button class="info-btn" data-info-item="${r.out}" title="О предмете и рецепте">i</button></div>
        <div class="card-sub">Время: ${r.time}с · ${formatCost(r.in)}</div>
        ${actionBtn}
      </div>`;
    }).join('');

    panelBody.innerHTML = `
      <div class="craft-tabs">${stBtns}</div>
      <div class="card" style="margin-bottom:10px;"><b>Очередь (${state.craftQueue.length}/4):</b> <div class="row">${qHtml}</div></div>
      <div class="grid-cards">${recs}</div>
    `;
    panelBody.querySelectorAll('[data-station]').forEach(b => {
      b.onclick = () => { activeStation = b.dataset.station; renderTab(); };
    });
    panelBody.querySelectorAll('[data-info-item]').forEach(b => {
      b.onclick = () => openItemInfo(b.dataset.infoItem);
    });
    panelBody.querySelectorAll('[data-goto-tech]').forEach(b => {
      b.onclick = () => openTechModal();
    });
    panelBody.querySelectorAll('[data-craft]').forEach(b => {
      b.onclick = () => {
        const r = RECIPES.find(x => x.id === b.dataset.craft);
        if (r && state.craftQueue.length < 4 && consumeFromTotal(state, r.in)) {
          state.craftQueue.push({ recipeId: r.id, remaining: r.time, total: r.time, station: r.station, out: r.out, qty: r.qty });
          state.craftStarted = true;
          toast(`Добавлено в очередь: ${ITEMS[r.out].name}`);
          renderTab(); updateHud();
        }
      };
    });
  } else if (activeTab === 'market') {
    panelTitle.textContent = '🪙 Рынок, Бартер и Лодочник';
    const barterHtml = BARTER_OFFERS.map(b => {
      const ok = canAfford(b.give);
      return `<div class="card">
        <div class="card-title">🔄 ${b.label}</div>
        <div class="card-sub">Отдать: ${formatCost(b.give)}</div>
        <div class="card-sub">Получить: ${Object.entries(b.get).map(([k, v]) => `${ITEMS[k].icon} ${ITEMS[k].name} ×${v}`).join(', ')}</div>
        <button class="btn green" data-barter="${b.id}" ${ok ? '' : 'disabled'}>Обменять</button>
      </div>`;
    }).join('');

    const sellable = state.inventory.filter(s => ITEMS[s.id] && (ITEMS[s.id].cat === 'res' || ITEMS[s.id].cat === 'mat' || ITEMS[s.id].cat === 'food') && s.qty > 0);
    const shopHtml = state.shopSlots.map((slot, i) => {
      if (!slot) {
        const opts = sellable.map(s => {
          const it = ITEMS[s.id];
          const qty = Math.min(s.qty, 3);
          const price = Math.max(1, it.value * qty);
          const fee = Math.round(price * 0.13);
          const net = Math.max(1, price - fee);
          return `<option value="${s.id}">${it.icon} ${it.name} ×${qty} (${price}🪙, −${fee} комис. = ${net}🪙)</option>`;
        }).join('');
        return `<div class="card"><div class="card-title">Слот ${i + 1}: пусто</div>
          <div class="card-sub">Комиссия 13% · Продажа за 36 сек · до 3 шт.</div>
          ${sellable.length > 0
            ? `<select class="kb-btn" data-sell-select="${i}" style="width:100%;text-align:left;">${opts}</select>
               <button class="btn gold" data-list-slot="${i}">Выставить предмет</button>`
            : `<div class="card-sub">Нет подходящих предметов в рюкзаке.</div>`}
        </div>`;
      }
      const it = ITEMS[slot.itemId];
      const fee = Math.round(slot.price * 0.13);
      const net = Math.max(1, slot.price - fee);
      return `<div class="card"><div class="card-title">${it.icon} ${it.name} ×${slot.qty}</div>
        <div class="card-sub">Цена: ${slot.price}🪙 · На руки: ${net}🪙 (−${fee})</div>
        <div class="card-sub">Осталось: ~${Math.max(1, Math.ceil(slot.timer))} сек</div></div>`;
    }).join('');

    const ferryHtml = state.lostBag
      ? `<div class="card" style="margin-bottom:10px;background:#f0d9d4;">
          <div class="card-title">⛵ Лодочник: Потерянный мешок найден!</div>
          <div class="row">
            <button class="btn gold" id="btn-ferry-coins" ${state.coins >= 45 ? '' : 'disabled'}>Доставить за 45🪙</button>
            <button class="btn green" id="btn-ferry-barter" ${canAfford({ fish: 1, tea: 1 }) ? '' : 'disabled'}>Бартер (Рыба + Чай)</button>
          </div>
        </div>`
      : `<div class="card" style="margin-bottom:10px;"><div class="card-title">⛵ Лодочник</div><div class="card-sub">Потерянных мешков сейчас нет.</div></div>`;

    const upList = Array.isArray(state.shopUpgrades) ? state.shopUpgrades : [];
    const shopUpgradesDefs = [
      { id: 'bag_slots', icon: '🎒', name: '+2 слота рюкзака', desc: 'Навсегда расширяет вместимость рюкзака.', cost: 80 },
      { id: 'bag_weight', icon: '⚖️', name: '+6 кг грузоподъёмности', desc: 'Можно нести больше ресурсов.', cost: 100 },
      { id: 'big_lantern', icon: '🔦', name: 'Большой фонарь', desc: 'Топливо фонаря расходуется в 2 раза медленнее.', cost: 60 },
      { id: 'decor_wreath', icon: '🌿', name: 'Венок из трав', desc: 'Украшение дома (засчитывается в уют).', cost: 40, furn: true },
      { id: 'decor_vase', icon: '🏺', name: 'Глиняная ваза', desc: 'Украшение дома (засчитывается в уют).', cost: 40, furn: true },
      { id: 'decor_banner', icon: '🚩', name: 'Уютное знамя', desc: 'Украшение дома (засчитывается в уют).', cost: 40, furn: true },
    ];
    const upgradesHtml = shopUpgradesDefs.map(u => {
      const owned = upList.includes(u.id);
      return `<div class="card">
        <div class="card-title">${u.icon} ${u.name}</div>
        <div class="card-sub">${u.desc}</div>
        ${owned
          ? `<button class="btn green" disabled>✅ Куплено</button>`
          : `<button class="btn gold" data-buy-upgrade="${u.id}" ${state.coins >= u.cost ? '' : 'disabled'}>Купить за ${u.cost}🪙</button>`}
      </div>`;
    }).join('');

    panelBody.innerHTML = `<div class="row" style="margin-bottom:10px;">
        <button class="btn gold" id="tab-to-market">Рынок</button>
        <button class="btn" id="tab-to-orders">Заказы соседей</button>
      </div>
      ${ferryHtml}
      <div style="margin:6px 0;"><b>Разовые покупки (за монеты)</b></div>
      <div class="grid-cards" style="margin-bottom:12px;">${upgradesHtml}</div>
      <div style="margin:6px 0;"><b>NPC-меняла (обмен без монет)</b></div>
      <div class="grid-cards" style="margin-bottom:12px;">${barterHtml}</div>
      <div style="margin:6px 0;"><b>Моя лавка (4 слота)</b></div>
      <div class="grid-cards">${shopHtml}</div>`;
    panelBody.querySelectorAll('[data-buy-upgrade]').forEach(b => {
      b.onclick = () => {
        const u = shopUpgradesDefs.find(x => x.id === b.dataset.buyUpgrade);
        if (!u) return;
        if (!Array.isArray(state.shopUpgrades)) state.shopUpgrades = [];
        if (state.shopUpgrades.includes(u.id)) return;
        if (state.coins < u.cost) { toast('Недостаточно монет!'); return; }
        state.coins -= u.cost;
        state.shopUpgrades.push(u.id);
        if (u.furn) {
          if (!Array.isArray(state.furniture)) state.furniture = [];
          if (!state.furniture.some(x => x && x.id === u.id)) {
            const idx = state.furniture.length;
            state.furniture.push({ id: u.id, x: 1 + (idx % 5), y: 1 + Math.floor(idx / 5) % 4 });
          }
        }
        sfx.quest();
        toast(`Куплено: ${u.icon} ${u.name}!`);
        safeSave();
        renderTab();
        updateHud();
      };
    });
    document.getElementById('tab-to-orders').onclick = () => openTab('orders', true);

    const fc = document.getElementById('btn-ferry-coins');
    if (fc) fc.onclick = () => {
      state.coins -= 45;
      for (const [id, q] of Object.entries(state.lostBag.items)) addToStorage(state, id, q);
      state.lostBag = null;
      toast('Лодочник доставил вещи на склад!');
      renderTab(); updateHud();
    };
    const fb = document.getElementById('btn-ferry-barter');
    if (fb) fb.onclick = () => {
      if (consumeFromTotal(state, { fish: 1, tea: 1 })) {
        for (const [id, q] of Object.entries(state.lostBag.items)) addToStorage(state, id, q);
        state.lostBag = null;
        toast('Лодочник доставил вещи за рыбу и чай!');
        renderTab(); updateHud();
      }
    };
    panelBody.querySelectorAll('[data-barter]').forEach(btn => {
      btn.onclick = () => {
        const b = BARTER_OFFERS.find(x => x.id === btn.dataset.barter);
        if (b && consumeFromTotal(state, b.give)) {
          for (const [id, q] of Object.entries(b.get)) addToStorage(state, id, q);
          toast('Обмен выполнен! Вещи на складе.');
          renderTab(); updateHud();
        }
      };
    });
    panelBody.querySelectorAll('[data-list-slot]').forEach(btn => {
      btn.onclick = () => {
        const idx = parseInt(btn.dataset.listSlot, 10);
        if (state.shopSlots[idx]) return;
        const sel = panelBody.querySelector(`[data-sell-select="${idx}"]`);
        const itemId = sel ? sel.value : null;
        const candidate = itemId ? state.inventory.find(s => s.id === itemId && s.qty > 0) : null;
        if (!candidate) { toast('Нет выбранного предмета в рюкзаке!'); return; }
        const it = ITEMS[candidate.id];
        const qty = Math.min(candidate.qty, 3);
        const price = Math.max(1, it.value * qty);
        const fee = Math.round(price * 0.13);
        const net = Math.max(1, price - fee);
        removeFromInventory(state, candidate.id, qty);
        state.shopSlots[idx] = { itemId: candidate.id, qty, price, timer: 36 };
        toast(`Выставлено: ${it.name} ×${qty} за ${price}🪙 (получите ${net}🪙)`);
        renderTab(); updateHud();
      };
    });
  } else if (activeTab === 'orders') {
    panelTitle.textContent = '📜 Заказы соседей';
    panelBody.innerHTML = `<div class="row" style="margin-bottom:10px;">
        <button class="btn" id="tab-to-market">Рынок</button>
        <button class="btn gold" id="tab-to-orders">Заказы соседей</button>
      </div>
      <div class="grid-cards">${state.orders.map(o => `
      <div class="card">
        <div class="card-title">${o.title}</div>
        ${o.tier ? `<div class="card-sub">Сложность: <b>${o.tier}</b></div>` : ''}
        <div class="card-sub">Нужно: ${formatCost(o.need)}</div>
        <div class="card-sub">Награда: <b>+${o.rewardCoins}🪙</b></div>
        <button class="btn ${o.done ? '' : 'green'}" data-order="${o.uid}" ${o.done || !canAfford(o.need) ? 'disabled' : ''}>${o.done ? 'Выполнено' : 'Сдать заказ'}</button>
      </div>`).join('')}</div>`;
    document.getElementById('tab-to-market').onclick = () => openTab('market', true);
    panelBody.querySelectorAll('[data-order]').forEach(btn => {
      btn.onclick = () => {
        const o = state.orders.find(x => x.uid === btn.dataset.order);
        if (o && !o.done && consumeFromTotal(state, o.need)) {
          o.done = true;
          state.coins += o.rewardCoins;
          toast(`Заказ выполнен! +${o.rewardCoins}🪙`);
          renderTab(); updateHud();
        }
      };
    });
  } else if (activeTab === 'outposts') {
    panelTitle.textContent = '🏕️ Аванпосты и автодобыча';
    panelBody.innerHTML = `<div class="grid-cards">${OUTPOSTS.map(o => {
      const op = state.outposts[o.id];
      const resIt = ITEMS[o.resource];
      const dist = Math.round(Math.hypot(o.x - state.player.x, o.y - state.player.y));
      const rateSec = op.level === 3 ? 30 : op.level === 2 ? 45 : 60;
      const cap = 30 * Math.max(1, op.level);
      const isTracked = state.trackedGoal && state.trackedGoal.type === 'outpost' && state.trackedGoal.id === o.id;
      const trackBtn = op.level < 3
        ? `<button class="btn ${isTracked ? 'gold' : ''}" data-track-op="${o.id}">${isTracked ? '✕ Не вести' : '🧭 Вести сюда'}</button>`
        : '';
      return `<div class="card">
        <div class="card-title">${o.name}</div>
        <div class="card-sub">Добыча: ${resIt.icon} ${resIt.name} · Дистанция: ${dist} м</div>
        <div class="card-sub">Стражи: ${op.guardiansLeft} · Уровень: ${op.level}/3</div>
        ${op.level === 0
          ? `<div class="card-sub">Постройка: ${formatCost(o.cost)}</div>
             <div class="row">
               <button class="btn green" data-build-op="${o.id}" ${op.guardiansLeft > 0 || !canAfford(o.cost) ? 'disabled' : ''}>Построить</button>
               ${trackBtn}
             </div>`
          : `<div class="card-sub">Буфер: <b>${op.buffer} / ${cap} шт.</b> · 1 шт. / ${rateSec}с</div>
             ${op.level < 3 ? `<div class="card-sub">Апгрейд: ${formatCost(o.upgradeCost)}</div>` : ''}
             <div class="row">
               <button class="btn gold" data-collect-op="${o.id}" ${op.buffer <= 0 ? 'disabled' : ''}>Забрать на склад</button>
               ${op.level < 3 ? `<button class="btn" data-up-op="${o.id}" ${canAfford(o.upgradeCost) ? '' : 'disabled'}>Апгрейд</button>` : ''}
               ${trackBtn}
             </div>`}
      </div>`;
    }).join('')}</div>`;
    panelBody.querySelectorAll('[data-track-op]').forEach(btn => {
      btn.onclick = () => {
        const id = btn.dataset.trackOp;
        const o = OUTPOSTS.find(x => x.id === id);
        if (state.trackedGoal && state.trackedGoal.type === 'outpost' && state.trackedGoal.id === id) {
          state.trackedGoal = null;
          toast('Стрелка снова ведёт по основному квесту.');
        } else {
          state.trackedGoal = { type: 'outpost', id };
          toast(`Стрелка ведёт к аванпосту «${o ? o.name : id}»!`);
        }
        renderTab();
      };
    });
    panelBody.querySelectorAll('[data-build-op]').forEach(btn => {
      btn.onclick = () => {
        const o = OUTPOSTS.find(x => x.id === btn.dataset.buildOp);
        if (o && consumeFromTotal(state, o.cost)) {
          state.outposts[o.id].level = 1;
          toast(`Аванпост «${o.name}» построен! Автодобыча запущена.`);
          renderTab();
        }
      };
    });
    panelBody.querySelectorAll('[data-collect-op]').forEach(btn => {
      btn.onclick = () => {
        const o = OUTPOSTS.find(x => x.id === btn.dataset.collectOp);
        const op = state.outposts[o.id];
        if (op.buffer > 0) {
          addToStorage(state, o.resource, op.buffer);
          toast(`Забрано ${op.buffer} × ${ITEMS[o.resource].name} на склад!`);
          op.buffer = 0;
          renderTab();
        }
      };
    });
    panelBody.querySelectorAll('[data-up-op]').forEach(btn => {
      btn.onclick = () => {
        const o = OUTPOSTS.find(x => x.id === btn.dataset.upOp);
        if (o && consumeFromTotal(state, o.upgradeCost)) {
          state.outposts[o.id].level++;
          toast(`Аванпост улучшен до Ур.${state.outposts[o.id].level}!`);
          renderTab();
        }
      };
    });
  }
}

function drawRoomCanvas() {
  const c = document.getElementById('room-canvas');
  if (!c) return;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#d8be92';
  ctx.fillRect(0, 0, c.width, c.height);
  // Доски пола
  ctx.strokeStyle = 'rgba(94,58,32,0.22)';
  for (let y = 0; y < c.height; y += 24) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(c.width, y); ctx.stroke();
  }
  // Мебель
  ctx.font = '28px system-ui';
  ctx.textAlign = 'center';
  for (const f of state.furniture) {
    const def = FURNITURE_ITEMS.find(x => x.id === f.id);
    if (def) ctx.fillText(def.icon, 40 + f.x * 46, 48 + f.y * 42);
  }
  // Живой кот
  ctx.fillText('🐈', 40 + state.cat.x * 46, 48 + state.cat.y * 42);
}

function showVictory() {
  const splash = document.getElementById('splash');
  splash.style.display = 'flex';
  splash.querySelector('.splash-box').innerHTML = `
    <div style="font-size:48px;">📡🎉</div>
    <h1>Сигнал спасения подан!</h1>
    <p>Вы пережили <b>${state.day}</b> дн., добыли <b>${state.stats.mined}</b> ресурсов, скрафтили <b>${state.stats.crafted}</b> предметов и победили <b>${state.stats.enemiesDefeated}</b> зверей!</p>
    <button class="btn gold" id="btn-continue" style="font-size:15px;padding:10px 22px;">Продолжить жить на острове</button>
  `;
  document.getElementById('btn-continue').onclick = () => { splash.style.display = 'none'; openTab('world'); };
}

// Старт игры
const splash = document.getElementById('splash');
document.getElementById('btn-start').onclick = () => {
  state.started = true;
  splash.style.display = 'none';
  updateHud();
  gameplayStart();
  toast(isCoarsePointer()
    ? 'Добро пожаловать! Джойстик — движение, 🏃 — бег, ✊ — действие.'
    : `Добро пожаловать! ${primaryKey('up')}/${primaryKey('left')}/${primaryKey('down')}/${primaryKey('right')} — движение, ${primaryKey('mine')} — сбор, ${primaryKey('interact')} — действие.`);
};
if (state.started) {
  splash.style.display = 'none';
  gameplayStart();
}

// ---------- ГЛАВНЫЙ ЦИКЛ ----------
let lastTs = performance.now();
function loop(ts) {
  const dt = Math.max(0, Math.min(0.05, (ts - lastTs) / 1000));
  lastTs = ts;

  fpsFrames++;
  fpsTime += dt;
  if (fpsTime >= 0.6) {
    fpsVal = Math.round(fpsFrames / fpsTime);
    fpsFrames = 0; fpsTime = 0;
  }

  if (state.started) update(dt);
  renderer.render(state, cam, enemies, particles, popups, dt, inspectInfo);
  guide ||= createGuide(state, world);
  guide(state.questStep, QUESTS[state.questStep], renderer, cam);
  requestAnimationFrame(loop);
}

function isGamePaused() {
  return (window.UILayout && window.UILayout.isPaused()) ||
    (overlay && overlay.classList.contains('open')) ||
    (confirmOverlay && confirmOverlay.classList.contains('open')) ||
    (splash && splash.style.display !== 'none');
}

function updateBackgroundTimers(dt) {
  // Очередь крафта FIFO
  if (state.craftQueue.length > 0) {
    const job = state.craftQueue[0];
    job.remaining -= dt;
    if (job.remaining <= 0) {
      if (ITEMS[job.out].cat !== 'tool' || !addToInventory(state, job.out, job.qty)) addToStorage(state, job.out, job.qty);
      state.stats.crafted += job.qty;
      toast(`Готово: ${ITEMS[job.out].name} ×${job.qty} (инструменты в рюкзаке, остальное на складе)`);
      state.craftQueue.shift();
      if (activeTab === 'craft') renderTab();
    }
  }
  // Автодобыча аванпостов
  for (const o of OUTPOSTS) {
    const op = state.outposts[o.id];
    if (op.level <= 0) continue;
    op.timer -= dt;
    if (op.timer <= 0) {
      op.timer = op.level === 3 ? 30 : op.level === 2 ? 45 : 60;
      op.buffer = Math.min(30 * op.level, op.buffer + 1);
    }
  }
  // Продажи в моей лавке (комиссия 13%)
  for (let i = 0; i < state.shopSlots.length; i++) {
    const s = state.shopSlots[i];
    if (!s) continue;
    s.timer -= dt;
    if (s.timer <= 0) {
      const fee = Math.round(s.price * 0.13);
      const net = Math.max(1, s.price - fee);
      state.coins += net;
      toast(`Продано в лавке! +${net}🪙 (комиссия 13%)`);
      state.shopSlots[i] = null;
      if (activeTab === 'market') renderTab();
    }
  }
  // Грядка
  if (state.garden.stage === 1) {
    state.garden.timer -= dt;
    if (state.garden.timer <= 0) {
      state.garden.stage = 2;
      toast('Урожай на грядке созрел!');
    }
  }
  // Кулдаун рыбалки
  if (state.fishCooldown > 0) {
    state.fishCooldown = Math.max(0, state.fishCooldown - dt);
  }
}

function update(dt) {
  const anyModalOpen = (overlay && overlay.classList.contains('open')) ||
    (confirmOverlay && confirmOverlay.classList.contains('open'));
  const editorOpen = document.body.classList.contains('hud-editing') ||
    !!document.getElementById('ui-layout-topbar');
  if (!anyModalOpen && !editorOpen && window.UILayout?.isPaused()) {
    window.UILayout.setMenuOpen(false);
  }
  if (window.UILayout?.isPaused()) return;
  // Крафт, аванпосты, лавка и грядка продолжают работать даже в меню
  updateBackgroundTimers(dt);
  if (isGamePaused()) return;

  if (state.regenBuff && state.regenBuff.timer > 0) {
    state.regenBuff.timer -= dt;
    state.player.hp = Math.min(state.player.maxHp, state.player.hp + state.regenBuff.rate * dt);
    if (state.regenBuff.timer <= 0) state.regenBuff = null;
  }
  if (state.energyBuff && state.energyBuff.timer > 0) {
    state.energyBuff.timer -= dt;
    if (state.energyBuff.timer <= 0) state.energyBuff = null;
  }

  updateTutorial(dt);
  if (inspectInfo && inspectInfo.timer > 0) {
    inspectInfo.timer -= dt;
    if (inspectInfo.timer <= 0) inspectInfo = null;
  }
  const p = state.player;
  // Появление названия на 2 сек при подходе (повторно — только если отошёл на 15+ сек)
  if (!window._approachState) window._approachState = new Map();
  const apMap = window._approachState;
  const nowMs = Date.now();
  const checkApproach = (key, obj, label, color, dist) => {
    const inR = Math.hypot(obj.x - p.x, obj.y - p.y) <= dist;
    const prev = apMap.get(key) || { inRange: false, lastLeftAt: 0 };
    if (inR && !prev.inRange) {
      if (nowMs - prev.lastLeftAt >= 15000) {
        inspectInfo = { obj, label, color, timer: 2.0 };
      }
      apMap.set(key, { inRange: true, lastLeftAt: prev.lastLeftAt });
    } else if (!inR && prev.inRange) {
      apMap.set(key, { inRange: false, lastLeftAt: nowMs });
    }
  };
  for (const st of world.structures) {
    checkApproach(`st_${st.id}`, st, st.name, '#ffe07d', 2.8);
  }
  for (const o of OUTPOSTS) {
    checkApproach(`op_${o.id}`, o, o.name, '#ffe07d', 2.8);
  }
  for (const n of world.nodes) {
    if (n.respawnTimer > 0) continue;
    checkApproach(n.id, n, n.name || n.type, '#9ef0ff', 2.3);
  }
  for (const c of state.droppedCrates) {
    checkApproach(c.id, c, 'Ящик с вещами', '#ffe07d', 2.2);
  }
  if (state.lostBag) {
    checkApproach('lost_bag', state.lostBag, 'Потерянный мешок', '#ff8a6b', 2.2);
  }
  // Время суток (полный цикл ~3.5 минуты)
  state.timeOfDay += dt / 210;
  if (state.timeOfDay >= 1) {
    state.timeOfDay -= 1;
    state.day++;
    state.stats.daysSurvived = state.day;
    state.orders = pickDailyOrders(state.day, state.houseLevel);
    toast(`Наступил День ${state.day}! Заказы соседей обновлены.`);
  }

  // Таймеры
  if (p.mineAnim > 0) p.mineAnim -= dt;
  if (p.invuln > 0) p.invuln -= dt;
  if (p.teleportCooldown > 0) p.teleportCooldown -= dt;

  // Движение игрока (бег: удержание Shift на ПК или переключатель 🏃 на телефоне)
  const limits = getBackpackLimits(state);
  const weightRatio = getInventoryWeight(state) / limits.maxWeight;
  const keyRunHeld = (controls.run[0] && keys[controls.run[0]]) || (controls.run[1] && keys[controls.run[1]]);
  const wantRun = isRunning || keyRunHeld;
  const canRun = wantRun && weightRatio <= 1 && p.energy > 1;
  if (isRunning && (weightRatio > 1 || p.energy <= 1)) {
    isRunning = false;
    if (mobRunBtn) mobRunBtn.classList.remove('active');
  }
  const speed = 4.6 * (weightRatio > 1 ? 0.58 : weightRatio >= 0.75 ? 0.8 : 1) * (canRun ? 1.55 : 1);

  let vx = 0, vy = 0;
  const isHeld = (act) => (controls[act][0] && keys[controls[act][0]]) || (controls[act][1] && keys[controls[act][1]]);
  const kx = (isHeld('right') ? 1 : 0) - (isHeld('left') ? 1 : 0) + joyVec.x;
  const ky = (isHeld('down') ? 1 : 0) - (isHeld('up') ? 1 : 0) + joyVec.y;
  if (Math.hypot(kx, ky) > 0.1) {
    moveTarget = null;
    autoMineTarget = null;
    autoInteractTarget = null;
    const len = Math.hypot(kx, ky);
    vx = (kx / len) * speed;
    vy = (ky / len) * speed;
  } else if (moveTarget) {
    const dx = moveTarget.x - p.x;
    const dy = moveTarget.y - p.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.25) {
      vx = (dx / dist) * speed;
      vy = (dy / dist) * speed;
    } else {
      moveTarget = null;
    }
  }

  if (worldMeta.useBaked && !isWalkable(p.x, p.y)) {
    const b = getBakedBounds();
    p.x = b.minX + b.bw * 0.5;
    p.y = b.minY + b.bh * 0.5;
    cam.x = p.x;
    cam.y = p.y;
  }
  const nx = p.x + vx * dt;
  const ny = p.y + vy * dt;
  if (isWalkable(nx, p.y)) p.x = nx;
  if (isWalkable(p.x, ny)) p.y = ny;
  if (Math.abs(vx) > 0.15) p.facing = vx > 0 ? 1 : -1;
  p.isMoving = Math.hypot(vx, vy) > 0.2;
  if (p.isMoving) {
    p.walkPhase += dt * (isRunning ? 2.2 : 1.4);
    if (canRun) p.energy = Math.max(0, p.energy - dt * 4.5);
    if (restMode && restTimer > 0) {
      restMode = null;
      restTimer = 0;
      toast('Отдых прерван.');
    }
  }

  if (autoMineTarget) {
    if (autoMineTarget.respawnTimer > 0) {
      autoMineTarget = null;
    } else if (Math.hypot(autoMineTarget.x - p.x, autoMineTarget.y - p.y) <= 2.1) {
      moveTarget = null;
      if (p.mineAnim <= 0) {
        if (p.energy < 5) {
          performMineOrAttack();
          autoMineTarget = null;
        } else {
          performMineOrAttack();
          if (autoMineTarget.respawnTimer > 0) autoMineTarget = null;
        }
      }
    }
  }

  if (autoInteractTarget) {
    if (Math.hypot(autoInteractTarget.x - p.x, autoInteractTarget.y - p.y) <= 2.6) {
      moveTarget = null;
      autoInteractTarget = null;
      performInteract();
    }
  }

  // Отдых у костра (10 сек) или на кровати (5 сек), а также повышенный расход энергии ночью
  const isNightTime = state.timeOfDay > 0.85 || state.timeOfDay < 0.16;
  if (restMode && restTimer > 0) {
    restTimer -= dt;
    p.hp = Math.min(p.maxHp, p.hp + (p.maxHp / restTotal) * dt);
    p.energy = Math.min(p.maxEnergy, p.energy + (p.maxEnergy / restTotal) * dt);
    if (restTimer <= 0) {
      p.hp = p.maxHp;
      p.energy = p.maxEnergy;
      const doneMode = restMode;
      restMode = null;
      restTimer = 0;
      sfx.campfire();
      toast(doneMode === 'bed' ? 'Вы выспались на кровати! HP и энергия 100%.' : 'Вы согрелись у костра! HP и энергия 100%.');
      updateHud();
    }
  } else if (isNightTime) {
    const isLit = p.lanternOn && (p.lanternFuel ?? 100) > 0;
    if (isLit) {
      const drainRate = Array.isArray(state.shopUpgrades) && state.shopUpgrades.includes('big_lantern') ? 0.25 : 0.5;
      p.lanternFuel = Math.max(0, (p.lanternFuel ?? 100) - dt * drainRate);
      if (p.lanternFuel <= 0) {
        p.lanternOn = false;
        toast('Фонарь погас! Заправьте его смолой, углём или спорой.');
      }
    }
    const nightDrain = isInsideSafeZone(p.x, p.y) ? 0.6 : (getCurrentBiomeId() === 'swamp' && !isLit ? 3.2 : (isLit ? 0.8 : 1.4));
    p.energy = Math.max(0, p.energy - dt * nightDrain);
  } else if (isInsideSafeZone(p.x, p.y)) {
    if (p.lanternOn) {
      p.lanternOn = false;
      toast('Рассвет: фонарь выключен, топливо сбережено.');
    }
    p.energy = Math.min(p.maxEnergy, p.energy + dt * 2.5);
  } else if (getCurrentBiomeId() === 'swamp' && !(p.lanternOn && (p.lanternFuel ?? 100) > 0)) {
    p.energy = Math.max(0, p.energy - dt * 2.5);
  }

  // Плавная частотонезависимая камера (без рывков при скачках FPS)
  const camFollow = 1 - Math.exp(-dt * 10);
  cam.x += (p.x - cam.x) * camFollow;
  cam.y += (p.y - cam.y) * camFollow;

  // Не показываем пустой фон за краями запечённой карты
  if (worldMeta.useBaked) {
    const b = getBakedBounds();
    const halfViewW = renderer.viewW / (2 * TILE_SIZE * cam.zoom);
    const halfViewH = renderer.viewH / (2 * TILE_SIZE * cam.zoom);
    if (b.bw > halfViewW * 2) {
      cam.x = Math.max(b.minX + halfViewW, Math.min(b.maxX - halfViewW, cam.x));
    } else {
      cam.x = (b.minX + b.maxX) * 0.5;
    }
    if (b.bh > halfViewH * 2) {
      cam.y = Math.max(b.minY + halfViewH, Math.min(b.maxY - halfViewH, cam.y));
    } else {
      cam.y = (b.minY + b.maxY) * 0.5;
    }
  }

  // Респавн нод в случайном месте своего биома
  for (const n of world.nodes) {
    if (n.hitTimer > 0) n.hitTimer -= dt;
    if (n.respawnTimer > 0) {
      n.respawnTimer -= dt;
      if (n.respawnTimer <= 0) {
        n.respawnTimer = 0;
        const oldTx = Math.max(0, Math.min(MAP_SIZE - 1, Math.floor(n.x)));
        const oldTy = Math.max(0, Math.min(MAP_SIZE - 1, Math.floor(n.y)));
        const targetBiome = world.biomes[oldTy * MAP_SIZE + oldTx];
        const b = worldMeta.useBaked ? getBakedBounds() : null;
        for (let attempt = 0; attempt < 50; attempt++) {
          let nx, ny;
          if (b) {
            nx = b.minX + 2 + Math.random() * Math.max(1, b.bw - 4);
            ny = b.minY + 2 + Math.random() * Math.max(1, b.bh - 4);
            if (!isWalkable(nx, ny)) continue;
          } else {
            const rx = 6 + Math.floor(Math.random() * (MAP_SIZE - 12));
            const ry = 6 + Math.floor(Math.random() * (MAP_SIZE - 12));
            const idx = ry * MAP_SIZE + rx;
            const tile = world.tiles[idx];
            if (tile === 'water' || tile === 'path') continue;
            if (world.biomes[idx] !== targetBiome) continue;
            nx = rx + 0.5;
            ny = ry + 0.5;
          }
          if (Math.hypot(nx - p.x, ny - p.y) < 3.0) continue;
          if (world.structures.some(st => Math.hypot(st.x - nx, st.y - ny) < 3.8)) continue;
          if (OUTPOSTS.some(o => Math.hypot(o.x - nx, o.y - ny) < 3.5)) continue;
          if (world.nodes.some(other => other !== n && other.respawnTimer <= 0 && Math.hypot(other.x - nx, other.y - ny) < 1.8)) continue;
          n.x = nx;
          n.y = ny;
          break;
        }
      }
    }
  }

  // Ночные звери вне безопасной зоны
  const isNight = state.timeOfDay > 0.85 || state.timeOfDay < 0.16;
  if (isNight && enemies.length < 7 && !isInsideSafeZone(p.x, p.y) && Math.random() < dt * 0.25) {
    const ang = Math.random() * Math.PI * 2;
    const ex = p.x + Math.cos(ang) * 9;
    const ey = p.y + Math.sin(ang) * 9;
    if (isWalkable(ex, ey) && !isInsideSafeZone(ex, ey)) {
      enemies.push({
        id: `night_${Date.now()}`,
        type: Math.random() > 0.5 ? 'wolf' : 'boar',
        x: ex, y: ey, hp: 38, maxHp: 38, speed: 2.3,
        telegraph: 0, cooldown: 0.8, hitTimer: 0,
      });
    }
  }

  // ИИ врагов с телеграфом атаки 0.65с
  for (const e of enemies) {
    if (e.cooldown > 0) e.cooldown -= dt;
    const d = Math.hypot(p.x - e.x, p.y - e.y);
    if (e.telegraph > 0) {
      e.telegraph -= dt;
      if (e.telegraph <= 0 && d < 2.0 && p.invuln <= 0) {
        let dmg = 16;
        if (p.armorEquipped) dmg = Math.round(dmg * 0.5);
        p.hp = Math.max(0, p.hp - dmg);
        p.invuln = 0.6;
        addPopup(p.x, p.y - 1.0, `-${dmg} HP`, '#ff6b54');
        if (p.hp <= 0) handlePlayerDefeat();
      }
      continue;
    }
    if (d < 7.5 && d > 1.4 && !isInsideSafeZone(p.x, p.y)) {
      e.x += ((p.x - e.x) / d) * e.speed * dt;
      e.y += ((p.y - e.y) / d) * e.speed * dt;
    } else if (d <= 1.55 && e.cooldown <= 0 && !isInsideSafeZone(p.x, p.y)) {
      e.telegraph = 0.65;
      e.cooldown = 1.9;
    }
  }

  // Дым из трубы дома
  smokeTimer -= dt;
  if (smokeTimer <= 0) {
    smokeTimer = 0.45;
    const house = world.structures.find(s => s.id === 'house');
    particles.push({
      x: house ? house.x + 0.35 : 47.9, y: house ? house.y - 1.3 : 55.2,
      vx: 0.3 + Math.random() * 0.25, vy: -0.9,
      color: 'rgba(246,235,212,0.55)', size: 5 + Math.random() * 3,
      life: 1.5, maxLife: 1.5,
    });
  }

  // Обновление частиц и попапов
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.life -= dt;
    if (pt.life <= 0) particles.splice(i, 1);
  }
  for (let i = popups.length - 1; i >= 0; i--) {
    const pop = popups[i];
    pop.y -= dt * 1.1; pop.life -= dt;
    if (pop.life <= 0) popups.splice(i, 1);
  }

  // Автосохранение каждые 5 секунд
  autosaveTimer += dt;
  if (autosaveTimer >= 5) {
    autosaveTimer = 0;
    saveState(state);
    updateHud();
  } else if (Math.floor(performance.now() / 250) !== Math.floor((performance.now() - dt * 1000) / 250)) {
    updateHud();
  }
}

function handlePlayerDefeat() {
  const p = state.player;
  const lostItems = {};
  for (let i = state.inventory.length - 1; i >= 0; i--) {
    const s = state.inventory[i];
    const it = ITEMS[s.id];
    if (!it || it.cat === 'tool' || it.cat === 'armor') continue;
    const dropQ = Math.ceil(s.qty * 0.4);
    lostItems[s.id] = (lostItems[s.id] || 0) + dropQ;
    s.qty -= dropQ;
    if (s.qty <= 0) state.inventory.splice(i, 1);
  }
  if (Object.keys(lostItems).length > 0) {
    // Старый мешок не пропадает: объединяем с новым
    for (const [id, q] of Object.entries(state.lostBag?.items || {})) lostItems[id] = (lostItems[id] || 0) + q;
    state.lostBag = { x: p.x, y: p.y, items: lostItems };
  }
  const sp = (worldMeta.useBaked && worldMeta.spawn) ? worldMeta.spawn : { x: 92, y: 108 };
  p.x = sp.x; p.y = sp.y;
  p.hp = p.maxHp; p.energy = p.maxEnergy;
  toast('Вы потеряли сознание и очнулись у костра! Лодочник может вернуть мешок.');
}

window.addEventListener('beforeunload', () => safeSave());
window.addEventListener('pagehide', () => {
  resetInputState();
  gameplayStop();
  safeSave();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    resetInputState();
    gameplayStop();
    safeSave();
  } else if (state.started && !overlay?.classList.contains('open')) {
    gameplayStart();
  }
});
window.addEventListener('resize', () => {
  if (typeof applyHudLayout === 'function') applyHudLayout();
});

if (window.UILayout?.init) {
  window.UILayout.init({
    onPauseChange: (paused) => {
      if (paused) {
        gameplayStop();
      } else if (state.started && !document.hidden && !overlay?.classList.contains('open')) {
        gameplayStart();
      }
    },
    onResetInput: () => {
      resetInputState();
      moveTarget = null;
      if (typeof isRunning !== 'undefined') isRunning = false;
      mobRunBtn?.classList.remove('active');
    },
    onJoystickMoved: () => {
      initJoystick();
    },
  });
}

window.__gameResizeReady = true;
requestAnimationFrame(loop);

(async () => {
  try {
    await initYandexSDK();
    if (isPlayerAuthorized()) {
      const cloud = await loadCloudSave();
      const cloudTs = Number(cloud?.lastSavedAt) || 0;
      const localTs = Number(state.lastSavedAt) || 0;
      if (cloud && cloudTs > localTs) {
        let applied = false;
        try {
          localStorage.setItem(SAVE_KEY, JSON.stringify(cloud));
          Object.assign(state, loadState());
          applied = true;
        } catch {
          if (cloud && typeof cloud === 'object') {
            Object.assign(state, cloud);
            applied = true;
          }
        }
        if (applied) {
          updateHud();
          toast('☁️ Прогресс загружен из облака Яндекс Игр.');
        }
      }
    }
  } catch (e) {
    console.warn('[YandexSDK] Startup init warning:', e?.message || e);
  } finally {
    signalGameReady();
    if (state.started && !document.hidden && !overlay?.classList.contains('open')) {
      gameplayStart();
    }
  }
})();
