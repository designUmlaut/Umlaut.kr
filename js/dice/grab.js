// 주사위를 손으로 잡기: 밀면 구르고, 위로 들어 올렸다 놓으면 던집니다. 방향키로도 구릅니다.
import * as THREE from 'three';
import { camera, isPhone } from './scene.js';
import { toonMeshes } from './model.js';
import { cellRect } from './room.js';
import { shopReady, tipScreen } from './roll.js';
import { throwShopDice } from '../shop/lampe-detail.js';
import { landingDice } from '../landing/lampe.js';
import { state } from './state.js';

const LIFT_START = 140, LIFT_MAX = 320, THROW_LIFT = 60;  // 들어 올리기 시작하는 위쪽 드래그(px), 최대 높이, 던져지는 최소 높이
const duoLongPush = () => isPhone() ? 90 : 220;   // 이보다 길게 왼쪽으로 밀면 Niche로 넘어갑니다(px)

const raycaster = new THREE.Raycaster(), pointerNdc = new THREE.Vector2();
function hitsDice(event) {
  pointerNdc.set(event.clientX / innerWidth * 2 - 1, -(event.clientY / innerHeight) * 2 + 1);
  raycaster.setFromCamera(pointerNdc, camera);
  if (raycaster.intersectObjects(toonMeshes, false).length > 0) return true;
  // 손가락은 마우스보다 굵으므로, 터치일 때는 주사위 둘레 24px까지 잡은 것으로 봅니다.
  if (event.pointerType !== 'touch') return false;
  const r = cellRect(state.shopCell), pad = 24;
  return event.clientX > r.left - pad && event.clientX < r.right + pad && event.clientY > r.top - pad && event.clientY < r.bottom + pad;
}
addEventListener('pointerdown', event => {
  // iOS 등은 손으로 만진 순간에만 소리를 켤 수 있어, Shop에서 첫 터치 때 오디오를 깨워 둡니다.
  if (shopMode) ensureDiceAudio();
  if (!shopReady() || event.target.tagName !== 'CANVAS' || !hitsDice(event)) return;
  state.drag = { x: event.clientX, y: event.clientY, lifting: false };
  document.body.style.cursor = 'grabbing';
});
addEventListener('pointermove', event => {
  if (!state.drag) {
    document.body.style.cursor = shopReady() && event.target.tagName === 'CANVAS' && hitsDice(event) ? 'grab' : '';
    return;
  }
  const up = state.drag.y - event.clientY;
  if (!state.drag.lifting && up > LIFT_START && up > Math.abs(event.clientX - state.drag.x)) state.drag.lifting = true;
  if (state.drag.lifting) state.heldLift = THREE.MathUtils.clamp((up - LIFT_START * 0.6) * 1.1, 0, LIFT_MAX);
});
function endDrag(event, cancelled) {
  if (!state.drag) return;
  const d = state.drag;
  state.drag = null;
  document.body.style.cursor = '';
  if (cancelled) return;
  if (d.lifting) {
    // 충분히 들어 올렸다가 놓으면 던집니다. 덜 들었으면 그냥 내려놓습니다.
    if (state.heldLift > THROW_LIFT) { state.throwLift = state.heldLift; state.heldLift = 0; throwShopDice(); }
    return;
  }
  const dx = event.clientX - d.x, dy = event.clientY - d.y;
  if (LANDING_VIEW && -dx > duoLongPush() && -dx > Math.abs(dy)) landingDice.leave();
  else if (Math.hypot(dx, dy) > 25) tipScreen(dx, dy);
}
addEventListener('pointerup', event => endDrag(event, false));
addEventListener('pointercancel', event => endDrag(event, true));
addEventListener('keydown', event => {
  const keys = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (!keys[event.key] || !shopReady() || state.drag) return;
  event.preventDefault();
  tipScreen(...keys[event.key]);
});
