// ───────── 손으로 만지는 실물 주사위(Shop·랜딩) ─────────
// 이 주사위는 윗면 숫자가 1 → 6으로 커질수록 속의 조명이 밝아지는 조명 주사위입니다.
// - 주사위를 잡고 상하좌우로 밀면(또는 방향키) 그쪽으로 한 칸 넘어가며 윗면 숫자와 밝기가 바뀝니다.
// - 위로 힘껏 들어 올렸다가 놓으면 던져집니다(클릭·스페이스바로는 던지지 않음).
// - 바닥에 벽이 없습니다. 화면 밖으로 굴러 나가면 같은 줄의 반대쪽 화면 밖으로 이어져, 한 칸 굴러 다시 들어옵니다.
// - 뒤로 갈수록 원근감으로 조금(최대 12%) 작아지고, 앞(화면 아래)으로 다가올수록 더 크게(최대 30%) 커집니다.
// - 윗면 숫자마다 정해진 5가지 멈춤 각도 중 하나가 있고(같은 숫자는 늘 같은 각도), 넘어가는 동안 그 각도로 이어서 돌아갑니다.
import * as THREE from 'three';
import { stage, restCenter, diceMiddle, HALF, SCREEN_RIGHT, SCREEN_BACK, UP_AXIS, depthScale, yawAround, toScreen } from './scene.js';
import { currentTopFace, frontYaw } from './model.js';
import { applyLampLevel } from './look.js';
import { cellOffscreen, cellNearEdge, headingToNearEdge, entrySteps, screenOf, offWideCross, crossMirror, wideMode, frontMode, keepInsideAfterResize } from './room.js';
import { applyManualTip, scrollPhotosToTop, setGalleryScroll, updateShopPanel } from '../shop/lampe-detail.js';
import { placeLandingTag } from '../landing/lampe.js';
import { state } from './state.js';

// 멈춘 주사위가 돌아 앉는 각도(°): 윗면 1·2·3·4·5는 차례로, 6은 다시 첫 각도부터 반복합니다.
export const REST_YAWS = [0, 16, -12, 28, -22].map(degree => degree * Math.PI / 180);
const SETTLE_TIME = 110;                                 // 돌아 앉는 빠르기(ms, 작을수록 빠름)
export const TIP_TIME = 420, BUMP_TIME = 320;                    // 한 칸 넘어가는 시간, 벽에 막혔을 때 들썩이는 시간(ms)
// 랜딩에서 화면을 건너갈 때(landing/duo.js)
const DUO_TIP_TIME = 230;      // 화면을 건너갈 때 한 칸 구르는 시간(ms, 작을수록 빠름)
const DUO_END_TIME = 380;      // 구르기 시작하는 첫 칸과 멈추는 마지막 칸의 시간(ms, 클수록 천천히 출발하고 천천히 멈춤)
const DUO_FLOW = 0.85;         // 칸과 칸 사이를 이어서 구르는 정도(0 칸마다 멈춤, 1 멈춤 없이 일정한 빠르기)
let lastFrame = performance.now();

export const shopReady = () => !state.diceAway && shopMode && !shopCatalog && !throwState && !state.tipState && window.glbDiceReady;

// 화면에서 민 방향을 바닥의 네 방향 중 가장 가까운 쪽으로 바꿔 한 칸 넘깁니다.
export function tipScreen(sx, sy) {
  // 구매 패널이 넓게 열린 동안(데스크톱): 바닥의 칸 방향 대신, 화면에서 정확히 수평·수직으로 보이는 바닥 방향으로 한 칸 넘깁니다.
  if (frontMode()) {
    const across = Math.abs(sx) > Math.abs(sy), s = Math.sign(across ? sx : sy);
    const w = across ? SCREEN_RIGHT.clone().multiplyScalar(s) : SCREEN_BACK.clone().multiplyScalar(-s);
    startTip([w.x, w.z], offWideCross(across ? [s, 0] : [0, s]));
    return;
  }
  const w = SCREEN_RIGHT.clone().multiplyScalar(sx).add(SCREEN_BACK.clone().multiplyScalar(-sy));
  startTip(Math.abs(w.x) > Math.abs(w.z) ? [Math.sign(w.x), 0] : [0, Math.sign(w.z)]);
}

// mode: 'leaving'(가장자리에서 저절로 화면 밖으로), 'entering'(반대쪽에서 저절로 들어오는 중), 없으면 손으로 넘김
export function startTip(dir, bump = false, mode = null, remaining = 0) {
  const rootQuaternion = state.root.getWorldQuaternion(new THREE.Quaternion());
  const from = rootQuaternion.multiply(state.faceQuaternion);
  // 넘어간 뒤 위로 올 숫자를 미리 구해, 넘어가는 동안 그 숫자의 멈춤 각도로 서서히 돌아가게 합니다.
  const axis = UP_AXIS.clone().cross(new THREE.Vector3(dir[0], 0, dir[1]));
  const landed = new THREE.Quaternion().setFromAxisAngle(axis, Math.PI / 2).multiply(from);
  const wide = frontMode();
  const yawTo = bump ? state.shopYaw : wide ? frontYaw() : REST_YAWS[(currentTopFace(landed) - 1) % REST_YAWS.length];
  // 넓게 열린 동안에는 정면을 본 자세 그대로 화면 방향으로 넘어가도록, 넘어가는 축을 돌림 각도만큼 되돌려 둡니다.
  const spin = wide ? axis.clone().applyAxisAngle(UP_AXIS, -yawTo) : null;
  state.tipState = { start: performance.now(), dir, bump, mode, remaining, yawFrom: state.shopYaw, yawTo, from, spin };
  if (LANDING_VIEW && mode) setDuoFlow(state.tipState, null);
  if (!mode && !bump) applyManualTip(state.tipState);
}

// 랜딩에서 화면을 건너갈 때는 칸마다 멈추지 않고 이어서 구릅니다. 첫 칸은 천천히 출발하고 마지막 칸은 천천히 멈춥니다.
// before: 바로 앞 칸의 구르기({ start, time }). 없으면 멈춰 있다가 출발합니다.
export function setDuoFlow(tip, before) {
  const last = tip.mode === 'entering' && tip.remaining <= 1;
  tip.time = before && !last ? DUO_TIP_TIME : DUO_END_TIME;
  const speed = DUO_FLOW * tip.time / DUO_TIP_TIME;
  tip.flow = [before ? speed : 0, last ? 0 : speed];
  if (before) tip.start = Math.max(before.start + before.time, performance.now() - 40);
}
function tipProgress(tip, t) {
  if (!tip.flow) return (1 - Math.cos(Math.PI * t)) / 2;
  const [a, b] = tip.flow, t2 = t * t, t3 = t2 * t;
  return a * (t3 - 2 * t2 + t) + (3 * t2 - 2 * t3) + b * (t3 - t2);
}

// 복귀가 끝나면 조작 상태를 모두 정리해, 보이는 자리에서 바로 다시 잡거나 굴릴 수 있게 합니다.
function finishEntering() {
  state.tipState = null; state.drag = null; state.heldLift = 0;
  document.body.style.cursor = '';
}

export function updateShop() {
  const now = performance.now(), dt = Math.min(now - lastFrame, 100);
  lastFrame = now;
  keepInsideAfterResize();
  const rootQuaternion = state.root.getWorldQuaternion(new THREE.Quaternion());
  const center = new THREE.Vector3(state.shopCell[0] * DICE_SIZE, HALF, state.shopCell[1] * DICE_SIZE);
  if (throwState?.toStart) center.set(positionX, HALF, positionZ);   // 시작 자리로 날아가는 동안에는 던지기 궤적을 따라갑니다.
  let scale = depthScale(center.z);
  if (state.tipState) {
    // 바닥에 닿은 앞쪽 모서리를 축으로 90° 넘어갑니다(벽에 막히면 살짝 들렸다 돌아옴).
    const t = THREE.MathUtils.clamp((now - state.tipState.start) / (state.tipState.time || (state.tipState.bump ? BUMP_TIME : TIP_TIME)), 0, 1);
    const eased = state.tipState.bump ? Math.sin(Math.PI * t) * 0.32 : tipProgress(state.tipState, t) * Math.PI / 2;
    const d = new THREE.Vector3(state.tipState.dir[0], 0, state.tipState.dir[1]);
    const axis = new THREE.Vector3(0, 1, 0).cross(d);
    const pivot = center.clone().add(d.clone().multiplyScalar(HALF)).setY(0);
    center.sub(pivot).applyAxisAngle(axis, eased).add(pivot);
    if (state.tipState.mode === 'inPlace') { center.x = state.shopCell[0] * DICE_SIZE; center.z = state.shopCell[1] * DICE_SIZE; }   // 제자리에서 굴러 높이만 바뀝니다.
    scale = depthScale(center.z);
    // 넘어가는 동안 멈춤 각도도 이전 숫자의 각도에서 다음 숫자의 각도로 이어서 돌아갑니다(벽에 막혀 들썩일 때는 그대로).
    const progress = tipProgress(state.tipState, t);
    if (state.tipState.photoScroll) setGalleryScroll(state.tipState.photoScroll.from + (state.tipState.photoScroll.to - state.tipState.photoScroll.from) * progress);
    const yaw = state.tipState.yawFrom + (state.tipState.yawTo - state.tipState.yawFrom) * progress;
    const spin = state.tipState.spin || axis;   // 자세를 돌리는 축(넓게 열린 동안에는 정면을 본 자세 기준)
    const turned = yawAround(yaw).multiply(new THREE.Quaternion().setFromAxisAngle(spin, eased)).multiply(state.tipState.from);
    state.dice.quaternion.copy(rootQuaternion.clone().invert().multiply(turned));
    if (t === 1) {
      if (!state.tipState.bump) {
        if (state.tipState.mode !== 'inPlace') state.shopCell = [state.shopCell[0] + state.tipState.dir[0], state.shopCell[1] + state.tipState.dir[1]];
        state.faceQuaternion = rootQuaternion.clone().invert().multiply(new THREE.Quaternion().setFromAxisAngle(spin, Math.PI / 2).multiply(state.tipState.from));
      }
      // 면이 바닥에 닿는 순간 '탁'
      playTipImpact(state.tipState.bump ? 0.5 : 1);
      state.shopYaw = state.tipState.yawTo;
      state.dice.quaternion.copy(rootQuaternion.clone().invert().multiply(yawAround(state.shopYaw)).multiply(rootQuaternion).multiply(state.faceQuaternion));
      const finished = state.tipState;
      state.tipState = null;
      // 1) 손으로 테두리 쪽으로 넘겨 가장자리(잡기 어려운 자리)에 닿으면, 같은 방향으로 저절로 굴러 나갑니다.
      // 2) 나가는 중에는 주사위도, 화면 중심 점대칭 자리의 주사위도 모두 화면 밖일 때까지 굴러갑니다.
      //    그다음 점대칭 자리 (W − x, H − y)로 옮겨, 같은 방향으로 굴러 들어옵니다(나간 쪽이 앞이면 크게, 들어오는 쪽이 뒤면 작게 보이는 것이 정상).
      // 3) 들어오는 중에는 미리 정한 칸 수만큼만 굴러, 주사위 전체가 화면 안에 들어온 자리에서 멈춥니다.
      //    이 자리에서는 다시 나가기 판정을 하지 않습니다(사용자가 또 테두리 쪽으로 밀 때만).
      if (!finished.bump && finished.mode !== 'inPlace') {
        if (finished.mode === 'entering') {
          if (finished.remaining > 1) startTip(finished.dir, false, 'entering', finished.remaining - 1);
          else finishEntering();
        } else if (finished.mode === 'leaving') {
          // 랜딩: Niche는 Lampe의 오른쪽에 있으므로 왼쪽으로 나갈 때만 Niche로 넘어갑니다. 다른 쪽으로 나가면 주사위가 반대편에서 돌아옵니다.
          if (LANDING_VIEW && screenOf(finished.dir)[0] < 0) {
            if (cellOffscreen(state.shopCell)) { state.diceAway = true; noLoop(); dispatchEvent(new CustomEvent('landing-dice-left')); }
            else startTip(finished.dir, false, 'leaving');
          } else if (cellOffscreen(state.shopCell) && cellOffscreen(crossMirror(state.shopCell, finished.dir))) {
            state.shopCell = crossMirror(state.shopCell, finished.dir);
            // 구매 패널이 넓게 열린 동안(데스크톱) 주사위가 화면 밖으로 나갔다 다시 들어오면 상세 사진도 첫 사진으로 돌아갑니다.
            if (wideMode()) scrollPhotosToTop('smooth');
            startTip(finished.dir, false, 'entering', entrySteps(state.shopCell, finished.dir));
          } else {
            startTip(finished.dir, false, 'leaving');
          }
        } else if (!finished.opensWide && cellNearEdge(state.shopCell) && headingToNearEdge(state.shopCell, finished.dir)) {   // 넓게 열리며 도착한 칸에서는 멈춥니다(휴대폰은 공간이 좁아 늘 가장자리입니다).
          startTip(finished.dir, false, 'leaving');
        }
        if (LANDING_VIEW && finished.mode && state.tipState) setDuoFlow(state.tipState, finished);
      }
    }
  } else if (throwState) {
    state.shopYaw = state.throwYaw;
  } else {
    // 멈춰 있을 때: 윗면 숫자에 맞는 각도로 살짝 돌아 앉습니다.
    // 구매 패널이 넓게 열린 동안(데스크톱)에는 숫자와 상관없이 한 면이 정면을 바라봅니다.
    const targetYaw = frontMode() ? frontYaw() : REST_YAWS[(currentTopFace() - 1) % REST_YAWS.length];
    state.shopYaw += (targetYaw - state.shopYaw) * (1 - Math.exp(-dt / SETTLE_TIME));
    state.dice.quaternion.copy(rootQuaternion.clone().invert().multiply(yawAround(state.shopYaw)).multiply(rootQuaternion).multiply(state.faceQuaternion));
  }
  // 손을 놓으면 들린 높이가 바닥으로 내려앉습니다.
  if (!state.drag?.lifting) state.heldLift += (0 - state.heldLift) * (1 - Math.exp(-dt / 90));
  if (throwState) {
    // 던지는 동안은 GLB 굴림 애니메이션이 높이를 맡고, 들었던 높이는 처음 0.3초 동안 이어서 내려옵니다.
    const fade = Math.max(0, 1 - (millis() - throwState.startTime) / 300);
    stage.position.set(center.x - restCenter.x * scale, state.throwLift * fade * fade, center.z - restCenter.z * scale);
  } else {
    stage.position.set(center.x - restCenter.x * scale, center.y - HALF * scale + state.heldLift, center.z - restCenter.z * scale);
    // 바닥 그림자(p5)도 같은 자리·높이·크기를 따라갑니다.
    positionX = center.x; positionZ = center.z; lift = center.y - HALF + state.heldLift;
  }
  stage.scale.setScalar(scale);
  diceDepthScale = scale;
  if (LANDING_VIEW) shareShadowPose(scale);
  // 윗면 숫자가 클수록 속의 조명이 밝아지고, 숫자가 바뀌면 천천히 그 밝기로 옮겨 갑니다.
  // 공중에서 구르는 동안에는 밝기·배경을 그대로 두고, 착지한 뒤에 새 숫자의 밝기로 옮겨 갑니다.
  // 주사위가 화면 밖으로 완전히 나가 있는 동안에도 마지막으로 보였을 때의 밝기·배경을 그대로 두고,
  // 조금이라도 다시 보이기 시작하면 그때의 윗면 숫자로 이어서 바뀝니다(주사위 렌더링 방식은 그대로).
  // 주사위를 감싸는 공의 화면 원이 화면과 한 점이라도 겹치면 '보임'으로 봅니다(직교 카메라라 원 그대로 투영됨).
  const centerPx = toScreen(new THREE.Vector3(center.x, center.y + state.heldLift, center.z));
  const radiusPx = state.diceRadius * scale * diceViewScale;
  // 배경 빛 웅덩이(sketch.js)의 중심: 화면에 보이는 주사위 중심
  diceScreenCenter = [centerPx.x, centerPx.y];
  const nearestX = Math.min(Math.max(centerPx.x, 0), innerWidth), nearestY = Math.min(Math.max(centerPx.y, topBandHeight), innerHeight);
  const diceVisible = Math.hypot(centerPx.x - nearestX, centerPx.y - nearestY) < radiusPx;
  // 제품 목록에서는 윗면 숫자와 상관없이 불이 꺼진 모습으로 놓이고, 마우스를 올려 굴렸을 때만 그 숫자의 빛이 켜집니다.
  // 휴대폰 큰 칸 상세 화면에서는 굴러간 윗면 숫자의 빛을 그대로 켭니다.
  // 두 번 구르는 동안(예: 3 → 4)에는 중간에 잠깐 윗면에 오는 숫자의 빛으로 바뀌지 않고, 도착할 숫자의 빛으로 바로 옮겨 갑니다(배경이 깜빡이지 않게).
  const glowTarget = shopCatalog && !state.catalogRolled && !catalogDetail ? 0 : ((catalogDetail && state.detailTarget || currentTopFace()) - 1) / 5;
  if (!throwState && diceVisible) state.shownGlow += (glowTarget - state.shownGlow) * (1 - Math.exp(-dt / 380));
  updateShopPanel();
  applyLampLevel(state.shownGlow);
  if (LANDING_VIEW) placeLandingTag(centerPx, DICE_SIZE * scale * diceViewScale, diceVisible);
}

// 랜딩 바닥 그림자(sketch.js의 LAND_SHADOW)에 지금 주사위의 중심·세 축 방향·크기를 넘깁니다. 구르거나 던지는 중에도 실제 자세 그대로입니다.
function shareShadowPose(scale) {
  state.dice.updateWorldMatrix(true, false);
  const q = state.dice.getWorldQuaternion(new THREE.Quaternion());
  diceShadow = {
    at: state.dice.localToWorld(diceMiddle.clone()).toArray(),
    axes: [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map(axis => new THREE.Vector3(...axis).applyQuaternion(q).toArray()),
    size: DICE_SIZE * scale,
  };
}
