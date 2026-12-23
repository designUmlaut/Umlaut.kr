// 무드보드 보드: brand/assets/의 mood-01, mood-02 … 이미지를 FigJam처럼 한 화면에 펼쳐 둡니다.
// - 빈 곳을 끌거나 스크롤하면 화면 이동, ⌘/Ctrl + 스크롤(트랙패드 핀치)로 확대·축소
// - 이미지·메모를 끌어 옮기고, 오른쪽 아래 동그라미로 크기 조절
// - 빈 곳을 두 번 누르면 메모 추가, 메모를 두 번 누르면 글 쓰기
// 배치는 이 브라우저에 저장됩니다. '배치 내보내기'로 받은 board.json을 brand/assets/에 넣고 푸시하면 모두에게 같은 배치로 보입니다.
(() => {
  const STORE = 'umlaut-board-v1';
  const EXTS = ['jpg', 'png', 'webp', 'jpeg'];
  const MAX_IMAGES = 60, STOP_AFTER_MISSES = 3;
  const COLS = 4, CELL_W = 360, GAP = 48;

  const board = document.getElementById('board');
  const viewport = board.querySelector('.board-viewport');
  const world = board.querySelector('.board-world');
  const zoomLabel = board.querySelector('[data-zoom-label]');
  const empty = board.querySelector('.board-empty');

  let state = { savedAt: 0, view: { x: 40, y: 72, s: 0.5 }, items: {}, notes: [] };
  const images = [];          // { id, w, h } 찾은 이미지
  let topZ = 1, selected = null;

  // ───────── 저장 ─────────
  const save = () => { state.savedAt = Date.now(); localStorage.setItem(STORE, JSON.stringify(state)); };
  const applyView = () => {
    const { x, y, s } = state.view;
    world.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    viewport.style.backgroundSize = `${24 * s}px ${24 * s}px`;
    viewport.style.backgroundPosition = `${x}px ${y}px`;
    zoomLabel.textContent = Math.round(s * 100) + '%';
  };

  // ───────── 이미지 찾기 (mood-01부터 차례로, 3개 연속 없으면 멈춤) ─────────
  const tryLoad = src => new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  async function findImages() {
    let misses = 0;
    for (let n = 1; n <= MAX_IMAGES && misses < STOP_AFTER_MISSES; n++) {
      const base = 'mood-' + String(n).padStart(2, '0');
      let found = null;
      for (const ext of EXTS) { found = await tryLoad(`assets/${base}.${ext}`); if (found) { found.dataset.file = `${base}.${ext}`; break; } }
      if (!found) { misses++; continue; }
      misses = 0;
      images.push({ id: found.dataset.file, img: found, ratio: found.naturalHeight / found.naturalWidth });
    }
  }

  // 자리가 없는 이미지는 지금 배치 아래쪽에 격자로 놓습니다.
  function placeNewImages() {
    const fresh = images.filter(item => !state.items[item.id]);
    if (!fresh.length) return;
    let startY = 0;
    for (const item of images) {
      const p = state.items[item.id];
      if (p) startY = Math.max(startY, p.y + p.w * item.ratio + GAP);
    }
    for (const note of state.notes) startY = Math.max(startY, note.y + 200);
    let rowH = 0;
    fresh.forEach((item, i) => {
      const col = i % COLS;
      if (col === 0 && i) { startY += rowH + GAP; rowH = 0; }
      state.items[item.id] = { x: col * (CELL_W + GAP), y: startY, w: CELL_W };
      rowH = Math.max(rowH, CELL_W * item.ratio);
    });
  }

  // ───────── 그리기 ─────────
  function makeHandle(el) {
    const handle = document.createElement('span');
    handle.className = 'b-resize';
    handle.title = '크기 조절';
    el.append(handle);
  }
  function renderImage(item) {
    const p = state.items[item.id];
    const el = document.createElement('div');
    el.className = 'b-item';
    el.dataset.kind = 'image';
    el.dataset.id = item.id;
    Object.assign(el.style, { left: p.x + 'px', top: p.y + 'px', width: p.w + 'px', zIndex: p.z || ++topZ });
    item.img.alt = '';
    item.img.draggable = false;
    el.append(item.img);
    const name = document.createElement('span');
    name.className = 'b-name';
    name.textContent = item.id;
    el.append(name);
    makeHandle(el);
    world.append(el);
  }
  function renderNote(note) {
    const el = document.createElement('div');
    el.className = 'b-note';
    el.dataset.kind = 'note';
    el.dataset.id = note.id;
    Object.assign(el.style, { left: note.x + 'px', top: note.y + 'px', width: note.w + 'px', zIndex: note.z || ++topZ });
    const text = document.createElement('div');
    text.className = 'b-text';
    text.textContent = note.text;
    text.addEventListener('blur', () => {
      note.text = text.innerText.replace(/\n$/, '');
      text.contentEditable = 'false';
      el.classList.remove('is-editing');
      save();
    });
    const del = document.createElement('button');
    del.className = 'b-del';
    del.type = 'button';
    del.setAttribute('aria-label', '메모 지우기');
    del.textContent = '×';
    del.addEventListener('pointerdown', e => e.stopPropagation());
    del.addEventListener('click', () => removeNote(note.id));
    el.append(text, del);
    makeHandle(el);
    world.append(el);
    return el;
  }
  function renderAll() {
    world.replaceChildren();
    images.forEach(renderImage);
    state.notes.forEach(renderNote);
    empty.hidden = images.length > 0 || state.notes.length > 0;
    applyView();
  }

  const dataOf = el => el.dataset.kind === 'note' ? state.notes.find(n => n.id === el.dataset.id) : state.items[el.dataset.id];
  function select(el) {
    if (selected) selected.classList.remove('is-selected');
    selected = el;
    if (el) {
      el.classList.add('is-selected');
      const d = dataOf(el);
      d.z = ++topZ;
      el.style.zIndex = d.z;
    }
  }
  function startEditing(el) {
    const text = el.querySelector('.b-text');
    el.classList.add('is-editing');
    text.contentEditable = 'true';
    text.focus();
    const range = document.createRange();
    range.selectNodeContents(text);
    range.collapse(false);
    const sel = getSelection(); sel.removeAllRanges(); sel.addRange(range);
  }
  function addNote(x, y) {
    const note = { id: 'n' + Date.now().toString(36), x, y, w: 260, text: '', z: ++topZ };
    state.notes.push(note);
    const el = renderNote(note);
    empty.hidden = true;
    select(el);
    startEditing(el);
    save();
  }
  function removeNote(id) {
    state.notes = state.notes.filter(n => n.id !== id);
    world.querySelector(`.b-note[data-id="${id}"]`)?.remove();
    selected = null;
    save();
  }

  // ───────── 좌표 ─────────
  const toWorld = (clientX, clientY) => {
    const r = viewport.getBoundingClientRect(), { x, y, s } = state.view;
    return { x: (clientX - r.left - x) / s, y: (clientY - r.top - y) / s };
  };
  function zoomAt(clientX, clientY, factor) {
    const r = viewport.getBoundingClientRect(), v = state.view;
    const s = Math.min(4, Math.max(0.08, v.s * factor));
    const px = clientX - r.left, py = clientY - r.top;
    v.x = px - (px - v.x) * (s / v.s);
    v.y = py - (py - v.y) * (s / v.s);
    v.s = s;
    applyView();
  }
  function fit() {
    const els = [...world.children];
    if (!els.length) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const el of els) {
      const x = el.offsetLeft, y = el.offsetTop;
      x0 = Math.min(x0, x); y0 = Math.min(y0, y);
      x1 = Math.max(x1, x + el.offsetWidth); y1 = Math.max(y1, y + el.offsetHeight);
    }
    const r = viewport.getBoundingClientRect(), pad = 60;
    const s = Math.min(1.5, (r.width - pad * 2) / (x1 - x0), (r.height - pad * 2 - 40) / (y1 - y0));
    state.view = { s, x: (r.width - (x1 - x0) * s) / 2 - x0 * s, y: (r.height - (y1 - y0) * s) / 2 - y0 * s + 20 };
    applyView();
    save();
  }

  // ───────── 끌기: 화면 이동 / 옮기기 / 크기 조절 / 두 손가락 확대 ─────────
  const pointers = new Map();
  let drag = null, pinch = null;
  viewport.addEventListener('pointerdown', e => {
    if (e.target.closest('.is-editing')) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    viewport.setPointerCapture(e.pointerId);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinch = { dist: Math.hypot(a.x - b.x, a.y - b.y) };
      drag = null;
      return;
    }
    const el = e.target.closest('.b-item, .b-note');
    if (el) {
      select(el);
      const d = dataOf(el);
      drag = { mode: e.target.closest('.b-resize') ? 'resize' : 'move', el, d, sx: e.clientX, sy: e.clientY, ox: d.x, oy: d.y, ow: d.w };
    } else {
      select(null);
      drag = { mode: 'pan', sx: e.clientX, sy: e.clientY, ox: state.view.x, oy: state.view.y };
      viewport.classList.add('is-panning');
    }
  });
  viewport.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, dist / pinch.dist);
      pinch.dist = dist;
      return;
    }
    if (!drag) return;
    const dx = e.clientX - drag.sx, dy = e.clientY - drag.sy, s = state.view.s;
    if (drag.mode === 'pan') {
      state.view.x = drag.ox + dx; state.view.y = drag.oy + dy;
      applyView();
    } else if (drag.mode === 'move') {
      drag.d.x = Math.round(drag.ox + dx / s); drag.d.y = Math.round(drag.oy + dy / s);
      drag.el.style.left = drag.d.x + 'px'; drag.el.style.top = drag.d.y + 'px';
    } else {
      drag.d.w = Math.round(Math.max(80, drag.ow + dx / s));
      drag.el.style.width = drag.d.w + 'px';
    }
  });
  const end = e => {
    pointers.delete(e.pointerId);
    if (pointers.size < 2) pinch = null;
    if (drag) save();
    drag = null;
    viewport.classList.remove('is-panning');
  };
  viewport.addEventListener('pointerup', end);
  viewport.addEventListener('pointercancel', end);

  viewport.addEventListener('dblclick', e => {
    const note = e.target.closest('.b-note');
    if (note) { startEditing(note); return; }
    if (e.target.closest('.b-item')) return;
    const p = toWorld(e.clientX, e.clientY);
    addNote(Math.round(p.x), Math.round(p.y));
  });

  // 스크롤: ⌘/Ctrl(트랙패드 핀치)이면 확대·축소, 전체 화면에서는 화면 이동. 그 밖에는 페이지가 스크롤됩니다.
  viewport.addEventListener('wheel', e => {
    const full = true;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.01));
      clearTimeout(viewport._t); viewport._t = setTimeout(save, 300);
    } else if (full) {
      e.preventDefault();
      state.view.x -= e.deltaX; state.view.y -= e.deltaY;
      applyView();
      clearTimeout(viewport._t); viewport._t = setTimeout(save, 300);
    }
  }, { passive: false });

  document.addEventListener('keydown', e => {
    if (e.target.isContentEditable || e.target.closest?.('input, textarea')) return;
    if ((e.key === 'Backspace' || e.key === 'Delete') && selected?.dataset.kind === 'note') { e.preventDefault(); removeNote(selected.dataset.id); }
  });

  // ───────── 도구 ─────────
  // 상단 Text / Image 전환. 주소 끝 #image로 바로 이미지 보기를 열 수 있습니다.
  const view = document.getElementById('imageView');
  const textView = document.getElementById('textView');
  let textScroll = 0, fitted = false;
  function setView(name, { push = true } = {}) {
    const image = name === 'image';
    if (image === !view.hidden) return;
    if (image) textScroll = scrollY;
    view.hidden = !image;
    textView.hidden = image;
    document.body.classList.toggle('is-image', image);
    document.querySelectorAll('[data-view]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.view === name)));
    if (push) history.replaceState(null, '', location.pathname + location.search + (image ? '#image' : ''));
    if (image) requestAnimationFrame(() => { if (!fitted) { fit(); fitted = true; } });
    else scrollTo(0, textScroll);
  }
  document.querySelector('.view-switch').addEventListener('click', e => {
    const b = e.target.closest('[data-view]');
    if (b) setView(b.dataset.view);
    if (e.target.closest('.vs-logo')) { e.preventDefault(); setView('text'); scrollTo(0, 0); }
  });
  fitted = true; // 이미지를 다 찾기 전에는 맞추지 않음
  if (location.hash === '#image') setView('image', { push: false });
  addEventListener('hashchange', () => setView(location.hash === '#image' ? 'image' : 'text', { push: false }));
  const center = () => { const r = viewport.getBoundingClientRect(); return toWorld(r.left + r.width / 2 - 130, r.top + r.height / 2 - 40); };
  board.querySelector('.board-tools').addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'fit') fit();
    if (act === 'note') { const p = center(); addNote(Math.round(p.x), Math.round(p.y)); }
    if (act === 'zoom-in') { const r = viewport.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.25); save(); }
    if (act === 'zoom-out') { const r = viewport.getBoundingClientRect(); zoomAt(r.left + r.width / 2, r.top + r.height / 2, 0.8); save(); }
    if (act === 'arrange' && confirm('이미지를 처음처럼 격자로 다시 놓을까요? (메모는 그대로 둡니다)')) {
      state.items = {}; placeNewImages(); renderAll(); fit();
    }
    if (act === 'export') {
      const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: 'board.json' });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
  });
  board.querySelector('[data-act="import"]').addEventListener('change', async e => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      state = { ...state, ...data };
      placeNewImages(); renderAll(); save();
    } catch { alert('board.json 파일을 읽지 못했어요.'); }
    e.target.value = '';
  });

  // ───────── 시작: 저장소의 board.json과 이 브라우저의 저장본 중 더 최근 것을 씁니다 ─────────
  (async () => {
    let shared = null, local = null;
    try { const res = await fetch('assets/board.json', { cache: 'no-store' }); if (res.ok) shared = await res.json(); } catch {}
    try { local = JSON.parse(localStorage.getItem(STORE)); } catch {}
    const pick = [shared, local].filter(Boolean).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
    if (pick) state = { ...state, ...pick, items: { ...(pick.items || {}) }, notes: [...(pick.notes || [])] };
    for (const d of [...Object.values(state.items), ...state.notes]) topZ = Math.max(topZ, d.z || 0);
    await findImages();
    const hadLayout = Object.keys(state.items).length > 0;
    placeNewImages();
    renderAll();
    fitted = hadLayout;
    if (!view.hidden && !fitted) { requestAnimationFrame(fit); fitted = true; }
  })();
})();
