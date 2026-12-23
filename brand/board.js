// 무드보드 보드 (FigJam처럼)
// - ⌘V로 이미지 붙여넣기, 파일 끌어다 놓기, '이미지 추가'로 고르기. 글을 붙여넣으면 메모가 됩니다.
// - 빈 곳을 끌거나 스크롤하면 화면 이동, ⌘/Ctrl + 스크롤(트랙패드 핀치)로 확대·축소
// - 이미지·메모를 끌어 옮기고, 오른쪽 아래 동그라미로 크기 조절, 고른 뒤 Delete(또는 ×)로 지우기
// - 빈 곳을 두 번 누르면 메모 추가, 메모를 두 번 누르면 글 쓰기
// 붙여넣은 이미지와 배치는 이 브라우저에 먼저 저장됩니다.
// '공유용 저장'을 누르면 brand/assets/ 폴더에 이미지(board-…)와 board.json을 쓰고, 그걸 커밋·푸시하면 모두에게 보입니다.
// brand/assets/의 mood-01, mood-02 … 파일도 예전처럼 자동으로 올라옵니다.
(() => {
  const STORE = 'umlaut-board-v1';
  const EXTS = ['jpg', 'png', 'webp', 'jpeg'];
  const MAX_MOOD = 60, STOP_AFTER_MISSES = 3;
  const COLS = 4, CELL_W = 360, GAP = 48, MAX_SIDE = 2400;
  const TYPE_EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

  const board = document.getElementById('board');
  const viewport = board.querySelector('.board-viewport');
  const world = board.querySelector('.board-world');
  const zoomLabel = board.querySelector('[data-zoom-label]');
  const empty = board.querySelector('.board-empty');
  const saveBtn = board.querySelector('[data-act="share"]');
  const fileInput = board.querySelector('[data-act="add"]');

  let state = { savedAt: 0, view: { x: 40, y: 72, s: 0.5 }, items: {}, notes: [], hidden: [] };
  let sharedAt = 0;             // 저장소 board.json의 저장 시각
  const images = new Map();     // id → { img, ratio }
  const blobs = new Map();      // id → 아직 이 브라우저에만 있는 이미지 원본
  let topZ = 1, selected = null;

  // ───────── 브라우저 저장소 (IndexedDB: 이미지 원본, 폴더 연결) ─────────
  const idb = (() => {
    let opening;
    const open = () => opening ??= new Promise((resolve, reject) => {
      const req = indexedDB.open('umlaut-board', 1);
      req.onupgradeneeded = () => { req.result.createObjectStore('blobs'); req.result.createObjectStore('handles'); };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const run = async (store, mode, fn) => {
      const db = await open();
      return new Promise((resolve, reject) => {
        const tx = db.transaction(store, mode);
        const req = fn(tx.objectStore(store));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = () => reject(tx.error);
      });
    };
    return {
      get: (store, key) => run(store, 'readonly', s => s.get(key)),
      set: (store, key, value) => run(store, 'readwrite', s => s.put(value, key)),
      del: (store, key) => run(store, 'readwrite', s => s.delete(key)),
      keys: store => run(store, 'readonly', s => s.getAllKeys()),
    };
  })();

  // ───────── 저장 ─────────
  const persist = () => localStorage.setItem(STORE, JSON.stringify(state));
  const saveView = () => persist();
  const save = () => { state.savedAt = Date.now(); persist(); updateDirty(); };
  function updateDirty() {
    const dirty = state.savedAt > sharedAt;
    saveBtn.classList.toggle('is-dirty', dirty);
    saveBtn.title = dirty ? '아직 공유용으로 저장하지 않은 변경이 있어요' : '공유용 저장과 같은 상태예요';
  }
  const applyView = () => {
    const { x, y, s } = state.view;
    world.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
    viewport.style.backgroundSize = `${24 * s}px ${24 * s}px`;
    viewport.style.backgroundPosition = `${x}px ${y}px`;
    zoomLabel.textContent = Math.round(s * 100) + '%';
  };
  let toastTimer;
  function toast(text, ms = 4200) {
    let el = board.querySelector('.board-toast');
    if (!el) { el = document.createElement('div'); el.className = 'board-toast'; el.setAttribute('role', 'status'); board.append(el); }
    el.textContent = text;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, ms);
  }

  // ───────── 이미지 불러오기 ─────────
  const loadImg = src => new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  async function attach(id, src) {
    const img = await loadImg(src);
    if (!img) return false;
    img.alt = '';
    img.draggable = false;
    images.set(id, { img, ratio: img.naturalHeight / img.naturalWidth });
    return true;
  }
  // brand/assets/의 mood-01부터 차례로 찾고, 세 번호가 연속으로 비면 멈춥니다.
  async function findMoodFiles() {
    const known = new Set(Object.values(state.items).map(p => p.file));
    let misses = 0;
    for (let n = 1; n <= MAX_MOOD && misses < STOP_AFTER_MISSES; n++) {
      const base = 'mood-' + String(n).padStart(2, '0');
      let hit = false;
      for (const ext of EXTS) {
        const file = `${base}.${ext}`;
        if (known.has(file) || state.hidden.includes(file)) { hit = true; break; }
        if (await attach(file, 'assets/' + file)) { state.items[file] = { file }; hit = true; break; }
      }
      misses = hit ? 0 : misses + 1;
    }
  }

  // 자리(x, y)가 없는 이미지는 지금 배치 아래쪽에 격자로 놓습니다. all이면 전부 다시 놓습니다.
  function placeImages(all = false) {
    const ids = [...images.keys()].filter(id => all || state.items[id].x === undefined);
    if (!ids.length) return;
    let y = 0;
    if (!all) {
      for (const [id, { ratio }] of images) { const p = state.items[id]; if (p.x !== undefined) y = Math.max(y, p.y + p.w * ratio + GAP); }
      for (const note of state.notes) y = Math.max(y, note.y + 200);
    }
    let rowH = 0;
    ids.forEach((id, i) => {
      const col = i % COLS;
      if (col === 0 && i) { y += rowH + GAP; rowH = 0; }
      Object.assign(state.items[id], { x: col * (CELL_W + GAP), y, w: CELL_W });
      rowH = Math.max(rowH, CELL_W * images.get(id).ratio);
    });
  }

  // ───────── 그리기 ─────────
  function addControls(el, label) {
    const handle = document.createElement('span');
    handle.className = 'b-resize';
    handle.title = '크기 조절';
    const del = document.createElement('button');
    del.className = 'b-del';
    del.type = 'button';
    del.setAttribute('aria-label', label);
    del.textContent = '×';
    del.addEventListener('pointerdown', e => e.stopPropagation());
    del.addEventListener('click', () => removeEl(el));
    el.append(handle, del);
  }
  function renderImage(id) {
    const p = state.items[id];
    const el = document.createElement('div');
    el.className = 'b-item';
    el.dataset.kind = 'image';
    el.dataset.id = id;
    Object.assign(el.style, { left: p.x + 'px', top: p.y + 'px', width: p.w + 'px', zIndex: p.z || ++topZ });
    el.append(images.get(id).img);
    addControls(el, '이미지 지우기');
    world.append(el);
    return el;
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
      const value = text.innerText.replace(/\n$/, '');
      text.contentEditable = 'false';
      el.classList.remove('is-editing');
      if (value !== note.text) { note.text = value; save(); }
    });
    el.append(text);
    addControls(el, '메모 지우기');
    world.append(el);
    return el;
  }
  const refreshEmpty = () => { empty.hidden = images.size > 0 || state.notes.length > 0; };
  function renderAll() {
    world.replaceChildren();
    for (const id of images.keys()) renderImage(id);
    state.notes.forEach(renderNote);
    refreshEmpty();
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
  function addNote(x, y, text = '') {
    const note = { id: 'n' + Date.now().toString(36), x, y, w: 260, text, z: ++topZ };
    state.notes.push(note);
    const el = renderNote(note);
    refreshEmpty();
    select(el);
    if (!text) startEditing(el);
    save();
  }
  function removeEl(el) {
    const id = el.dataset.id;
    if (el.dataset.kind === 'note') {
      state.notes = state.notes.filter(n => n.id !== id);
    } else {
      const file = state.items[id]?.file;
      if (file?.startsWith('mood-')) state.hidden.push(file);
      delete state.items[id];
      images.delete(id);
      if (blobs.delete(id)) idb.del('blobs', id).catch(() => {});
    }
    el.remove();
    if (selected === el) selected = null;
    refreshEmpty();
    save();
  }

  // ───────── 붙여넣기 · 끌어다 놓기 · 이미지 추가 ─────────
  // 아주 큰 이미지는 긴 변 2400px로 줄여 저장소가 무거워지지 않게 합니다.
  async function shrink(file) {
    if (file.type === 'image/gif') return file;
    try {
      const bmp = await createImageBitmap(file);
      const scale = MAX_SIDE / Math.max(bmp.width, bmp.height);
      if (scale >= 1) { bmp.close(); return file; }
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      canvas.getContext('2d').drawImage(bmp, 0, 0, canvas.width, canvas.height);
      bmp.close();
      const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
      return await new Promise(resolve => canvas.toBlob(b => resolve(b || file), type, 0.9));
    } catch { return file; }
  }
  async function addFiles(files, at) {
    const list = [...files].filter(f => f.type.startsWith('image/'));
    if (!list.length) return;
    const r = viewport.getBoundingClientRect();
    const base = at || toWorld(r.left + r.width / 2, r.top + r.height / 2);
    let added = 0, last = null;
    for (const [i, file] of list.entries()) {
      const blob = await shrink(file);
      const id = 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      if (!(await attach(id, URL.createObjectURL(blob)))) continue;
      blobs.set(id, blob);
      idb.set('blobs', id, blob).catch(() => toast('이 브라우저에 이미지를 저장하지 못했어요. 새로고침 전에 공유용 저장을 눌러 주세요.'));
      const w = CELL_W;
      state.items[id] = { x: Math.round(base.x - w / 2 + i * 40), y: Math.round(base.y - (w * images.get(id).ratio) / 2 + i * 40), w, z: ++topZ };
      last = renderImage(id);
      added++;
    }
    if (!added) return;
    refreshEmpty();
    select(last);
    save();
    toast(`이미지 ${added}장을 붙였어요.`, 1800);
  }
  const imageViewOpen = () => !document.getElementById('imageView').hidden;
  document.addEventListener('paste', e => {
    if (!imageViewOpen() || e.target.isContentEditable || e.target.closest?.('input, textarea')) return;
    const files = [...e.clipboardData.items].filter(it => it.kind === 'file').map(it => it.getAsFile()).filter(Boolean);
    if (files.some(f => f.type.startsWith('image/'))) { e.preventDefault(); addFiles(files); return; }
    const text = e.clipboardData.getData('text/plain').trim();
    if (text) {
      e.preventDefault();
      const r = viewport.getBoundingClientRect(), p = toWorld(r.left + r.width / 2 - 130, r.top + r.height / 2 - 40);
      addNote(Math.round(p.x), Math.round(p.y), text);
    }
  });
  viewport.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); board.classList.add('is-drop'); } });
  viewport.addEventListener('dragleave', () => board.classList.remove('is-drop'));
  viewport.addEventListener('drop', e => {
    e.preventDefault();
    board.classList.remove('is-drop');
    addFiles(e.dataTransfer.files, toWorld(e.clientX, e.clientY));
  });
  fileInput.addEventListener('change', () => { addFiles(fileInput.files); fileInput.value = ''; });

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
    saveView();
  }

  // ───────── 끌기: 화면 이동 / 옮기기 / 크기 조절 / 두 손가락 확대 ─────────
  const pointers = new Map();
  let drag = null, pinch = null;
  viewport.addEventListener('pointerdown', e => {
    if (e.target.closest('.is-editing')) return;
    if (document.activeElement?.isContentEditable) document.activeElement.blur();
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
      drag = { mode: e.target.closest('.b-resize') ? 'resize' : 'move', el, d, sx: e.clientX, sy: e.clientY, ox: d.x, oy: d.y, ow: d.w, moved: false };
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
    drag.moved = true;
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
    if (drag) drag.mode === 'pan' || !drag.moved ? saveView() : save();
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

  // 스크롤: ⌘/Ctrl(트랙패드 핀치)이면 확대·축소, 아니면 화면 이동
  viewport.addEventListener('wheel', e => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * 0.01));
    else { state.view.x -= e.deltaX; state.view.y -= e.deltaY; applyView(); }
    clearTimeout(viewport._t); viewport._t = setTimeout(saveView, 300);
  }, { passive: false });

  document.addEventListener('keydown', e => {
    if (e.target.isContentEditable || e.target.closest?.('input, textarea')) return;
    if ((e.key === 'Backspace' || e.key === 'Delete') && selected && imageViewOpen()) { e.preventDefault(); removeEl(selected); }
    if ((e.metaKey || e.ctrlKey) && e.key === 's' && imageViewOpen()) { e.preventDefault(); shareSave(); }
  });

  // ───────── 공유용 저장: brand/assets/ 폴더에 이미지와 board.json 쓰기 ─────────
  const fileNameFor = (id, blob) => `board-${id}.${TYPE_EXT[blob.type] || 'png'}`;
  async function getAssetsFolder() {
    let dir = await idb.get('handles', 'assets').catch(() => null);
    if (dir && (await dir.queryPermission({ mode: 'readwrite' })) !== 'granted' &&
        (await dir.requestPermission({ mode: 'readwrite' })) !== 'granted') dir = null;
    if (dir) return dir;
    toast('사이트 폴더 안의 brand/assets 폴더를 골라 주세요. (처음 한 번만)', 6000);
    dir = await window.showDirectoryPicker({ id: 'umlaut-brand-assets', mode: 'readwrite' });
    let looksRight = dir.name === 'assets';
    try { await dir.getFileHandle('README.md'); } catch { looksRight = false; }
    if (!looksRight && !confirm(`고른 폴더는 '${dir.name}'이에요. brand/assets 폴더가 맞나요?`)) return null;
    await idb.set('handles', 'assets', dir).catch(() => {});
    return dir;
  }
  async function writeFile(dir, name, data) {
    const handle = await dir.getFileHandle(name, { create: true });
    const out = await handle.createWritable();
    await out.write(data);
    await out.close();
  }
  async function shareSave() {
    if (!window.showDirectoryPicker) return downloadFallback();
    let dir;
    try { dir = await getAssetsFolder(); } catch (err) { if (err.name !== 'AbortError') toast('폴더를 열지 못했어요: ' + err.message); return; }
    if (!dir) return;
    saveBtn.disabled = true;
    try {
      for (const [id, blob] of blobs) {
        const item = state.items[id];
        if (!item) continue;
        item.file = fileNameFor(id, blob);
        let exists = true;
        try { await dir.getFileHandle(item.file); } catch { exists = false; }
        if (!exists) await writeFile(dir, item.file, blob);
      }
      // 보드에서 지운 이미지 파일(board-…)은 폴더에서도 지웁니다. mood-… 파일은 건드리지 않습니다.
      const used = new Set(Object.values(state.items).map(p => p.file));
      for await (const [name] of dir.entries()) {
        if (/^board-.+\.(png|jpe?g|webp|gif)$/.test(name) && !used.has(name)) await dir.removeEntry(name);
      }
      state.savedAt = Date.now();
      await writeFile(dir, 'board.json', JSON.stringify(state, null, 2) + '\n');
      sharedAt = state.savedAt;
      persist();
      updateDirty();
      toast("brand/assets에 저장했어요. Claude에게 '커밋하고 푸시해줘'라고 하면 공유 주소에 올라가요.", 6000);
    } catch (err) {
      toast('저장하지 못했어요: ' + err.message, 6000);
    } finally {
      saveBtn.disabled = false;
    }
  }
  // 폴더에 직접 쓸 수 없는 브라우저(Safari 등): 파일을 내려받아 brand/assets에 옮기게 합니다.
  function downloadFallback() {
    const download = (blob, name) => {
      const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: name });
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    };
    for (const [id, blob] of blobs) if (state.items[id]) { state.items[id].file = fileNameFor(id, blob); download(blob, state.items[id].file); }
    state.savedAt = Date.now();
    download(new Blob([JSON.stringify(state, null, 2) + '\n'], { type: 'application/json' }), 'board.json');
    sharedAt = state.savedAt;
    persist();
    updateDirty();
    toast('이 브라우저는 폴더에 바로 저장할 수 없어 파일을 내려받았어요. board.json과 board-… 이미지를 brand/assets로 옮겨 주세요. (Chrome에서는 바로 저장돼요)', 9000);
  }

  // ───────── 도구 ─────────
  const center = () => { const r = viewport.getBoundingClientRect(); return toWorld(r.left + r.width / 2 - 130, r.top + r.height / 2 - 40); };
  board.querySelector('.board-tools').addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'fit') fit();
    if (act === 'note') { const p = center(); addNote(Math.round(p.x), Math.round(p.y)); }
    if (act === 'share') shareSave();
    if (act === 'arrange' && confirm('이미지를 격자로 다시 놓을까요? (메모는 그대로 둡니다)')) { placeImages(true); renderAll(); fit(); save(); }
  });
  board.querySelector('.board-zoom').addEventListener('click', e => {
    const act = e.target.closest('[data-act]')?.dataset.act;
    const r = viewport.getBoundingClientRect();
    if (act === 'zoom-in') zoomAt(r.left + r.width / 2, r.top + r.height / 2, 1.25);
    if (act === 'zoom-out') zoomAt(r.left + r.width / 2, r.top + r.height / 2, 0.8);
    saveView();
  });

  // 상단 Text / Image 전환. 주소 끝 #image로 바로 이미지 보기를 열 수 있습니다.
  const view = document.getElementById('imageView');
  const textView = document.getElementById('textView');
  let textScroll = 0, fitted = true; // 이미지를 다 불러오기 전에는 맞추지 않음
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
  if (location.hash === '#image') setView('image', { push: false });
  addEventListener('hashchange', () => setView(location.hash === '#image' ? 'image' : 'text', { push: false }));

  // ───────── 시작: 저장소의 board.json과 이 브라우저의 저장본 중 더 최근 것을 씁니다 ─────────
  (async () => {
    let shared = null, local = null;
    try { const res = await fetch('assets/board.json', { cache: 'no-store' }); if (res.ok) shared = await res.json(); } catch {}
    try { local = JSON.parse(localStorage.getItem(STORE)); } catch {}
    sharedAt = shared?.savedAt || 0;
    const pick = [shared, local].filter(Boolean).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
    if (pick) state = { ...state, ...pick, items: { ...(pick.items || {}) }, notes: [...(pick.notes || [])], hidden: [...(pick.hidden || [])] };
    for (const d of [...Object.values(state.items), ...state.notes]) topZ = Math.max(topZ, d.z || 0);

    // 이 브라우저에 있는 원본을 먼저 쓰고, 없으면 brand/assets의 파일을 씁니다.
    const localIds = new Set(await idb.keys('blobs').catch(() => []));
    for (const [id, item] of Object.entries(state.items)) {
      let ok = false;
      if (localIds.has(id)) {
        const blob = await idb.get('blobs', id).catch(() => null);
        if (blob && (ok = await attach(id, URL.createObjectURL(blob)))) blobs.set(id, blob);
      }
      if (!ok && item.file) ok = await attach(id, 'assets/' + item.file);
      if (!ok && !item.file) delete state.items[id]; // 다른 브라우저에서 붙여넣고 아직 저장하지 않은 이미지
    }
    for (const id of localIds) if (!state.items[id]) idb.del('blobs', id).catch(() => {});

    const hadLayout = [...images.keys()].some(id => state.items[id].x !== undefined);
    await findMoodFiles();
    placeImages();
    renderAll();
    updateDirty();
    fitted = hadLayout;
    if (!view.hidden && !fitted) { requestAnimationFrame(fit); fitted = true; }
  })();
})();
