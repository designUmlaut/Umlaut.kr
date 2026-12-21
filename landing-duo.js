// 랜딩 한 화면에서 Lampe와 Niche를 굴려서 오갑니다. 흰 배경 랜딩에서만 켜집니다(index.html?bg=room 에서는 주사위만).
// - 자리는 아래 제품 이름과 같은 순서입니다: Lampe는 왼쪽, Niche는 오른쪽.
// - 주사위를 왼쪽으로 길게 밀거나(짧게 밀면 한 칸만 구름) 왼쪽 끝까지 굴리면 왼쪽으로 나가고, 오른쪽에서 니체가 바퀴처럼 굴러 들어옵니다.
// - 니체를 오른쪽으로 충분히 밀면 오른쪽으로 나가고, 왼쪽에서 주사위가 굴러 돌아옵니다. 조금만 밀거나 왼쪽으로 밀면 제자리로 굴러 돌아옵니다.
// - 니체를 누르거나 위아래로 밀면(↑↓) 속지가 펼쳐지고 접힙니다. 화면 아래의 제품 이름을 눌러도 똑같이 굴러서 넘어갑니다.
if (document.body.classList.contains('is-landing-white') && window.nicheView) {
  const ENTER_TIME = 1250, EXIT_TIME = 620, BACK_TIME = 520;   // 니체가 들어오고, 나가고, 제자리로 돌아오는 시간(ms)
  const BOX_MM = 330;                                          // 3D 화면 한 변에 담는 실제 크기(mm): 도는 링과 그림자가 잘리지 않을 만큼
  const body = document.body, view = window.nicheView;
  const stage = document.getElementById('duoStage'), box = stage.querySelector('.duo-niche'), tag = document.getElementById('nicheTag');
  const names = [...document.querySelectorAll('.duo-names button')];
  let shown = 'lampe', busy = false, x = 0, open = false, press = null, run = 0;
  let R = 135;                                                 // 화면에서의 노트 반지름(px)
  body.classList.add('is-duo');

  function layout() {
    const w = stage.clientWidth, h = stage.clientHeight;
    R = Math.min(w * 0.5, h * 0.3) / 2;
    const side = Math.round(R * 2 * BOX_MM / 100);
    box.style.width = box.style.height = side + 'px';
    box.style.margin = `${-side / 2}px`;
    view.mount(box, BOX_MM / side, Math.min(devicePixelRatio || 1, 2));
    move(x);
  }
  // 구른 거리만큼 돌므로 미끄러지지 않고 굴러가는 것처럼 보입니다.
  function move(to, moving = false) { x = to; box.style.transform = `translate3d(${x}px, 0, 0)`; view.turn(x / R, moving); }
  function roll(to, time, ease, done) {
    const from = x, start = performance.now(), id = ++run;
    placeTag();
    (function step(now) {
      if (id !== run) return;
      const t = Math.min(1, Math.max(0, (now - start) / time));
      move(from + (to - from) * ease(t), t < 1);
      if (t < 1) requestAnimationFrame(step); else done?.();
    })(start);
  }
  // 니체의 왼쪽으로는 넘어갈 제품이 없어서, 왼쪽으로 밀면 덜 따라옵니다.
  const HOLD = 0.3, pull = v => v < 0 ? v * HOLD : v, unpull = v => v < 0 ? v / HOLD : v;
  const outX = () => stage.clientWidth / 2 + R * 2.6;
  const slowDown = t => 1 - Math.pow(1 - t, 3), speedUp = t => t * t * (0.6 + 0.4 * t);

  function fan(on) { open = on; view.setFan(on ? 1 : 0); placeTag(); }
  // 담기 버튼: 웹은 노트 오른쪽 위(펼치면 속지 밖으로 비켜남), 휴대폰은 노트 아래 가운데
  function placeTag() {
    const resting = shown === 'niche' && !busy && !press?.moved && Math.abs(x) < 1;
    tag.classList.toggle('is-shown', resting);
    tag.tabIndex = resting ? 0 : -1;
    const r = stage.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    const at = innerWidth <= 600 ? [cx - tag.offsetWidth / 2, cy + R * (open ? 1.95 : 1.6)] : [cx + R * (open ? 1.55 : 1) + 18, cy - R * 1.05 - tag.offsetHeight];
    tag.style.transform = `translate(${Math.round(at[0])}px, ${Math.round(at[1])}px)`;
  }
  function mark(name) { names.forEach(button => button.setAttribute('aria-pressed', String(button.dataset.name === name))); }

  // Lampe → Niche: 주사위가 화면 밖으로 다 나가면 dice3d.js가 알려 줍니다.
  addEventListener('landing-dice-left', () => {
    shown = 'niche'; busy = true; mark('niche');
    body.classList.add('duo-niche-on');
    box.style.visibility = 'visible';
    move(outX());
    roll(0, ENTER_TIME, slowDown, () => { busy = false; placeTag(); });
  });
  // Niche → Lampe
  function leave() {
    if (busy || shown !== 'niche') return;
    busy = true; press = null; mark('lampe');
    if (open) fan(false);
    roll(outX(), EXIT_TIME, speedUp, () => {
      box.style.visibility = 'hidden';
      body.classList.remove('duo-niche-on');
      shown = 'lampe'; busy = false;
      window.landingDice.enter();
    });
  }
  names.forEach(button => button.addEventListener('click', () => {
    if (button.dataset.name === 'niche') { if (shown === 'lampe' && window.landingDice?.leave()) mark('niche'); }
    else leave();
    window.focus();
  }));

  stage.addEventListener('pointerdown', event => {
    if (busy || shown !== 'niche' || event.button) return;
    run++;   // 제자리로 굴러 돌아오던 중이어도 바로 다시 잡습니다.
    const from = unpull(x);
    press = { x: event.clientX - from, from, y: event.clientY, axis: '', moved: Math.abs(x) > 1, lastX: event.clientX, lastAt: event.timeStamp, speed: 0 };
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', event => {
    if (!press) return;
    const dx = event.clientX - press.x, dy = event.clientY - press.y;
    if (!press.axis && Math.hypot(dx - press.from, dy) > 8) {
      press.axis = Math.abs(dx - press.from) > Math.abs(dy) ? 'x' : 'y'; press.moved = true;
      if (press.axis === 'x' && open) fan(false); else placeTag();
    }
    if (press.axis !== 'x') return;
    press.speed = press.speed * 0.6 + 0.4 * (event.clientX - press.lastX) / Math.max(1, event.timeStamp - press.lastAt);
    press.lastX = event.clientX; press.lastAt = event.timeStamp;
    move(pull(dx), true);
  });
  const release = event => {
    if (!press) return;
    const { axis, y, speed, lastAt } = press, dy = event.clientY - y;
    press = null;
    const far = x > Math.min(220, stage.clientWidth * 0.22), flick = x > 50 && speed > 0.6 && event.timeStamp - lastAt < 80;   // 짧아도 빠르게 튕기면 넘어갑니다.
    if (event.type === 'pointerup' && axis === 'x' && (far || flick)) { leave(); return; }
    if (event.type === 'pointerup' && axis !== 'x') fan(axis === 'y' ? dy > 0 : !open);
    if (Math.abs(x) > 0.5) roll(0, BACK_TIME, slowDown, placeTag); else { move(0); placeTag(); }
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  addEventListener('keydown', event => {
    if (shown !== 'niche' || busy || press) return;
    if (event.key === 'ArrowRight') leave();
    else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') fan(event.key === 'ArrowDown');
    else return;
    event.preventDefault();
  });
  addEventListener('resize', () => { layout(); placeTag(); });
  layout();
}
