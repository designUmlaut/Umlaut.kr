// 스펙트럼 점 옮기기: 점을 끌거나, 막대를 누르면 지금 고른 점(현재 / 지향점)이 그 자리로 옵니다.
// 바꾼 배치는 이 브라우저에 저장되고, 주소(?s=…)에도 담겨 '링크 복사'로 그대로 공유할 수 있습니다.
(() => {
  const STORE = 'umlaut-spectrum-v1';
  const ROLES = ['now', 'aim'];
  const LABEL = { now: '현재 사이트', aim: '지향점' };
  const axes = [...document.querySelectorAll('.axis')];
  const panel = document.querySelector('.spectrum-tools');
  const defaults = {};
  let mode = 'now';

  axes.forEach((axis, i) => {
    const id = 'a' + (i + 1);
    axis.dataset.id = id;
    const name = axis.querySelector('h3').textContent;
    defaults[id] = {};
    for (const role of ROLES) {
      const dot = axis.querySelector('.dot.' + role);
      defaults[id][role] = parseFloat(dot.style.left);
      Object.assign(dot, { tabIndex: 0 });
      dot.setAttribute('role', 'slider');
      dot.setAttribute('aria-label', `${name} — ${LABEL[role]}`);
      dot.setAttribute('aria-valuemin', '0');
      dot.setAttribute('aria-valuemax', '100');
      dot.dataset.role = role;
    }
  });

  const clamp = v => Math.round(Math.min(100, Math.max(0, v)) * 10) / 10;
  const copy = o => JSON.parse(JSON.stringify(o));
  // 주소 형식: ?s=14.14_42.68_… (축마다 현재.지향점, 정수)
  const fromQuery = () => {
    const raw = new URLSearchParams(location.search).get('s');
    if (!raw) return null;
    const parts = raw.split('_');
    if (parts.length !== axes.length) return null;
    const out = {};
    parts.forEach((p, i) => { const [now, aim] = p.split('.').map(Number); out['a' + (i + 1)] = { now: clamp(now), aim: clamp(aim) }; });
    return Object.values(out).every(v => !isNaN(v.now) && !isNaN(v.aim)) ? out : null;
  };
  const fromStore = () => { try { const v = JSON.parse(localStorage.getItem(STORE)); return v && Object.keys(v).length === axes.length ? v : null; } catch { return null; } };
  let values = fromQuery() || fromStore() || copy(defaults);

  const toQuery = () => axes.map(a => { const v = values[a.dataset.id]; return Math.round(v.now) + '.' + Math.round(v.aim); }).join('_');
  function persist() {
    localStorage.setItem(STORE, JSON.stringify(values));
    const url = new URL(location.href);
    url.searchParams.set('s', toQuery());
    history.replaceState(null, '', url);
  }
  function render() {
    for (const axis of axes) {
      const v = values[axis.dataset.id];
      for (const role of ROLES) {
        const dot = axis.querySelector('.dot.' + role);
        dot.style.left = v[role] + '%';
        dot.setAttribute('aria-valuenow', Math.round(v[role]));
        dot.title = `${LABEL[role]} ${Math.round(v[role])}`;
      }
      axis.querySelector('.dot.now').classList.toggle('same', Math.abs(v.now - v.aim) < 2.5);
    }
  }

  // 막대 누르기 · 점 끌기
  for (const axis of axes) {
    const track = axis.querySelector('.track');
    let role = null;
    const setFrom = clientX => {
      const r = track.getBoundingClientRect();
      values[axis.dataset.id][role] = clamp((clientX - r.left) / r.width * 100);
      render();
    };
    track.addEventListener('pointerdown', e => {
      role = e.target.closest('.dot')?.dataset.role || mode;
      track.setPointerCapture(e.pointerId);
      track.classList.add('is-dragging');
      setFrom(e.clientX);
    });
    track.addEventListener('pointermove', e => { if (role) setFrom(e.clientX); });
    const end = () => { if (role) persist(); role = null; track.classList.remove('is-dragging'); };
    track.addEventListener('pointerup', end);
    track.addEventListener('pointercancel', end);
    track.addEventListener('keydown', e => {
      const dot = e.target.closest('.dot');
      if (!dot) return;
      const step = e.shiftKey ? 10 : 1;
      const d = { ArrowLeft: -step, ArrowDown: -step, ArrowRight: step, ArrowUp: step }[e.key];
      if (d === undefined) return;
      e.preventDefault();
      const v = values[axis.dataset.id];
      v[dot.dataset.role] = clamp(v[dot.dataset.role] + d);
      render(); persist();
    });
  }

  // 도구: 옮길 점 고르기, 처음 값으로, 링크 복사
  panel.addEventListener('click', async e => {
    const btn = e.target.closest('button');
    if (!btn) return;
    if (btn.dataset.mode) {
      mode = btn.dataset.mode;
      panel.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', String(b === btn)));
    }
    if (btn.dataset.act === 'reset') {
      values = copy(defaults);
      render();
      localStorage.removeItem(STORE);
      const url = new URL(location.href); url.searchParams.delete('s'); history.replaceState(null, '', url);
    }
    if (btn.dataset.act === 'copy') {
      persist();
      try { await navigator.clipboard.writeText(location.href); btn.textContent = '복사됨'; }
      catch { prompt('이 주소를 복사하세요', location.href); }
      setTimeout(() => { btn.textContent = '링크 복사'; }, 1500);
    }
  });

  render();
})();
