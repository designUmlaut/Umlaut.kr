// 랜딩의 Lampe: 첫 자리, 옆을 따라다니는 'Add' 버튼, 화면 밖으로 나가고 돌아오기.
import { isPhone, SCREEN_RIGHT } from '../dice/scene.js';
import { LANDING_TOP } from '../dice/model.js';
import { cellOffscreen } from '../dice/room.js';
import { shopReady, startTip, setDuoFlow } from '../dice/roll.js';
import { state } from '../dice/state.js';

// 랜딩: 화면 가운데에서 윗면 5·정면 1인 상세 화면 자세로 시작해, 상세 화면처럼 잡아 굴리고 던질 수 있습니다(구매 패널은 없음).
export function startLanding() {
  if (throwState) { throwState = null; state.currentRoll = null; lift = 0; }
  state.shopCell = [0, 0]; state.shopWideCell = null; state.tipState = null; state.drag = null; state.heldLift = 0; state.shopYaw = 0;
  state.shownGlow = diceGlowLevel = (LANDING_TOP - 1) / 5;   // 첫 화면부터 윗면 숫자의 밝기로 켜 둡니다.
  shopRoomGoal = shopRoomShift = 0; shopRoomGoalY = shopRoomShiftY = 0;
  state.lastShopSize = innerWidth + 'x' + innerHeight;
}
// 멈춘 주사위 옆을 따라다니는 'Add · 가격' 버튼. 구르거나 잡고 있거나 던지는 동안에는 숨었다가, 멈추면 다시 나타납니다.
const landingTag = document.getElementById('landingTag');
const LANDING_TAG_GAP = 18;   // 주사위 옆면과 버튼 사이(px)
export function placeLandingTag(center, size, visible) {
  const resting = visible && !state.tipState && !throwState && !state.drag && state.heldLift < 1;
  landingTag.classList.toggle('is-shown', resting);
  landingTag.tabIndex = resting ? 0 : -1;
  const width = landingTag.offsetWidth, height = landingTag.offsetHeight;
  let x, y;
  if (isPhone()) { x = center.x - width / 2; y = center.y + size * 0.95; }   // 휴대폰: 그림자 아래 가운데
  else { x = center.x + size * 0.5 + LANDING_TAG_GAP; y = center.y - size * 0.62 - height; }   // 웹: 늘 주사위 오른쪽 위
  landingTag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

// duo.js가 주사위를 내보내고 들여오는 데 씁니다. 주사위 자리는 Niche의 왼쪽이라 왼쪽으로 나가고 왼쪽에서 돌아옵니다.
export const landingDice = {
  leave() {
    if (!shopReady() || state.drag) return false;
    startTip([-SCREEN_RIGHT.x, -SCREEN_RIGHT.z], false, 'leaving');
    return true;
  },
  // 왼쪽 화면 밖에서 굴러 들어와 화면 가운데에 멈춥니다.
  enter() {
    const at = n => [-SCREEN_RIGHT.x * n, -SCREEN_RIGHT.z * n];
    let n = 1;
    while (n < 40 && !cellOffscreen(at(n))) n++;
    state.shopCell = at(n); state.diceAway = false; loop();
    startTip([SCREEN_RIGHT.x, SCREEN_RIGHT.z], false, 'entering', n);
    setDuoFlow(state.tipState, { start: performance.now(), time: 0 });   // 밖에서부터 굴러오던 빠르기로 들어옵니다.
  },
};
