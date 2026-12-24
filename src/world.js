// Генерация острова 168×168 (~3× больше прежней 96×96) с 6 биомами, продуманной базой, дорогами и аванпостами
import { MAP_SIZE, OUTPOSTS } from './data.js';

const BASE_X = 92;
const BASE_Y = 108;

function hash2D(x, y, seed = 42) {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453123;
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
  const dx = x - BASE_X;
  const dy = y - BASE_Y;
  return dx * dx + dy * dy <= 22 * 22;
}

export function generateWorld() {
  const tiles = new Array(MAP_SIZE * MAP_SIZE);
  const biomes = new Array(MAP_SIZE * MAP_SIZE);

  // Остров 168×168 с естественной береговой линией и 6 чёткими биомами
  for (let y = 0; y < MAP_SIZE; y++) {
    for (let x = 0; x < MAP_SIZE; x++) {
      const idx = y * MAP_SIZE + x;
      const cx = (x - MAP_SIZE * 0.5) / (MAP_SIZE * 0.45);
      const cy = (y - MAP_SIZE * 0.52) / (MAP_SIZE * 0.43);
      const dist = Math.sqrt(cx * cx + cy * cy);
      const edgeNoise =
        (smoothNoise(x, y, 16, 7) - 0.5) * 0.24 +
        (smoothNoise(x, y, 6, 19) - 0.5) * 0.08;
      const h = 1 - (dist + edgeNoise);

      if (h < 0.05) {
        tiles[idx] = 'water';
        biomes[idx] = 'beach';
        continue;
      }

      if (h < 0.16) {
        tiles[idx] = 'sand';
        biomes[idx] = 'beach';
        continue;
      }

      // Продуманное расположение 6 биомов вокруг южной бухты (база игрока)
      let biome = 'pine';
      if (y > 92 && x > 62 && x < 126) {
        biome = 'beach';
      } else if (x < 68 && y < 104) {
        biome = 'pine';
      } else if (x >= 68 && x < 108 && y < 78) {
        biome = 'quarry';
      } else if (x >= 108 && y < 78) {
        biome = 'cliff';
      } else if (x < 68 && y >= 104) {
        biome = 'swamp';
      } else if (x >= 112 && y >= 78) {
        biome = 'city';
      }

      biomes[idx] = biome;
      if (biome === 'beach') {
        tiles[idx] = (y > 116 || x > 114) ? 'sand' : 'grass';
      } else if (biome === 'pine') {
        tiles[idx] = 'pine_grass';
      } else if (biome === 'quarry') {
        tiles[idx] = 'stone_ground';
      } else if (biome === 'swamp') {
        tiles[idx] = smoothNoise(x, y, 8, 31) > 0.62 ? 'mud' : 'swamp_grass';
      } else if (biome === 'city') {
        tiles[idx] = smoothNoise(x, y, 7, 55) > 0.48 ? 'asphalt' : 'dirt';
      } else if (biome === 'cliff') {
        tiles[idx] = 'cliff_ground';
      }
    }
  }

  // Тёплые земляные тропинки, соединяющие базу со всеми биомами и аванпостами
  const carvePath = (x0, y0, x1, y1, r = 1.6) => {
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

  // Дорожная сеть от базы (92, 108)
  carvePath(82, 102, 103, 108, 2.0); // центральная площадь базы
  carvePath(95, 108, 114, 121, 1.6); // к причалу и лодочнику
  carvePath(86, 102, 42, 77, 1.4);   // к лесному аванпосту
  carvePath(92, 98, 84, 38.5, 1.4);  // к карьерному посту
  carvePath(102, 98, 126, 42, 1.3);  // к лабораторному блокпосту
  carvePath(80, 108, 52, 124, 1.3);  // к болоту
  carvePath(103, 104, 130, 96, 1.3); // к заброшенному городу

  // Постройки базы вокруг уютной поляны (92, 108)
  const structures = [
    { id: 'house', type: 'house', x: 86.0, y: 100.5, name: 'Дом', interact: 'house' },
    { id: 'barn', type: 'barn', x: 79.5, y: 102.0, name: 'Склад-амбар', interact: 'storage' },
    { id: 'campfire', type: 'campfire', x: 93.0, y: 105.5, name: 'Костёр', interact: 'campfire' },
    { id: 'kiln', type: 'smelter', x: 97.5, y: 100.0, name: 'Печь', interact: 'craft', station: 'kiln' },
    { id: 'workbench', type: 'workbench', x: 100.5, y: 104.5, name: 'Верстак', interact: 'craft', station: 'workbench' },
    { id: 'smelter', type: 'station_smelter', x: 104.0, y: 99.5, name: 'Плавильня', interact: 'craft', station: 'smelter' },
    { id: 'loom', type: 'station_loom', x: 78.0, y: 108.0, name: 'Ткацкий станок', interact: 'craft', station: 'loom' },
    { id: 'kitchen', type: 'station_kitchen', x: 83.0, y: 109.5, name: 'Кухня', interact: 'craft', station: 'kitchen' },
    { id: 'engineering', type: 'station_engineering', x: 105.5, y: 105.5, name: 'Инженерный стол', interact: 'craft', station: 'engineering' },
    { id: 'lab', type: 'station_lab', x: 108.0, y: 99.5, name: 'Лаборатория', interact: 'craft', station: 'lab' },
    { id: 'garden1', type: 'garden', x: 96.5, y: 110.5, name: 'Грядка', interact: 'garden' },
    { id: 'pier', type: 'pier', x: 114.5, y: 121.5, name: 'Причал и лодка', interact: 'pier' },
    { id: 'trader', type: 'npc_trader', x: 90.0, y: 112.5, name: 'Меняла', interact: 'market' },
    { id: 'ferryman', type: 'npc_ferryman', x: 105.0, y: 119.5, name: 'Лодочник', interact: 'ferryman' },
  ];

  // Генерация ресурсных нод
  const nodes = [];
  let nodeId = 1;
  const nearAny = (x, y, list, dist) =>
    list.some(o => (o.x - x) ** 2 + (o.y - y) ** 2 < dist * dist);

  const addNode = (type, x, y, hp, drop, tier = 0, name = '') => {
    nodes.push({ id: `n_${nodeId++}`, type, x, y, hp, maxHp: hp, drop, tier, name, hitTimer: 0, respawnTimer: 0 });
  };

  // Гарантированные стартовые ресурсы рядом с базой
  addNode('tree', 75, 96, 3, { wood: 2, twig: 1 }, 0, 'Сосна');
  addNode('bush', 84, 111, 2, { berries: 2, fiber: 1 }, 0, 'Ягодный куст');
  addNode('log', 100, 112, 2, { wood: 2 }, 0, 'Бревно');
  addNode('rock', 82, 114, 3, { stone: 2 }, 0, 'Камень');
  addNode('copper', 88, 93, 4, { copper_ore: 1, stone: 1 }, 1, 'Медная жила');
  addNode('shell', 108, 116, 1, { shell: 1, sand: 1 }, 0, 'Ракушки');

  // Дополнительный стартовый запас вокруг базы
  for (const [x, y] of [[79.5, 116.5], [74.0, 108.5]]) addNode('rock', x, y, 3, { stone: 3 }, 0, 'Камень');
  for (const [x, y] of [[73.5, 91.5], [70.0, 97.5]]) addNode('tree', x, y, 3, { wood: 3, twig: 1 }, 0, 'Сосна');
  addNode('bush', 88.5, 118.5, 2, { fiber: 3, berries: 1 }, 0, 'Ягодный куст');

  // Гарантированные сюжетные ресурсы (включая 3 угольных пласта)
  const must = [
    ['crate', [[126.5, 91.5], [133.5, 102.5], [123.5, 84.5]], 3, { electronics: 1 }, 0, 'Старый ящик'],
    ['sample', [[120.5, 60.5], [130.5, 67.5]], 4, { sample: 1 }, 1, 'Научный контейнер'],
    ['gold', [[123.5, 49.5], [133.5, 56.5]], 6, { gold_ore: 1, mineral: 1 }, 2, 'Кристальная жила'],
    ['iron', [[74.5, 56.5], [98.5, 53.5], [77.5, 42.5]], 6, { iron_ore: 1, coal: 1 }, 2, 'Железная жила'],
    ['coal', [[81.5, 65.5], [91.5, 60.5], [71.5, 69.5]], 4, { coal: 2, stone: 1 }, 1, 'Угольный пласт'],
  ];
  for (const [type, spots, hp, drop, tier, name] of must) {
    for (const [x, y] of spots) addNode(type, x, y, hp, drop, tier, name);
  }

  // Процедурное наполнение биомов по всему острову 168×168
  for (let y = 8; y < MAP_SIZE - 8; y++) {
    for (let x = 8; x < MAP_SIZE - 8; x++) {
      const idx = y * MAP_SIZE + x;
      const tile = tiles[idx];
      if (tile === 'water' || tile === 'path') continue;
      if (nearAny(x, y, structures, 5.5)) continue;
      if (nearAny(x, y, OUTPOSTS, 5.0)) continue;

      const r = hash2D(x, y, 101);
      const biome = biomes[idx];

      if (tile === 'sand' && r < 0.0035) {
        addNode('shell', x + 0.5, y + 0.5, 1, { shell: 1, sand: 1 }, 0, 'Ракушки');
      } else if (biome === 'pine') {
        if (r < 0.011) addNode('tree', x + 0.5, y + 0.5, 4, { wood: 2, twig: 1, resin: r < 0.0035 ? 1 : 0 }, 0, 'Сосна');
        else if (r < 0.014) addNode('bush', x + 0.5, y + 0.5, 2, { berries: 1, fiber: 1 }, 0, 'Куст с ягодами');
        else if (r < 0.016) addNode('mushroom', x + 0.5, y + 0.5, 1, { mushroom: 1 }, 0, 'Грибы');
        else if (r < 0.018) addNode('log', x + 0.5, y + 0.5, 2, { wood: 2 }, 0, 'Бревно');
      } else if (biome === 'quarry') {
        if (r < 0.007) addNode('rock', x + 0.5, y + 0.5, 4, { stone: 2 }, 0, 'Камень');
        else if (r < 0.011) addNode('copper', x + 0.5, y + 0.5, 5, { copper_ore: 1, stone: 1 }, 1, 'Медная жила');
        else if (r < 0.014) addNode('iron', x + 0.5, y + 0.5, 6, { iron_ore: 1, coal: 1 }, 2, 'Железная жила');
        else if (r < 0.017) addNode('coal', x + 0.5, y + 0.5, 4, { coal: 1, stone: 1 }, 1, 'Угольный пласт');
      } else if (biome === 'swamp') {
        if (r < 0.006) addNode('tree', x + 0.5, y + 0.5, 4, { wood: 1, moss: 1 }, 0, 'Болотная сосна');
        else if (r < 0.010) addNode('clay', x + 0.5, y + 0.5, 3, { clay: 1, moss: 1 }, 0, 'Залежь глины');
        else if (r < 0.013) addNode('spore', x + 0.5, y + 0.5, 3, { spore: 1, sulfur: 1 }, 0, 'Светящиеся споры');
        else if (r < 0.015) addNode('bush', x + 0.5, y + 0.5, 2, { herb: 1, fiber: 1 }, 0, 'Болотные травы');
      } else if (biome === 'city') {
        if (r < 0.007) addNode('scrap', x + 0.5, y + 0.5, 4, { scrap: 1 }, 1, 'Груда металла');
        else if (r < 0.010) addNode('crate', x + 0.5, y + 0.5, 3, { electronics: 1 }, 0, 'Старый ящик');
        else if (r < 0.0125) addNode('battery', x + 0.5, y + 0.5, 4, { battery: 1 }, 1, 'Аккумуляторный блок');
      } else if (biome === 'cliff') {
        if (r < 0.006) addNode('relic', x + 0.5, y + 0.5, 6, { relic_iron: 1, stone: 1 }, 2, 'Реликтовая руда');
        else if (r < 0.009) addNode('gold', x + 0.5, y + 0.5, 6, { gold_ore: 1, mineral: r < 0.007 ? 1 : 0 }, 2, 'Золотая жила');
        else if (r < 0.0115) addNode('sample', x + 0.5, y + 0.5, 4, { sample: 1 }, 1, 'Научный контейнер');
      } else if (biome === 'beach' && r < 0.004) {
        addNode('rock', x + 0.5, y + 0.5, 3, { stone: 1 }, 0, 'Прибрежный валун');
      }
    }
  }

  return { tiles, biomes, structures, nodes };
}
