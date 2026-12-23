// 3D 무대: 렌더러, 조명, 카메라, 바닥 좌표의 기본값. 다른 주사위 모듈이 모두 이 파일을 함께 씁니다.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

export const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
Object.assign(renderer.domElement.style, { position: 'fixed', inset: '0', zIndex: '1', pointerEvents: 'none' });

export const scene = new THREE.Scene();
// 툰 셰이딩: 빛 하나로 명암을 두 단계(흰색 / 회색)로만 끊어, 노이즈 없는 흑백 2D 그림처럼 보이게 합니다.
export const sun = new THREE.DirectionalLight(0xffffff, 3);
sun.position.set(-150, 700, 350);
scene.add(sun, new THREE.AmbientLight(0xffffff, 0.2));
// Shop 화면의 실물 주사위(원래 재질)가 금속·아크릴 반사를 갖도록 실내 조명 환경을 비춥니다. 툰 재질에는 영향이 없습니다.
const pmrem = new THREE.PMREMGenerator(renderer);
export const ROOM_ENV = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environment = ROOM_ENV;
// 제품 목록의 실사 렌더용 환경: 흰 바닥과 밝은 왼쪽 벽·천장(소프트박스), 어두운 오른쪽 벽으로 된 촬영 스튜디오.
// 금속 띠가 아래로는 흰 바닥을, 오른쪽 위로는 어두운 벽을 비춰 제품 사진 같은 명암이 생깁니다.
export const STUDIO_ENV = (() => {
  const studio = new THREE.Scene();
  const wall = (color, gain) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(gain), side: THREE.BackSide });
  // 상자 면 순서: +x(오른쪽), -x(왼쪽), +y(천장), -y(바닥), +z(카메라 뒤), -z(뒤쪽 벽)
  studio.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), [
    wall(0x33312f, 1), wall(0xffffff, 1.0), wall(0xf2efea, 0.9), wall(0xffffff, 0.82), wall(0xa9a6a1, 1), wall(0x6f6c68, 1),
  ]));
  return pmrem.fromScene(studio, 0.03).texture;
})();

// 주사위 속 광원: 패널 사이 틈으로 보이는 안쪽 면을 따뜻하게 밝혀, 패널 둘레가 은은하게 빛나 보이게 합니다(Shop 화면에서만 켭니다).
export const innerLight = new THREE.PointLight(0xffe2bf, 0, 0, 0);
// Shop 화면의 보조광: 화면 왼쪽 패널을 앞쪽에서 비춰, 윗면과 비슷한 밝기로 둡니다(오른쪽 패널만 그늘을 받음).
export const fillLight = new THREE.DirectionalLight(0xfff6ec, 0);
fillLight.position.set(-60, 260, 800);
scene.add(fillLight);

// p5 주사위와 같은 시선: 정지한 주사위 중심의 510 위, 오른쪽 380, 앞쪽 760에서 내려다봅니다.
export const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 3000);
camera.position.set(380, DICE_SIZE / 2 + 510, 760);
camera.lookAt(0, DICE_SIZE / 2, 0);

// ── 바닥 좌표 ──
export const HALF = DICE_SIZE / 2;
export const SCREEN_RIGHT = new THREE.Vector3(0.894, 0, -0.447); // 화면 오른쪽·위쪽(안쪽)에 해당하는 바닥 방향
export const SCREEN_BACK = new THREE.Vector3(-0.447, 0, -0.894);
export const stage = new THREE.Group();
export const restCenter = new THREE.Vector3(), diceMiddle = new THREE.Vector3();   // diceMiddle: 주사위 모델 안에서의 중심
// 뒤로 갈수록 조금 작아지고(최대 12%), 앞으로 다가올수록 커집니다(최대 30%).
export const depthScale = z => z < 0 ? 1 + Math.max(z / (2 * DICE_SIZE), -1) * 0.12 : 1 + Math.min(z / DICE_SIZE, 3) * 0.1;
export const UP_AXIS = new THREE.Vector3(0, 1, 0);
export const yawAround = angle => new THREE.Quaternion().setFromAxisAngle(UP_AXIS, angle);
export const isPhone = () => innerWidth <= 600;
export const toScreen = v => { const p = v.clone().project(camera); return { x: (p.x + 1) / 2 * innerWidth, y: (1 - p.y) / 2 * innerHeight }; };

export function resize() {
  renderer.setSize(innerWidth, innerHeight);
}
addEventListener('resize', resize);

// 제품 목록의 시선: 제품 사진처럼 낮은 정면 구도(높이 약 17°, 오른쪽 면이 더 정면). 목록을 벗어나면 원래 시선으로 돌아옵니다.
const VIEW_TARGET = new THREE.Vector3(0, DICE_SIZE / 2, 0);
const VIEW_DIR = new THREE.Vector3(380, 510, 760), VIEW_DISTANCE = VIEW_DIR.length();
VIEW_DIR.normalize();
const CATALOG_VIEW_DIR = new THREE.Vector3(-0.521, 0.292, 0.802).normalize();
export const catalogLook = () => THREE.MathUtils.smoothstep(catalogProgress, 0, 1);
let shownView = -1;
export function updateCamera() {
  const look = catalogLook();
  if (look !== shownView) {
    shownView = look;
    camera.position.copy(VIEW_DIR).lerp(CATALOG_VIEW_DIR, look).normalize().multiplyScalar(VIEW_DISTANCE).add(VIEW_TARGET);
    camera.up.set(0, 1, 0);
    camera.lookAt(VIEW_TARGET);
  }
  const scale = diceViewScale;
  const shiftX = diceScreenShift[0] / scale, shiftY = (diceScreenShift[1] + 5) / scale;
  camera.left = -innerWidth / (2 * scale) - shiftX;
  camera.right = innerWidth / (2 * scale) - shiftX;
  camera.top = innerHeight / (2 * scale) + shiftY;
  camera.bottom = -innerHeight / (2 * scale) + shiftY;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
