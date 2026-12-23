// 3D 모델 불러오기와 윗면 숫자 계산. 모델은 Blender에서 만든 assets/dice-roll.glb입니다.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { renderer, scene, stage, innerLight, restCenter, diceMiddle, SCREEN_RIGHT, SCREEN_BACK, resize } from './scene.js';
import { ACRYLIC, TOON_BODY, TOON_INK, OUTLINE } from './materials.js';
import { state } from './state.js';

// 아이보리 면은 흰 툰 재질, 금속 테두리는 먹색으로 바꾸고, 가장 바깥 모양을 조금 키운 뒷면으로 흰 외곽선을 그립니다.
// Memo는 툰 재질, Shop·랜딩은 원래 재질을 씁니다(look.js의 updateLook이 고릅니다).
export const toonMeshes = [], steelMaterials = [];
export let outline = null;
function applyToon(model) {
  const meshes = toonMeshes;
  model.traverse(child => { if (child.isMesh) meshes.push(child); });
  const size = mesh => { mesh.geometry.computeBoundingBox(); return mesh.geometry.boundingBox.getSize(new THREE.Vector3()).length(); };
  // 외곽선은 가장 바깥 모양 하나에만 둘러, 안쪽 면 경계에는 흰 선이 생기지 않게 합니다.
  const outer = meshes.reduce((a, b) => size(b) > size(a) ? b : a);
  for (const mesh of meshes) {
    const names = [].concat(mesh.material).map(material => material.name || '').join(' ');
    mesh.userData.realMaterial = /ivory|body/i.test(names) ? ACRYLIC : mesh.material;
    // 금속 테두리는 거울처럼 검게 비치지 않도록 새틴처럼 조금 흐리고 밝게 둡니다.
    if (mesh.material.metalness !== undefined && !/ivory|body/i.test(names)) {
      mesh.material.roughness = Math.max(mesh.material.roughness, 0.45);
      mesh.material.color.multiplyScalar(1.1);
      mesh.material.envMapIntensity = 1.6;
      steelMaterials.push(mesh.material);
    }
    mesh.userData.toonMaterial = /ivory|body/i.test(names) ? TOON_BODY : TOON_INK;
    mesh.material = mesh.userData.toonMaterial;
  }
  outline = new THREE.Mesh(outer.geometry, OUTLINE);
  outline.scale.setScalar(1.03);
  outer.add(outline);
}

// GLB 모델에서 각 숫자 눈이 향하는 방향(모델 기준). 결과 면 번호가 W(1)·Ü(2)·R(3)·F(4)·E(5)·L(6) 화면과 같도록 맞춥니다.
export const GLB_FACE_DIRECTIONS = {
  1: [0, 1, 0], 6: [0, -1, 0],
  2: [0, 0, 1], 5: [0, 0, -1],
  3: [-1, 0, 0], 4: [1, 0, 0],
};
const UP = new THREE.Vector3(0, 1, 0);
// p5 회전 기준으로 위를 향하는 면을 찾고, GLB에서 같은 숫자의 눈이 위를 향하는 자세를 만듭니다. 옆 방향은 90° 단위로 무작위입니다.
export function topFaceQuaternion(rotation) {
  const top = FACE_LAYOUT.reduce((best, face) => rotateVector(face.normal, rotation)[1] < rotateVector(best.normal, rotation)[1] ? face : best).value;
  const toUp = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(...GLB_FACE_DIRECTIONS[top]), UP);
  const yaw = new THREE.Quaternion().setFromAxisAngle(UP, Math.floor(Math.random() * 4) * Math.PI / 2);
  return yaw.multiply(toUp);
}

export const LANDING_TOP = 5;
const LANDING_FRONT = 1;   // 랜딩 페이지 주사위의 윗면·정면 숫자(밝기는 윗면 숫자를 따름)
export let mixer, clipDuration = 0;
export const restRootQuaternion = new THREE.Quaternion();   // 굴림 애니메이션이 끝났을 때의 회전

export async function loadDice() {
  const gltf = await new GLTFLoader().loadAsync('assets/dice-roll.glb');
  state.root = gltf.scene.getObjectByName('DiceRoot');
  state.dice = gltf.scene.getObjectByName('Dice');
  const clip = gltf.animations.find(item => item.name === 'Roll') || gltf.animations[0];
  if (!state.root || !state.dice || !clip) throw new Error('DiceRoot / Dice / Roll을 찾지 못했어요.');
  applyToon(state.dice);
  state.dice.add(innerLight);
  // 모델 한 변을 p5 주사위와 같은 크기(DICE_SIZE)로 맞춥니다.
  const edge = state.root.userData.edge_length_m || new THREE.Box3().setFromObject(state.dice).getSize(new THREE.Vector3()).x;
  gltf.scene.scale.setScalar(DICE_SIZE / edge);
  stage.add(gltf.scene);
  scene.add(stage);
  mixer = new THREE.AnimationMixer(gltf.scene);
  const action = mixer.clipAction(clip);
  action.setLoop(THREE.LoopOnce, 1);
  action.clampWhenFinished = true;
  action.play();
  clipDuration = clip.duration;
  mixer.setTime(clipDuration - 1e-4);
  state.faceQuaternion = topFaceQuaternion(diceRotation);
  if (LANDING_VIEW) {
    // 제품 상세 화면에서 굴려 멈춘 자세와 같게: 윗면 5, 정면(카메라 쪽) 1.
    const basis = (up, front) => new THREE.Matrix4().makeBasis(up.clone().cross(front), up, front);
    const model = basis(new THREE.Vector3(...GLB_FACE_DIRECTIONS[LANDING_TOP]), new THREE.Vector3(...GLB_FACE_DIRECTIONS[LANDING_FRONT]));
    const pose = basis(UP, SCREEN_BACK.clone().negate().normalize()).multiply(model.transpose());
    state.faceQuaternion = state.root.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(new THREE.Quaternion().setFromRotationMatrix(pose));
  }
  state.dice.quaternion.copy(state.faceQuaternion);
  // 주사위 실제 모양(둥근 모서리)의 가장 먼 점까지 거리: 화면에 조금이라도 보이는지 판단할 때 씁니다.
  state.dice.updateWorldMatrix(true, true);
  const restCenterWorld = new THREE.Box3().setFromObject(state.dice).getCenter(new THREE.Vector3()), vertex = new THREE.Vector3();
  state.dice.traverse(child => {
    if (!child.isMesh || child === outline) return;
    const position = child.geometry.attributes.position;
    for (let i = 0; i < position.count; i += 3) state.diceRadius = Math.max(state.diceRadius, vertex.fromBufferAttribute(position, i).applyMatrix4(child.matrixWorld).distanceTo(restCenterWorld));
  });
  diceMiddle.copy(state.dice.worldToLocal(restCenterWorld.clone()));
  // 굴림 애니메이션이 끝났을 때의 회전(착지할 숫자를 미리 계산할 때 씁니다).
  state.root.getWorldQuaternion(restRootQuaternion);
  // 정지한 주사위 중심이 무대 원점에서 얼마나 떨어져 있는지(Shop 화면에서 칸 위치를 맞출 때 씁니다).
  new THREE.Box3().setFromObject(state.dice).getCenter(restCenter);
  document.body.append(renderer.domElement);
  window.glbDiceReady = true;
  resize();
}

// 위를 향한 면의 숫자(GLB 모델 기준). 자세를 주지 않으면 지금 보이는 자세로 계산합니다.
export function currentTopFace(q = state.dice.getWorldQuaternion(new THREE.Quaternion())) {
  let best = 1, bestY = -2;
  for (const [face, dir] of Object.entries(GLB_FACE_DIRECTIONS)) {
    const y = new THREE.Vector3(...dir).applyQuaternion(q).y;
    if (y > bestY) { bestY = y; best = Number(face); }
  }
  return best;
}

const FRONT_ANGLE = Math.atan2(-SCREEN_RIGHT.z, SCREEN_RIGHT.x);   // 바닥의 x축을 화면 오른쪽 방향으로 돌리는 각도
// 한 면이 정면을 바라보게 하는 돌림 각도(지금 각도에서 가장 가까운 것)
export function frontYaw() {
  const pose = state.root.getWorldQuaternion(new THREE.Quaternion()).multiply(state.faceQuaternion);
  let best = state.shopYaw, bestGap = Infinity;
  for (const dir of Object.values(GLB_FACE_DIRECTIONS)) {
    const n = new THREE.Vector3(...dir).applyQuaternion(pose);
    if (Math.abs(n.y) > 0.5) continue;
    const off = FRONT_ANGLE - Math.atan2(-n.z, n.x) - state.shopYaw;
    const yaw = state.shopYaw + Math.atan2(Math.sin(off), Math.cos(off));
    if (Math.abs(yaw - state.shopYaw) < bestGap) { bestGap = Math.abs(yaw - state.shopYaw); best = yaw; }
  }
  return best;
}
