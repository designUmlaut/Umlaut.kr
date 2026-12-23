// 주사위가 굴러다니는 공간: 칸 ↔ 화면 좌표, 화면 경계 판정, 패널이 넓게 열렸을 때의 +자 길.
import * as THREE from 'three';
import { camera, HALF, SCREEN_RIGHT, SCREEN_BACK, depthScale, toScreen } from './scene.js';
import { state } from './state.js';

const shopPanelRuler = document.querySelector('.shop-panel-ruler');   // CSS에 적힌 넓은 패널 폭을 그대로 읽습니다.

// ── 화면 경계 판정: 모두 사용자가 보는 브라우저 화면의 2D 좌표(px)로 계산합니다 ──
// 주사위의 실제 렌더링 크기(원근감에 따른 depthScale 포함)를 그대로 써서 판정만 하고, 그리는 크기는 바꾸지 않습니다.
// 칸 좌표는 정수가 아니어도 됩니다(점대칭 위치에 정확히 놓기 위해).

// 칸에 놓인 주사위 중심의 화면 좌표와 화면상의 한 변 길이
export function cellScreen(cell) {
  const z = cell[1] * DICE_SIZE, scale = depthScale(z);
  const center = toScreen(new THREE.Vector3(cell[0] * DICE_SIZE, HALF * scale, z));
  return { x: center.x + roomMoveLeft(), y: center.y + roomMoveUp(), size: DICE_SIZE * diceViewScale * scale };
}
// 칸에 놓인 주사위가 화면에서 차지하는 사각형(정육면체 꼭짓점 8개를 투영)
export function cellRect(cell) {
  const z = cell[1] * DICE_SIZE, scale = depthScale(z), half = HALF * scale;
  const rect = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  for (const dx of [-1, 1]) for (const dy of [0, 2]) for (const dz of [-1, 1]) {
    const p = toScreen(new THREE.Vector3(cell[0] * DICE_SIZE + dx * half, dy * half, z + dz * half));
    const x = p.x + roomMoveLeft();
    rect.left = Math.min(rect.left, x); rect.right = Math.max(rect.right, x);
    const y = p.y + roomMoveUp();
    rect.top = Math.min(rect.top, y); rect.bottom = Math.max(rect.bottom, y);
  }
  return rect;
}
// 구매 패널이 넓게 열리면 주사위가 쓸 수 있는 공간의 오른쪽 끝이 패널 왼쪽 끝으로 바뀝니다.
export const roomRight = () => state.shopWideCell ? innerWidth - shopPanelRuler.offsetWidth : innerWidth;
// 바닥이 아직 옮겨 가는 중이어도 판정은 도착한 뒤의 화면 기준으로 합니다.
const roomMoveLeft = () => shopRoomGoal - shopRoomShift;
const roomMoveUp = () => shopRoomGoalY - shopRoomShiftY;
// 주사위가 쉴 수 있는 영역(위쪽 띠 아래)의 테두리까지 남은 여유(px). 음수면 그만큼 밖으로 삐져나감
function sideGaps(cell) {
  const r = cellRect(cell);
  return { left: r.left, right: roomRight() - r.right, top: r.top - topBandHeight - 8, bottom: innerHeight - r.bottom };
}
const NEAR_EDGE = 0.4;      // 테두리까지 여유가 주사위 한 변의 0.4배보다 작으면 '가장자리'(잡기 어려운 자리)
const INSIDE_PAD = 8;       // 복귀가 끝났을 때 테두리에서 최소한 떨어져 있을 거리(px)
export function cellOffscreen(cell) {
  const r = cellRect(cell);
  return r.right < 0 || r.left > roomRight() || r.bottom < topBandHeight || r.top > innerHeight;
}
const cellFullyInside = cell => Object.values(sideGaps(cell)).every(gap => gap >= INSIDE_PAD);
const minGap = cell => Math.min(...Object.values(sideGaps(cell)));
function nearSide(cell, side) { return sideGaps(cell)[side] < NEAR_EDGE * cellScreen(cell).size; }
export const cellNearEdge = cell => ['left', 'right', 'top', 'bottom'].some(side => nearSide(cell, side));

// 이 방향으로 굴러가면 가까이 있는 테두리 쪽으로 다가가는지
export function headingToNearEdge(cell, dir) {
  const p = cellScreen(cell), q = cellScreen([cell[0] + dir[0], cell[1] + dir[1]]);
  const dx = q.x - p.x, dy = q.y - p.y;
  return (nearSide(cell, 'left') && dx < 0) || (nearSide(cell, 'right') && dx > 0)
    || (nearSide(cell, 'top') && dy < 0) || (nearSide(cell, 'bottom') && dy > 0);
}

// 화면 좌표(px)에 주사위 중심이 보이도록 하는 칸 좌표(바닥 위, 원근 크기까지 맞춰 몇 번 되풀이해 수렴)
function cellAtScreen(x, y) {
  const ndc = [(x - roomMoveLeft()) / innerWidth * 2 - 1, 1 - (y - roomMoveUp()) / innerHeight * 2];
  let scale = 1, hit = null;
  for (let i = 0; i < 4; i++) {
    const near = new THREE.Vector3(ndc[0], ndc[1], -1).unproject(camera);
    const far = new THREE.Vector3(ndc[0], ndc[1], 1).unproject(camera);
    hit = near.lerp(far, (HALF * scale - near.y) / (far.y - near.y));
    scale = depthScale(hit.z);
  }
  return [hit.x / DICE_SIZE, hit.z / DICE_SIZE];
}
// 주사위 공간의 중심에 대한 점대칭 위치: (x, y) → (W − x, H − y). W는 구매 패널이 넓게 열리면 남은 공간의 폭입니다.
const mirrorCell = cell => { const p = cellScreen(cell); return cellAtScreen(roomRight() - p.x, innerHeight + topBandHeight - p.y); };

// 복귀할 때 들어오며 몇 칸 굴러야 하는지 정합니다.
// ① 모든 테두리에서 가장자리 범위(잡기 어려운 자리) 밖인 첫 칸 → ② 없으면 주사위 전체가 화면 안인 첫 칸
// → ③ 그것도 없으면 가장 안쪽에 들어오는 칸.
export function entrySteps(cell, dir) {
  let inside = 0, best = 1, bestGap = -Infinity;
  for (let i = 1; i <= 40; i++) {
    const at = [cell[0] + dir[0] * i, cell[1] + dir[1] * i];
    if (cellFullyInside(at)) {
      if (!cellNearEdge(at)) return i;
      if (!inside) inside = i;
    } else if (inside) break;   // 화면 안을 지나 다시 밖으로 나가는 구간은 보지 않음
    const gap = minGap(at);
    if (gap > bestGap) { bestGap = gap; best = i; }
  }
  return inside || best;
}

// ── 구매 패널이 넓게 열린 상태(데스크톱) ──
// 주사위는 시작 칸(좁은 공간 가운데)을 지나는 화면 수평선·수직선(+자) 위에서만 움직이고, 멈추면 늘 한 면이 정면(카메라)을 바라봅니다.
// 직선을 벗어나는 쪽으로 굴리면 제자리에서 살짝 흔들리기만 합니다. 오른쪽으로 굴려 패널을 좁힐 때는 그대로 굴러가고, 그 뒤로는 다시 자유롭게 움직입니다.
export const wideMode = () => !!state.shopWideCell && !shopCatalog;
// 랜딩도 제품 상세 화면처럼 멈추면 한 면이 정면을 보고, 화면의 가로·세로 방향으로 구릅니다(+자로 묶지는 않음).
export const frontMode = () => wideMode() || LANDING_VIEW;
const ON_LINE = 0.05;
// 바닥 방향 → 화면 방향([오른쪽 ±1, 0] 또는 [0, 아래 ±1])
export function screenOf(dir) {
  const right = dir[0] * SCREEN_RIGHT.x + dir[1] * SCREEN_RIGHT.z, back = dir[0] * SCREEN_BACK.x + dir[1] * SCREEN_BACK.z;
  return Math.abs(right) > Math.abs(back) ? [Math.sign(right), 0] : [0, -Math.sign(back)];
}
// 시작 칸에서 화면 오른쪽으로 몇 칸(across), 화면 위쪽으로 몇 칸(up) 떨어져 있는지
function crossOffset(cell) {
  const dx = cell[0] - state.shopWideCell[0], dz = cell[1] - state.shopWideCell[1];
  return { across: dx * SCREEN_RIGHT.x + dz * SCREEN_RIGHT.z, up: dx * SCREEN_BACK.x + dz * SCREEN_BACK.z };
}
const crossCell = (across, up) => [state.shopWideCell[0] + across * SCREEN_RIGHT.x + up * SCREEN_BACK.x, state.shopWideCell[1] + across * SCREEN_RIGHT.z + up * SCREEN_BACK.z];
export function offWideCross(screen) {
  if (!wideMode() || screen[0] > 0) return false;
  const { across, up } = crossOffset(state.shopCell);
  return screen[0] ? Math.abs(up) > ON_LINE : Math.abs(across) > ON_LINE;
}
// 화면 밖으로 나갔다 반대쪽에서 들어올 때도 같은 직선 위로 들어오게 합니다(칸 간격에 맞춰 반올림).
export function crossMirror(cell, dir) {
  if (!wideMode()) return mirrorCell(cell);
  const { across, up } = crossOffset(cell);
  if (screenOf(dir)[0]) return crossCell(Math.round(-across), up);   // 시작 칸이 좁은 공간의 가로 가운데에 있으므로 좌우만 뒤집습니다.
  const p = cellScreen(cell), mirrored = crossOffset(cellAtScreen(p.x, innerHeight + topBandHeight - p.y));
  return crossCell(across, Math.round(mirrored.up));
}

// 창 크기가 바뀌어 멈춰 있던 주사위가 화면 밖이나 테두리에 걸리게 되면, 화면 중심 쪽으로 가장 가까운 '다 보이는' 자리로 옮깁니다.
export function keepInsideAfterResize() {
  const size = innerWidth + 'x' + innerHeight;
  if (size === state.lastShopSize) return;
  state.lastShopSize = size;
  if (state.diceAway || shopCatalog || state.tipState || throwState || state.drag || cellFullyInside(state.shopCell)) return;
  if (wideMode()) { state.shopCell = state.shopWideCell.slice(); return; }   // 넓게 열린 동안에는 +자 위를 지키도록 시작 칸으로 돌아갑니다.
  // 테두리 가장자리 범위까지 벗어난 자리를 먼저 찾고, 없으면 전체가 보이는 첫 자리로 옮깁니다.
  const center = cellAtScreen(roomRight() / 2, (innerHeight + topBandHeight) / 2);
  let firstInside = null;
  for (let i = 1; i <= 40; i++) {
    const t = i / 40, at = [state.shopCell[0] + (center[0] - state.shopCell[0]) * t, state.shopCell[1] + (center[1] - state.shopCell[1]) * t];
    if (!cellFullyInside(at)) continue;
    if (!cellNearEdge(at)) { state.shopCell = at; return; }
    firstInside = firstInside || at;
  }
  state.shopCell = firstInside || center;
}
