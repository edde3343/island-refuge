// HUD Layout Editor & Hard Pause Manager (v66)
// Подключается перед src/main.js, экспортирует window.UILayout

(function () {
  'use strict';

  const KEY_LANDSCAPE = 'island_hud_landscape_v1';
  const KEY_PORTRAIT = 'island_hud_portrait_v1';
  const GRID = 8;
  const HIDEABLE = new Set(['minimap', 'zoom', 'guide', 'resources']);
  const BLOCKED_KEYS = new Set([
    'KeyW', 'KeyA', 'KeyS', 'KeyD',
    'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
    'Space', 'KeyE', 'KeyF', 'KeyQ', 'KeyR',
  ]);
  const HUD_LABELS = {
    status: 'Статус',
    resources: 'Ресурсы',
    minimap: 'Мини-карта',
    hotbar: 'Пояс',
    joystick: 'Джойстик',
    actions: 'Кнопки',
    zoom: 'Зум',
    guide: 'Цель',
  };

  let callbacks = {
    onPauseChange: null,
    onResetInput: null,
    onJoystickMoved: null,
  };

  let menuOpen = false;
  let editorOpen = false;
  let lastPaused = false;
  let selectedId = null;
  let draftLayout = {};
  let savedSnapshot = null;
  let currentOrient = getOrientation();
  let dragState = null;

  function getOrientation() {
    return window.innerWidth >= window.innerHeight ? 'landscape' : 'portrait';
  }

  function storageKey(orient = currentOrient) {
    return orient === 'portrait' ? KEY_PORTRAIT : KEY_LANDSCAPE;
  }

  function loadLayout(orient = currentOrient) {
    try {
      const raw = localStorage.getItem(storageKey(orient));
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }

  function saveLayout(layout, orient = currentOrient) {
    try {
      localStorage.setItem(storageKey(orient), JSON.stringify(layout));
    } catch {}
  }

  function getHudElements() {
    return Array.from(document.querySelectorAll('[data-hud-id]'));
  }

  function getSafeInsets() {
    const probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;inset:0;padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);pointer-events:none;visibility:hidden;';
    document.body.appendChild(probe);
    const cs = getComputedStyle(probe);
    const insets = {
      top: parseFloat(cs.paddingTop) || 0,
      right: parseFloat(cs.paddingRight) || 0,
      bottom: parseFloat(cs.paddingBottom) || 0,
      left: parseFloat(cs.paddingLeft) || 0,
    };
    probe.remove();
    return insets;
  }

  function isPaused() {
    return menuOpen || editorOpen;
  }

  function syncPauseState() {
    const next = isPaused();
    if (next === lastPaused) return;
    lastPaused = next;
    if (next && typeof callbacks.onResetInput === 'function') {
      callbacks.onResetInput();
    }
    if (typeof callbacks.onPauseChange === 'function') {
      callbacks.onPauseChange(next);
    }
  }

  function setMenuOpen(bool) {
    menuOpen = !!bool;
    syncPauseState();
  }

  // Жёсткая блокировка клавиш и тапов в capture-фазе при паузе
  function onKeyCapture(e) {
    if (!isPaused()) return;
    if (editorOpen && e.code === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeEditor(false);
      return;
    }
    const tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (BLOCKED_KEYS.has(e.code)) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  function isAllowedTarget(target) {
    if (!target || typeof target.closest !== 'function') return false;
    if (target.closest('[data-ui-menu]')) return true;
    if (target.closest('#ui-layout-topbar')) return true;
    if (target.closest('#ui-layout-inspector')) return true;
    if (editorOpen && target.closest('[data-hud-id]')) return true;
    return false;
  }

  function onPointerCapture(e) {
    if (!isPaused()) return;
    if (isAllowedTarget(e.target)) return;
    const isGameArea = e.target && (
      e.target.id === 'gameCanvas' ||
      e.target.id === 'joystick-zone' ||
      e.target.closest?.('#joystick-zone')
    );
    if (isGameArea || editorOpen) {
      e.preventDefault();
      e.stopPropagation();
    }
  }

  function injectStyles() {
    if (document.getElementById('ui-layout-styles')) return;
    const style = document.createElement('style');
    style.id = 'ui-layout-styles';
    style.textContent = `
      body.hud-editing {
        overflow: hidden !important;
        touch-action: none !important;
        user-select: none !important;
        -webkit-user-select: none !important;
      }
      #ui-layout-grid {
        position: fixed;
        inset: 0;
        z-index: 900;
        pointer-events: none;
        display: none;
        background-color: rgba(10, 14, 18, 0.35);
        background-image:
          linear-gradient(to right, rgba(255,255,255,0.12) 1px, transparent 1px),
          linear-gradient(to bottom, rgba(255,255,255,0.12) 1px, transparent 1px);
        background-size: 8px 8px;
      }
      body.hud-editing #ui-layout-grid { display: block; }

      body.hud-editing [data-hud-id] {
        outline: 2px dashed rgba(246, 214, 128, 0.9) !important;
        outline-offset: 2px;
        touch-action: none !important;
        cursor: grab !important;
        z-index: 920 !important;
      }
      body.hud-editing [data-hud-id].hud-selected {
        outline: 2px solid #ffd166 !important;
        box-shadow: 0 0 0 3px rgba(255, 209, 102, 0.35) !important;
      }
      body.hud-editing [data-hud-id].hud-hidden-preview {
        opacity: 0.25 !important;
      }
      body.hud-editing [data-hud-id] > * {
        pointer-events: none !important;
      }

      #ui-layout-topbar {
        position: fixed;
        top: max(8px, env(safe-area-inset-top, 0px));
        left: 50%;
        transform: translateX(-50%);
        z-index: 960;
        display: none;
        flex-wrap: wrap;
        justify-content: center;
        gap: 6px;
        padding: 8px 10px;
        max-width: calc(100vw - 16px);
        background: rgba(34, 24, 16, 0.94);
        border: 2px solid #c9a15a;
        border-radius: 10px;
        color: #f6ebd4;
        font-size: 12px;
        box-shadow: 0 6px 20px rgba(0,0,0,0.45);
      }
      body.hud-editing #ui-layout-topbar { display: flex; }

      #ui-layout-topbar button,
      #ui-layout-inspector button {
        background: #4e3722;
        color: #f6ebd4;
        border: 1px solid #c9a15a;
        border-radius: 6px;
        padding: 5px 9px;
        font-size: 12px;
        cursor: pointer;
        font-family: inherit;
      }
      #ui-layout-topbar button.ul-primary {
        background: #2e6f40;
        border-color: #7bd389;
        font-weight: 600;
      }
      #ui-layout-topbar button.ul-danger {
        background: #7a2e2e;
        border-color: #e07a7a;
      }

      #ui-layout-inspector {
        position: fixed;
        bottom: max(12px, env(safe-area-inset-bottom, 0px));
        left: 50%;
        transform: translateX(-50%);
        z-index: 960;
        display: none;
        flex-direction: column;
        gap: 8px;
        min-width: min(300px, calc(100vw - 24px));
        padding: 10px 12px;
        background: rgba(34, 24, 16, 0.95);
        border: 2px solid #ffd166;
        border-radius: 10px;
        color: #f6ebd4;
        font-size: 12px;
        box-shadow: 0 6px 22px rgba(0,0,0,0.5);
      }
      body.hud-editing #ui-layout-inspector.open { display: flex; }
      .ul-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
      }
      .ul-row input[type="range"] { flex: 1; }
      .ul-title {
        font-weight: 700;
        color: #ffd166;
        font-size: 13px;
      }
    `;
    document.head.appendChild(style);
  }

  function createEditorUI() {
    if (document.getElementById('ui-layout-grid')) return;

    const grid = document.createElement('div');
    grid.id = 'ui-layout-grid';
    document.body.appendChild(grid);

    const topbar = document.createElement('div');
    topbar.id = 'ui-layout-topbar';
    topbar.setAttribute('data-ui-menu', '');
    topbar.innerHTML = `
      <button type="button" data-preset="default">Стандарт</button>
      <button type="button" data-preset="lefty">Левша</button>
      <button type="button" data-preset="compact">Компакт</button>
      <button type="button" data-act="reset" class="ul-danger">Сброс</button>
      <button type="button" data-act="cancel">Отмена</button>
      <button type="button" data-act="save" class="ul-primary">Сохранить</button>
    `;
    document.body.appendChild(topbar);

    const inspector = document.createElement('div');
    inspector.id = 'ui-layout-inspector';
    inspector.setAttribute('data-ui-menu', '');
    inspector.innerHTML = `
      <div class="ul-row">
        <span class="ul-title" id="ul-sel-name">Элемент</span>
        <button type="button" id="ul-toggle-vis">Скрыть</button>
      </div>
      <div class="ul-row">
        <span>Размер</span>
        <input type="range" id="ul-scale" min="70" max="140" step="5" value="100" />
        <b id="ul-scale-val">100%</b>
      </div>
      <div class="ul-row">
        <span>Прозрачность</span>
        <input type="range" id="ul-opacity" min="30" max="100" step="5" value="100" />
        <b id="ul-opacity-val">100%</b>
      </div>
    `;
    document.body.appendChild(inspector);

    topbar.addEventListener('click', (e) => {
      const btn = e.target.closest('button');
      if (!btn) return;
      if (btn.dataset.preset) {
        applyPreset(btn.dataset.preset);
      } else if (btn.dataset.act === 'reset') {
        draftLayout = {};
        clearInlineStyles();
        applyLayout(draftLayout, true);
        updateInspector();
      } else if (btn.dataset.act === 'cancel') {
        closeEditor(false);
      } else if (btn.dataset.act === 'save') {
        closeEditor(true);
      }
    });

    const scaleInput = document.getElementById('ul-scale');
    const opacityInput = document.getElementById('ul-opacity');
    const visBtn = document.getElementById('ul-toggle-vis');

    scaleInput.addEventListener('input', () => {
      if (!selectedId) return;
      const entry = ensureEntry(selectedId);
      entry.scale = Number(scaleInput.value) / 100;
      document.getElementById('ul-scale-val').textContent = `${scaleInput.value}%`;
      applyElement(getElById(selectedId), entry, true);
    });

    opacityInput.addEventListener('input', () => {
      if (!selectedId) return;
      const entry = ensureEntry(selectedId);
      entry.opacity = Number(opacityInput.value) / 100;
      document.getElementById('ul-opacity-val').textContent = `${opacityInput.value}%`;
      applyElement(getElById(selectedId), entry, true);
    });

    visBtn.addEventListener('click', () => {
      if (!selectedId || !HIDEABLE.has(selectedId)) return;
      const entry = ensureEntry(selectedId);
      entry.visible = entry.visible === false ? true : false;
      applyElement(getElById(selectedId), entry, true);
      updateInspector();
    });
  }

  function getElById(id) {
    return document.querySelector(`[data-hud-id="${id}"]`);
  }

  function ensureEntry(id) {
    if (!draftLayout[id] || typeof draftLayout[id] !== 'object') {
      draftLayout[id] = { scale: 1, opacity: 1, visible: true };
    }
    return draftLayout[id];
  }

  function clearInlineStyles() {
    for (const el of getHudElements()) {
      el.style.position = '';
      el.style.left = '';
      el.style.top = '';
      el.style.right = '';
      el.style.bottom = '';
      el.style.transform = '';
      el.style.transformOrigin = '';
      el.style.opacity = '';
      el.style.visibility = '';
      el.classList.remove('hud-hidden-preview');
    }
  }

  function applyElement(el, entry, editing) {
    if (!el || !entry) return;
    if (typeof entry.xPct === 'number' && typeof entry.yPct === 'number') {
      el.style.position = 'fixed';
      el.style.left = `${entry.xPct}%`;
      el.style.top = `${entry.yPct}%`;
      el.style.right = 'auto';
      el.style.bottom = 'auto';
    }
    const scale = typeof entry.scale === 'number' ? Math.max(0.7, Math.min(1.4, entry.scale)) : 1;
    el.style.transformOrigin = 'top left';
    if (scale !== 1) {
      el.style.transform = `scale(${scale})`;
    } else if (typeof entry.xPct === 'number') {
      el.style.transform = 'none';
    } else {
      el.style.transform = '';
    }
    const opacity = typeof entry.opacity === 'number' ? Math.max(0.3, Math.min(1, entry.opacity)) : 1;
    el.style.opacity = String(opacity);

    const hidden = entry.visible === false;
    if (editing) {
      el.style.visibility = 'visible';
      el.classList.toggle('hud-hidden-preview', hidden);
    } else {
      el.classList.remove('hud-hidden-preview');
      el.style.visibility = hidden ? 'hidden' : '';
    }
  }

  function applyLayout(layout, editing = editorOpen) {
    clearInlineStyles();
    if (!layout || typeof layout !== 'object') return;
    for (const [id, entry] of Object.entries(layout)) {
      const el = getElById(id);
      if (el && entry && typeof entry === 'object') {
        applyElement(el, entry, editing);
      }
    }
    if (typeof callbacks.onJoystickMoved === 'function') {
      callbacks.onJoystickMoved();
    }
  }

  function applyPreset(preset) {
    draftLayout = {};
    if (preset === 'lefty') {
      draftLayout = {
        joystick: { xPct: 68, yPct: 62, scale: 1, opacity: 1, visible: true },
        actions: { xPct: 4, yPct: 66, scale: 1, opacity: 1, visible: true },
      };
    } else if (preset === 'compact') {
      draftLayout = {
        status: { scale: 0.85, opacity: 0.9, visible: true },
        resources: { scale: 0.85, opacity: 0.9, visible: true },
        minimap: { scale: 0.8, opacity: 0.85, visible: true },
        guide: { scale: 0.85, opacity: 0.9, visible: true },
        hotbar: { scale: 0.88, opacity: 0.92, visible: true },
      };
    }
    applyLayout(draftLayout, true);
    updateInspector();
  }

  function updateInspector() {
    const inspector = document.getElementById('ui-layout-inspector');
    if (!inspector) return;
    if (!editorOpen || !selectedId) {
      inspector.classList.remove('open');
      return;
    }
    const entry = ensureEntry(selectedId);
    document.getElementById('ul-sel-name').textContent = HUD_LABELS[selectedId] || selectedId;
    const scalePct = Math.round((entry.scale ?? 1) * 100);
    const opPct = Math.round((entry.opacity ?? 1) * 100);
    document.getElementById('ul-scale').value = String(scalePct);
    document.getElementById('ul-scale-val').textContent = `${scalePct}%`;
    document.getElementById('ul-opacity').value = String(opPct);
    document.getElementById('ul-opacity-val').textContent = `${opPct}%`;

    const visBtn = document.getElementById('ul-toggle-vis');
    if (HIDEABLE.has(selectedId)) {
      visBtn.style.display = '';
      visBtn.textContent = entry.visible === false ? 'Показать' : 'Скрыть';
    } else {
      visBtn.style.display = 'none';
    }
    inspector.classList.add('open');
  }

  function selectElement(id) {
    selectedId = id;
    for (const el of getHudElements()) {
      el.classList.toggle('hud-selected', el.dataset.hudId === id);
    }
    updateInspector();
  }

  function onHudPointerDown(e) {
    if (!editorOpen) return;
    const el = e.target.closest?.('[data-hud-id]');
    if (!el) return;
    e.preventDefault();
    e.stopPropagation();

    const id = el.dataset.hudId;
    selectElement(id);

    const rect = el.getBoundingClientRect();
    dragState = {
      id,
      el,
      pointerId: e.pointerId,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
      width: rect.width,
      height: rect.height,
    };
    try { el.setPointerCapture(e.pointerId); } catch {}
  }

  function onHudPointerMove(e) {
    if (!editorOpen || !dragState || e.pointerId !== dragState.pointerId) return;
    e.preventDefault();

    const insets = getSafeInsets();
    const rawX = e.clientX - dragState.offsetX;
    const rawY = e.clientY - dragState.offsetY;
    const snappedX = Math.round(rawX / GRID) * GRID;
    const snappedY = Math.round(rawY / GRID) * GRID;

    const maxX = Math.max(insets.left, window.innerWidth - insets.right - dragState.width);
    const maxY = Math.max(insets.top, window.innerHeight - insets.bottom - dragState.height);
    const clampedX = Math.max(insets.left, Math.min(maxX, snappedX));
    const clampedY = Math.max(insets.top, Math.min(maxY, snappedY));

    const entry = ensureEntry(dragState.id);
    entry.xPct = Number(((clampedX / window.innerWidth) * 100).toFixed(2));
    entry.yPct = Number(((clampedY / window.innerHeight) * 100).toFixed(2));
    applyElement(dragState.el, entry, true);
  }

  function onHudPointerUp(e) {
    if (!dragState || e.pointerId !== dragState.pointerId) return;
    const movedJoystick = dragState.id === 'joystick';
    try { dragState.el.releasePointerCapture(e.pointerId); } catch {}
    dragState = null;
    if (movedJoystick && typeof callbacks.onJoystickMoved === 'function') {
      callbacks.onJoystickMoved();
    }
  }

  function openEditor() {
    if (editorOpen) return;
    createEditorUI();
    currentOrient = getOrientation();
    savedSnapshot = loadLayout(currentOrient);
    draftLayout = JSON.parse(JSON.stringify(savedSnapshot));
    editorOpen = true;
    selectedId = null;
    document.body.classList.add('hud-editing');
    applyLayout(draftLayout, true);
    updateInspector();
    syncPauseState();
  }

  function closeEditor(save = false) {
    if (!editorOpen) return;
    if (save) {
      saveLayout(draftLayout, currentOrient);
      savedSnapshot = draftLayout;
    } else {
      draftLayout = savedSnapshot || {};
    }
    editorOpen = false;
    selectedId = null;
    dragState = null;
    document.body.classList.remove('hud-editing');
    for (const el of getHudElements()) el.classList.remove('hud-selected');
    updateInspector();
    applyLayout(savedSnapshot || {}, false);
    syncPauseState();
  }

  function handleResize() {
    const nextOrient = getOrientation();
    if (nextOrient !== currentOrient) {
      currentOrient = nextOrient;
      if (!editorOpen) {
        applyLayout(loadLayout(currentOrient), false);
      }
    } else if (!editorOpen) {
      if (typeof callbacks.onJoystickMoved === 'function') {
        callbacks.onJoystickMoved();
      }
    }
  }

  function init(cbs = {}) {
    callbacks = {
      onPauseChange: typeof cbs.onPauseChange === 'function' ? cbs.onPauseChange : null,
      onResetInput: typeof cbs.onResetInput === 'function' ? cbs.onResetInput : null,
      onJoystickMoved: typeof cbs.onJoystickMoved === 'function' ? cbs.onJoystickMoved : null,
    };

    injectStyles();
    createEditorUI();

    currentOrient = getOrientation();
    applyLayout(loadLayout(currentOrient), false);

    window.addEventListener('keydown', onKeyCapture, true);
    window.addEventListener('pointerdown', onPointerCapture, true);
    window.addEventListener('touchstart', onPointerCapture, { capture: true, passive: false });
    window.addEventListener('mousedown', onPointerCapture, true);

    document.addEventListener('pointerdown', onHudPointerDown, false);
    window.addEventListener('pointermove', onHudPointerMove, { passive: false });
    window.addEventListener('pointerup', onHudPointerUp, false);
    window.addEventListener('pointercancel', onHudPointerUp, false);

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
  }

  window.UILayout = {
    init,
    setMenuOpen,
    openEditor,
    closeEditor: () => closeEditor(false),
    isPaused,
  };
})();
