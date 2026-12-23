// Lampe 상세 화면(데스크톱): 주사위 옆에 열리는 구매 패널과 사진.
// 왼쪽으로 굴리면 패널이 넓게 열리고, 위아래로 굴리면 사진이 넘어가고, 던지면 시작 상태로 돌아갑니다.
import { isPhone } from '../dice/scene.js';
import { topFaceQuaternion, frontYaw } from '../dice/model.js';
import { REST_YAWS } from '../dice/roll.js';
import { cellScreen, roomRight, screenOf } from '../dice/room.js';
import { updateCatalog, openPhoneDetail } from './lampe-catalog.js';
import { state } from '../dice/state.js';

// 구매 패널: 주사위가 처음 자리(가운데 칸)보다 왼쪽 칸에 있으면 열리고, 가운데 칸이나 그 오른쪽이면 닫힙니다.
// 넘어가기 시작할 때 도착할 칸을 기준으로 정하므로, 주사위가 움직이는 동시에 패널도 움직입니다.
const shopPanel = document.getElementById('shopPanel');
let shopPanelStage = 0;   // 0 닫힘, 1 열림, 2 넓게 열림
const shopPhotos = [...document.querySelectorAll('#shopPanel .shop-panel-gallery img')];
const shopGallery = document.querySelector('#shopPanel .shop-panel-gallery');
// 위아래로 한 칸 굴릴 때 사진을 어디서 어디로 옮길지 정합니다(step: 아래 +1 다음 사진, 위 -1 이전 사진).
// 사진은 고리처럼 이어져, 첫 사진에서 위로 굴리면 마지막 사진으로, 마지막 사진에서 아래로 굴리면 첫 사진으로 갑니다.
function photoScrollFor(step) {
  const pad = parseFloat(getComputedStyle(shopGallery).paddingTop);
  const stops = shopPhotos.map(photo => photo.offsetTop - pad);
  const from = shopGallery.scrollTop;
  const nearest = stops.reduce((best, stop, i) => Math.abs(stop - from) < Math.abs(stops[best] - from) ? i : best, 0);
  return { from, to: stops[(nearest + step + stops.length) % stops.length] };
}
export function setShopPanel(stage) {
  if (stage === shopPanelStage) return;
  shopPanelStage = stage;
  document.body.classList.toggle('shop-panel-open', stage > 0);
  document.body.classList.toggle('shop-panel-wide', stage === 2);
  shopPanel.inert = stage === 0;
  shopPanel.setAttribute('aria-hidden', String(stage === 0));
}
// 왼쪽으로 두 칸째 굴리면 넓게 열리고, 넓게 열린 동안 오른쪽으로 굴리면 다시 좁아집니다.
// 좁은 공간의 가장자리를 넘어 저절로 되돌아오는 동안에는 넓게 열린 상태를 그대로 둡니다.
// 판정은 손으로 굴리기 시작하는 순간에 합니다(프레임이 밀려 굴림이 한 프레임에 끝나도 놓치지 않게).
export function applyManualTip(tip) {
  if (LANDING_VIEW) return;   // 랜딩에는 구매 패널이 없습니다.
  const [dx] = tip.dir, column = state.shopCell[0] + dx;
  document.body.classList.remove('shop-at-start');
  // 넓게 열린 동안(데스크톱): 화면 오른쪽으로 굴리면 패널이 좁아지고, 화면 위아래로 굴리면 사진도 같은 타이밍으로 넘어갑니다.
  if (state.shopWideCell) {
    const [right, down] = screenOf(tip.dir);
    if (right > 0) state.shopWideCell = null;
    else if (down) tip.photoScroll = photoScrollFor(down);
    return;
  }
  if (dx < 0 && column < -1.25) { state.shopWideCell = [column, state.shopCell[1]]; tip.opensWide = true; }
}
// Shop에 들어올 때(데스크톱): 구매 패널을 넓게 연 상태에서, 윗면 1인 주사위가 좁아진 공간의 가운데에서 시작합니다.
// 패널이 열리는 동안 주사위는 화면 가운데에서 그 자리로 미끄러져 갑니다.
const SHOP_START_COLUMN = -2;
const shopStartHint = document.querySelector('.shop-start-hint');
// Shop에서 던지면(데스크톱) 주사위가 시작 자리로 날아가 윗면 1로 떨어지고, 패널과 사진도 시작 상태로 돌아갑니다.
export function throwShopDice() {
  if (LANDING_VIEW) { rollDice(); return; }   // 랜딩은 그 자리에 다시 떨어집니다.
  rollDice(1);
  if (!throwState) return;
  setActiveFace(null);
  throwState.toStart = true;
  throwState.endX = SHOP_START_COLUMN * DICE_SIZE;
  throwState.endZ = 0;
  state.shopCell = [SHOP_START_COLUMN, 0];
  state.shopWideCell = state.shopCell.slice();
  scrollPhotosToTop('smooth');
  state.throwingHome = true;
  document.body.classList.remove('shop-at-start');
}
// 목록에서 상세 화면으로: 주사위는 지금 화면 자리에서 시작 자리로 미끄러져 가고, 윗면 1에 정면을 바라본 자세로 시작합니다.
export function startDetail() {
  const fromX = diceScreenCenter ? diceScreenCenter[0] : innerWidth / 2;
  if (throwState) { throwState = null; state.currentRoll = null; lift = 0; }
  diceRotation = landingRotation(1);
  state.faceQuaternion = topFaceQuaternion(diceRotation);
  state.shopYaw = REST_YAWS[0];
  state.shopCell = [SHOP_START_COLUMN, 0];
  state.shopWideCell = state.shopCell.slice();
  state.shopYaw = frontYaw();
  scrollPhotosToTop('smooth');
  state.throwingHome = false;
  document.body.classList.add('shop-at-start');
  shopRoomGoal = roomRight() / 2 - (cellScreen(state.shopWideCell).x - shopRoomGoal);
  shopRoomShift = fromX - roomRight() / 2 + shopRoomGoal;
  diceScreenShift[0] = shopRoomShift;
  state.lastShopSize = innerWidth + 'x' + innerHeight;
}

export function scrollPhotosToTop(behavior = 'auto') { shopGallery.scrollTo({ top: 0, behavior }); }
export function setGalleryScroll(top) { shopGallery.scrollTop = top; }

export function updateShopPanel() {
  if (shopCatalog) { updateCatalog(); return; }
  if (LANDING_VIEW) { setShopPanel(0); shopRoomGoal = 0; shopRoomGoalY = 0; return; }
  if (isPhone()) { openPhoneDetail(); return; }   // 창을 휴대폰 폭으로 줄이면 휴대폰 상세 화면으로 바꿉니다.
  const column = state.shopCell[0] + (state.tipState ? state.tipState.dir[0] : 0);
  if (state.throwingHome && !throwState) { state.throwingHome = false; document.body.classList.add('shop-at-start'); }
  if (state.shopWideCell) shopStartHint.style.left = `${roomRight() / 2}px`;
  setShopPanel(state.shopWideCell ? 2 : column < -0.25 ? 1 : 0);
  // 넓게 열리면 그 칸이 남은 공간의 가운데에 오도록 바닥과 주사위를 함께 옮깁니다.
  shopRoomGoal = state.shopWideCell ? roomRight() / 2 - (cellScreen(state.shopWideCell).x - shopRoomGoal) : 0;
  shopRoomGoalY = 0;
}
