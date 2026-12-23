// p5 바닥 화면: 방의 색과 빛, 그림자, 던지기의 시간 흐름을 맡습니다. 주사위 모델은 js/dice/가 그 위에 그립니다.
let floorShader;
let assetsReady = false;
const colorVec = c => [red(c) / 255, green(c) / 255, blue(c) / 255];

async function setup() {
  const canvas = createCanvas(windowWidth, windowHeight, WEBGL);
  pixelDensity(Math.min(window.devicePixelRatio || 1, 2));
  floorShader = createShader(FLOOR_VERT, FLOOR_FRAG);
  assetsReady = true;
  setupFaceButtons();
  setupWriting();
  // 주사위를 클릭하거나 탭하면 스페이스바처럼 무작위로 굴립니다.
  // 기록 화면 안에서 누르면 그 화면을 닫고 시작화면으로 돌아가면서 바로 굴립니다.
  canvas.elt.addEventListener('click', event => {
    // Shop 화면의 주사위는 클릭으로 던지지 않고, 들어 올렸다 놓아야 던져집니다(js/dice/grab.js).
    if (shopMode || !isOverDice(event) || throwState) return;
    if (writingOpen) closeCurrentView();
    rollDice();
  });
  canvas.elt.addEventListener('pointermove', event => {
    canvas.elt.style.cursor = !shopMode && !throwState && isOverDice(event) ? 'pointer' : '';
  });
  if (IS_TOUCH) adaptCopyForTouch();
  cycleInlineFaces();
  describe('Würfel 시작화면. 중앙 주사위와 W, ü, r, f, e, l 이미지 버튼.');
}

function closeCurrentView() {
  if (writingMode === 'lolling') closeLolling();
  else if (writingMode === 'remember') closeRemember();
  else if (writingMode === 'experiment') closeExperiment();
  else closeWriting();
}

// 화면에 보이는 주사위 영역(손가락 여유 16px 포함) 안을 눌렀는지 확인합니다.
function isOverDice(event) {
  const canvasBox = event.currentTarget.getBoundingClientRect();
  const x = event.clientX - canvasBox.left, y = event.clientY - canvasBox.top;
  const dice = getDiceScreenBounds(), pad = 16;
  return x >= dice.left - pad && x <= dice.right + pad && y >= dice.top - pad && y <= dice.bottom + pad;
}

// 키보드가 없는 기기에서는 스페이스바·Enter 안내를 탭 안내로 바꿉니다.
// 안내 문구 속 작은 면 아이콘이 W·ü·r·f·e·l 여섯 면을 차례로 보여줍니다.
function cycleInlineFaces() {
  let face = 1;
  setInterval(() => {
    face = face % 6 + 1;
    document.querySelectorAll('.inline-face img').forEach(img => { img.src = `assets/face-${face}.png`; });
  }, 1200);
}

function adaptCopyForTouch() {
  const icon = '<span class="inline-face" aria-hidden="true"><img src="assets/face-1.png" alt=""></span>';
  document.querySelector('.instruction .ko').innerHTML = `${icon} 버튼을 눌러 영감을 기록할 수는 있지만,<br>가능한 <u>주사위를 탭</u>해서 굴려보세요`;
  document.querySelector('.instruction .de').innerHTML = `Du kannst deine Inspirationen auch per Tipp auf den ${icon} Button festhalten.<br>Versuch aber, möglichst <u>auf den Würfel zu tippen</u>, um zu würfeln!`;
  document.querySelectorAll('.save-hint').forEach(hint => { hint.textContent = '탭해서 저장하기'; });
}

function rollDice(requestedFace = null) {
  if (!assetsReady || throwState || writingOpen) return;
  playRollingSound();
  // 면을 먼저 균등하게 추첨한 뒤, 해당 면이 위를 향하는 자세를 선택합니다.
  const resultFace = Number.isInteger(requestedFace) && requestedFace >= 1 && requestedFace <= 6
    ? requestedFace : Math.floor(random(6)) + 1;
  const target = landingRotation(resultFace);
  setActiveFace(requestedFace === null ? null : resultFace);
  const start = diceRotation.slice();
  // 여러 바퀴 회전한 뒤 마지막에는 면이 바닥과 평행하게 정렬됩니다.
  const end = target.map((angle, i) => angle + Math.round(start[i] / TWO_PI) * TWO_PI + Math.floor(random(3, 6)) * TWO_PI);
  document.querySelector('.instruction').hidden = true;
  // Shop 화면에서는 들어 올린 그 칸에 다시 떨어집니다.
  throwState = { startTime: millis(), start, end, startX: positionX, startZ: positionZ, endX: shopMode ? positionX : 0, endZ: shopMode ? positionZ : 0 };
}

function updateThrow() {
  if (!throwState) return;
  const t = constrain((millis() - throwState.startTime) / THROW_DURATION, 0, 1);
  const move = 1 - Math.pow(1 - t, 3);
  positionX = lerp(throwState.startX, throwState.endX, move) - 70 * Math.sin(Math.PI * t);
  positionZ = lerp(throwState.startZ, throwState.endZ, move);
  // 공중으로 던지기 → 점점 작은 바운스 → 정지.
  if (t < 0.45) lift = 230 * Math.sin(Math.PI * t / 0.45);
  else if (t < 0.7) lift = 85 * Math.sin(Math.PI * (t - 0.45) / 0.25);
  else if (t < 0.86) lift = 28 * Math.sin(Math.PI * (t - 0.7) / 0.16);
  else lift = 0;
  const turn = 1 - Math.pow(1 - t, 3);
  diceRotation = throwState.start.map((angle, i) => lerp(angle, throwState.end[i], turn));
  if (t === 1) {
    diceRotation = diceRotation.map(angle => ((angle % TWO_PI) + TWO_PI) % TWO_PI);
    lift = 0;
    throwState = null;
    // Shop 화면에서 굴린 주사위는 굴리는 경험만 주고, 기록 화면은 열지 않습니다.
    if (shopMode) return;
    const face = getTopFace();
    setActiveFace(face);
    // W 기록하기 · Ü 중첩하기 · R 기억하기 · F 발견하기 · E 실험하기 · L 유희하기
    [openWriting, () => openWriting('overlay'), openRemember, openFind, openExperiment, openLolling][face - 1]();
  }
}

function draw() {
  if (!assetsReady) return;
  updateThrow();
  // 방의 색: 윗면 숫자가 클수록 방은 어두운 회색(8%)으로 가라앉고, 빛 웅덩이 가운데는 밝은 색(97%)입니다. 랜딩은 늘 흰 방입니다.
  // 화면 안쪽의 실제 색은 아래 바닥 셰이더가 정하고, 여기 배경색은 바닥이 닿지 않는 곳과 같은 기본 배경색입니다.
  const roomDark = LANDING_VIEW ? color(255) : color(`hsl(${SHOP_ROOM_HUE}, ${SHOP_ROOM_SAT}%, 8%)`);
  const roomLight = LANDING_VIEW ? color(255) : color(`hsl(${SHOP_ROOM_HUE}, ${SHOP_ROOM_SAT}%, 97%)`);
  const off = lightOff(diceGlowLevel);
  const sceneColor = shopMode ? lerpColor(roomDark, roomLight, off) : color('#121212');
  background(sceneColor);
  // 빛 웅덩이: 중심은 주사위를 따라가고, 반지름은 밝기 단계(윗면 숫자)에 따라 넓어집니다(화면 밖에서는 단계가 멈춰 있음).
  const poolCenter = diceScreenCenter || [width / 2, height / 2];
  // 제품 목록에서는 빛 웅덩이를 칸 크기에 맞춰 줄입니다.
  const catalogCell = document.querySelector('.catalog-window');
  const poolRadius = lerp((LANDING_VIEW ? height : Math.min(width, height)) * lerp(POOL_RADIUS_MIN, POOL_RADIUS_MAX, diceGlowLevel), (catalogCell ? catalogCell.offsetWidth : 0) * 0.55 || 1, catalogProgress);
  // Shop 안내 글자색: 안내 문구 자리의 실제 배경 밝기(바닥 셰이더와 같은 계산)를 보고, 늘 읽히는 색을 고릅니다.
  const hint = document.querySelector('.shop-hint');
  const hintBox = hint && shopMode ? hint.getBoundingClientRect() : null;   // position: fixed라 offsetParent로는 표시 여부를 알 수 없습니다.
  const roomLightnessAt = (x, y) => {
    const t = Math.min(1, Math.max(0, (Math.hypot(x - poolCenter[0], y - poolCenter[1]) / poolRadius - 0.15) / 0.85));
    const pool = 1 - t * t * (3 - 2 * t);
    const lit = pool * pool * (3 - 2 * pool) * lerp(POOL_PEAK_MIN, 1, diceGlowLevel);
    return lerp(0.08, 0.97, lerp(lit, 1, off));
  };
  const hintY = hintBox ? hintBox.top + hintBox.height / 2 : 0;
  const hintBg = hintBox ? [hintBox.left, hintBox.left + hintBox.width / 2, hintBox.right].reduce((sum, x) => sum + roomLightnessAt(x, hintY), 0) / 3 : 1;
  const hintInk = hintBg >= 0.9 ? '#6f7178' : hintBg >= 0.5 ? '#2c2d31' : hintBg >= 0.25 ? '#f2f3f6' : '#b4b6bc';
  if (hintInk !== lastHintInk) { lastHintInk = hintInk; document.body.style.setProperty('--shop-hint-ink', hintInk); }
  // 카메라 시선을 정지한 주사위 중심에 맞춰 모든 화면 크기에서 중앙에 배치합니다.
  const centerY = FLOOR_Y - DICE_SIZE / 2;
  camera(380, centerY - 510, 760, 0, centerY, 0, 0, 1, 0);
  // 투영 범위를 이동해 창 크기에 관계없이 화면에서 정확히 5px 아래로 배치합니다.
  // 화면 전환 시 주사위를 왼쪽 아래로 부드럽게 이동합니다.
  // 휴대폰에서는 F 발견하기에서도 주사위가 카드를 가리지 않도록 구석으로 옮깁니다. L 유희하기는 물리 주사위 위치를 따릅니다.
  const docked = width <= 600 && !lollingWorld;
  const destination = writingOpen && (writingMode !== 'find' || docked) ? 1 : 0;
  writingViewProgress = lerp(writingViewProgress, destination, 1 - Math.exp(-Math.min(deltaTime, 100) / 170));
  if (Math.abs(writingViewProgress - destination) < .001) writingViewProgress = destination;
  // 제품 목록에서는 주사위를 람페 칸 크기에 맞춰 줄입니다.
  catalogProgress = lerp(catalogProgress, shopCatalog ? 1 : 0, 1 - Math.exp(-Math.min(deltaTime, 100) / 170));
  if (Math.abs(catalogProgress - (shopCatalog ? 1 : 0)) < .001) catalogProgress = shopCatalog ? 1 : 0;
  const catalogWindow = document.querySelector('.catalog-window');
  if (shopCatalog && catalogWindow && catalogWindow.offsetWidth) catalogScale = catalogWindow.offsetWidth * (catalogDetail ? CATALOG_DETAIL_DICE : CATALOG_DICE) / DICE_SIZE;
  const viewScale = lerp(viewScaleFor(width, height) * (docked ? lerp(1, PHONE_DOCK_SCALE, writingViewProgress) : 1), catalogScale, catalogProgress) * (LANDING_VIEW ? LANDING_DICE_SCALE : 1);
  diceViewScale = viewScale;
  const halfSize = DICE_SIZE * viewScale * .78;
  const targetX = lollingWorld ? lollingWorld.dice.position.x : docked ? halfSize + 16 : Math.max(width * .082, halfSize + 20) + 30; //오른쪽으로 30위
  const targetY = lollingWorld ? lollingWorld.dice.position.y : docked ? height - halfSize - 16 : height - Math.max(height * .13, halfSize + 16) - 30; // 위로 30위
  shopRoomShift = lerp(shopRoomShift, shopRoomGoal, 1 - Math.exp(-Math.min(deltaTime, 100) / 150));
  if (Math.abs(shopRoomShift - shopRoomGoal) < .5) shopRoomShift = shopRoomGoal;
  shopRoomShiftY = lerp(shopRoomShiftY, shopRoomGoalY, 1 - Math.exp(-Math.min(deltaTime, 100) / 150));
  if (Math.abs(shopRoomShiftY - shopRoomGoalY) < .5) shopRoomShiftY = shopRoomGoalY;
  const offsetX = ((targetX - width / 2) * writingViewProgress + shopRoomShift) / viewScale;
  if (!writingOpen) topBandHeight = document.querySelector('.top-band').offsetHeight;
  topBandProgress = lerp(topBandProgress, writingOpen ? 0 : 1, 1 - Math.exp(-Math.min(deltaTime, 100) / 170));
  if (Math.abs(topBandProgress - (writingOpen ? 0 : 1)) < .001) topBandProgress = writingOpen ? 0 : 1;
  // 띠 아래 공간의 가운데로 바닥과 주사위를 내립니다. 휴대폰 시작(Memo) 화면에서는 15px 더 내립니다.
  const roomDown = topBandHeight / 2 * topBandProgress + (width <= 600 ? (shopMode ? 0 : 15) * (1 - writingViewProgress) : 0);
  const screenOffset = (5 - (targetY - height / 2 + 5) * writingViewProgress - roomDown - shopRoomShiftY) / viewScale;
  diceScreenShift = [(targetX - width / 2) * writingViewProgress + shopRoomShift, (targetY - height / 2 - 5) * writingViewProgress + roomDown + shopRoomShiftY];
  sceneDrawn = true;
  ortho(-width / (2 * viewScale) - offsetX, width / (2 * viewScale) - offsetX,
    -height / (2 * viewScale) - screenOffset,
    height / (2 * viewScale) - screenOffset, 0.1, 3000);
  noStroke();
  // 바닥과 부드러운 접지 그림자.
  push();
  translate(0, FLOOR_Y + 1, 0);
  rotateX(HALF_PI);
  if (shopMode) {
    shader(floorShader);
    floorShader.setUniform('uResolution', [width * pixelDensity(), height * pixelDensity()]);
    // gl_FragCoord는 장치 픽셀·아래쪽 기준이므로 맞춰 바꿉니다.
    floorShader.setUniform('uPoolCenter', [poolCenter[0] * pixelDensity(), (height - poolCenter[1]) * pixelDensity()]);
    floorShader.setUniform('uPoolRadius', poolRadius * pixelDensity());
    floorShader.setUniform('uLevel', diceGlowLevel);
    floorShader.setUniform('uOff', off);
    floorShader.setUniform('uCatalog', catalogProgress);
    floorShader.setUniform('uFloorSize', FLOOR_SIZE);
    floorShader.setUniform('uDice', [positionX, positionZ]);
    // 제품 목록은 시선이 달라 바닥 위 빛 번짐 자리가 맞지 않으므로, 목록에서는 번짐을 끕니다.
    floorShader.setUniform('uSpillRadius', DICE_SIZE * 1.6 * diceDepthScale * Math.max(0.001, 1 - catalogProgress));
    floorShader.setUniform('uDark', colorVec(roomDark));
    floorShader.setUniform('uLight', colorVec(roomLight));
    floorShader.setUniform('uWarm', colorVec(color(`hsl(${SHOP_GLOW_HUE}, ${SHOP_GLOW_SAT + 20}%, ${LANDING_VIEW ? 84 : 72}%)`)));
    floorShader.setUniform('uLand', LANDING_VIEW && diceShadow ? 1 : 0);
    if (LANDING_VIEW && diceShadow) {
      const { at, axes, size } = diceShadow, [right, front] = LAND_SHADOW.reach;
      // 화면 오른쪽·앞쪽에 해당하는 바닥 방향(js/dice/의 SCREEN_RIGHT·SCREEN_BACK과 같은 값)
      floorShader.setUniform('uReach', [(0.894 * right + 0.447 * front) * size, (-0.447 * right + 0.894 * front) * size]);
      floorShader.setUniform('uBlur', LAND_SHADOW.blur); floorShader.setUniform('uDark2', LAND_SHADOW.dark); floorShader.setUniform('uContact', LAND_SHADOW.contact);
      floorShader.setUniform('uDiceSize', size); floorShader.setUniform('uDiceAt', at);
      floorShader.setUniform('uAxisX', axes[0]); floorShader.setUniform('uAxisY', axes[1]); floorShader.setUniform('uAxisZ', axes[2]);
    }
    plane(FLOOR_SIZE, FLOOR_SIZE);
    resetShader();
  } else {
    fill(sceneColor);
    plane(FLOOR_SIZE, FLOOR_SIZE);
  }
  pop();
  // Memo: 여러 겹으로 번진 그림자
  for (let i = shopMode || writingOpen || !window.glbDiceReady ? 0 : 10; i > 0; i--) {
    push();
    // Y축은 아래 방향: 밑면(150) < 그림자(150.32~150.5) < 바닥(151).
    // 그림자가 밑면 앞에서 깊이 버퍼를 차지하지 않도록 바닥 쪽에 배치합니다.
    translate(positionX, FLOOR_Y + 0.5 - (10 - i) * 0.02, positionZ);
    rotateX(HALF_PI);
    fill(0, 0, 0, (1 - lift / 350) * 12);
    ellipse(0, 0, DICE_SIZE * (1.2 + i * 0.08 + lift / 220), DICE_SIZE * (1.2 + i * 0.08 + lift / 220));
    pop();
  }
  // Shop 화면의 그림자: 위와 같은 자리·모양이지만 번지지 않고 가장자리가 또렷한 한 겹입니다.
  // 번진 그림자 겹(150.32~150.5)보다 살짝 위(150.25)에 두어 깊이 비교에서 가려지지 않게 합니다.
  // 랜딩에서는 바닥 셰이더의 자연스러운 그림자(LAND_SHADOW)가 대신합니다.
  if (shopMode && !LANDING_VIEW && window.glbDiceReady) {
    push();
    translate(positionX, FLOOR_Y + 0.25, positionZ);
    rotateX(HALF_PI);
    fill(0, 0, 0, (1 - lift / 350) * 38 * (1 - catalogProgress));   // 제품 목록에서는 js/dice/의 접지 그림자가 대신합니다.
    const size = DICE_SIZE * diceDepthScale * (1.5 + lift / 220);
    ellipse(0, 0, size, size, 72);
    pop();
  }
  // 주사위 자체는 js/dice/가 그리고, 여기서는 바닥과 그림자만 그립니다.
}

function keyPressed(event) {
  if (writingOpen || shopMode) return;
  if (event.code === 'Space' && !event.target.isContentEditable && !['INPUT', 'SUMMARY', 'TEXTAREA'].includes(event.target.tagName)) {
    event.preventDefault();
    if (!event.repeat) rollDice();
    return false;
  }
}
function windowResized() { resizeCanvas(windowWidth, windowHeight);  }

function setActiveFace(value) {
  document.querySelectorAll('.face-button').forEach(button => {
    const selected = Number(button.dataset.face) === value;
    button.classList.toggle('is-selected', selected);
    button.setAttribute('aria-pressed', String(selected));
  });
}

function setShopCatalog(on) {
  shopCatalog = on;
  document.body.classList.toggle('shop-catalog', on);
  setCatalogDetail(false);
}
// down: 주사위를 아래로 굴려 이름·가격·인용문이 내려가고 사진 영역이 화면을 채운 상태
function setCatalogDetail(on, down = false) {
  catalogDetail = on;
  document.body.classList.toggle('catalog-detail', on);
  document.body.classList.toggle('catalog-detail-down', on && down);
  if (!on) document.getElementById('shopCatalog').scrollTop = 0;
}

function setupFaceButtons() {
  setActiveFace(null);
  document.querySelectorAll('.face-button').forEach(button => {
    button.addEventListener('click', () => rollDice(Number(button.dataset.face)));
  });
}
