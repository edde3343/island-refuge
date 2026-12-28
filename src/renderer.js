// 2.5D Canvas-рендер в тёплом иллюстрированном стиле с Y-сортировкой, lightmap и кэшем тайлов
import { MAP_SIZE, TILE_SIZE, OUTPOSTS } from './data.js';

const TILE_COLORS = {
  water: '#5aa6ad',
  sand: '#e6cf9b',
  grass: '#84a356',
  pine_grass: '#618244',
  path: '#d6b57f',
  stone_ground: '#959187',
  swamp_grass: '#577355',
  mud: '#665642',
  asphalt: '#6e6a64',
  dirt: '#9c805d',
  cliff_ground: '#6a7178',
};

export class Renderer {
  constructor(canvas, minimapCanvas, world, worldMeta = null) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.minimapCanvas = minimapCanvas;
    this.miniCtx = minimapCanvas ? minimapCanvas.getContext('2d') : null;
    this.world = world;
    this.worldMeta = worldMeta;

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
      copper: loadSpr('./assets/copper_ore.png'),
      crate: loadSpr('./assets/crate.png'),
      mushroom: loadSpr('./assets/mushroom.png'),
      shell: loadSpr('./assets/shell.png'),
    };

    this.lightCanvas = document.createElement('canvas');
    this.lightCtx = this.lightCanvas.getContext('2d');

    this.tex = {};
    this._rebuildTimer = null;
    const loadTex = (key, src) => {
      const im = new Image();
      im.src = src;
      im.ready = false;
      im.onload = () => {
        im.ready = true;
        if (this._rebuildTimer) clearTimeout(this._rebuildTimer);
        this._rebuildTimer = setTimeout(() => {
          this._rebuildTimer = null;
          this.groundCache = this.buildGroundCache();
        }, 80);
      };
      this.tex[key] = im;
    };
    loadTex('grass', './assets/tex_grass.jpg?v=78');
    loadTex('pine_grass', './assets/tex_pine.jpg?v=78');
    loadTex('sand', './assets/tex_sand.jpg?v=78');
    loadTex('path', './assets/tex_path.jpg?v=78');
    loadTex('water', './assets/tex_water.jpg?v=78');
    loadTex('shore_strip', './assets/shore_strip.jpg?v=78');
    loadTex('deco_grass', './assets/deco_grass.png?v=77');
    loadTex('deco_fern', './assets/deco_fern.png?v=78');
    loadTex('deco_path', './assets/deco_path.png?v=77');
    loadTex('cliff_ledge', './assets/cliff_ledge.png?v=78');
    loadTex('cliff_corner', './assets/cliff_corner.png?v=77');

    this.groundCache = this.buildGroundCache();
    this.terrainProps = this.buildTerrainProps();
    this.time = 0;
  }

  buildTerrainProps() {
    const props = [];
    const hash = (x, y, s = 1) => {
      const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
      return h - Math.floor(h);
    };
    const tileAt = (x, y) => {
      if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) return 'water';
      return this.world.tiles[y * MAP_SIZE + x];
    };
    const nearBase = (x, y) => this.world.structures.some(st => Math.hypot(st.x - x, st.y - y) < 2.2);

    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        const t = tileAt(x, y);
        const south = tileAt(x, y + 1);
        const f = hash(x, y, 41);
        const f2 = hash(x, y, 47);
        const isCliff = t === 'cliff_ground' || t === 'stone_ground';
        const isTurf = t === 'grass' || t === 'pine_grass';

        if (isCliff && south !== 'cliff_ground' && south !== 'stone_ground' && x % 3 === 0) {
          props.push({
            x: x + 0.5,
            y: y + 1.0,
            key: (x + y) % 2 === 0 ? 'cliff_ledge' : 'cliff_corner',
            scale: 2.8,
            shadow: true,
          });
        } else if (isTurf && f > 0.90 && !nearBase(x + 0.5, y + 0.5)) {
          props.push({
            x: x + 0.25 + f2 * 0.5,
            y: y + 0.35 + (1 - f2) * 0.4,
            key: 'deco_fern',
            scale: 0.95 + (f - 0.9) * 3.0,
            shadow: true,
          });
        }
      }
    }
    return props;
  }

  buildGroundCache() {
    const pxPerTile = 16;
    const c = document.createElement('canvas');
    c.width = MAP_SIZE * pxPerTile;
    c.height = MAP_SIZE * pxPerTile;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const hash = (x, y, s = 1) => {
      const h = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453;
      return h - Math.floor(h);
    };
    const tileAt = (x, y) => {
      if (x < 0 || y < 0 || x >= MAP_SIZE || y >= MAP_SIZE) return 'water';
      return this.world.tiles[y * MAP_SIZE + x];
    };

    // Создаём паттерны с правильным масштабом (512px -> ~128px, т.е. 4x4 тайла)
    const patterns = {};
    const makePattern = (key, scale = 0.25) => {
      const im = this.tex?.[key];
      if (!im?.ready) return null;
      try {
        const p = ctx.createPattern(im, 'repeat');
        if (p && typeof DOMMatrix !== 'undefined' && p.setTransform) {
          p.setTransform(new DOMMatrix().scale(scale));
        }
        return p;
      } catch {
        return null;
      }
    };
    patterns.water = makePattern('water', 0.30);
    patterns.sand = makePattern('sand', 0.28);
    patterns.grass = makePattern('grass', 0.26);
    patterns.pine_grass = makePattern('pine_grass', 0.26);
    patterns.path = makePattern('path', 0.25);

    const fillFor = (t) => patterns[t] || TILE_COLORS[t] || '#84a356';

    // Слой 1: Сплошной океан
    ctx.fillStyle = fillFor('water');
    ctx.fillRect(0, 0, c.width, c.height);

    // Хелпер для рисования мягкого органичного слоя тайлов
    const drawOrganicLayer = (tileTypes, radiusFactor = 0.72, jitterAmp = 3.5) => {
      const set = new Set(Array.isArray(tileTypes) ? tileTypes : [tileTypes]);
      for (let y = 0; y < MAP_SIZE; y++) {
        for (let x = 0; x < MAP_SIZE; x++) {
          const t = tileAt(x, y);
          if (!set.has(t)) continue;
          const cx = x * pxPerTile + pxPerTile * 0.5;
          const cy = y * pxPerTile + pxPerTile * 0.5;
          const jx = (hash(x, y, 11) - 0.5) * jitterAmp;
          const jy = (hash(x, y, 17) - 0.5) * jitterAmp;
          ctx.fillStyle = fillFor(t);
          ctx.beginPath();
          ctx.arc(cx + jx, cy + jy, pxPerTile * radiusFactor, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    // Слой 2: Пена прибоя вокруг суши (рисуется под песком)
    ctx.fillStyle = 'rgba(244, 251, 252, 0.55)';
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        if (tileAt(x, y) === 'water') continue;
        const nearWater =
          tileAt(x - 1, y) === 'water' || tileAt(x + 1, y) === 'water' ||
          tileAt(x, y - 1) === 'water' || tileAt(x, y + 1) === 'water';
        if (!nearWater) continue;
        const cx = x * pxPerTile + pxPerTile * 0.5;
        const cy = y * pxPerTile + pxPerTile * 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, pxPerTile * 0.92, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Слой 3: Базовая подложка песка под всей сушей + тёмная кромка воды
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        if (tileAt(x, y) === 'water') continue;
        const cx = x * pxPerTile + pxPerTile * 0.5;
        const cy = y * pxPerTile + pxPerTile * 0.5;
        if (tileAt(x, y + 1) === 'water') {
          ctx.fillStyle = 'rgba(92, 68, 42, 0.34)';
          ctx.beginPath();
          ctx.arc(cx, cy + 4, pxPerTile * 0.78, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = fillFor('sand');
        ctx.beginPath();
        ctx.arc(cx, cy, pxPerTile * 0.76, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Слой 4: Низкие грунты (болото, грязь, асфальт, земля)
    drawOrganicLayer(['swamp_grass', 'mud', 'asphalt', 'dirt'], 0.74, 3);

    // Слой 5: Луга и хвойный лес
    drawOrganicLayer('grass', 0.74, 3.5);
    drawOrganicLayer('pine_grass', 0.74, 3.5);

    // Слой 6: Тропинки с лёгкой тёмной обводкой
    ctx.fillStyle = 'rgba(112, 78, 40, 0.22)';
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        if (tileAt(x, y) !== 'path') continue;
        ctx.beginPath();
        ctx.arc(x * pxPerTile + pxPerTile * 0.5, y * pxPerTile + pxPerTile * 0.5, pxPerTile * 0.72, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    drawOrganicLayer('path', 0.66, 2.5);

    // Слой 7: Каменистые и скальные плато
    drawOrganicLayer(['stone_ground', 'cliff_ground'], 0.72, 2);

    // Слой 8: Уступы скал, травяные террасы и декор (папоротник, лужайки)
    for (let y = 0; y < MAP_SIZE; y++) {
      for (let x = 0; x < MAP_SIZE; x++) {
        const t = tileAt(x, y);
        const px = x * pxPerTile;
        const py = y * pxPerTile;
        const f = hash(x, y, 23);
        const f2 = hash(x, y, 29);
        const south = tileAt(x, y + 1);

        const isCliff = t === 'cliff_ground' || t === 'stone_ground';
        const isTurf = t === 'grass' || t === 'pine_grass';

        if (isCliff && south !== 'cliff_ground' && south !== 'stone_ground') {
          ctx.fillStyle = 'rgba(36, 22, 12, 0.24)';
          ctx.fillRect(px, py + pxPerTile, pxPerTile, 6);
          ctx.fillStyle = t === 'cliff_ground' ? '#6d6259' : '#7f786f';
          ctx.fillRect(px, py + pxPerTile - 8, pxPerTile, 9);
          ctx.fillStyle = t === 'cliff_ground' ? '#719147' : '#859c54';
          ctx.fillRect(px, py + pxPerTile - 10, pxPerTile, 3);
        } else if (isTurf && (south === 'sand' || south === 'water')) {
          ctx.fillStyle = 'rgba(36, 22, 12, 0.22)';
          ctx.fillRect(px, py + pxPerTile, pxPerTile, 4);
          ctx.fillStyle = '#7d5a3b';
          ctx.fillRect(px, py + pxPerTile - 5, pxPerTile, 6);
          ctx.fillStyle = t === 'grass' ? '#84a356' : '#618244';
          ctx.fillRect(px, py + pxPerTile - 6, pxPerTile, 3);
        } else if (t === 'grass' && f > 0.84 && f <= 0.90) {
          ctx.fillStyle = f2 > 0.5 ? '#f7e58b' : '#fff7e0';
          ctx.beginPath();
          ctx.arc(px + 8 + f2 * 16, py + 8 + (1 - f2) * 16, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
    return c;
  }

  resize(width, height) {
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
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
    // Привязка камеры к сетке физических пикселей убирает дрожание объектов и ресурсов относительно карты
    const pxScale = Math.max(0.01, TILE_SIZE * cam.zoom * this.dpr);
    cam = {
      x: Math.round(cam.x * pxScale) / pxScale,
      y: Math.round(cam.y * pxScale) / pxScale,
      zoom: cam.zoom,
    };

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

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (this.worldMeta?.loading) {
      ctx.fillStyle = '#5fb5b8';
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    } else if (this.worldMeta?.useBaked && (this.worldMeta.chunks?.length || this.worldMeta.bakedImage)) {
      const aspect = this.worldMeta.mapH / this.worldMeta.mapW;
      const center = this.worldToScreen(MAP_SIZE * 0.5, MAP_SIZE * 0.5, cam);
      const drawW = Math.round(Math.max(this.worldMeta.mapW, MAP_SIZE * 26) * cam.zoom);
      const drawH = Math.round(drawW * aspect);
      const left = Math.round(center.x - drawW * 0.5);
      const top = Math.round(center.y - drawH * 0.5);
      if (this.worldMeta.chunks?.length) {
        const cc = this.worldMeta.chunkCols || 2;
        const cr = this.worldMeta.chunkRows || 2;
        const cw = drawW / cc;
        const ch = drawH / cr;
        for (const chunk of this.worldMeta.chunks) {
          const cx = Math.floor(left + chunk.col * cw);
          const cy = Math.floor(top + chunk.row * ch);
          const dw = Math.ceil(cw) + 1;
          const dh = Math.ceil(ch) + 1;
          if (cx + dw < -2 || cx > this.viewW + 2 || cy + dh < -2 || cy > this.viewH + 2) continue;
          ctx.drawImage(chunk.img, cx, cy, dw, dh);
        }
      } else {
        ctx.drawImage(this.worldMeta.bakedImage, left, top, drawW, drawH);
      }
    } else {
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
    }

    // Анимированная пена у берега (только для процедурной карты)
    if (!this.worldMeta?.useBaked) {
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
    }

    // Собираем все объекты для Y-сортировки
    const drawList = [];

    for (const st of this.world.structures) {
      drawList.push({ y: st.y, kind: 'structure', obj: st });
    }
    for (const o of OUTPOSTS) {
      drawList.push({ y: o.y, kind: 'outpost', obj: o });
    }
    if (!this.worldMeta?.useBaked && Array.isArray(this.terrainProps)) {
      for (const tp of this.terrainProps) {
        if (tp.x < minTx - 3 || tp.x > maxTx + 3 || tp.y < minTy - 3 || tp.y > maxTy + 3) continue;
        drawList.push({ y: tp.y, kind: 'prop', obj: tp });
      }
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
      else if (item.kind === 'prop') {
        const spr = this.tex?.[item.obj.key];
        if (spr?.ready) {
          const w = TILE_SIZE * item.obj.scale * cam.zoom;
          const h = w * (spr.height / spr.width);
          if (item.obj.shadow) {
            this.drawShadow(ctx, s.x, s.y, w * 0.42, h * 0.16);
          }
          ctx.drawImage(spr, s.x - w * 0.5, s.y - h * 0.78, w, h);
        }
      }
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
    // Мягкая направленная тень (солнце сверху-слева) + плотная контактная тень для объёма 2.5D
    ctx.fillStyle = 'rgba(36, 22, 12, 0.16)';
    ctx.beginPath();
    ctx.ellipse(x + rx * 0.2, y + ry * 0.24, rx * 1.18, ry * 1.08, 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(36, 22, 12, 0.34)';
    ctx.beginPath();
    ctx.ellipse(x, y, rx * 0.92, ry * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawPlayer(ctx, p, x, y, z) {
    this.drawShadow(ctx, x, y + 5 * z, 24 * z, 10 * z);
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
      const h = 126 * z;
      const w = h * (fw / fh);
      ctx.drawImage(this.heroWalkImg, frame * fw, 0, fw, fh, -w * 0.5, -h + 10 * z, w, h);
    } else if (this.heroReady) {
      const h = 126 * z;
      const w = h * (this.heroImg.width / this.heroImg.height);
      ctx.drawImage(this.heroImg, -w * 0.5, -h + 10 * z, w, h);
    } else {
      ctx.fillStyle = '#3d8b8c';
      ctx.fillRect(-18 * z, -68 * z, 36 * z, 58 * z);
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
        this.drawLabel(ctx, 'Печь [E]', x, y - h + 12 * z, z);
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
      this.drawLabel(ctx, 'Печь [E]', x, y - 54 * z, z);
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
          const boatBob = Math.sin(this.time * 2.1) * 2.5 * z;
          const boatTilt = Math.sin(this.time * 1.4 + 0.6) * 0.035;
          ctx.save();
          ctx.translate(x + 20 * z, y + 18 * z + boatBob);
          ctx.rotate(boatTilt);
          ctx.drawImage(this.spr.boat, -bw * 0.35, -bh * 0.4, bw, bh);
          ctx.restore();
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
      const boatBob = Math.sin(this.time * 2.1) * 2.5 * z;
      ctx.fillStyle = '#6e4223';
      ctx.beginPath();
      ctx.ellipse(x + 28 * z, y + 32 * z + boatBob, 28 * z, 11 * z, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      this.drawLabel(ctx, 'Причал (рыба) [E]', x, y - 26 * z, z);
    } else if (st.type === 'npc_trader') {
      const breathe = Math.sin(this.time * 2.6 + x * 0.05) * 1.2 * z;
      this.drawShadow(ctx, x, y + 3 * z, 15 * z, 6.5 * z);
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2;

      // Сапоги
      ctx.fillStyle = '#4f2e18';
      ctx.beginPath();
      ctx.roundRect(-8 * z, -7 * z, 6 * z, 8 * z, 2 * z);
      ctx.roundRect(2 * z, -7 * z, 6 * z, 8 * z, 2 * z);
      ctx.fill();
      ctx.stroke();

      // Тело / туника торговца
      ctx.fillStyle = '#c28b42';
      ctx.beginPath();
      ctx.roundRect(-11 * z, -33 * z + breathe, 22 * z, 28 * z - breathe, 6 * z);
      ctx.fill();
      ctx.stroke();

      // Светлый фартук
      ctx.fillStyle = '#efe2c6';
      ctx.beginPath();
      ctx.roundRect(-7 * z, -24 * z + breathe, 14 * z, 19 * z - breathe, 3 * z);
      ctx.fill();
      ctx.stroke();

      // Пояс и мешочек с монетами
      ctx.fillStyle = '#5e3a20';
      ctx.fillRect(-10.5 * z, -24 * z + breathe, 21 * z, 4 * z);
      ctx.strokeRect(-10.5 * z, -24 * z + breathe, 21 * z, 4 * z);
      ctx.fillStyle = '#e6b84c';
      ctx.beginPath();
      ctx.arc(8 * z, -17 * z + breathe, 4.5 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Красный шарф
      ctx.fillStyle = '#b84637';
      ctx.beginPath();
      ctx.roundRect(-9 * z, -34 * z + breathe, 18 * z, 6 * z, 3 * z);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(4 * z, -29 * z + breathe);
      ctx.lineTo(9 * z, -20 * z + breathe);
      ctx.lineTo(5 * z, -19 * z + breathe);
      ctx.lineTo(1 * z, -28 * z + breathe);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Голова
      ctx.fillStyle = '#f2c6a0';
      ctx.beginPath();
      ctx.arc(0, -40 * z + breathe, 9 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Глаза и румянец
      ctx.fillStyle = '#2c1d13';
      ctx.beginPath();
      ctx.arc(-3 * z, -40.5 * z + breathe, 1.3 * z, 0, Math.PI * 2);
      ctx.arc(3 * z, -40.5 * z + breathe, 1.3 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(214, 96, 77, 0.45)';
      ctx.beginPath();
      ctx.arc(-5.5 * z, -38 * z + breathe, 1.8 * z, 0, Math.PI * 2);
      ctx.arc(5.5 * z, -38 * z + breathe, 1.8 * z, 0, Math.PI * 2);
      ctx.fill();

      // Соломенная шляпа
      ctx.fillStyle = '#dfc27c';
      ctx.beginPath();
      ctx.ellipse(0, -46.5 * z + breathe, 15 * z, 4.5 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -47 * z + breathe, 8.5 * z, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#b84637';
      ctx.fillRect(-8 * z, -49 * z + breathe, 16 * z, 2.5 * z);

      ctx.restore();
      this.drawLabel(ctx, `${st.name} [E]`, x, y - 62 * z, z);
    } else if (st.type === 'npc_ferryman') {
      const breathe = Math.sin(this.time * 2.2 + 1.3) * 1.2 * z;
      this.drawShadow(ctx, x, y + 3 * z, 15 * z, 6.5 * z);
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2;

      // Весло за спиной
      ctx.save();
      ctx.translate(12 * z, -12 * z + breathe);
      ctx.rotate(0.22);
      ctx.fillStyle = '#8f5934';
      ctx.fillRect(-2 * z, -44 * z, 4 * z, 52 * z);
      ctx.strokeRect(-2 * z, -44 * z, 4 * z, 52 * z);
      ctx.fillStyle = '#a86e42';
      ctx.beginPath();
      ctx.roundRect(-5 * z, -52 * z, 10 * z, 16 * z, 4 * z);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Сапоги
      ctx.fillStyle = '#362316';
      ctx.beginPath();
      ctx.roundRect(-8 * z, -7 * z, 6 * z, 8 * z, 2 * z);
      ctx.roundRect(2 * z, -7 * z, 6 * z, 8 * z, 2 * z);
      ctx.fill();
      ctx.stroke();

      // Полосатый тельник
      ctx.fillStyle = '#efe7d6';
      ctx.beginPath();
      ctx.roundRect(-11 * z, -33 * z + breathe, 22 * z, 28 * z - breathe, 6 * z);
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = '#326375';
      for (let i = 0; i < 4; i++) {
        ctx.fillRect(-12 * z, (-29 + i * 6.5) * z + breathe, 24 * z, 3.2 * z);
      }
      ctx.restore();
      ctx.beginPath();
      ctx.roundRect(-11 * z, -33 * z + breathe, 22 * z, 28 * z - breathe, 6 * z);
      ctx.stroke();

      // Жилет
      ctx.fillStyle = '#2d4e5c';
      ctx.beginPath();
      ctx.roundRect(-11 * z, -33 * z + breathe, 5 * z, 22 * z - breathe, 2 * z);
      ctx.roundRect(6 * z, -33 * z + breathe, 5 * z, 22 * z - breathe, 2 * z);
      ctx.fill();
      ctx.stroke();

      // Фонарик в левой руке
      ctx.fillStyle = '#ffe07d';
      ctx.beginPath();
      ctx.arc(-13 * z, -18 * z + breathe, 4.5 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 224, 125, 0.28)';
      ctx.beginPath();
      ctx.arc(-13 * z, -18 * z + breathe, 9 * z, 0, Math.PI * 2);
      ctx.fill();

      // Голова + борода
      ctx.fillStyle = '#e8ba92';
      ctx.beginPath();
      ctx.arc(0, -40 * z + breathe, 9 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#756657';
      ctx.beginPath();
      ctx.arc(0, -37 * z + breathe, 7.5 * z, 0.15, Math.PI - 0.15);
      ctx.fill();
      ctx.stroke();

      // Глаза
      ctx.fillStyle = '#2c1d13';
      ctx.beginPath();
      ctx.arc(-3 * z, -41.5 * z + breathe, 1.3 * z, 0, Math.PI * 2);
      ctx.arc(3 * z, -41.5 * z + breathe, 1.3 * z, 0, Math.PI * 2);
      ctx.fill();

      // Капитанская фуражка
      ctx.fillStyle = '#2d4e5c';
      ctx.beginPath();
      ctx.roundRect(-10 * z, -52 * z + breathe, 20 * z, 8 * z, 4 * z);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2c1d13';
      ctx.beginPath();
      ctx.ellipse(0, -45 * z + breathe, 11 * z, 2.8 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0b940';
      ctx.beginPath();
      ctx.arc(0, -49 * z + breathe, 1.8 * z, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
      this.drawLabel(ctx, `${st.name} [E]`, x, y - 62 * z, z);
    } else if (
      st.type === 'station_smelter' ||
      st.type === 'station_loom' ||
      st.type === 'station_kitchen' ||
      st.type === 'station_engineering' ||
      st.type === 'station_lab'
    ) {
      const colors = {
        station_smelter: { body: '#6e5246', roof: '#c45b2d', icon: '⚒️' },
        station_loom: { body: '#a87c4f', roof: '#8d5b9c', icon: '🧵' },
        station_kitchen: { body: '#b88b5a', roof: '#3f8245', icon: '🍲' },
        station_engineering: { body: '#636d78', roof: '#d49a2a', icon: '⚙️' },
        station_lab: { body: '#dce3e8', roof: '#2d7a9c', icon: '🔬' },
      };
      const c = colors[st.type];
      this.drawShadow(ctx, x, y + 6 * z, 28 * z, 11 * z);
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2.2;
      // Base platform
      ctx.fillStyle = c.body;
      ctx.beginPath();
      ctx.roundRect(-22 * z, -28 * z, 44 * z, 30 * z, 6 * z);
      ctx.fill();
      ctx.stroke();
      // Pitched roof / canopy
      ctx.fillStyle = c.roof;
      ctx.beginPath();
      ctx.moveTo(-26 * z, -26 * z);
      ctx.lineTo(0, -44 * z);
      ctx.lineTo(26 * z, -26 * z);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Station icon badge
      ctx.font = `${Math.round(18 * z)}px system-ui`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.icon, 0, -13 * z);
      ctx.restore();
      this.drawLabel(ctx, `${st.name} [E]`, x, y - 50 * z, z);
    }
  }

  drawOutpost(ctx, o, x, y, z, state) {
    const op = state.outposts[o.id];
    const built = op.level > 0;
    const wave = Math.sin(this.time * 4 + x * 0.03) * 2.5 * z;
    this.drawShadow(ctx, x, y + 8 * z, 44 * z, 15 * z);

    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#2c1d13';
    ctx.lineWidth = 2.2;

    // Деревянный настил / платформа
    ctx.fillStyle = built ? '#8f5e35' : '#7b7063';
    ctx.beginPath();
    ctx.roundRect(-34 * z, -8 * z, 68 * z, 16 * z, 4 * z);
    ctx.fill();
    ctx.stroke();

    // Угловые столбы
    ctx.fillStyle = built ? '#6b4226' : '#63594f';
    ctx.fillRect(-30 * z, -44 * z, 6 * z, 40 * z);
    ctx.strokeRect(-30 * z, -44 * z, 6 * z, 40 * z);
    ctx.fillRect(24 * z, -44 * z, 6 * z, 40 * z);
    ctx.strokeRect(24 * z, -44 * z, 6 * z, 40 * z);

    // Перила
    ctx.fillStyle = built ? '#9c6639' : '#7e7368';
    ctx.fillRect(-24 * z, -18 * z, 48 * z, 5 * z);
    ctx.strokeRect(-24 * z, -18 * z, 48 * z, 5 * z);

    // Стопка ящиков внутри заставы
    ctx.fillStyle = built ? '#b87d44' : '#8a7e70';
    ctx.fillRect(-19 * z, -24 * z, 15 * z, 16 * z);
    ctx.strokeRect(-19 * z, -24 * z, 15 * z, 16 * z);
    ctx.fillStyle = built ? '#a46b38' : '#7a6f62';
    ctx.fillRect(5 * z, -21 * z, 14 * z, 13 * z);
    ctx.strokeRect(5 * z, -21 * z, 14 * z, 13 * z);

    // Двускатная крыша
    ctx.fillStyle = built ? (op.level >= 3 ? '#c99335' : '#3f8245') : '#6e655c';
    ctx.beginPath();
    ctx.moveTo(-40 * z, -40 * z);
    ctx.lineTo(0, -64 * z);
    ctx.lineTo(40 * z, -40 * z);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Полосатый гребень крыши
    ctx.fillStyle = built ? (op.level >= 3 ? '#ffe07d' : '#56a15c') : '#82776c';
    ctx.beginPath();
    ctx.moveTo(-24 * z, -40 * z);
    ctx.lineTo(0, -56 * z);
    ctx.lineTo(24 * z, -40 * z);
    ctx.closePath();
    ctx.fill();

    // Флагшток и знамя уровня
    ctx.fillStyle = '#4f2e18';
    ctx.fillRect(14 * z, -80 * z, 3.5 * z, 28 * z);
    ctx.strokeRect(14 * z, -80 * z, 3.5 * z, 28 * z);
    ctx.fillStyle = built ? (op.level >= 3 ? '#f0b940' : op.level === 2 ? '#52b869' : '#3f8245') : '#8c847a';
    ctx.beginPath();
    ctx.moveTo(17.5 * z, -79 * z);
    ctx.quadraticCurveTo(28 * z, -82 * z + wave, 36 * z, -73 * z + wave * 0.6);
    ctx.quadraticCurveTo(27 * z, -65 * z + wave, 17.5 * z, -67 * z);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Индикаторы уровня (точки-пипы) на крыше
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < op.level ? '#ffe07d' : 'rgba(44,29,19,0.45)';
      ctx.beginPath();
      ctx.arc((-10 + i * 10) * z, -46 * z, 3 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    ctx.restore();

    const label = op.level > 0
      ? `${o.name} Ур.${op.level} (${op.buffer})`
      : op.guardiansLeft > 0
        ? `${o.name} (стражи: ${op.guardiansLeft})`
        : `${o.name} [E]`;
    this.drawLabel(ctx, label, x, y - 88 * z, z);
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
      this.drawShadow(ctx, x, y + 2 * z, 16 * z, 7 * z);
      ctx.save();
      ctx.translate(ox, y);
      ctx.strokeStyle = '#2c1d13';
      ctx.lineWidth = 2;

      if (n.type === 'copper') {
        if (this.spr.copper.ready) {
          const h = 38 * z;
          const w = h * (this.spr.copper.width / this.spr.copper.height);
          ctx.drawImage(this.spr.copper, -w * 0.5, -h + 6 * z, w, h);
        } else {
        ctx.fillStyle = '#7e756d';
        ctx.beginPath();
        ctx.moveTo(-16 * z, 0);
        ctx.lineTo(-12 * z, -18 * z);
        ctx.lineTo(2 * z, -24 * z);
        ctx.lineTo(15 * z, -12 * z);
        ctx.lineTo(14 * z, 2 * z);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Медные самородки
        ctx.fillStyle = '#e07a32';
        ctx.beginPath();
        ctx.moveTo(-9 * z, -6 * z);
        ctx.lineTo(-4 * z, -15 * z);
        ctx.lineTo(2 * z, -11 * z);
        ctx.lineTo(-2 * z, -4 * z);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f2a154';
        ctx.beginPath();
        ctx.arc(6 * z, -7 * z, 4 * z, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        }
      } else if (n.type === 'relic') {
        // Древний рунный камень с голубым сиянием
        const glow = 0.25 + Math.sin(this.time * 3 + x * 0.05) * 0.1;
        ctx.fillStyle = `rgba(94, 211, 243, ${glow})`;
        ctx.beginPath();
        ctx.ellipse(0, -14 * z, 19 * z, 18 * z, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#51697c';
        ctx.beginPath();
        ctx.moveTo(-11 * z, 2 * z);
        ctx.lineTo(-8 * z, -24 * z);
        ctx.lineTo(0, -30 * z);
        ctx.lineTo(9 * z, -23 * z);
        ctx.lineTo(11 * z, 2 * z);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Руна
        ctx.strokeStyle = '#7de3ff';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(0, -21 * z);
        ctx.lineTo(-4 * z, -12 * z);
        ctx.lineTo(4 * z, -12 * z);
        ctx.closePath();
        ctx.stroke();
      } else if (n.type === 'clay') {
        // Глиняный ком / пласт
        ctx.fillStyle = '#a86c48';
        ctx.beginPath();
        ctx.ellipse(-5 * z, -4 * z, 11 * z, 7 * z, -0.15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#c48358';
        ctx.beginPath();
        ctx.ellipse(6 * z, -6 * z, 10 * z, 8 * z, 0.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#b5744c';
        ctx.beginPath();
        ctx.ellipse(0, -11 * z, 9 * z, 6 * z, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (n.type === 'spore') {
        // Светящийся пучок спор
        const pulse = 0.22 + Math.sin(this.time * 4 + x * 0.08) * 0.1;
        ctx.fillStyle = `rgba(156, 255, 176, ${pulse})`;
        ctx.beginPath();
        ctx.arc(0, -12 * z, 18 * z, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#3f6e5c';
        ctx.beginPath();
        ctx.ellipse(0, -2 * z, 12 * z, 5 * z, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const dots = [[-6, -10, 4.5], [0, -16, 5.5], [7, -11, 4], [2, -8, 3.2]];
        for (const [dx, dy, dr] of dots) {
          ctx.fillStyle = '#9cffb0';
          ctx.beginPath();
          ctx.arc(dx * z, dy * z, dr * z, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else if (n.type === 'crate') {
        if (this.spr.crate.ready) {
          const h = 34 * z;
          const w = h * (this.spr.crate.width / this.spr.crate.height);
          ctx.drawImage(this.spr.crate, -w * 0.5, -h + 6 * z, w, h);
        } else {
        // Окованный деревянный ящик
        ctx.fillStyle = '#a86b3a';
        ctx.beginPath();
        ctx.roundRect(-13 * z, -20 * z, 26 * z, 22 * z, 3 * z);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#c2834c';
        ctx.fillRect(-13 * z, -20 * z, 26 * z, 6 * z);
        ctx.strokeRect(-13 * z, -20 * z, 26 * z, 6 * z);
        // Диагональная рейка и ремни
        ctx.strokeStyle = '#4f2e18';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(-11 * z, -12 * z);
        ctx.lineTo(11 * z, 0);
        ctx.stroke();
        ctx.fillStyle = '#5c5852';
        ctx.fillRect(-13 * z, -15 * z, 26 * z, 2.5 * z);
        ctx.fillRect(-13 * z, -3 * z, 26 * z, 2.5 * z);
        }
      } else if (n.type === 'battery') {
        // Аккумулятор с клеммами
        ctx.fillStyle = '#46695a';
        ctx.beginPath();
        ctx.roundRect(-10 * z, -21 * z, 20 * z, 23 * z, 3 * z);
        ctx.fill();
        ctx.stroke();
        // Клеммы
        ctx.fillStyle = '#cfd6de';
        ctx.fillRect(-7 * z, -25 * z, 5 * z, 4 * z);
        ctx.strokeRect(-7 * z, -25 * z, 5 * z, 4 * z);
        ctx.fillRect(2 * z, -25 * z, 5 * z, 4 * z);
        ctx.strokeRect(2 * z, -25 * z, 5 * z, 4 * z);
        // Индикатор заряда
        ctx.fillStyle = '#ffe07d';
        ctx.beginPath();
        ctx.roundRect(-5 * z, -15 * z, 10 * z, 11 * z, 2 * z);
        ctx.fill();
        ctx.stroke();
      } else if (n.type === 'sample') {
        // Стеклянная колба с образцом
        ctx.fillStyle = 'rgba(198, 238, 250, 0.85)';
        ctx.beginPath();
        ctx.roundRect(-7 * z, -22 * z, 14 * z, 22 * z, 6 * z);
        ctx.fill();
        ctx.stroke();
        // Жидкость внутри
        ctx.fillStyle = '#3fb8d6';
        ctx.beginPath();
        ctx.roundRect(-5.5 * z, -12 * z, 11 * z, 10.5 * z, 4 * z);
        ctx.fill();
        // Пробка
        ctx.fillStyle = '#9c6639';
        ctx.fillRect(-6 * z, -26 * z, 12 * z, 5 * z);
        ctx.strokeRect(-6 * z, -26 * z, 12 * z, 5 * z);
        // Блик
        ctx.fillStyle = 'rgba(255,255,255,0.65)';
        ctx.fillRect(-4 * z, -19 * z, 2 * z, 7 * z);
      } else if (n.type === 'shell') {
        if (this.spr.shell.ready) {
          const h = 24 * z;
          const w = h * (this.spr.shell.width / this.spr.shell.height);
          ctx.drawImage(this.spr.shell, -w * 0.5, -h + 6 * z, w, h);
        } else {
        // Спиральная ракушка
        ctx.fillStyle = '#f2e4c9';
        ctx.beginPath();
        ctx.ellipse(0, -8 * z, 13 * z, 10 * z, -0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#c49d72';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(-1 * z, -8 * z, 6 * z, 0.2, Math.PI * 1.7);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(-1 * z, -8 * z, 2.5 * z, 0.4, Math.PI * 1.8);
        ctx.stroke();
        }
      } else if (n.type === 'mushroom') {
        if (this.spr.mushroom.ready) {
          const h = 28 * z;
          const w = h * (this.spr.mushroom.width / this.spr.mushroom.height);
          ctx.drawImage(this.spr.mushroom, -w * 0.5, -h + 6 * z, w, h);
        } else {
        // Пятнистый гриб
        ctx.fillStyle = '#efe2c6';
        ctx.beginPath();
        ctx.roundRect(-5 * z, -14 * z, 10 * z, 16 * z, 3 * z);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#c44b3d';
        ctx.beginPath();
        ctx.ellipse(0, -14 * z, 15 * z, 9 * z, 0, Math.PI, 0);
        ctx.quadraticCurveTo(0, -9 * z, -15 * z, -14 * z);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#f6ebd4';
        ctx.beginPath();
        ctx.arc(-6 * z, -17 * z, 2.3 * z, 0, Math.PI * 2);
        ctx.arc(3 * z, -19 * z, 2.8 * z, 0, Math.PI * 2);
        ctx.arc(8 * z, -15.5 * z, 1.8 * z, 0, Math.PI * 2);
        ctx.fill();
        }
      } else {
        // Прочие камни / руды (fallback)
        const colors = {
          rock: '#8f8b81',
          iron: '#6e737b',
          coal: '#3f3f44',
          gold: '#807a6e',
          scrap: '#6a6663',
        };
        ctx.fillStyle = colors[n.type] || '#8f8b81';
        ctx.beginPath();
        ctx.moveTo(-16 * z, 0);
        ctx.lineTo(-11 * z, -18 * z);
        ctx.lineTo(3 * z, -22 * z);
        ctx.lineTo(16 * z, -10 * z);
        ctx.lineTo(14 * z, 2 * z);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        if (['iron', 'gold'].includes(n.type)) {
          ctx.fillStyle = n.type === 'gold' ? '#ffd24d' : '#cfd6de';
          ctx.beginPath();
          ctx.arc(-4 * z, -10 * z, 3.5 * z, 0, Math.PI * 2);
          ctx.arc(5 * z, -6 * z, 3 * z, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  drawCrate(ctx, x, y, z, isLostBag) {
    this.drawShadow(ctx, x, y + 2 * z, 14 * z, 5.5 * z);
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = '#2c1d13';
    ctx.lineWidth = 2;

    if (isLostBag) {
      // Перевязанный походный мешок
      ctx.fillStyle = '#c44536';
      ctx.beginPath();
      ctx.ellipse(0, -8 * z, 12 * z, 10 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Горловина
      ctx.beginPath();
      ctx.moveTo(-6 * z, -16 * z);
      ctx.lineTo(-8 * z, -22 * z);
      ctx.lineTo(8 * z, -22 * z);
      ctx.lineTo(6 * z, -16 * z);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Верёвка
      ctx.strokeStyle = '#f0d9a0';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-6.5 * z, -16 * z);
      ctx.lineTo(6.5 * z, -16 * z);
      ctx.stroke();
    } else {
      // Деревянный ящик с перекрестием
      ctx.fillStyle = '#a86b3a';
      ctx.beginPath();
      ctx.roundRect(-12 * z, -20 * z, 24 * z, 20 * z, 3 * z);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#5e3a20';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-10 * z, -18 * z);
      ctx.lineTo(10 * z, -2 * z);
      ctx.moveTo(-10 * z, -10 * z);
      ctx.lineTo(10 * z, -10 * z);
      ctx.stroke();
      ctx.strokeStyle = '#2c1d13';
      ctx.strokeRect(-12 * z, -20 * z, 24 * z, 20 * z);
    }

    ctx.restore();
    this.drawLabel(ctx, isLostBag ? 'Мешок [E]' : 'Ящик [E]', x, y - 28 * z, z);
  }

  drawEnemy(ctx, e, x, y, z) {
    const bob = Math.sin(this.time * 7 + (e.x + e.y) * 0.5) * 1.8 * z;
    const facing = e.facing !== undefined ? e.facing : (e.vx !== undefined && e.vx < 0 ? -1 : 1);
    this.drawShadow(ctx, x, y + 4 * z, 18 * z, 6.5 * z);

    ctx.save();
    ctx.translate(x, y + bob);
    ctx.scale(facing < 0 ? -1 : 1, 1);
    ctx.strokeStyle = '#2c1d13';
    ctx.lineWidth = 2;

    if (e.type === 'crab') {
      // Лапки краба
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(-12 * z, -6 * z);
        ctx.lineTo(-20 * z, (-2 + i * 5) * z);
        ctx.moveTo(12 * z, -6 * z);
        ctx.lineTo(20 * z, (-2 + i * 5) * z);
        ctx.stroke();
      }
      // Клешни
      ctx.fillStyle = '#b84b3d';
      ctx.beginPath();
      ctx.arc(-17 * z, -14 * z, 6 * z, 0.3, Math.PI * 1.85);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(17 * z, -14 * z, 6 * z, -0.3, Math.PI * 1.3);
      ctx.fill();
      ctx.stroke();
      // Панцирь
      ctx.fillStyle = '#a34336';
      ctx.beginPath();
      ctx.ellipse(0, -11 * z, 15 * z, 10 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Глаза на стебельках
      ctx.fillStyle = '#f6ebd4';
      ctx.beginPath();
      ctx.arc(-5 * z, -20 * z, 3 * z, 0, Math.PI * 2);
      ctx.arc(5 * z, -20 * z, 3 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2c1d13';
      ctx.beginPath();
      ctx.arc(-4.2 * z, -20 * z, 1.3 * z, 0, Math.PI * 2);
      ctx.arc(5.8 * z, -20 * z, 1.3 * z, 0, Math.PI * 2);
      ctx.fill();
    } else if (e.type === 'wolf') {
      // Хвост
      ctx.fillStyle = '#4e5259';
      ctx.beginPath();
      ctx.ellipse(-18 * z, -14 * z, 7 * z, 3.5 * z, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Лапы
      ctx.fillStyle = '#484b52';
      ctx.fillRect(-11 * z, -6 * z, 4.5 * z, 9 * z);
      ctx.strokeRect(-11 * z, -6 * z, 4.5 * z, 9 * z);
      ctx.fillRect(5 * z, -6 * z, 4.5 * z, 9 * z);
      ctx.strokeRect(5 * z, -6 * z, 4.5 * z, 9 * z);
      // Тело
      ctx.fillStyle = '#5e626b';
      ctx.beginPath();
      ctx.ellipse(0, -12 * z, 15 * z, 9.5 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Голова и морда
      ctx.beginPath();
      ctx.ellipse(12 * z, -18 * z, 9 * z, 7.5 * z, 0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Острые уши
      ctx.beginPath();
      ctx.moveTo(7 * z, -23 * z);
      ctx.lineTo(10 * z, -31 * z);
      ctx.lineTo(13 * z, -24 * z);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Светящийся глаз и нос
      ctx.fillStyle = '#ffe07d';
      ctx.beginPath();
      ctx.arc(14 * z, -19 * z, 1.8 * z, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2c1d13';
      ctx.beginPath();
      ctx.arc(20 * z, -17 * z, 2 * z, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Кабан (boar)
      ctx.fillStyle = '#523628';
      ctx.fillRect(-10 * z, -6 * z, 5 * z, 9 * z);
      ctx.strokeRect(-10 * z, -6 * z, 5 * z, 9 * z);
      ctx.fillRect(5 * z, -6 * z, 5 * z, 9 * z);
      ctx.strokeRect(5 * z, -6 * z, 5 * z, 9 * z);
      // Массивное тело
      ctx.fillStyle = '#6e4a38';
      ctx.beginPath();
      ctx.ellipse(0, -13 * z, 17 * z, 12 * z, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Щетина на спине
      ctx.fillStyle = '#472d20';
      ctx.beginPath();
      ctx.moveTo(-10 * z, -23 * z);
      ctx.lineTo(-4 * z, -28 * z);
      ctx.lineTo(3 * z, -24 * z);
      ctx.lineTo(8 * z, -27 * z);
      ctx.lineTo(11 * z, -20 * z);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Клыки и глаз
      ctx.fillStyle = '#f6ebd4';
      ctx.beginPath();
      ctx.moveTo(14 * z, -9 * z);
      ctx.lineTo(21 * z, -13 * z);
      ctx.lineTo(16 * z, -7 * z);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2c1d13';
      ctx.beginPath();
      ctx.arc(11 * z, -16 * z, 1.8 * z, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();

    // Полоска HP
    const bw = 30 * z;
    ctx.fillStyle = '#2c1d13';
    ctx.fillRect(x - bw * 0.5, y - 34 * z, bw, 5 * z);
    ctx.fillStyle = '#e04f3e';
    ctx.fillRect(x - bw * 0.5 + 1, y - 33 * z, (bw - 2) * Math.max(0, e.hp / e.maxHp), 3 * z);
  }

  drawLabel(ctx, text, x, y, z) {
    // Постоянные надписи отключены — показываются только на 2 сек при наведении/нажатии/подходе
    return;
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
    const lit = state.player.lanternOn && (state.player.lanternFuel ?? 100) > 0;
    const isDeepNight = alpha > 0.45;
    const darkTint = isDeepNight ? '22,24,28' : tint;
    const darkAlpha = isDeepNight ? Math.min(0.97, alpha * 1.65) : alpha;
    lctx.clearRect(0, 0, lw, lh);
    lctx.fillStyle = `rgba(${darkTint}, ${darkAlpha.toFixed(3)})`;
    lctx.fillRect(0, 0, lw, lh);
    if (isDeepNight && !lit) {
      // Cold bleak gray film veil so player wants warm lantern color
      lctx.fillStyle = 'rgba(128,132,138,0.16)';
      lctx.fillRect(0, 0, lw, lh);
    }

    // Вырезы тёплого света
    lctx.globalCompositeOperation = 'destination-out';
    const punch = (wx, wy, radTiles) => {
      const s = this.worldToScreen(wx, wy, cam);
      const cx = s.x * sx;
      const cy = s.y * sy;
      const r = radTiles * TILE_SIZE * cam.zoom * sx;
      const g = lctx.createRadialGradient(cx, cy, r * 0.06, cx, cy, r);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.5, lit || radTiles > 3 ? 'rgba(0,0,0,0.88)' : 'rgba(0,0,0,0.45)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      lctx.fillStyle = g;
      lctx.beginPath();
      lctx.arc(cx, cy, r, 0, Math.PI * 2);
      lctx.fill();
    };

    punch(54.0, 60.5, 5.8); // костёр
    punch(48.5, 57.5, 4.4); // окна дома
    punch(56.8, 56.8, 3.6); // печь
    punch(state.player.x, state.player.y, lit ? 5.8 : 1.8);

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
    ctx.fillStyle = '#5aa6ad';
    ctx.fillRect(0, 0, w, h);
    if (this.worldMeta?.useBaked && this.worldMeta.bakedImage) {
      const im = this.worldMeta.bakedImage;
      const ratio = im.width / im.height;
      let dw = w, dh = h;
      if (ratio > 1) {
        dh = w / ratio;
      } else {
        dw = h * ratio;
      }
      ctx.drawImage(im, (w - dw) * 0.5, (h - dh) * 0.5, dw, dh);
    } else {
      ctx.drawImage(this.groundCache, 0, 0, w, h);
    }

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
