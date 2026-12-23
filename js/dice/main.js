// 3D 주사위의 시작점: 모델을 불러오고 매 프레임 그립니다.
// 굴리는 시점·결과 면·화면 이동은 js/scene/sketch.js(p5)가 정하고, 여기서는 그 상태를 따라 모델을 보여 줍니다.
import * as THREE from 'three';
import { renderer, scene, camera, yawAround, resize, updateCamera } from './scene.js';
import { loadDice, mixer, clipDuration, restRootQuaternion, topFaceQuaternion, currentTopFace } from './model.js';
import { chooseLook, updateCatalogLook } from './look.js';
import { renderWithBacklight } from './backlight.js';
import { updateShop, REST_YAWS } from './roll.js';
import { startCatalog } from '../shop/lampe-catalog.js';
import { startLanding } from '../landing/lampe.js';
import { state } from './state.js';
import './grab.js';
import '../nav.js';

const BLEND_TIME = 180; // 굴리기 시작할 때 이전 자세에서 애니메이션 첫 자세로 넘어가는 시간(ms)
const previousQuaternion = new THREE.Quaternion();

function render() {
  if (state.diceAway) return;      // Niche가 보이는 동안에는 화면 밖 주사위를 그리지 않아, 노트가 끊기지 않고 구릅니다.
  if (!sceneDrawn) return;   // p5가 주사위 자리(띠 아래 가운데)를 정하기 전에는 그리지 않습니다.
  // 창 크기가 바뀌는 도중의 resize 이벤트만 받고 끝난 경우에도 캔버스가 화면 크기를 따라가게 합니다.
  const drawn = renderer.getSize(new THREE.Vector2());
  if (drawn.x !== innerWidth || drawn.y !== innerHeight) resize();
  // 새로 굴리기 시작했으면, 이번 결과 면에 맞는 자세를 모델에 미리 돌려 둡니다.
  if (throwState && throwState !== state.currentRoll) {
    state.currentRoll = throwState;
    previousQuaternion.copy(state.dice.getWorldQuaternion(new THREE.Quaternion()));
    state.faceQuaternion = topFaceQuaternion(throwState.end);
    // Shop 화면에서 던질 때는 착지할 숫자의 멈춤 각도를 처음부터 자세에 담아, 착지 후에 따로 돌지 않게 합니다.
    state.throwYaw = shopMode ? REST_YAWS[(currentTopFace(restRootQuaternion.clone().multiply(state.faceQuaternion)) - 1) % REST_YAWS.length] : 0;
  }
  if (throwState) {
    const elapsed = millis() - throwState.startTime;
    mixer.setTime(Math.min(clipDuration - 1e-4, elapsed / THROW_DURATION * clipDuration));
    const rootQuaternion = state.root.getWorldQuaternion(new THREE.Quaternion());
    const target = yawAround(state.throwYaw).multiply(rootQuaternion).multiply(state.faceQuaternion);
    const blend = Math.min(1, elapsed / BLEND_TIME);
    const shown = previousQuaternion.clone().slerp(target, blend * blend * (3 - 2 * blend));
    state.dice.quaternion.copy(rootQuaternion.invert().multiply(shown));
  } else {
    state.currentRoll = null;
    mixer.setTime(clipDuration - 1e-4);
    state.dice.quaternion.copy(state.faceQuaternion);
  }
  // 화면 크기에 맞춘 크기와, 기록 화면에서 왼쪽 아래로 옮겨 가는 이동을 p5와 똑같이 맞춥니다.
  // (Shop의 화면 경계 판정이 이번 프레임의 화면 크기를 쓰도록 updateShop보다 먼저 맞춥니다.)
  updateCamera();
  if (shopMode) {
    if (!state.started) {   // 시작 자리는 카메라를 맞춘 뒤에 계산합니다.
      if (LANDING_VIEW) startLanding(); else startCatalog();
      state.started = true;
      updateCamera();
    }
    updateShop();
  }
  // 휴대폰에서 구석으로 내려간 작은 주사위는 스크롤되는 내용에 가려지지 않게 화면 위층에 그립니다.
  renderer.domElement.style.zIndex = innerWidth <= 600 && !lollingWorld && writingViewProgress > .5 ? '6' : '1';
  // 제품 목록에서는 외곽 효과를 빼고(실사처럼 깨끗한 경계), 밑면이 바닥에 닿는 자리의 부드러운 접지 그림자를 대신 그립니다.
  const backlight = shopMode ? 1 - THREE.MathUtils.smoothstep(catalogProgress, 0, 0.6) : 0;
  if (shopMode) updateCatalogLook();
  if (backlight > 0) renderWithBacklight(backlight); else renderer.render(scene, camera);
}

loadDice()
  .then(() => { chooseLook(); renderer.setAnimationLoop(render); })
  .catch(error => console.warn('3D 주사위를 불러오지 못했어요.', error));
