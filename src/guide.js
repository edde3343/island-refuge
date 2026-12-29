// Проводник: показывает следующий конкретный шаг и стрелку к нему
import { ITEMS, RECIPES, STATIONS, OUTPOSTS } from './data.js';
import { countTotal, countInInventory, getBestToolTier, canAddToInventory } from './state.js';

export function createGuide(state, world) {
  const arrow = document.createElement('div'); arrow.id = 'guide-arrow'; arrow.textContent = '➤'; document.body.appendChild(arrow);
  const line = document.createElement('div'); line.id = 'quest-hint'; document.getElementById('quest-tracker').appendChild(line);
  const at = (id, text) => {
    const s = world.structures.find(x => x.id === id);
    return s ? { text, ...s } : null;
  };
  const nearest = list => list.sort((a, b) => Math.hypot(a.x - state.player.x, a.y - state.player.y) - Math.hypot(b.x - state.player.x, b.y - state.player.y))[0];

  function get(id, qty, depth = 0, visited = new Set()) {
    if (!ITEMS[id]) return null;
    const name = ITEMS[id].name, have = countTotal(state, id);
    const queued = state.craftQueue.filter(j => j.out === id).reduce((s, j) => s + j.qty, 0);
    if (have + queued >= qty) return queued && have < qty ? at('campfire', `Подожди: делается «${name}»`) : null;
    if (visited.has(id)) return null;
    const nextVisited = new Set(visited);
    nextVisited.add(id);
    const r = RECIPES.find(x => x.out === id);
    if (r) {
      const st = STATIONS.find(s => s.id === r.station);
      if (!st) return null;
      if (st.houseReq > state.houseLevel) return at('house', `Для «${name}» нужен дом ур. ${st.houseReq}`);
      if (depth < 6) {
        for (const [k, v] of Object.entries(r.in)) {
          if (k === id || nextVisited.has(k)) continue;
          const s = get(k, v, depth + 1, nextVisited);
          if (s) return s;
        }
      }
      const targetId = r.station === 'hand' ? 'workbench' : r.station;
      return at(targetId, `Сделай «${name}»: «${st.name}»`);
    }
    if (id === 'fish') return at('pier', 'Поймай рыбу на причале');
    if (id === 'herb') return at('garden1', 'Собери травы на грядке');
    const bestTier = getBestToolTier(state);
    const matching = world.nodes.filter(n => n.respawnTimer <= 0 && n.drop[id] > 0);
    const mineable = matching.filter(n => n.tier <= bestTier);
    if (!mineable.length && world.nodes.some(n => n.drop[id] > 0 && n.tier <= bestTier)) {
      return at('campfire', `Подожди: «${name}» скоро появится`);
    }
    const primaryMineable = mineable.filter(n => Object.keys(n.drop)[0] === id);
    const primaryAny = matching.filter(n => Object.keys(n.drop)[0] === id);
    const pool = primaryMineable.length ? primaryMineable : (mineable.length ? mineable : (primaryAny.length ? primaryAny : matching));
    const node = nearest(pool);
    if (!node) return at('campfire', `Подожди: «${name}» скоро появится`);
    if (node.tier > bestTier) {
      const needTool = node.tier === 2 ? 'copper_pickaxe' : 'wood_pickaxe';
      if (!nextVisited.has(needTool)) return tool(needTool, depth + 1, nextVisited);
      return null;
    }
    if (!canAddToInventory(state, Object.keys(node.drop).find(k => node.drop[k] > 0), 1)) return at('barn', 'Рюкзак полон: на складе нажми «Сложить все ресурсы»');
    return { x: node.x, y: node.y, text: `Добудь «${name}» ${have}/${qty}` };
  }
  function tool(id, depth = 0, visited = new Set()) {
    if (countInInventory(state, id)) return null;
    if (state.storage[id]) return at('barn', `Забери «${ITEMS[id].name}» со склада`);
    if (visited.has(id) || depth >= 6) return at('workbench', `Сделай «${ITEMS[id].name}» на верстаке`);
    return get(id, 1, depth, visited);
  }

  function guideOutpost(o) {
    const op = state.outposts[o.id];
    if (op.guardiansLeft > 0) return { x: o.x, y: o.y, text: 'Победи стражей: встань рядом и жми ✊' };
    const req = op.level === 0 ? o.cost : (op.level < 3 ? o.upgradeCost : null);
    if (!req) return null;
    for (const [k, v] of Object.entries(req)) { const s = get(k, v); if (s) return s; }
    return { x: o.x, y: o.y, text: op.level === 0 ? `Построй «${o.name}»` : `Улучши «${o.name}»` };
  }

  function next(i, q) {
    if (state.player.energy < 5) return at('campfire', 'Нет сил: отдохни у костра');
    // Пользовательская цель («Вести сюда» из аванпоста или крафта)
    if (state.trackedGoal) {
      if (state.trackedGoal.type === 'outpost') {
        const o = OUTPOSTS.find(x => x.id === state.trackedGoal.id);
        const res = o ? guideOutpost(o) : null;
        if (res) return res;
        state.trackedGoal = null;
      } else if (state.trackedGoal.type === 'craft') {
        const res = get(state.trackedGoal.id, state.trackedGoal.qty || 1);
        if (res) return res;
        state.trackedGoal = null;
      }
    }
    if (i < 2) { const n = nearest(world.nodes.filter(n => n.respawnTimer <= 0 && n.tier <= 1)); return { x: n.x, y: n.y, text: `Подойди: ${n.name}. Жми действие` }; }
    if (i === 2) return at('pier', 'Иди к причалу и лови рыбу');
    if (i === 3) return at('campfire', 'Отдохни у костра');
    if (i === 4) return get('plank', countTotal(state, 'plank') + 1) || at('workbench', 'Сделай предмет');
    if (i === 5) return at('barn', 'Открой склад');
    if (q.tool) return tool(q.tool);
    if (q.outpost) {
      const o = OUTPOSTS.find(o => state.outposts[o.id].level === 0) || OUTPOSTS[0];
      return guideOutpost(o) || { x: o.x, y: o.y, text: 'Построй аванпост' };
    }
    for (const [k, v] of Object.entries(q.need || {})) { const s = get(k, v); if (s) return s; }
    if (q.furn && state.furniture.length < q.furn) return at(state.coins < 40 ? 'trader' : 'house', state.coins >= 40 ? 'В доме купи уютную вещь' : 'Нужно 40 монет: сдай заказ или продай лишнее');
    return at('house', q.house ? 'Всё есть: улучши дом' : 'Подай радиосигнал из дома');
  }

  let shown = '';
  return function update(i, q, renderer, cam) {
    const t = (q || state.trackedGoal) ? next(i, q || {}) : null;
    arrow.style.display = t ? 'block' : 'none';
    const text = t ? `👉 ${t.text}` : '';
    if (text !== shown) line.textContent = shown = text;
    if (!t) return;
    const s = renderer.worldToScreen(t.x, t.y, cam), W = renderer.viewW, H = renderer.viewH;
    const on = s.x > 40 && s.x < W - 40 && s.y > 140 && s.y < H - 140;
    let x = s.x, y = s.y - 62 + Math.sin(performance.now() / 180) * 6, a = Math.PI / 2;
    if (!on) { a = Math.atan2(s.y - H / 2, s.x - W / 2); x = W / 2 + Math.cos(a) * W * 0.36; y = H / 2 + Math.sin(a) * H * 0.28; }
    arrow.style.transform = `translate(${x}px,${y}px) translate(-50%,-50%) rotate(${a}rad)`;
    Object.assign(arrow.dataset, { x: t.x, y: t.y, px: state.player.x, py: state.player.y });
  };
}
