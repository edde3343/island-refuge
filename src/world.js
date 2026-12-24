// Генерация карты 96x96 с 6 биомами, стартовой базой, ресурсами и аванпостами
import { MAP_SIZE, OUTPOSTS } from './data.js';

function hash2D(x, y, seed = 42) {
  let n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
  return n - Math.floor(n);
}

function smoothNoise(x, y, scale, seed = 42) {
  const sx = x / scale;
  const sy = y / scale;
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const fx = sx - x0;
  const fy = sy - y0;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2D(x0, y0, seed);
  const b = hash2D(x0 + 1, y0, seed);
  const c = hash2D(x0, y0 + 1, seed);
  const d = hash2D(x0 + 1, y0 + 1, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function isInsideSafeZone(x, y) {
  // Берег/база игрока (центр-юго-восток) и заброшенный город-безопасная? Нет, в городе можно ходить, база игрока безопасна.
  const dx = x - 52;
  const dy = y - 62;
  return dx * dx + dy * dy <= 14 * 14;
}

export function generateWorld() {
  const tiles = new Array(MAP_SIZE * MAP_SIZE);
  const biomes = new Array(MAP_SIZE * MAP_SIZE);

  // Определяем биом и тип тайла
  for (let y = 0; y < MAP_SIZE; y++) {
    for (let x = 0; x < MAP_SIZE; x++) {
      const idx = y * MAP_SIZE + x;
      const cx = (x - MAP_SIZE * 0.5) / (MAP_SIZE * 0.46);
      const cy = (y - MAP_SIZE * 0.52) / (MAP_SIZE * 0.44);
      const dist = Math.sqrt(cx * cx + cy * cy);
      const edgeNoise = (smoothNoise(x, y, 10, 7) - 0.5) * 0.25 + (smoothNoise(x, y, 4, 19) - 0.5) * 0.08;
      const h = 1 - (dist + edgeNoise);

      if (h < 0.04) {
        tiles[idx] = 'water';
        biomes[idx] = 'beach';
        continue;
      }

      if (h < 0.16) {
        tiles[idx] = 'sand';
        biomes[idx] = 'beach';
        continue;
      }

      // Распределяем 6 биомов по секторам острова
      let biome = 'pine';
      if (y > 54 && x > 36 && x < 74) {
        biome = 'beach';
      } else if (x < 38 && y < 60) {
        biome = 'pine';
      } else if (x >= 38 && x < 62 && y < 44) {
        biome = 'quarry';
      } else if (x >= 62 && y < 44) {
        biome = 'cliff';
      } else if (x < 40 && y >= 60) {
        biome = 'swamp';
      } else if (x >= 64 && y >= 44) {
        biome = 'city';
      }

      biomes[idx] = biome;
      if (biome === 'beach') {
        tiles[idx] = (y > 68 || x > 66) ? 'sand' : 'grass';
      } else if (biome === 'pine') {
        tiles[idx] = 'pine_grass';
      } else if (biome === 'quarry') {
        tiles[idx] = 'stone_ground';
      } else if (biome === 'swamp') {
        tiles[idx] = smoothNoise(x, y, 5, 31) > 0.62 ? 'mud' : 'swamp_grass';
      } else if (biome === 'city') {
        tiles[idx] = smoothNoise(x, y, 4, 55) > 0.48 ? 'asphalt' : 'dirt';
      } else if (biome === 'cliff') {
        tiles[idx] = 'cliff_ground';
      }
    }
  }

  // Прокладываем тёплые земляные тропинки на базе
  const carvePath = (x0, y0, x1, y1, r = 1.1) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
    for (let i = 0; i <= steps; i++) {
      const t = steps === 0 ? 0 : i / steps;
      const px = x0 + (x1 - x0) * t;
      const py = y0 + (y1 - y0) * t;
      for (let dy = -Math.ceil(r); dy <= Math.ceil(r); dy++) {
        for (let dx = -Math.ceil(r); dx <= Math.ceil(r); dx++) {
          if (dx * dx + dy * dy <= r * r) {
            const tx = Math.round(px + dx);
            const ty = Math.round(py + dy);
            if (tx >= 0 && ty >= 0 && tx < MAP_SIZE && ty < MAP_SIZE) {
              const idx = ty * MAP_SIZE + tx;
              if (tiles[idx] !== 'water') tiles[idx] = 'path';
            }
          }
        }
      }
    }
  };

  // База игрока вокруг (52, 60)
  carvePath(48, 59, 58, 63, 1.5);
  carvePath(54, 62, 64, 68, 1.3);
  carvePath(50, 58, 34, 48, 1.0); // к сосновой роще
  carvePath(52, 56, 48, 28, 1.0); // к карьеру

  // Постройки базы (статические объекты)
  const structures = [
    { id: 'house', type: 'house', x: 48.5, y: 57.5, name: 'Дом', interact: 'house' },
    { id: 'barn', type: 'barn', x: 43.5, y: 58.5, name: 'Склад-амбар', interact: 'storage' },
    { id: 'campfire', type: 'campfire', x: 54.0, y: 60.5, name: 'Костёр', interact: 'campfire' },
    { id: 'kiln', type: 'smelter', x: 56.8, y: 56.8, name: 'Печь', interact: 'craft', station: 'kiln' },
    { id: 'workbench', type: 'workbench', x: 59.5, y: 59.8, name: 'Верстак', interact: 'craft', station: 'workbench' },
    { id: 'smelter', type: 'station_smelter', x: 61.5, y: 56.2, name: 'Плавильня', interact: 'craft', station: 'smelter' },
    { id: 'loom', type: 'station_loom', x: 42.2, y: 62.2, name: 'Ткацкий станок', interact: 'craft', station: 'loom' },
    { id: 'kitchen', type: 'station_kitchen', x: 45.8, y: 62.8, name: 'Кухня', interact: 'craft', station: 'kitchen' },
    { id: 'engineering', type: 'station_engineering', x: 62.5, y: 60.2, name: 'Инженерный стол', interact: 'craft', station: 'engineering' },
    { id: 'lab', type: 'station_lab', x: 64.2, y: 56.2, name: 'Лаборатория', interact: 'craft', station: 'lab' },
    { id: 'garden1', type: 'garden', x: 56.5, y: 63.5, name: 'Грядка', interact: 'garden' },
    { id: 'pier', type: 'pier', x: 65.5, y: 69.5, name: 'Причал и лодка', interact: 'pier' },
    { id: 'trader', type: 'npc_trader', x: 52.0, y: 65.0, name: 'Меняла', interact: 'market' },
    { id: 'ferryman', type: 'npc_ferryman', x: 60.0, y: 68.5, name: 'Лодочник', interact: 'ferryman' },
  ];

  // Генерация ресурсных нод
  const nodes = [];
  let nodeId = 1;
  const nearAny = (x, y, list, dist) =>
    list.some(o => (o.x - x) ** 2 + (o.y - y) ** 2 < dist * dist);

  const addNode = (type, x, y, hp, drop, tier = 0, name = '') => {
    nodes.push({ id: `n_${nodeId++}`, type, x, y, hp, maxHp: hp, drop, tier, name, hitTimer: 0, respawnTimer: 0 });
  };

  // Гарантированные стартовые ресурсы рядом с базой (скромный запас)
  addNode('tree', 42, 54, 3, { wood: 2, twig: 1 }, 0, 'Сосна');
  addNode('bush', 47, 63, 2, { berries: 2, fiber: 1 }, 0, 'Ягодный куст');
  addNode('log', 59, 64, 2, { wood: 2 }, 0, 'Бревно');
  addNode('rock', 46, 65, 3, { stone: 2 }, 0, 'Камень');
  addNode('copper', 49, 53, 4, { copper_ore: 1, stone: 1 }, 1, 'Медная жила');
  addNode('shell', 62, 66, 1, { shell: 1, sand: 1 }, 0, 'Ракушки');

  // Запас у базы для первых построек
  for (const [x, y] of [[45.5, 67.5], [41.5, 62.5]]) addNode('rock', x, y, 3, { stone: 3 }, 0, 'Камень');
  for (const [x, y] of [[41.5, 51.5], [39.5, 55.5]]) addNode('tree', x, y, 3, { wood: 3, twig: 1 }, 0, 'Сосна');
  addNode('bush', 50.5, 68.5, 2, { fiber: 3, berries: 1 }, 0, 'Ягодный куст');

  // Гарантированные сюжетные ресурсы: без них финал недостижим
  const must = [
    ['crate', [[72.5, 52.5], [76.5, 58.5], [70.5, 48.5]], 3, { electronics: 1 }, 0, 'Старый ящик'],
    ['sample', [[68.5, 34.5], [74.5, 38.5]], 4, { sample: 1 }, 1, 'Научный контейнер'],
    ['gold', [[70.5, 28.5], [76.5, 32.5]], 6, { gold_ore: 1, mineral: 1 }, 2, 'Кристальная жила'],
    ['iron', [[42.5, 32.5], [56.5, 30.5], [44.5, 24.5]], 6, { iron_ore: 1, coal: 1 }, 2, 'Железная жила'],
    ['coal', [[46.5, 37.5], [52.5, 34.5], [40.5, 39.5]], 4, { coal: 2, stone: 1 }, 1, 'Угольный пласт'],
  ];
  for (const [type, spots, hp, drop, tier, name] of must)
    for (const [x, y] of spots) addNode(type, x, y, hp, drop, tier, name);

  for (let y = 6; y < MAP_SIZE - 6; y++) {
    for (let x = 6; x < MAP_SIZE - 6; x++) {
      const idx = y * MAP_SIZE + x;
      const tile = tiles[idx];
      if (tile === 'water' || tile === 'path') continue;
      if (nearAny(x, y, structures, 4.8)) continue;
      if (nearAny(x, y, OUTPOSTS, 4.2)) continue;

      const r = hash2D(x, y, 101);
      const biome = biomes[idx];

      if (tile === 'sand' && r < 0.004) {
        addNode('shell', x + 0.5, y + 0.5, 1, { shell: 1, sand: 1 }, 0, 'Ракушки');
      } else if (biome === 'pine') {
        if (r < 0.013) addNode('tree', x + 0.5, y + 0.5, 4, { wood: 2, twig: 1, resin: r < 0.004 ? 1 : 0 }, 0, 'Сосна');
        else if (r < 0.017) addNode('bush', x + 0.5, y + 0.5, 2, { berries: 1, fiber: 1 }, 0, 'Куст с ягодами');
        else if (r < 0.019) addNode('mushroom', x + 0.5, y + 0.5, 1, { mushroom: 1 }, 0, 'Грибы');
        else if (r < 0.021) addNode('log', x + 0.5, y + 0.5, 2, { wood: 2 }, 0, 'Бревно');
      } else if (biome === 'quarry') {
        if (r < 0.008) addNode('rock', x + 0.5, y + 0.5, 4, { stone: 2 }, 0, 'Камень');
        else if (r < 0.013) addNode('copper', x + 0.5, y + 0.5, 5, { copper_ore: 1, stone: 1 }, 1, 'Медная жила');
        else if (r < 0.016) addNode('iron', x + 0.5, y + 0.5, 6, { iron_ore: 1, coal: 1 }, 2, 'Железная жила');
        else if (r < 0.019) addNode('coal', x + 0.5, y + 0.5, 4, { coal: 1, stone: 1 }, 1, 'Угольный пласт');
      } else if (biome === 'swamp') {
        if (r < 0.007) addNode('tree', x + 0.5, y + 0.5, 4, { wood: 1, moss: 1 }, 0, 'Болотная сосна');
        else if (r < 0.012) addNode('clay', x + 0.5, y + 0.5, 3, { clay: 1, moss: 1 }, 0, 'Залежь глины');
        else if (r < 0.016) addNode('spore', x + 0.5, y + 0.5, 3, { spore: 1, sulfur: 1 }, 0, 'Светящиеся споры');
        else if (r < 0.018) addNode('bush', x + 0.5, y + 0.5, 2, { herb: 1, fiber: 1 }, 0, 'Болотные травы');
      } else if (biome === 'city') {
        if (r < 0.008) addNode('scrap', x + 0.5, y + 0.5, 4, { scrap: 1 }, 1, 'Груда металла');
        else if (r < 0.011) addNode('crate', x + 0.5, y + 0.5, 3, { electronics: 1 }, 0, 'Старый ящик');
        else if (r < 0.014) addNode('battery', x + 0.5, y + 0.5, 4, { battery: 1 }, 1, 'Аккумуляторный блок');
      } else if (biome === 'cliff') {
        if (r < 0.007) addNode('relic', x + 0.5, y + 0.5, 6, { relic_iron: 1, stone: 1 }, 2, 'Реликтовая руда');
        else if (r < 0.010) addNode('gold', x + 0.5, y + 0.5, 6, { gold_ore: 1, mineral: r < 0.008 ? 1 : 0 }, 2, 'Золотая жила');
        else if (r < 0.013) addNode('sample', x + 0.5, y + 0.5, 4, { sample: 1 }, 1, 'Научный контейнер');
      } else if (biome === 'beach' && r < 0.005) {
        addNode('rock', x + 0.5, y + 0.5, 3, { stone: 1 }, 0, 'Прибрежный валун');
      }
    }
  }

  return { tiles, biomes, structures, nodes };
}
