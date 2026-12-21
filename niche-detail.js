// Niche 니체 상세 화면. Lampe 상세와 같은 틀에서, 주사위를 굴리는 대신 노트의 속지를 넘기고 펼칩니다.
// - 데스크톱: 무대를 위아래로 밀면(↑↓) 속지가 한 단계씩 펼쳐지고 사진도 한 장씩 넘어갑니다.
//   오른쪽으로 밀면(→) 끝까지 펼쳐지며 사진 칸이 접혀 무대가 넓어지고, 왼쪽으로 밀면(←) 다시 접힙니다.
// - 휴대폰: 칸이 화면 폭으로 커집니다. 누르기·왼쪽으로 밀기는 다음 단계, 오른쪽으로 밀기는 이전 단계,
//   아래로 밀면 무대가 화면을 채우고 위로 밀면 설명이 다시 올라옵니다.
// - 상단 띠의 Shop을 누르면 제품 목록으로 돌아갑니다.
const view = window.nicheView;
if (view) {
  const STEPS = 6;              // 1 접힘 ~ 6 끝까지 펼침(Lampe의 윗면 숫자 1~6과 같은 표시)
  const STAGE_MM = 235;         // 좁은 무대 폭에 담기는 실제 크기(mm). 클수록 노트가 작게 보입니다.
  const { cell, holder } = view, body = document.body;
  const stage = document.getElementById('nicheStage'), stageView = stage.querySelector('.niche-stage-view');
  const panel = document.getElementById('nichePanel'), gallery = panel.querySelector('.shop-panel-gallery');
  const catalog = document.getElementById('shopCatalog');
  const marks = [...cell.querySelectorAll('.niche-steps span')];
  const phone = () => innerWidth <= 600;
  const stageNarrow = () => Math.min(520, Math.max(260, innerWidth * 0.645));   // ui-style.css의 --stage-narrow와 같은 값
  let opened = '';              // '' 닫힘, 'web', 'phone'
  let step = 1, press = null;

  // 휴대폰 상세의 버튼·설명·사진 칸은 구매 패널에서 복제합니다(내용은 한 곳에서만 고치면 됩니다).
  const info = document.querySelector('.niche-detail-info');
  for (const part of ['.shop-panel-actions', '.shop-panel-specs:not(.shop-panel-specs-de)', '.shop-panel-specs-de', '.shop-panel-gallery']) info.append(panel.querySelector(part).cloneNode(true));

  function setStep(next) {
    step = (next - 1 + STEPS) % STEPS + 1;   // 6 다음은 1, 1 이전은 6
    view.setFan((step - 1) / (STEPS - 1));
    body.classList.toggle('niche-open-pages', step > 1);
    marks.forEach((mark, i) => mark.classList.toggle('is-on', i + 1 === step));
  }
  function setSpread(on) { body.classList.toggle('niche-spread', on); setStep(on ? STEPS : 1); }
  const isSpread = () => body.classList.contains('niche-spread');

  // 사진은 고리처럼 이어져, 마지막에서 다음으로 가면 첫 사진으로 돌아갑니다.
  let photoGoal = 0, photoAt = 0;
  function movePhoto(by) {
    const photos = [...gallery.children], stops = photos.map(p => p.offsetTop - photos[0].offsetTop);
    if (!photos.length) return;
    const near = stops.reduce((best, stop, i) => Math.abs(stop - gallery.scrollTop) < Math.abs(stops[best] - gallery.scrollTop) ? i : best, 0);
    const from = performance.now() - photoAt < 600 ? photoGoal : near;   // 넘어가는 중에 또 넘기면 도착할 사진을 기준으로
    photoGoal = (from + by + photos.length) % photos.length; photoAt = performance.now();
    gallery.scrollTo({ top: stops[photoGoal], behavior: 'smooth' });
  }

  function open() {
    if (opened) return;
    const from = holder.getBoundingClientRect();
    opened = phone() ? 'phone' : 'web';
    cell.classList.remove('is-open');
    body.classList.add('niche-detail', 'niche-at-start');
    if (opened === 'phone') {
      catalog.scrollTop = 0;
      view.mount(holder);
      setStep(2);   // Lampe처럼 누르자마자 한 단계 움직이며 시작합니다.
      return;
    }
    catalog.inert = true; stage.inert = panel.inert = false;
    stage.setAttribute('aria-hidden', 'false'); panel.setAttribute('aria-hidden', 'false');
    gallery.scrollTop = 0;
    const scale = STAGE_MM / stageNarrow();
    view.mount(stageView, scale);
    setStep(1);
    // 노트가 목록 칸 자리에서 무대 가운데로 미끄러져 옵니다.
    const to = stageView.getBoundingClientRect();
    const dx = from.left + from.width / 2 - to.left - to.width / 2, dy = from.top + from.height / 2 - to.top - to.height / 2;
    stageView.animate([{ transform: `translateX(-50%) translate(${dx}px, ${dy}px) scale(${from.width / view.VIEW_WIDTH * scale})` }, { transform: 'translateX(-50%)' }], { duration: 600, easing: 'cubic-bezier(.22, .8, .2, 1)' });
  }
  function close() {
    if (!opened) return;
    opened = ''; press = null;
    setStep(1);
    body.classList.remove('niche-detail', 'niche-at-start', 'niche-spread', 'niche-detail-down');
    catalog.inert = false; stage.inert = panel.inert = true;
    stage.setAttribute('aria-hidden', 'true'); panel.setAttribute('aria-hidden', 'true');
    catalog.scrollTop = 0;
    view.mount(null);
  }

  // 한 번의 동작(손짓·방향키)을 화면에 옮깁니다. x: 오른쪽 +1, y: 아래 +1
  function act(x, y) {
    body.classList.remove('niche-at-start');
    if (x > 0) setSpread(true);
    else if (x < 0) setSpread(false);
    else { if (!isSpread()) movePhoto(y); setStep(step + y); }
  }

  cell.addEventListener('click', event => { event.preventDefault(); open(); });
  document.getElementById('navShop').addEventListener('click', close);

  // 데스크톱 무대: 미는 동안 속지가 손을 따라 움직이고, 충분히 밀었을 때 놓으면 다음 상태로 넘어갑니다.
  stage.addEventListener('pointerdown', event => { if (event.button) return; press = { x: event.clientX, y: event.clientY, axis: '' }; stage.setPointerCapture(event.pointerId); });
  stage.addEventListener('pointermove', event => {
    if (!press) return;
    const dx = event.clientX - press.x, dy = event.clientY - press.y, now = (step - 1) / (STEPS - 1);
    if (!press.axis && Math.hypot(dx, dy) > 8) press.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    if (press.axis === 'x') view.setFan(now + dx / 260);
    if (press.axis === 'y') view.setFan(now + Math.max(-1, Math.min(1, dy / 120)) / (STEPS - 1));
  });
  const release = event => {
    if (!press) return;
    const { x, y, axis } = press, dx = event.clientX - x, dy = event.clientY - y;
    press = null;
    if (event.type === 'pointerup' && axis === 'x' && Math.abs(dx) > 50) act(Math.sign(dx), 0);
    else if (event.type === 'pointerup' && axis === 'y' && Math.abs(dy) > 35) act(0, Math.sign(dy));
    else setStep(step);
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  addEventListener('keydown', event => {
    const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    if (opened !== 'web' || !keys[event.key] || press) return;
    event.preventDefault();
    act(...keys[event.key]);
  });

  // 휴대폰: 손짓은 노트가 보이는 자리에서만 받고, 설명 쪽은 그냥 스크롤됩니다.
  holder.addEventListener('pointerdown', event => {
    if (opened !== 'phone') return;
    press = { x: event.clientX, y: event.clientY };
    holder.setPointerCapture(event.pointerId);
  });
  holder.addEventListener('pointerup', event => {
    if (opened !== 'phone' || !press) return;
    const dx = event.clientX - press.x, dy = event.clientY - press.y;
    press = null;
    if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) setStep(step + (dx < 0 ? 1 : -1));
    else if (Math.abs(dy) > 30) {
      body.classList.toggle('niche-detail-down', dy > 0);
      if (dy > 0) catalog.scrollTo({ top: 0, behavior: 'smooth' });
      setStep(step + 1);
    } else if (Math.hypot(dx, dy) < 12) setStep(step + 1);
  });
  holder.addEventListener('pointercancel', () => { press = null; });

  // 창 크기가 바뀌면 노트 크기를 무대에 다시 맞추고, 데스크톱과 휴대폰 사이를 넘나들면 목록으로 돌아갑니다.
  addEventListener('resize', () => {
    if (!opened) return;
    if ((opened === 'phone') !== phone()) close();
    else if (opened === 'web') view.mount(stageView, STAGE_MM / stageNarrow());
  });
  // Shop을 떠나면 상세 화면도 닫습니다.
  new MutationObserver(() => { if (opened && !body.classList.contains('is-shop')) close(); }).observe(body, { attributes: true, attributeFilter: ['class'] });
}
