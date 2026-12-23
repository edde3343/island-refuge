// Данные игры: предметы, биомы, станции, рецепты, дом, аванпосты, бартер, мебель

export const MAP_SIZE = 96;
export const TILE_SIZE = 44;

export const BIOMES = {
  beach: {
    id: 'beach',
    name: 'Берег и пирс',
    color: '#d9c48f',
    safe: true,
  },
  pine: {
    id: 'pine',
    name: 'Сосновая роща',
    color: '#5f8f4d',
    safe: false,
  },
  quarry: {
    id: 'quarry',
    name: 'Каменный карьер',
    color: '#8f8b81',
    safe: false,
  },
  swamp: {
    id: 'swamp',
    name: 'Туманные болота',
    color: '#4e6b57',
    safe: false,
  },
  city: {
    id: 'city',
    name: 'Заброшенный город',
    color: '#6e6a67',
    safe: false,
  },
  cliff: {
    id: 'cliff',
    name: 'Скалистый утёс / Лаборатория',
    color: '#58626e',
    safe: false,
  },
};

export const ITEMS = {
  // Базовые ресурсы
  wood: { id: 'wood', name: 'Дерево', icon: '🪵', weight: 600, maxStack: 40, cat: 'res', value: 4 },
  stone: { id: 'stone', name: 'Камень', icon: '🪨', weight: 900, maxStack: 40, cat: 'res', value: 5 },
  twig: { id: 'twig', name: 'Ветка', icon: '🌿', weight: 200, maxStack: 50, cat: 'res', value: 2 },
  fiber: { id: 'fiber', name: 'Волокно', icon: '🌾', weight: 180, maxStack: 50, cat: 'res', value: 3 },
  berries: { id: 'berries', name: 'Ягоды', icon: '🫐', weight: 150, maxStack: 30, cat: 'food', value: 6, heal: 10, energy: 14 },
  sand: { id: 'sand', name: 'Песок', icon: '🏖️', weight: 700, maxStack: 40, cat: 'res', value: 3 },
  fish: { id: 'fish', name: 'Рыба', icon: '🐟', weight: 450, maxStack: 20, cat: 'food', value: 12, heal: 12, energy: 16 },
  shell: { id: 'shell', name: 'Ракушка', icon: '🐚', weight: 120, maxStack: 30, cat: 'res', value: 8 },
  resin: { id: 'resin', name: 'Смола', icon: '🍯', weight: 300, maxStack: 30, cat: 'res', value: 9 },
  mushroom: { id: 'mushroom', name: 'Гриб', icon: '🍄', weight: 200, maxStack: 30, cat: 'food', value: 8, heal: 6, energy: 18 },
  herb: { id: 'herb', name: 'Травы', icon: '🌱', weight: 150, maxStack: 40, cat: 'res', value: 6 },
  coal: { id: 'coal', name: 'Уголь', icon: '⬛', weight: 650, maxStack: 40, cat: 'res', value: 9 },
  copper_ore: { id: 'copper_ore', name: 'Медная руда', icon: '🟠', weight: 1100, maxStack: 30, cat: 'res', value: 14 },
  iron_ore: { id: 'iron_ore', name: 'Железная руда', icon: '⛓️', weight: 1250, maxStack: 30, cat: 'res', value: 18 },
  limestone: { id: 'limestone', name: 'Известняк', icon: '⬜', weight: 950, maxStack: 30, cat: 'res', value: 10 },
  clay: { id: 'clay', name: 'Глина', icon: '🧱', weight: 850, maxStack: 30, cat: 'res', value: 8 },
  moss: { id: 'moss', name: 'Мох', icon: '🟢', weight: 180, maxStack: 40, cat: 'res', value: 7 },
  sulfur: { id: 'sulfur', name: 'Сера', icon: '🟡', weight: 500, maxStack: 30, cat: 'res', value: 15 },
  spore: { id: 'spore', name: 'Светящаяся спора', icon: '✨', weight: 120, maxStack: 25, cat: 'res', value: 22 },
  scrap: { id: 'scrap', name: 'Металлолом', icon: '🔩', weight: 900, maxStack: 30, cat: 'res', value: 16 },
  electronics: { id: 'electronics', name: 'Электродетали', icon: '🔌', weight: 400, maxStack: 20, cat: 'res', value: 32 },
  battery: { id: 'battery', name: 'Старый аккумулятор', icon: '🔋', weight: 1100, maxStack: 15, cat: 'res', value: 38 },
  relic_iron: { id: 'relic_iron', name: 'Реликтовое железо', icon: '🔷', weight: 1400, maxStack: 20, cat: 'res', value: 45 },
  gold_ore: { id: 'gold_ore', name: 'Золотая руда', icon: '🟨', weight: 1300, maxStack: 20, cat: 'res', value: 52 },
  mineral: { id: 'mineral', name: 'Редкий минерал', icon: '💎', weight: 600, maxStack: 15, cat: 'res', value: 68 },
  sample: { id: 'sample', name: 'Научный образец', icon: '🧪', weight: 350, maxStack: 10, cat: 'res', value: 80 },
  hide: { id: 'hide', name: 'Шкура', icon: '🦌', weight: 550, maxStack: 20, cat: 'res', value: 18 },

  // Полуфабрикаты и крафт
  plank: { id: 'plank', name: 'Доска', icon: '📏', weight: 400, maxStack: 40, cat: 'mat', value: 6 },
  rope: { id: 'rope', name: 'Верёвка', icon: '🪢', weight: 250, maxStack: 30, cat: 'mat', value: 10 },
  cloth: { id: 'cloth', name: 'Ткань', icon: '🧵', weight: 220, maxStack: 30, cat: 'mat', value: 16 },
  brick: { id: 'brick', name: 'Кирпич', icon: '🟫', weight: 800, maxStack: 30, cat: 'mat', value: 15 },
  glass: { id: 'glass', name: 'Стекло', icon: '🪟', weight: 500, maxStack: 20, cat: 'mat', value: 24 },
  copper_ingot: { id: 'copper_ingot', name: 'Медный слиток', icon: '🟧', weight: 900, maxStack: 30, cat: 'mat', value: 28 },
  iron_ingot: { id: 'iron_ingot', name: 'Железный слиток', icon: '🥈', weight: 1050, maxStack: 30, cat: 'mat', value: 36 },
  gold_ingot: { id: 'gold_ingot', name: 'Золотой слиток', icon: '🥇', weight: 1150, maxStack: 20, cat: 'mat', value: 95 },
  gear: { id: 'gear', name: 'Шестерня', icon: '⚙️', weight: 450, maxStack: 20, cat: 'mat', value: 34 },
  wire: { id: 'wire', name: 'Провод', icon: '〰️', weight: 200, maxStack: 30, cat: 'mat', value: 22 },

  // Еда и восстановление
  fried_fish: { id: 'fried_fish', name: 'Жареная рыба', icon: '🍳', weight: 400, maxStack: 20, cat: 'food', value: 20, heal: 28, energy: 38 },
  tea: { id: 'tea', name: 'Травяной чай', icon: '🍵', weight: 250, maxStack: 20, cat: 'food', value: 20, heal: 18, energy: 45 },
  stew: { id: 'stew', name: 'Лесное рагу', icon: '🍲', weight: 550, maxStack: 15, cat: 'food', value: 38, heal: 48, energy: 60 },
  salve: { id: 'salve', name: 'Целебная мазь', icon: '🩹', weight: 200, maxStack: 15, cat: 'food', value: 32, heal: 65, energy: 10 },
  berry_drink: { id: 'berry_drink', name: 'Ягодный морс', icon: '🧃', weight: 180, maxStack: 20, cat: 'food', value: 18, heal: 8, energy: 22 },
  mint_infusion: { id: 'mint_infusion', name: 'Мятный настой', icon: '🧉', weight: 200, maxStack: 20, cat: 'food', value: 28, heal: 0, energy: 15, regenSec: 30, regenRate: 2 },
  energy_bar: { id: 'energy_bar', name: 'Энергобатончик', icon: '🍫', weight: 150, maxStack: 25, cat: 'food', value: 30, heal: 0, energy: 35 },
  stamina_elixir: { id: 'stamina_elixir', name: 'Бодрящий эликсир', icon: '⚗️', weight: 220, maxStack: 15, cat: 'food', value: 55, heal: 0, energy: 50, buffDiscount: 0.15, buffSec: 120 },
  grip_wrap: { id: 'grip_wrap', name: 'Точёная рукоять', icon: '🩹', weight: 150, maxStack: 10, cat: 'buff', value: 22, buffDiscount: 0.12, buffSec: 180 },

  // Инструменты и экипировка
  wood_pickaxe: { id: 'wood_pickaxe', name: 'Деревянная кирка', icon: '⛏️', weight: 1200, maxStack: 1, cat: 'tool', value: 18, toolTier: 1 },
  copper_pickaxe: { id: 'copper_pickaxe', name: 'Медная кирка', icon: '⛏️', weight: 1400, maxStack: 1, cat: 'tool', value: 65, toolTier: 2 },
  iron_pickaxe: { id: 'iron_pickaxe', name: 'Железная кирка', icon: '⛏️', weight: 1600, maxStack: 1, cat: 'tool', value: 120, toolTier: 3 },
  leather_armor: { id: 'leather_armor', name: 'Кожаная броня', icon: '🦺', weight: 1800, maxStack: 1, cat: 'armor', value: 95 },
  lantern: { id: 'lantern', name: 'Походный фонарь', icon: '🏮', weight: 550, maxStack: 1, cat: 'tool', value: 40 },
  leather_gloves: { id: 'leather_gloves', name: 'Кожаные перчатки', icon: '🧤', weight: 300, maxStack: 1, cat: 'gear', value: 48, mineDiscount: 0.10, atkDiscount: 0 },
  work_bracers: { id: 'work_bracers', name: 'Рабочие наручи', icon: '🦾', weight: 500, maxStack: 1, cat: 'gear', value: 95, mineDiscount: 0.15, atkDiscount: 0.10 },
  endurance_amulet: { id: 'endurance_amulet', name: 'Амулет стойкости', icon: '📿', weight: 200, maxStack: 1, cat: 'gear', value: 160, mineDiscount: 0.20, atkDiscount: 0.20 },
  campfire_kettle: { id: 'campfire_kettle', name: 'Чайник у костра', icon: '🫖', weight: 900, maxStack: 1, cat: 'upgrade', value: 65 },

  // Финальные детали спасения
  optical_module: { id: 'optical_module', name: 'Оптический модуль', icon: '🔭', weight: 1500, maxStack: 5, cat: 'final', value: 260 },
  generator: { id: 'generator', name: 'Генератор', icon: '⚡', weight: 2600, maxStack: 5, cat: 'final', value: 320 },
  microchip: { id: 'microchip', name: 'Микросхема', icon: '🖥️', weight: 350, maxStack: 5, cat: 'final', value: 220 },
};

export const STATIONS = [
  { id: 'hand', name: 'Ручной крафт', icon: '👐', houseReq: 1 },
  { id: 'workbench', name: 'Верстак', icon: '🛠️', houseReq: 1 },
  { id: 'kiln', name: 'Печь', icon: '🔥', houseReq: 1 },
  { id: 'smelter', name: 'Плавильня', icon: '⚒️', houseReq: 2 },
  { id: 'loom', name: 'Ткацкий станок', icon: '🧵', houseReq: 2 },
  { id: 'kitchen', name: 'Кухня', icon: '🍲', houseReq: 2 },
  { id: 'engineering', name: 'Инженерный стол', icon: '⚙️', houseReq: 3 },
  { id: 'lab', name: 'Лаборатория', icon: '🔬', houseReq: 4 },
];

export const RECIPES = [
  // Ручной
  { id: 'rope', station: 'hand', out: 'rope', qty: 1, time: 3, in: { fiber: 3 } },
  { id: 'wood_pickaxe', station: 'hand', out: 'wood_pickaxe', qty: 1, time: 5, in: { wood: 3, twig: 2 } },
  { id: 'tea', station: 'hand', out: 'tea', qty: 1, time: 4, in: { herb: 2, berries: 1 } },
  { id: 'berry_drink', station: 'hand', out: 'berry_drink', qty: 1, time: 3, in: { berries: 3, fiber: 1 } },
  { id: 'salve', station: 'hand', out: 'salve', qty: 1, time: 5, in: { herb: 2, moss: 2, resin: 1 } },

  // Верстак
  { id: 'plank', station: 'workbench', out: 'plank', qty: 2, time: 4, in: { wood: 2 } },
  { id: 'grip_wrap', station: 'workbench', out: 'grip_wrap', qty: 1, time: 5, in: { cloth: 1, resin: 1, twig: 2 } },
  { id: 'campfire_kettle', station: 'workbench', out: 'campfire_kettle', qty: 1, time: 8, in: { copper_ingot: 2, wood: 2 } },
  { id: 'copper_pickaxe', station: 'workbench', out: 'copper_pickaxe', qty: 1, time: 8, in: { plank: 2, copper_ingot: 3, rope: 1 } },
  { id: 'iron_pickaxe', station: 'workbench', out: 'iron_pickaxe', qty: 1, time: 11, in: { plank: 2, iron_ingot: 3, resin: 1 } },
  { id: 'lantern', station: 'workbench', out: 'lantern', qty: 1, time: 7, in: { wood: 2, glass: 1, spore: 1 } },

  // Печь
  { id: 'brick', station: 'kiln', out: 'brick', qty: 2, time: 6, in: { clay: 2, coal: 1 } },
  { id: 'glass', station: 'kiln', out: 'glass', qty: 1, time: 7, in: { sand: 3, coal: 1 } },
  { id: 'fried_fish', station: 'kiln', out: 'fried_fish', qty: 1, time: 5, in: { fish: 1, twig: 1 } },

  // Плавильня
  { id: 'copper_ingot', station: 'smelter', out: 'copper_ingot', qty: 1, time: 7, in: { copper_ore: 2, coal: 1 } },
  { id: 'iron_ingot', station: 'smelter', out: 'iron_ingot', qty: 1, time: 9, in: { iron_ore: 2, coal: 1 } },
  { id: 'gold_ingot', station: 'smelter', out: 'gold_ingot', qty: 1, time: 12, in: { gold_ore: 2, coal: 2 } },

  // Ткацкий станок
  { id: 'cloth', station: 'loom', out: 'cloth', qty: 1, time: 6, in: { fiber: 4 } },
  { id: 'leather_gloves', station: 'loom', out: 'leather_gloves', qty: 1, time: 8, in: { hide: 2, rope: 1 } },
  { id: 'leather_armor', station: 'loom', out: 'leather_armor', qty: 1, time: 12, in: { hide: 3, cloth: 2, rope: 2 } },

  // Кухня
  { id: 'stew', station: 'kitchen', out: 'stew', qty: 1, time: 7, in: { mushroom: 2, berries: 2, fish: 1 } },
  { id: 'tea_bulk', station: 'kitchen', out: 'tea', qty: 2, time: 6, in: { herb: 3, berries: 2 } },
  { id: 'mint_infusion', station: 'kitchen', out: 'mint_infusion', qty: 1, time: 6, in: { herb: 3, mushroom: 1, berries: 1 } },
  { id: 'energy_bar', station: 'kitchen', out: 'energy_bar', qty: 1, time: 5, in: { berries: 2, fish: 1, mushroom: 2 } },

  // Инженерный стол
  { id: 'gear', station: 'engineering', out: 'gear', qty: 1, time: 9, in: { iron_ingot: 1, scrap: 2 } },
  { id: 'wire', station: 'engineering', out: 'wire', qty: 2, time: 6, in: { copper_ingot: 1, resin: 1 } },
  { id: 'work_bracers', station: 'engineering', out: 'work_bracers', qty: 1, time: 10, in: { hide: 2, copper_ingot: 2, cloth: 1 } },
  { id: 'generator', station: 'engineering', out: 'generator', qty: 1, time: 20, in: { iron_ingot: 4, gear: 3, battery: 2, wire: 4 } },

  // Лаборатория
  { id: 'stamina_elixir', station: 'lab', out: 'stamina_elixir', qty: 1, time: 10, in: { spore: 2, herb: 2, resin: 1 } },
  { id: 'endurance_amulet', station: 'lab', out: 'endurance_amulet', qty: 1, time: 14, in: { mineral: 1, gold_ingot: 1, rope: 2 } },
  { id: 'optical_module', station: 'lab', out: 'optical_module', qty: 1, time: 20, in: { glass: 3, gold_ingot: 2, mineral: 2, electronics: 2 } },
  { id: 'microchip', station: 'lab', out: 'microchip', qty: 1, time: 16, in: { electronics: 2, wire: 2, relic_iron: 1, sample: 1 } },
];

export const HOUSE_LEVELS = [
  { level: 1, name: 'Хижина', slots: 6, maxWeight: 18000, storageSlots: 20, cost: null, reqFurn: 2, desc: 'Стартовое убежище. Открыты Ручной крафт, Верстак и Печь.' },
  { level: 2, name: 'Уютный дом', slots: 8, maxWeight: 24000, storageSlots: 32, cost: { wood: 14, stone: 10, plank: 4 }, reqFurn: 3, desc: 'Открыты Плавильня, Ткацкий станок и Кухня.' },
  { level: 3, name: 'Укреплённая усадьба', slots: 11, maxWeight: 32000, storageSlots: 48, cost: { plank: 10, brick: 6, copper_ingot: 4 }, reqFurn: 4, desc: 'Открыт Инженерный стол. Можно готовиться к экспедициям.' },
  { level: 4, name: 'Исследовательский дом', slots: 14, maxWeight: 42000, storageSlots: 64, cost: { plank: 14, iron_ingot: 6, glass: 3, scrap: 6 }, reqFurn: 5, desc: 'Открыта Лаборатория для финальных модулей.' },
  { level: 5, name: 'Маяк-убежище', slots: 14, maxWeight: 42000, storageSlots: 80, cost: { iron_ingot: 8, gold_ingot: 2, gear: 3, battery: 2 }, reqFurn: 6, desc: 'Готовность к запуску «Радиосигнала спасения»!' },
];

export const OUTPOSTS = [
  {
    id: 'outpost_pine',
    name: 'Лесной аванпост',
    biome: 'pine',
    x: 24,
    y: 44,
    resource: 'wood',
    guardian: 'boar',
    guardianCount: 2,
    cost: { wood: 12, stone: 6, rope: 2 },
    upgradeCost: { plank: 8, copper_ingot: 2 },
  },
  {
    id: 'outpost_quarry',
    name: 'Карьерный пост',
    biome: 'quarry',
    x: 48,
    y: 22,
    resource: 'copper_ore',
    guardian: 'crab',
    guardianCount: 2,
    cost: { plank: 10, stone: 12, copper_ingot: 2 },
    upgradeCost: { brick: 6, iron_ingot: 3 },
  },
  {
    id: 'outpost_cliff',
    name: 'Лабораторный блокпост',
    biome: 'cliff',
    x: 72,
    y: 24,
    resource: 'relic_iron',
    guardian: 'wolf',
    guardianCount: 2,
    cost: { brick: 8, iron_ingot: 4, gear: 2 },
    upgradeCost: { iron_ingot: 6, electronics: 2 },
  },
];

export const BARTER_OFFERS = [
  { id: 'b1', give: { wood: 8 }, get: { stone: 5 }, label: 'Дерево → Камень' },
  { id: 'b2', give: { berries: 6 }, get: { fish: 3 }, label: 'Ягоды → Рыба' },
  { id: 'b3', give: { stone: 6 }, get: { coal: 3 }, label: 'Камень → Уголь' },
  { id: 'b4', give: { fish: 3, herb: 2 }, get: { copper_ore: 3 }, label: 'Рыба + Травы → Медная руда' },
  { id: 'b5', give: { scrap: 3 }, get: { iron_ore: 3 }, label: 'Металлолом → Железная руда' },
  { id: 'b6', give: { shell: 4 }, get: { glass: 1 }, label: 'Ракушки → Стекло' },
];

export const ORDER_TEMPLATES = [
  // Простые (базовые ресурсы)
  { id: 'o1', tier: 'Простой', title: 'Дрова для печи соседа', need: { wood: 10 }, rewardCoins: 38 },
  { id: 'o2', tier: 'Простой', title: 'Свежий улов', need: { fish: 4 }, rewardCoins: 46 },
  { id: 'o3', tier: 'Простой', title: 'Корзина лесных ягод', need: { berries: 8 }, rewardCoins: 45 },
  { id: 'o4', tier: 'Простой', title: 'Строительный камень', need: { stone: 8 }, rewardCoins: 38 },
  // Средние (обработанные материалы)
  { id: 'o5', tier: 'Средний', title: 'Медные заготовки', need: { copper_ingot: 2 }, rewardCoins: 56 },
  { id: 'o6', tier: 'Средний', title: 'Крепкие верёвки', need: { rope: 4 }, rewardCoins: 40 },
  { id: 'o7', tier: 'Средний', title: 'Кирпичная кладка', need: { brick: 3 }, rewardCoins: 45 },
  // Сложные (редкие материалы)
  { id: 'o8', tier: 'Сложный', title: 'Железные детали', need: { iron_ingot: 2, gear: 1 }, rewardCoins: 108 },
  { id: 'o9', tier: 'Сложный', title: 'Электроника для маяка', need: { electronics: 2, wire: 2 }, rewardCoins: 112 },
];

export const FURNITURE_ITEMS = [
  { id: 'bed', name: 'Кровать', icon: '🛏️', cost: 50, w: 2, h: 1 },
  { id: 'rug', name: 'Тёплый ковёр', icon: '🟫', cost: 40, w: 2, h: 2 },
  { id: 'table', name: 'Дубовый стол', icon: '🪑', cost: 65, w: 2, h: 1 },
  { id: 'lamp', name: 'Напольный фонарь', icon: '🪔', cost: 45, w: 1, h: 1 },
  { id: 'plant', name: 'Цветок в горшке', icon: '🪴', cost: 40, w: 1, h: 1 },
  { id: 'shelf', name: 'Книжная полка', icon: '📚', cost: 85, w: 2, h: 1 },
];

export const FINAL_REQUIREMENT = {
  houseLevel: 5,
  items: {
    optical_module: 1,
    generator: 1,
    microchip: 2,
  },
};

export const TECH_TREE = [
  // Ветка 1: База и выживание
  {
    id: 'berry_drink',
    branch: 'Выживание',
    name: 'Ягодный морс',
    icon: '🧃',
    cost: 15,
    station: 'Ручной крафт',
    desc: 'Лёгкий напиток в дорогу: мгновенно +22 ⚡ и +8 HP. Помогает дольше добывать ресурсы вдали от костра.',
  },
  {
    id: 'grip_wrap',
    branch: 'Выживание',
    name: 'Точёная рукоять',
    icon: '🩹',
    cost: 20,
    station: 'Верстак',
    desc: 'Обмотка для инструмента: даёт бафф −12% к трате энергии на удары и добычу на 3 минуты.',
  },
  {
    id: 'campfire_kettle',
    branch: 'Выживание',
    name: 'Чайник у костра',
    icon: '🫖',
    cost: 45,
    station: 'Верстак',
    desc: 'Постоянное улучшение базы: ускоряет восстановление энергии у костра на +25% (с 20 до 16 сек).',
  },
  // Ветка 2: Экипировка выносливости
  {
    id: 'leather_gloves',
    branch: 'Выносливость',
    name: 'Кожаные перчатки',
    icon: '🧤',
    cost: 40,
    station: 'Ткацкий станок',
    desc: 'Защита рук при работе: постоянно снижает расход энергии при добыче ресурсов на −10%.',
  },
  {
    id: 'work_bracers',
    branch: 'Выносливость',
    name: 'Рабочие наручи',
    icon: '🦾',
    cost: 75,
    station: 'Инженерный стол',
    desc: 'Усиленная экипировка: −15% энергии на добычу и −10% на атаки в бою.',
  },
  {
    id: 'endurance_amulet',
    branch: 'Выносливость',
    name: 'Амулет стойкости',
    icon: '📿',
    cost: 120,
    station: 'Лаборатория',
    desc: 'Редкий артефакт для поздней игры: −20% энергии и на добычу, и на атаки.',
  },
  // Ветка 3: Кухня и алхимия
  {
    id: 'mint_infusion',
    branch: 'Энергия и алхимия',
    name: 'Мятный настой',
    icon: '🧉',
    cost: 35,
    station: 'Кухня',
    desc: 'Восстанавливает +15 ⚡ сразу и запускает ускоренную регенерацию +2 ⚡/сек на 30 секунд.',
  },
  {
    id: 'energy_bar',
    branch: 'Энергия и алхимия',
    name: 'Энергобатончик',
    icon: '🍫',
    cost: 40,
    station: 'Кухня',
    desc: 'Лёгкий и сытный перекус (+35 ⚡, всего 0.15 кг) — удобно брать в долгие экспедиции.',
  },
  {
    id: 'stamina_elixir',
    branch: 'Энергия и алхимия',
    name: 'Бодрящий эликсир',
    icon: '⚗️',
    cost: 90,
    station: 'Лаборатория',
    desc: 'Мощный тоник: +50 ⚡ сразу и −15% к расходу энергии на 2 минуты.',
  },
];

export const BLOCK_PALETTE = [
  { hex: '#a87c4f', name: 'Дерево' },
  { hex: '#6e4627', name: 'Тёмный дуб' },
  { hex: '#9ea3a8', name: 'Камень' },
  { hex: '#555e68', name: 'Сланец' },
  { hex: '#b85a3a', name: 'Кирпич' },
  { hex: '#4f8a52', name: 'Мох' },
  { hex: '#3a8b9c', name: 'Бирюза' },
  { hex: '#d8bc7e', name: 'Песок' },
  { hex: '#d99e32', name: 'Охра' },
  { hex: '#3b3734', name: 'Уголь' },
];

export const BLOCKS = {
  wood_floor: { id: 'wood_floor', name: 'Пол', icon: '🟫', layer: 'floor', solid: false, height: 0.14, defaultColor: '#a87c4f', cost: { wood: 1 } },
  wood_wall: { id: 'wood_wall', name: 'Стена дер.', icon: '🪵', layer: 'block', solid: true, height: 0.72, defaultColor: '#6e4627', cost: { wood: 2 } },
  stone_wall: { id: 'stone_wall', name: 'Стена кам.', icon: '🧱', layer: 'block', solid: true, height: 0.8, defaultColor: '#9ea3a8', cost: { stone: 2 } },
  fence_post: { id: 'fence_post', name: 'Забор', icon: '🚧', layer: 'block', solid: true, height: 0.42, defaultColor: '#a87c4f', cost: { twig: 2 } },
  lantern_post: { id: 'lantern_post', name: 'Фонарь', icon: '🏮', layer: 'block', solid: false, height: 0.65, lightRadius: 3.6, defaultColor: '#d99e32', cost: { wood: 1, coal: 1 } },
};


