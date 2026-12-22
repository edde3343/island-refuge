// 2.5D Canvas-рендер в тёплом иллюстрированном стиле с Y-сортировкой, lightmap и кэшем тайлов
import { MAP_SIZE, TILE_SIZE, OUTPOSTS } from './data.js';

const TILE_COLORS = {
  water: '#27889b',
  sand: '#e3cf9a',
  grass: '#7ba656',
  pine_grass: '#528044',
  path: '#c4a472',
  stone_ground: '#8f8b81',
  swamp_grass: '#4c6a54',
  mud: '#5c5243',
  asphalt: '#6a6663',
  dirt: '#8a7659',
  cliff_ground: '#5d6773',
};

export class Renderer {
  constructor(canvas, minimapCanvas, world) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.minimapCanvas = minimapCanvas;
    this.miniCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
    this.world = world;

    this.heroImg = new Image();
    this.heroImg.src = './assets/hero_idle.png';
    this.heroReady = false;
    this.heroImg.onload = () => { this.heroReady = true; };

    this.heroWalkImg = new Image();
    this.heroWalkImg.src = './assets/hero_walk.png?v=17';
    this.heroWalkReady = false;
    this.heroWalkImg.onload = () => { this.heroWalkReady = true; };

    this.cabinImg = new Image();
    this.cabinImg.src = './assets/cabin.png';
    this.cabinReady = false;
    this.cabinImg.onload = () => { this.cabinReady = true; };

    this.pineImg = new Image();
    this.pineImg.src = './assets/pine_tree.png';
    this.pineReady = false;
    this.pineImg.onload = () => { this.pineReady = true; };

    this.campfireImg = new Image();
    this.campfireImg.src = './assets/campfire.png';
    this.campfireReady = false;
    this.campfireImg.onload = () => { this.campfireReady = true; };

    this.barnImg = new Image();
    this.barnImg.src = './assets/barn.png';
    this.barnReady = false;
    this.barnImg.onload = () => { this.barnReady = true; };

    this.smelterImg = new Image();
    this.smelterImg.src = './assets/smelter.png';
    this.smelterReady = false;
    this.smelterImg.onload = () => { this.smelterReady = true; };

    this.workbenchImg = new Image();
    this.workbenchImg.src = './assets/workbench.png';
    this.workbenchReady = false;
    this.workbenchImg.onload = () => { this.workbenchReady = true; };

    const loadSpr = (src) => {
      const im = new Image();
      im.src = src;
      im.ready = false;
      im.onload = () => { im.ready = true; };
      return im;
    };
    this.spr = {
      garden: loadSpr('./assets/garden.png'),
      pier: loadSpr('./assets/pier.png'),
      boat: loadSpr('./assets/boat.png'),
      log: loadSpr('./assets/log.png'),
      bush: loadSpr('./assets/berry_bush.png'),
      rock: loadSpr('./assets/rock.png'),
      scrap: loadSpr('./assets/scrap.png'),
      gold: loadSpr('./assets/gold_ore.png'),
      coal: loadSpr('./assets/coal.png'),
      iron: loadSpr('./assets/iron_ore.png'),
    };

    this.lightCanvas = document.createElement('canvas');
    this.lightCtx = this.lightCanvas.getContext('2d');

    this.groundCache = this.buildGroundCache();
    this.time = 0;
  }

  buildGroundCache() {
    const pxPerTile = 16;
    const c = document.createElement('canvas');
    c.width = MAP_SIZE * pxPerTile;
    c.height = MAP_SIZE * pxPerTile;
    const ctx = c.getContext('2d');

    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        const idx = y * MAP_SIZE + x;
        const t = this.world.tiles[idx];
        ctx.fillStyle = TILE_COLORS[t] || '#7ba656';
        ctx.fillRect(x * pxPerTile, y * pxPerTile, pxPerTile, pxPerTile);

        // Лёгкая фактура травы/песка/камня
        const h = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
        const f = h - Math.floor(h);
        if (t !== 'water' && f > 0.72) {
          ctx.fillStyle = t === 'path' || t === 'sand' ? 'rgba(94,58,32,0.12)' : 'rgba(44,29,19,0.10)';
          ctx.fillRect(x * pxPerTile + 3, y * pxPerTile + 4, 4, 3);
        } else if (t === 'grass' || t === 'pine_grass') {
          if (f < 0.25) {
            ctx.fillStyle = 'rgba(246,235,212,0.10)';
            ctx.fillRect(x * pxPerTile + 8, y * pxPerTile + 9, 3, 2);
          }
        }
        // Тёплый контур берега
        if (t === 'sand') {
          const nearWater =
            (x > 0 && this.world.tiles[idx - 1] === 'water') ||
            (x < MAP_SIZE - 1 && this.world.tiles[idx + 1] === 'water') ||
            (y > 0 && this.world.tiles[idx - MAP_SIZE] === 'water') ||
            (y < MAP_SIZE - 1 && this.world.tiles[idx + MAP_SIZE] === 'water');
          if (nearWater) {
            ctx.fillStyle = 'rgba(246,235,212,0.45)';
            ctx.fillRect(x * pxPerTile, y * pxPerTile, pxPerTile, pxPerTile);
          }
        }
      }
    }
    return c;
  }

  resize(width, height) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.max(1, Math.floor(width * dpr));
    this.canvas.height = Math.max(1, Math.floor(height * dpr));
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.viewW = width;
    this.viewH = height;
    this.dpr = dpr;

    this.lightCanvas.width = Math.max(1, Math.floor(width * 0.5));
    this.lightCanvas.height = Math.max(1, Math.floor(height * 0.5));
  }

  worldToScreen(wx, wy, cam) {
    return {
      x: (wx - cam.x) * TILE_SIZE * cam.zoom + this.viewW * 0.5,
      y: (wy - cam.y) * TILE_SIZE * cam.zoom + this.viewH * 0.5,
    };
  }

  screenToWorld(sx, sy, cam) {
    return {
      x: (sx - this.viewW * 0.5) / (TILE_SIZE * cam.zoom) + cam.x,
      y: (sy - this.viewH * 0.5) / (TILE_SIZE * cam.zoom) + cam.y,
    };
  }

  render(state, cam, enemies, particles, popups, dt, inspectInfo = null) {
    this.time += dt;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Фон — бирюзовая вода
    ctx.fillStyle = '#27889b';
    ctx.fillRect(0, 0, this.viewW, this.viewH);

    // Отрисовка видимой части кэшированной карты
    const pxPerTile = 16;
    const halfW = this.viewW / (2 * TILE_SIZE * cam.zoom) + 2;
    const halfH = this.viewH / (2 * TILE_SIZE * cam.zoom) + 2;
    const minTx = Math.max(0, Math.floor(cam.x - halfW));
    const maxTx = Math.min(MAP_SIZE, Math.ceil(cam.x + halfW));
    const minTy = Math.max(0, Math.floor(cam.y - halfH));
    const maxTy = Math.min(MAP_SIZE, Math.ceil(cam.y + halfH));

    const dstTL = this.worldToScreen(minTx, minTy, cam);
    const dstW = (maxTx - minTx) * TILE_SIZE * cam.zoom;
    const dstH = (maxTy - minTy) * TILE_SIZE * cam.zoom;

    ctx.drawImage(
      this.groundCache,
      minTx * pxPerTile,
      minTy * pxPerTile,
      (maxTx - minTx) * pxPerTile,
      (maxTy - minTy) * pxPerTile,
      dstTL.x,
      dstTL.y,
      dstW,
      dstH
    );

    // Анимированная пена у берега
    ctx.fillStyle = 'rgba(246, 235, 212, 0.35)';
    const wave = Math.sin(this.time * 2.2) * 3;
    for (let y = minTy; y < maxTy; y++) {
      for (let x = minTx; x < maxTx; x++) {
        const idx = y * MAP_SIZE + x;
        if (this.world.tiles[idx] !== 'water') continue;
        const nearLand =
          (x > 0 && this.world.tiles[idx - 1] !== 'water') ||
          (x < MAP_SIZE - 1 && this.world.tiles[idx + 1] !== 'water') ||
          (y > 0 && this.world.tiles[idx - MAP_SIZE] !== 'water') ||
          (y < MAP_SIZE - 1 && this.world.tiles[idx + MAP_SIZE] !== 'water');
        if (!nearLand) continue;
        const s = this.worldToScreen(x + 0.5, y + 0.5, cam);
        const r = TILE_SIZE * cam.zoom * 0.42 + wave * cam.zoom * 0.15;
        ctx.beginPath();
        ctx.arc(s.x, s.y, Math.max(2, r), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Собираем все объекты для Y-сортировки
    const drawList = [];

    for (const st of this.world.structures) {
      drawList.push({ y: st.y, kind: 'structure', obj: st });
    }
    for (const o of OUTPOSTS) {
      drawList.push({ y: o.y, kind: 'outpost', obj: o });
    }
    for (const n of this.world.nodes) {
      if (n.respawnTimer > 0) continue;
      if (n.x < minTx - 2 || n.x > maxTx + 2 || n.y < minTy - 2 || n.y > maxTy + 2) continue;
      drawList.push({ y: n.y, kind: 'node', obj: n });
    }
    for (const c of state.droppedCrates) {
      drawList.push({ y: c.y, kind: 'crate', obj: c });
    }
    if (state.lostBag) {
      drawList.push({ y: state.lostBag.y, kind: 'lost_bag', obj: state.lostBag });
    }
    for (const e of enemies) {
      drawList.push({ y: e.y, kind: 'enemy', obj: e });
    }
    drawList.push({ y: state.player.y, kind: 'player', obj: state.player });

    drawList.sort((a, b) => a.y - b.y);

    // Отрисовка телеграфов атак врагов ПОД сущностями
    for (const e of enemies) {
      if (e.telegraph > 0) {
        const s = this.worldToScreen(e.x, e.y, cam);
        const r = 1.65 * TILE_SIZE * cam.zoom;
        const pulse = 0.28 + Math.sin(this.time * 18) * 0.12;
        ctx.fillStyle = `rgba(214, 62, 47, ${pulse})`;
        ctx.strokeStyle = 'rgba(255, 110, 80, 0.9)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(s.x, s.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Пульсирующее золотое кольцо у ближайшего объекта взаимодействия
    let nearObj = null;
    let nearDist = 2.8;
    let nearColor = '#ffe07d';
    for (const st of this.world.structures) {
      const d = Math.hypot(st.x - state.player.x, st.y - state.player.y);
      if (d < nearDist) { nearDist = d; nearObj = st; nearColor = '#ffe07d'; }
    }
    if (!nearObj) {
      for (const n of this.world.nodes) {
        if (n.respawnTimer > 0) continue;
        const d = Math.hypot(n.x - state.player.x, n.y - state.player.y);
        if (d < 2.3) { nearDist = d; nearObj = n; nearColor = '#9ef0ff'; }
      }
    }
    if (nearObj) {
      const s = this.worldToScreen(nearObj.x, nearObj.y, cam);
      const pulse = 1 + Math.sin(this.time * 6) * 0.08;
      ctx.strokeStyle = nearColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 3 * cam.zoom, 30 * cam.zoom * pulse, 13 * cam.zoom * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (inspectInfo && inspectInfo.obj && inspectInfo.timer > 0 && inspectInfo.obj !== nearObj) {
      const s = this.worldToScreen(inspectInfo.obj.x, inspectInfo.obj.y, cam);
      const pulse = 1 + Math.sin(this.time * 8) * 0.07;
      ctx.strokeStyle = inspectInfo.color || '#ffe07d';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y + 3 * cam.zoom, 30 * cam.zoom * pulse, 13 * cam.zoom * pulse, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Отрисовка Y-отсортированных объектов
    for (const item of drawList) {
      const s = this.worldToScreen(item.obj.x, item.obj.y, cam);
      if (item.kind === 'structure') this.drawStructure(ctx, item.obj, s.x, s.y, cam.zoom, state);
      else if (item.kind === 'outpost') this.drawOutpost(ctx, item.obj, s.x, s.y, cam.zoom, state);
      else if (item.kind === 'node') this.drawNode(ctx, item.obj, s.x, s.y, cam.zoom);
      else if (item.kind === 'crate') this.drawCrate(ctx, s.x, s.y, cam.zoom, false);
      else if (item.kind === 'lost_bag') this.drawCrate(ctx, s.x, s.y, cam.zoom, true);
      else if (item.kind === 'enemy') this.drawEnemy(ctx, item.obj, s.x, s.y, cam.zoom);
      else if (item.kind === 'player') this.drawPlayer(ctx, item.obj, s.x, s.y, cam.zoom);
    }

    // Частицы (искры, дым)
    for (const p of particles) {
      const s = this.worldToScreen(p.x, p.y, cam);
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(s.x, s.y, p.size * cam.zoom, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Подпись объекта при наведении, нажатии или подходе (держится 2 сек)
    const labelTarget = (inspectInfo && inspectInfo.obj && inspectInfo.timer > 0)
      ? { obj: inspectInfo.obj, text: inspectInfo.label, alpha: Math.min(1, inspectInfo.timer * 1.5) }
      : (nearObj && nearObj.name && !nearObj.interact)
        ? { obj: nearObj, text: nearObj.name, alpha: 1 }
        : null;
    if (labelTarget && labelTarget.text) {
      const s = this.worldToScreen(labelTarget.obj.x, labelTarget.obj.y, cam);
      ctx.globalAlpha = Math.max(0, labelTarget.alpha);
      const ly = s.y - (labelTarget.obj.type === 'tree' ? 92 : 62) * cam.zoom;
      ctx.font = `700 ${Math.max(11, Math.round(12 * cam.zoom))}px system-ui, sans-serif`;
      const tw = ctx.measureText(labelTarget.text).width;
      const padX = 8;
      const boxW = tw + padX * 2;
      const boxH = Math.max(20, Math.round(22 * cam.zoom));
      ctx.fillStyle = 'rgba(44, 29, 19, 0.88)';
      ctx.strokeStyle = '#f0b940';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(s.x - boxW * 0.5, ly - boxH * 0.5, boxW, boxH, 6);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#f6ebd4';
      ctx.fillText(labelTarget.text, s.x, ly + 0.5);
      ctx.textBaseline = 'alphabetic';
      ctx.globalAlpha = 1;
    }

    // Освещение (цикл дня и ночи + lightmap вырезы)
    this.drawLighting(ctx, state, cam);

    // Всплывающий текст
    ctx.textAlign = 'center';
    for (const pop of popups) {
      const s = this.worldToScreen(pop.x, pop.y, cam);
      ctx.globalAlpha = Math.max(0, Math.min(1, pop.life / pop.maxLife * 1.4));
      ctx.font = `700 ${Math.round(14 * Math.max(0.85, cam.zoom * 0.9))}px system-ui, sans-serif`;
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#2c1d13';
      ctx.strokeText(pop.text, s.x, s.y);
      ctx.fillStyle = pop.color || '#f6ebd4';
      ctx.fillText(pop.text, s.x, s.y);
    }
    ctx.globalAlpha = 1;

    // Миникарта-компас
    this.renderMinimap(state, cam);
  }

  drawShadow(ctx, x, y, rx, ry) {
    ctx.fillStyle = 'rgba(44, 29, 19, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawPlayer(ctx, p, x, y, z) {
    this.drawShadow(ctx, x, y + 4 * z, 18 * z, 8 * z);
    const bob = Math.sin(p.walkPhase * 10) * 3 * z;
    const tilt = p.mineAnim > 0 ? Math.sin(p.mineAnim * 24) * 0.22 * p.facing : 0;

    ctx.save();
    ctx.translate(x, y + bob);
    if (p.invuln > 0 && Math.floor(this.time * 18) % 2 === 0) ctx.globalAlpha = 0.6;
    ctx.rotate(tilt);
    ctx.scale(p.facing < 0 ? -1 : 1, 1);

    const walkLoaded = this.heroWalkImg.complete && this.heroWalkImg.naturalWidth > 0;
    if (p.isMoving && walkLoaded) {
      const frames = 5;
      const frame = Math.floor(p.walkPhase * 9) % frames;
      const fw = this.heroWalkImg.naturalWidth / frames;
      const fh = this.heroWalkImg.naturalHeight;
      const h = 86 * z;
      const w = h * (fw / fh);
      ctx.drawImage(this.heroWalkImg, frame * fw, 0, fw, fh, -w * 0.5, -h + 8 * z, w, h);
    } else if (this.heroReady) {
      const h = 86 * z;
      const w = h * (this.heroImg.width / this.heroImg.height);
      ctx.drawImage(this.heroImg, -w * 0.5, -h + 8 * z, w, h);
    } else {
      ctx.fillStyle = '#3d8b8c';
      ctx.fillRect(-14 * z, -52 * z, 28 * z, 44 * z);
    }
    ctx.restore();

    // Свечение фонаря
    if (p.lanternOn) {
      ctx.fillStyle = 'rgba(255, 214, 112, 0.24)';
      ctx.beginPath();
      ctx.arc(x + p.facing * 12 * z, y - 22 * z, 18 * z, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawStructure(ctx, st, x, y, z, state) {
    if (st.type === 'house') {
      const lvl = state.houseLevel;
      const scale = 1 + (lvl - 1) * 0.08;
      const sz = z * scale;
      this.drawShadow(ctx, x, y + 10 * sz, 62 * sz, 22 * sz);
      if (this.cabinReady) {
        const h = 138 * sz;
        const w = h * (this.cabinImg.width / this.cabinImg.height);
        ctx.drawImage(this.cabinImg, x - w * 0.5, y - h + 22 * sz, w, h);
        this.drawLabel(ctx, `Дом Ур.${lvl} [E]`, x, y - h + 14 * sz, z);
        return;
      }
      // Стены
      ctx.fillStyle = '#8f5934';
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x - 52 * sz, y - 58 * sz, 104 * sz, 64 * sz, 6 * sz);
      ctx.fill();
      ctx.stroke();
      // Брёвна
      ctx.strokeStyle = '#5e3a20';
      ctx.lineWidth = 1.5;
      for (let i = 1; i <= 4; i++) {
        ctx.beginPath();
        ctx.moveTo(x - 50 * sz, y - 58 * sz + i * 13 * sz);
        ctx.lineTo(x + 50 * sz, y - 58 * sz + i * 13 * sz);
        ctx.stroke();
      }
      // Крыша
      ctx.fillStyle = lvl >= 4 ? '#2f5d62' : lvl >= 3 ? '#7c3f2c' : '#5e3a20';
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 62 * sz, y - 52 * sz);
      ctx.lineTo(x, y - 102 * sz);
      ctx.lineTo(x + 62 * sz, y - 52 * sz);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Труба
      ctx.fillStyle = '#756f67';
      ctx.fillRect(x - 36 * sz, y - 104 * sz, 18 * sz, 32 * sz);
      ctx.strokeRect(x - 36 * sz, y - 104 * sz, 18 * sz, 32 * sz);
      // Дверь
      ctx.fillStyle = '#4f2e18';
      ctx.fillRect(x - 14 * sz, y - 34 * sz, 28 * sz, 40 * sz);
      ctx.strokeRect(x - 14 * sz, y - 34 * sz, 28 * sz, 40 * sz);
      // Тёплые окна
      ctx.fillStyle = '#ffd27d';
      ctx.fillRect(x - 40 * sz, y - 38 * sz, 18 * sz, 18 * sz);
      ctx.strokeRect(x - 40 * sz, y - 38 * sz, 18 * sz, 18 * sz);
      ctx.fillRect(x + 22 * sz, y - 38 * sz, 18 * sz, 18 * sz);
      ctx.strokeRect(x + 22 * sz, y - 38 * sz, 18 * sz, 18 * sz);
      // Табличка уровня
      this.drawLabel(ctx, `Дом Ур.${lvl} [E]`, x, y - 110 * sz, z);
    } else if (st.type === 'barn') {
      this.drawShadow(ctx, x, y + 6 * z, 48 * z, 16 * z);
      if (this.barnReady) {
        const h = 112 * z;
        const w = h * (this.barnImg.width / this.barnImg.height);
        ctx.drawImage(this.barnImg, x - w * 0.5, y - h + 20 * z, w, h);
        this.drawLabel(ctx, 'Склад [E]', x, y - h + 14 * z, z);
        return;
      }
      ctx.fillStyle = '#7a4b2a';
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2;
      ctx.fillRect(x - 34 * z, y - 42 * z, 68 * z, 44 * z);
      ctx.strokeRect(x - 34 * z, y - 42 * z, 68 * z, 44 * z);
      ctx.fillStyle = '#5e3a20';
      ctx.beginPath();
      ctx.moveTo(x - 40 * z, y - 42 * z);
      ctx.lineTo(x, y - 66 * z);
      ctx.lineTo(x + 40 * z, y - 42 * z);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      this.drawLabel(ctx, 'Склад [E]', x, y - 72 * z, z);
    } else if (st.type === 'campfire') {
      this.drawShadow(ctx, x, y + 2 * z, 26 * z, 10 * z);
      if (this.campfireReady) {
        const fl = 1 + Math.sin(this.time * 9) * 0.035;
        const h = 62 * z * fl;
        const w = h * (this.campfireImg.width / this.campfireImg.height);
        ctx.drawImage(this.campfireImg, x - w * 0.5, y - h + 14 * z, w, h);
        this.drawLabel(ctx, 'Костёр [E]', x, y - h + 8 * z, z);
        return;
      }
      // Камни вокруг
      ctx.fillStyle = '#8b857c';
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 18 * z, y + Math.sin(a) * 9 * z, 6 * z, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // Пламя
      const fl = Math.sin(this.time * 12) * 3 * z;
      ctx.fillStyle = '#ff7b29';
      ctx.beginPath();
      ctx.moveTo(x - 11 * z, y);
      ctx.quadraticCurveTo(x, y - 34 * z - fl, x + 11 * z, y);
      ctx.fill();
      ctx.fillStyle = '#ffd966';
      ctx.beginPath();
      ctx.moveTo(x - 6 * z, y);
      ctx.quadraticCurveTo(x, y - 22 * z - fl * 0.7, x + 6 * z, y);
      ctx.fill();
      this.drawLabel(ctx, 'Костёр [E]', x, y - 38 * z, z);
    } else if (st.type === 'smelter') {
      this.drawShadow(ctx, x, y + 6 * z, 32 * z, 12 * z);
      if (this.smelterReady) {
        const h = 84 * z;
        const w = h * (this.smelterImg.width / this.smelterImg.height);
        ctx.drawImage(this.smelterImg, x - w * 0.5, y - h + 16 * z, w, h);
        this.drawLabel(ctx, 'Плавильня [E]', x, y - h + 12 * z, z);
        return;
      }
      ctx.fillStyle = '#7c7872';
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 22 * z, y - 46 * z, 44 * z, 48 * z, 8 * z);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff8c32';
      ctx.beginPath();
      ctx.arc(x, y - 12 * z, 10 * z, Math.PI, 0);
      ctx.fill();
      this.drawLabel(ctx, 'Плавильня [E]', x, y - 54 * z, z);
    } else if (st.type === 'workbench') {
      this.drawShadow(ctx, x, y + 4 * z, 30 * z, 10 * z);
      if (this.workbenchReady) {
        const h = 64 * z;
        const w = h * (this.workbenchImg.width / this.workbenchImg.height);
        ctx.drawImage(this.workbenchImg, x - w * 0.5, y - h + 16 * z, w, h);
        this.drawLabel(ctx, 'Верстак [E]', x, y - h + 12 * z, z);
        return;
      }
      ctx.fillStyle = '#9c6639';
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2;
      ctx.fillRect(x - 26 * z, y - 24 * z, 52 * z, 14 * z);
      ctx.strokeRect(x - 26 * z, y - 24 * z, 52 * z, 14 * z);
      ctx.fillRect(x - 20 * z, y - 10 * z, 7 * z, 14 * z);
      ctx.fillRect(x + 13 * z, y - 10 * z, 7 * z, 14 * z);
      this.drawLabel(ctx, 'Верстак [E]', x, y - 34 * z, z);
    } else if (st.type === 'garden') {
      if (this.spr.garden.ready) {
        const h = 168 * z;
        const w = h * (this.spr.garden.width / this.spr.garden.height);
        ctx.drawImage(this.spr.garden, x - w * 0.5, y - h * 0.52, w, h);
        this.drawLabel(ctx, state.garden.stage === 2 ? 'Урожай! [E]' : 'Грядка [E]', x, y - h * 0.45, z);
        return;
      }
      ctx.fillStyle = '#634328';
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 1.8;
      ctx.fillRect(x - 36 * z, y - 18 * z, 72 * z, 36 * z);
      ctx.strokeRect(x - 36 * z, y - 18 * z, 72 * z, 36 * z);
      if (state.garden.stage >= 1) {
        ctx.fillStyle = state.garden.stage === 2 ? '#3f8245' : '#6ea655';
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.arc(x + i * 20 * z, y, (state.garden.stage === 2 ? 9 : 5) * z, 0, Math.PI * 2);
          ctx.fill();
        }
        if (state.garden.stage === 2) {
          ctx.fillStyle = '#d94d4d';
          for (let i = -1; i <= 1; i++) {
            ctx.beginPath();
            ctx.arc(x + i * 20 * z, y - 2 * z, 3 * z, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      this.drawLabel(ctx, state.garden.stage === 2 ? 'Урожай! [E]' : 'Грядка [E]', x, y - 26 * z, z);
    } else if (st.type === 'pier') {
      if (this.spr.pier.ready) {
        const ph = 112 * z;
        const pw = ph * (this.spr.pier.width / this.spr.pier.height);
        ctx.drawImage(this.spr.pier, x - pw * 0.5, y - ph * 0.55, pw, ph);
        if (this.spr.boat.ready) {
          const bh = 74 * z;
          const bw = bh * (this.spr.boat.width / this.spr.boat.height);
          ctx.drawImage(this.spr.boat, x + 20 * z - bw * 0.35, y + 18 * z - bh * 0.4, bw, bh);
        }
        this.drawLabel(ctx, 'Причал (рыба) [E]', x, y - ph * 0.48, z);
        return;
      }
      ctx.fillStyle = '#8f5934';
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2;
      ctx.fillRect(x - 42 * z, y - 18 * z, 84 * z, 36 * z);
      ctx.strokeRect(x - 42 * z, y - 18 * z, 84 * z, 36 * z);
      // Лодка рядом
      ctx.fillStyle = '#6e4223';
      ctx.beginPath();
      ctx.ellipse(x + 28 * z, y + 32 * z, 28 * z, 11 * z, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      this.drawLabel(ctx, 'Причал (рыба) [E]', x, y - 26 * z, z);
    } else if (st.type === 'npc_trader' || st.type === 'npc_ferryman') {
      this.drawShadow(ctx, x, y + 3 * z, 14 * z, 6 * z);
      ctx.fillStyle = st.type === 'npc_trader' ? '#c28b42' : '#3a6f82';
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 10 * z, y - 34 * z, 20 * z, 34 * z, 6 * z);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f2c6a0';
      ctx.beginPath();
      ctx.arc(x, y - 40 * z, 9 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      this.drawLabel(ctx, `${st.name} [E]`, x, y - 55 * z, z);
    }
  }

  drawOutpost(ctx, o, x, y, z, state) {
    const op = state.outposts[o.id];
    this.drawShadow(ctx, x, y + 8 * z, 38 * z, 14 * z);
    ctx.fillStyle = op.level > 0 ? '#3f8245' : '#8a7a68';
    ctx.strokeStyle = '#2c1d13';
    ctx.lineWidth = 2.5;
    ctx.fillRect(x - 30 * z, y - 38 * z, 60 * z, 40 * z);
    ctx.strokeRect(x - 30 * z, y - 38 * z, 60 * z, 40 * z);
    const label = op.level > 0
      ? `${o.name} Ур.${op.level} (${op.buffer})`
      : op.guardiansLeft > 0
        ? `${o.name} (стражи: ${op.guardiansLeft})`
        : `${o.name} [E]`;
    this.drawLabel(ctx, label, x, y - 48 * z, z);
  }

  drawNode(ctx, n, x, y, z) {
    const shake = n.hitTimer > 0 ? Math.sin(this.time * 40) * 3 * z : 0;
    const ox = x + shake;
    if (n.type === 'tree') {
      this.drawShadow(ctx, x, y + 3 * z, 24 * z, 9 * z);
      if (this.pineReady) {
        const h = 86 * z;
        const w = h * (this.pineImg.width / this.pineImg.height);
        ctx.drawImage(this.pineImg, ox - w * 0.5, y - h + 10 * z, w, h);
        return;
      }
      ctx.fillStyle = '#6b4226';
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2;
      ctx.fillRect(ox - 5 * z, y - 22 * z, 10 * z, 24 * z);
      ctx.strokeRect(ox - 5 * z, y - 22 * z, 10 * z, 24 * z);
      ctx.fillStyle = '#3f8245';
      for (let i = 0; i < 3; i++) {
        const ty = y - 20 * z - i * 16 * z;
        const tw = (28 - i * 6) * z;
        ctx.beginPath();
        ctx.moveTo(ox - tw, ty);
        ctx.lineTo(ox, ty - 26 * z);
        ctx.lineTo(ox + tw, ty);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    } else if (n.type === 'bush') {
      this.drawShadow(ctx, x, y + 2 * z, 18 * z, 7 * z);
      if (this.spr.bush.ready) {
        const h = 56 * z;
        const w = h * (this.spr.bush.width / this.spr.bush.height);
        ctx.drawImage(this.spr.bush, ox - w * 0.5, y - h + 12 * z, w, h);
        return;
      }
      ctx.fillStyle = '#3e7c3e';
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(ox, y - 10 * z, 15 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#d94d4d';
      ctx.beginPath();
      ctx.arc(ox - 6 * z, y - 12 * z, 3 * z, 0, Math.PI * 2);
      ctx.arc(ox + 5 * z, y - 8 * z, 3 * z, 0, Math.PI * 2);
      ctx.arc(ox + 1 * z, y - 16 * z, 2.5 * z, 0, Math.PI * 2);
      ctx.fill();
    } else if (n.type === 'log') {
      this.drawShadow(ctx, x, y + 3 * z, 20 * z, 6 * z);
      if (this.spr.log.ready) {
        const h = 54 * z;
        const w = h * (this.spr.log.width / this.spr.log.height);
        ctx.drawImage(this.spr.log, ox - w * 0.5, y - h + 14 * z, w, h);
        return;
      }
      ctx.fillStyle = '#8f5934';
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(ox - 20 * z, y - 12 * z, 40 * z, 14 * z, 6 * z);
      ctx.fill();
      ctx.stroke();
    } else {
      const nodeSpr = this.spr[n.type];
      if (nodeSpr && nodeSpr.ready) {
        this.drawShadow(ctx, x, y + 2 * z, 18 * z, 8 * z);
        const h = 54 * z;
        const w = h * (nodeSpr.width / nodeSpr.height);
        ctx.drawImage(nodeSpr, ox - w * 0.5, y - h + 12 * z, w, h);
        return;
      }
      // Камни, руды, металлолом, споры, ракушки
      const colors = {
        rock: '#8f8b81',
        copper: '#858077',
        iron: '#6e737b',
        coal: '#3f3f44',
        gold: '#807a6e',
        relic: '#51697c',
        clay: '#9e6b4a',
        spore: '#5a8f7a',
        scrap: '#6a6663',
        crate: '#9c6639',
        battery: '#4b6b5c',
        sample: '#4e7f99',
        shell: '#f2e4c9',
        mushroom: '#b85042',
      };
      this.drawShadow(ctx, x, y + 2 * z, 16 * z, 7 * z);
      ctx.fillStyle = colors[n.type] || '#8f8b81';
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(ox - 16 * z, y);
      ctx.lineTo(ox - 11 * z, y - 18 * z);
      ctx.lineTo(ox + 3 * z, y - 22 * z);
      ctx.lineTo(ox + 16 * z, y - 10 * z);
      ctx.lineTo(ox + 14 * z, y + 2 * z);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Прожилки руды
      if (['copper', 'iron', 'gold', 'relic', 'spore'].includes(n.type)) {
        ctx.fillStyle = n.type === 'copper' ? '#e88b3a'
          : n.type === 'gold' ? '#ffd24d'
            : n.type === 'relic' ? '#5ed3f3'
              : n.type === 'spore' ? '#9cffb0'
                : '#cfd6de';
        ctx.beginPath();
        ctx.arc(ox - 4 * z, y - 10 * z, 3.5 * z, 0, Math.PI * 2);
        ctx.arc(ox + 5 * z, y - 6 * z, 3 * z, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawCrate(ctx, x, y, z, isLostBag) {
    this.drawShadow(ctx, x, y + 2 * z, 13 * z, 5 * z);
    ctx.fillStyle = isLostBag ? '#c44536' : '#a86b3a';
    ctx.strokeStyle = '#2c1d13';
    ctx.lineWidth = 2;
    ctx.fillRect(x - 11 * z, y - 18 * z, 22 * z, 18 * z);
    ctx.strokeRect(x - 11 * z, y - 18 * z, 22 * z, 18 * z);
    this.drawLabel(ctx, isLostBag ? 'Мешок [E]' : 'Ящик [E]', x, y - 24 * z, z);
  }

  drawEnemy(ctx, e, x, y, z) {
    this.drawShadow(ctx, x, y + 4 * z, 16 * z, 6 * z);
    ctx.fillStyle = e.type === 'crab' ? '#8f4d43' : e.type === 'wolf' ? '#5e6066' : '#6e4a38';
    ctx.strokeStyle = '#2c1d13';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(x, y - 12 * z, 16 * z, 12 * z, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Полоска HP
    const bw = 30 * z;
    ctx.fillStyle = '#2c1d13';
    ctx.fillRect(x - bw * 0.5, y - 32 * z, bw, 5 * z);
    ctx.fillStyle = '#e04f3e';
    ctx.fillRect(x - bw * 0.5 + 1, y - 31 * z, (bw - 2) * Math.max(0, e.hp / e.maxHp), 3 * z);
  }

  drawLabel(ctx, text, x, y, z) {
    ctx.font = `600 ${Math.max(10, Math.round(11 * z))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(44,29,19,0.85)';
    ctx.strokeText(text, x, y);
    ctx.fillStyle = '#f6ebd4';
    ctx.fillText(text, x, y);
  }

  drawLighting(ctx, state, cam) {
    const t = state.timeOfDay; // 0..1
    let alpha = 0;
    let tint = '18, 22, 42';
    if (t < 0.22) {
      alpha = 0.55 * (1 - t / 0.22); // рассвет
    } else if (t > 0.72 && t <= 0.86) {
      alpha = ((t - 0.72) / 0.14) * 0.45; // закат
      tint = '46, 26, 22';
    } else if (t > 0.86) {
      alpha = 0.45 + ((t - 0.86) / 0.14) * 0.22; // ночь
    }
    if (alpha <= 0.02) return;

    const lctx = this.lightCtx;
    const lw = this.lightCanvas.width;
    const lh = this.lightCanvas.height;
    const sx = lw / this.viewW;
    const sy = lh / this.viewH;

    lctx.globalCompositeOperation = 'source-over';
    lctx.clearRect(0, 0, lw, lh);
    lctx.fillStyle = `rgba(${tint}, ${alpha.toFixed(3)})`;
    lctx.fillRect(0, 0, lw, lh);

    // Вырезы тёплого света
    lctx.globalCompositeOperation = 'destination-out';
    const punch = (wx, wy, radTiles) => {
      const s = this.worldToScreen(wx, wy, cam);
      const cx = s.x * sx;
      const cy = s.y * sy;
      const r = radTiles * TILE_SIZE * cam.zoom * sx;
      const g = lctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(cx, cy, r, 0, Math.PI * 2);
      lctx.fill();
    };

    punch(54.0, 60.5, 5.8); // костёр
    punch(48.5, 57.5, 4.4); // окна дома
    punch(58.0, 57.5, 3.8); // плавильня
    punch(state.player.x, state.player.y, state.player.lanternOn ? 5.2 : 2.3);

    ctx.drawImage(this.lightCanvas, 0, 0, this.viewW, this.viewH);
  }

  renderMinimap(state, cam) {
    if (!this.miniCtx) return;
    const ctx = this.miniCtx;
    const w = this.minimapCanvas.width;
    const h = this.minimapCanvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w / 2 - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(this.groundCache, 0, 0, w, h);

    // Аванпосты
    for (const o of OUTPOSTS) {
      const op = state.outposts[o.id];
      ctx.fillStyle = op.level > 0 ? '#52e069' : '#ffd24d';
      ctx.beginPath();
      ctx.arc((o.x / MAP_SIZE) * w, (o.y / MAP_SIZE) * h, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Игрок
    ctx.fillStyle = '#ff4f3a';
    ctx.strokeStyle = '#f6ebd4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc((state.player.x / MAP_SIZE) * w, (state.player.y / MAP_SIZE) * h, 3.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }
}
