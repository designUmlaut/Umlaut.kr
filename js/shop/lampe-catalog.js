import * as THREE from 'three';
import { UP_AXIS, isPhone, updateCamera } from '../dice/scene.js';
import { currentTopFace } from '../dice/model.js';
import { OFF_LOOK } from '../dice/materials.js';
import { cellScreen } from '../dice/room.js';
import { startTip, REST_YAWS, TIP_TIME } from '../dice/roll.js';
import { setShopPanel, scrollPhotosToTop, startDetail } from './lampe-detail.js';
import { state } from '../dice/state.js';

// ───────── Shop 제품 목록 ─────────
// 휴대폰에는 마우스 올리기가 없으므로, 람페 칸을 누르면 주사위가 제자리에서 한 번 구른 뒤 상세 화면으로 넘어갑니다.
// 람페 칸의 사진 영역은 뚫려 있어, 그 뒤로 Shop의 주사위와 바닥이 칸 크기로 줄어 보입니다.
// 칸에 마우스를 올리면 주사위가 제자리에서 한 번 굴러 다음 윗면으로 넘어가고(배경도 그 숫자의 빛으로 바뀜), 벗어나면 되돌아 굴러옵니다.
const catalogWindow = document.querySelector('.catalog-window');
const catalogLampe = document.getElementById('catalogLampe');
// 제품 목록의 자세: 윗면 1, 화면 왼쪽 면 2, 오른쪽 면 4. 왼쪽으로 한 번 굴리면 윗면이 5가 됩니다.
const CATALOG_POSE = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)));
// snap: 화면을 처음 열 때. 첫 몇 프레임 동안 바닥과 주사위를 칸 자리로 바로 옮깁니다.
export function startCatalog(snap = true) {
  state.catalogSnap = snap ? 3 : 0;
  if (throwState) { throwState = null; state.currentRoll = null; lift = 0; }
  diceRotation = landingRotation(1);
  state.faceQuaternion = state.root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(CATALOG_POSE);
  state.shownGlow = 0; diceGlowLevel = 0;
  state.shopYaw = REST_YAWS[0];
  state.shopCell = [0, 0]; state.shopWideCell = null; state.tipState = null; state.drag = null; state.heldLift = 0;
  state.catalogRolled = false;
  state.throwingHome = false;
  document.body.classList.remove('shop-at-start');
  scrollPhotosToTop();
  state.lastShopSize = innerWidth + 'x' + innerHeight;
}
// 제품 상세 화면에서 목록으로: 주사위는 지금 화면 자리에서 람페 칸으로 미끄러져 갑니다.
export function openCatalog() {
  const from = diceScreenCenter ? diceScreenCenter.slice() : null;
  setShopCatalog(true);
  startCatalog(false);
  if (!from) return;
  const p = cellScreen(state.shopCell);
  const shiftY = shopRoomGoalY + from[1] - p.y;
  shopRoomShift = shopRoomGoal + from[0] - p.x;
  diceScreenShift[0] = shopRoomShift; diceScreenShift[1] += shiftY - shopRoomShiftY;
  shopRoomShiftY = shiftY;
}
// 목록에서 람페 칸을 누르면 제품 상세 화면으로 넘어갑니다.
function openDetail() {
  if (!shopCatalog) return;
  clearTimeout(hoverTimer);
  state.catalogHover = false;
  if (state.tipState?.mode === 'inPlace') state.tipState = null;   // 목록에서 굴러가던 중이어도 멈춥니다.
  setShopCatalog(false);
  startDetail();
}
// 마우스가 칸에 0.5초 머물렀을 때만 반응합니다(지나가기만 하면 굴러가지 않음). 니체 칸도 같은 시간입니다(niche3d.js의 HOVER_DELAY).
const HOVER_DELAY = 500;
let hoverTimer = 0;
catalogLampe.addEventListener('pointerenter', () => { clearTimeout(hoverTimer); if (!isPhone()) hoverTimer = setTimeout(() => { state.catalogHover = shopCatalog; }, HOVER_DELAY); });
catalogLampe.addEventListener('pointerleave', () => { clearTimeout(hoverTimer); if (!isPhone()) state.catalogHover = false; });
catalogLampe.addEventListener('focus', () => { state.catalogHover = true; });
catalogLampe.addEventListener('blur', () => { state.catalogHover = false; });
catalogLampe.addEventListener('click', event => {
  event.preventDefault();
  if (!isPhone()) { openDetail(); return; }
  if (catalogDetail) return;
  openPhoneDetail();
  if (window.glbDiceReady && !throwState) rollToFace(2, [1, 0]);   // 누르자마자 제자리에서 굴러 윗면 2가 됩니다.
});
// 휴대폰에서 람페를 누르면 칸이 화면 폭으로 커지며 상세 화면이 됩니다.
export function openPhoneDetail() {
  if (!shopCatalog) { setShopCatalog(true); startCatalog(); }
  setCatalogDetail(true);
  state.catalogHover = false; state.catalogSnap = 3;
  detailScroller.scrollTop = 0;
}
// 휴대폰 상세 화면의 손짓:
// - 사진 영역을 누르면 주사위가 제자리에서 다음 면으로 한 번씩 굴러갑니다(목록에서 마우스를 올렸을 때처럼).
// - 아래로 밀면 제자리에서 아래로 굴러 이름·가격·인용문이 내려가고, 위로 밀면 위로 굴러 다시 올라옵니다.
let detailPress = null;
// 구매 패널의 구매 버튼·제품 설명(한국어·독일어)·상세 사진을 큰 칸 상세 화면의 이름·가격 아래로 복제해 둡니다(내용은 한 곳에서만 고치면 됩니다).
const detailInfo = document.querySelector('.catalog-detail-info');
for (const part of ['.shop-panel-actions', '.shop-panel-specs:not(.shop-panel-specs-de)', '.shop-panel-specs-de', '.shop-panel-gallery']) {
  const copy = document.querySelector(`#shopPanel ${part}`).cloneNode(true);
  copy.removeAttribute('tabindex');
  detailInfo.append(copy);
}
const detailScroller = document.getElementById('shopCatalog');
// 손짓은 사진 영역(주사위가 보이는 곳)에서만 받습니다. 이름·가격·설명 쪽을 누르거나 밀면 그냥 스크롤됩니다.
catalogWindow.addEventListener('pointerdown', event => {
  if (!catalogDetail) return;
  detailPress = { x: event.clientX, y: event.clientY };
  try { catalogWindow.setPointerCapture(event.pointerId); } catch {}   // 손가락이 사진 영역 밖으로 나가 떼어도 같은 손짓으로 받습니다.
});
catalogWindow.addEventListener('pointerup', event => {
  if (!catalogDetail || !detailPress) return;
  const dx = event.clientX - detailPress.x, dy = event.clientY - detailPress.y;
  detailPress = null;
  if (state.tipState || state.detailQueue || throwState || !window.glbDiceReady) return;
  // 윗면 숫자는 늘 순서대로 바뀝니다: 누르기·왼쪽·위아래로 밀기는 다음 숫자(6 다음은 1), 오른쪽으로 밀기는 이전 숫자.
  const face = currentTopFace(), next = face % 6 + 1, previous = (face + 4) % 6 + 1;
  if (Math.abs(dx) > 30 && Math.abs(dx) > Math.abs(dy)) {
    rollToFace(dx < 0 ? next : previous, [Math.sign(dx), 0]);
  } else if (Math.abs(dy) > 30) {
    setCatalogDetail(true, dy > 0);
    if (dy > 0) detailScroller.scrollTo({ top: 0, behavior: 'smooth' });
    rollToFace(next, [0, Math.sign(dy)]);
  } else if (Math.hypot(dx, dy) < 12) {
    rollToFace(next, [-1, 0]);
  }
});
// 원하는 숫자가 윗면에 오도록 제자리에서 굴립니다. 밀어 준 방향(prefer)으로 굴러 그 숫자가 오면 그쪽으로,
// 아니면 그 숫자가 옆면에 있는 쪽으로 한 번 구릅니다. 그 숫자가 바닥에 있으면(1↔6, 2↔5, 3↔4) 같은 방향으로 두 번 구릅니다.
function rollToFace(target, prefer) {
  const from = state.root.getWorldQuaternion(new THREE.Quaternion()).multiply(state.faceQuaternion);
  state.detailTarget = target;
  for (const dir of [prefer, [-1, 0], [1, 0], [0, -1], [0, 1]]) {
    const axis = UP_AXIS.clone().cross(new THREE.Vector3(dir[0], 0, dir[1]));
    if (currentTopFace(new THREE.Quaternion().setFromAxisAngle(axis, Math.PI / 2).multiply(from)) === target) { fastTip(dir); return; }
  }
  state.detailQueue = prefer;
  fastTip(prefer);
}
// 큰 칸 상세 화면에서 다음 숫자로 넘어갈 때는 보통보다 1.5배 빠르게 구릅니다.
const DETAIL_TIP_SPEED = 1.3;
function fastTip(dir) {
  startTip(dir, false, 'inPlace');
  state.tipState.time = TIP_TIME / DETAIL_TIP_SPEED;
}
catalogWindow.addEventListener('pointercancel', () => { detailPress = null; });
const catalogFaces = [...document.querySelectorAll('.catalog-faces span')];
let shownFace = 0;
export function updateCatalog() {
  setShopPanel(0);
  // 큰 칸 상세 화면의 윗면 숫자 표시: 지금 윗면 숫자만 흰색으로 켭니다.
  if (state.detailQueue && !state.tipState) { const dir = state.detailQueue; state.detailQueue = null; fastTip(dir); }
  if (!state.tipState && !state.detailQueue) state.detailTarget = 0;
  // 두 번 구르는 동안에도 표시는 처음부터 도착할 숫자를 가리킵니다.
  const face = catalogDetail ? state.detailTarget || currentTopFace() : 0;
  if (face !== shownFace) { shownFace = face; catalogFaces.forEach((mark, i) => mark.classList.toggle('is-on', i + 1 === face)); }
  // 불이 꺼진 밝은 회색 배경에서는 숫자를 어둡게 바꿉니다.
  if (catalogFaces.length) catalogFaces[0].parentElement.classList.toggle('is-dark', OFF_LOOK.value > 0.5);
  if (catalogDetail && !isPhone()) setCatalogDetail(false);
  // 주사위가 람페 칸 사진 영역의 가운데에 오도록 바닥과 주사위를 함께 옮깁니다.
  const r = catalogWindow.getBoundingClientRect();
  if (r.width) {
    const p = cellScreen(state.shopCell);
    shopRoomGoal = r.left + r.width / 2 - (p.x - shopRoomGoal);
    shopRoomGoalY = r.top + r.height / 2 - (p.y - shopRoomGoalY);
    // 큰 칸 상세 화면은 위아래로 스크롤되므로, 주사위가 사진 영역을 늘 같은 프레임에 따라갑니다.
    if (state.catalogSnap > 0 || catalogDetail) {
      if (state.catalogSnap > 0) state.catalogSnap--;
      diceScreenShift[0] += shopRoomGoal - shopRoomShift;
      diceScreenShift[1] += shopRoomGoalY - shopRoomShiftY;
      shopRoomShift = shopRoomGoal; shopRoomShiftY = shopRoomGoalY;
      updateCamera();
    }
  }
  if (!catalogDetail && !state.tipState && !throwState && window.glbDiceReady && state.catalogHover !== state.catalogRolled) {
    state.catalogRolled = state.catalogHover;
    startTip(state.catalogHover ? [-1, 0] : [1, 0], false, 'inPlace');   // 올리면 왼쪽으로, 벗어나면 오른쪽으로 되돌아 굴러옵니다.
  }
}
