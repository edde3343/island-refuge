// Адаптер импорта карт из Tiled (.json) и LDtk (.ldtk / .json) — v80
// Позволяет редактировать остров вручную в Tiled или LDtk с сохранением логики игры

export const TILED_GID_TO_TILE = {
  1: 'water',
  2: 'sand',
  3: 'grass',
  4: 'pine_grass',
  5: 'path',
  6: 'stone_ground',
  7: 'swamp_grass',
  8: 'mud',
  9: 'asphalt',
  10: 'dirt',
  11: 'cliff_ground',
};

export const TILE_TO_TILED_GID = Object.fromEntries(
  Object.entries(TILED_GID_TO_TILE).map(([gid, name]) => [name, Number(gid)])
);

// Загрузка карты в формате Tiled JSON (orthographic, layer "ground")
export function parseTiledMap(json) {
  if (!json || json.type !== 'map' || !Array.isArray(json.layers)) return null;
  const w = Number(json.width) || 0;
  const h = Number(json.height) || 0;
  if (w <= 0 || h <= 0) return null;

  const groundLayer = json.layers.find(l => l.type === 'tilelayer' && Array.isArray(l.data));
  if (!groundLayer) return null;

  const tiles = new Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const gid = groundLayer.data[i] || 1;
    tiles[i] = TILED_GID_TO_TILE[gid] || 'water';
  }
  return { width: w, height: h, tiles, source: 'tiled' };
}

// Загрузка карты в формате LDtk JSON (AutoLayer / IntGrid)
export function parseLDtkMap(json) {
  const level = json?.levels?.[0];
  const layers = level?.layerInstances;
  if (!Array.isArray(layers)) return null;

  const intLayer = layers.find(l => Array.isArray(l.intGridCsv) && l.intGridCsv.length > 0);
  if (!intLayer) return null;

  const w = Number(intLayer.__cWid) || 0;
  const h = Number(intLayer.__cHei) || 0;
  if (w <= 0 || h <= 0) return null;

  const tiles = new Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const v = intLayer.intGridCsv[i] || 1;
    tiles[i] = TILED_GID_TO_TILE[v] || 'water';
  }
  return { width: w, height: h, tiles, source: 'ldtk' };
}

// Универсальная загрузка карты по URL (автоопределение Tiled / LDtk)
export async function loadExternalMap(url = './assets/island_map.json') {
  try {
    const res = await fetch(url, { cache: 'no-cache' });
    if (!res.ok) return null;
    const json = await res.json();
    return parseTiledMap(json) || parseLDtkMap(json);
  } catch {
    return null;
  }
}

// Экспорт текущей карты world в Tiled JSON (можно открыть в Tiled напрямую)
export function exportWorldToTiledJSON(world, mapSize = 96, tileSize = 32) {
  const data = world.tiles.map(t => TILE_TO_TILED_GID[t] || 1);
  return {
    compressionlevel: -1,
    height: mapSize,
    infinite: false,
    layers: [
      {
        data,
        height: mapSize,
        id: 1,
        name: 'ground',
        opacity: 1,
        type: 'tilelayer',
        visible: true,
        width: mapSize,
        x: 0,
        y: 0,
      },
    ],
    nextlayerid: 2,
    nextobjectid: 1,
    orientation: 'orthogonal',
    renderorder: 'right-down',
    tiledversion: '1.11.0',
    tileheight: tileSize,
    tilesets: [
      {
        firstgid: 1,
        name: 'island_tiles',
        tilewidth: tileSize,
        tileheight: tileSize,
        tiles: Object.entries(TILED_GID_TO_TILE).map(([gid, name]) => ({
          id: Number(gid) - 1,
          type: name,
        })),
      },
    ],
    tilewidth: tileSize,
    type: 'map',
    version: '1.10',
    width: mapSize,
  };
}
