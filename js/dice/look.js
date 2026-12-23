// 주사위의 겉모습: 재질 고르기, 밝기 단계, 제품 목록의 실사 조명과 접지 그림자.
import * as THREE from 'three';
import { scene, sun, fillLight, innerLight, ROOM_ENV, STUDIO_ENV, catalogLook } from './scene.js';
import { ACRYLIC, GLOW_LEVEL, DICE_DIM_ABOVE_TWO, OFF_LOOK, OFF_FROST, OFF_STEEL_ROUGHNESS, OFF_STEEL_SHINE, FROST_MILK, FROST_RIM, FROST_SEE, PIT_WARM, SUN_DIR, CATALOG_LIT, LAMP_BOOST, LAMP_BOOST_TOP } from './materials.js';
import { toonMeshes, steelMaterials, outline } from './model.js';

// Memo는 툰 재질, Shop·랜딩은 실물 재질입니다. 모델을 불러온 뒤 한 번만 부릅니다.
export function chooseLook() {
  for (const mesh of toonMeshes) mesh.material = shopMode ? mesh.userData.realMaterial : mesh.userData.toonMaterial;
  outline.visible = !shopMode;
  // 원래 재질은 실내 조명 환경도 받으므로, 직사광을 줄여 흰 면이 하얗게 날아가지 않게 합니다.
  sun.intensity = shopMode ? 0.9 : 3;
  fillLight.intensity = shopMode ? 0.75 : 0;
}

// ───────── 제품 목록의 실사 렌더: 조명과 접지 그림자 ─────────
// 접지 그림자: 밑면 바로 아래는 진하고 좁게, 바깥으로는 넓고 옅게 번집니다(바닥에 누운 판에 그린 번진 원 두 겹).
function softDisc(stops) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d'), gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [at, alpha] of stops) gradient.addColorStop(at, `rgba(0, 0, 0, ${alpha})`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, 256, 256);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
const shadowLayer = (stops, size) => {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ map: softDisc(stops), transparent: true, depthWrite: false, opacity: 0, toneMapped: false }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = -1;
  mesh.visible = false;
  scene.add(mesh);
  return mesh;
};
const contactCore = shadowLayer([[0, 0.56], [0.6, 0.5], [0.74, 0.24], [0.88, 0.06], [1, 0]], DICE_SIZE * 1.62);
const contactSoft = shadowLayer([[0, 0.13], [0.45, 0.09], [0.75, 0.03], [1, 0]], DICE_SIZE * 2.2);
const SUN_HOME = new THREE.Vector3(-150, 700, 350), SUN_CATALOG = new THREE.Vector3(-700, 620, 120);
const FILL_HOME = new THREE.Vector3(-60, 260, 800), FILL_CATALOG = new THREE.Vector3(300, 180, 800);
const FILL_HOME_COLOR = new THREE.Color(0xfff6ec), FILL_CATALOG_COLOR = new THREE.Color(0xffc8a2);
export function updateCatalogLook() {
  const look = catalogLook();
  // 주광은 왼쪽 위 앞에서(왼쪽 면과 윗면이 밝게), 보조광은 약하고 따뜻하게(오른쪽 면은 살구빛 그늘).
  sun.position.copy(SUN_HOME).lerp(SUN_CATALOG, look);
  SUN_DIR.value.copy(sun.position).normalize();
  fillLight.position.copy(FILL_HOME).lerp(FILL_CATALOG, look);
  fillLight.color.copy(FILL_HOME_COLOR).lerp(FILL_CATALOG_COLOR, look);
  const off = OFF_LOOK.value;
  // 불이 켜진 모습(마우스를 올렸을 때)은 Shop 화면에서 그 윗면 숫자일 때와 같은 밝기로 둡니다.
  // 불이 켜진 모습에서는 바깥 조명을 낮춰, 검은 배경 위에서 주사위 속의 빛만 남깁니다.
  sun.intensity = THREE.MathUtils.lerp(0.9, THREE.MathUtils.lerp(0.22, 1.0, off), look);
  fillLight.intensity = THREE.MathUtils.lerp(0.75, THREE.MathUtils.lerp(0.12, 0.8, off), look);
  const studio = look > 0.5 && off > 0.5;   // 스튜디오 환경은 불이 꺼진 모습에서만 씁니다.
  if (scene.environment !== (studio ? STUDIO_ENV : ROOM_ENV)) scene.environment = studio ? STUDIO_ENV : ROOM_ENV;
  PIT_WARM.value = 0.55 * look;
  CATALOG_LIT.value = look * (1 - off);
  // diceGlowLevel: 윗면 2 → 0.2, 6 → 1.0. 2 이하에서는 배율 1(지금 밝기 그대로)입니다.
  LAMP_BOOST.value = catalogDetail ? 1 + (LAMP_BOOST_TOP - 1) * THREE.MathUtils.clamp((diceGlowLevel - 0.2) / 0.8, 0, 1) : 1;
  // 불이 켜지면 패널 겉면의 주변 반사와 뽀얀 광택을 낮춰, 우윳빛으로 뜨지 않고 금빛이 깊게 남게 합니다.
  ACRYLIC.envMapIntensity = THREE.MathUtils.lerp(0.45, 0.2, CATALOG_LIT.value);
  ACRYLIC.sheen = THREE.MathUtils.lerp(0.35, 0.24, CATALOG_LIT.value);
  if (look > 0) {
    // 패널은 비치지 않는 무광 아이보리로, 금속은 조금 더 매끈한 새틴으로, 패널 사이 틈으로는 속의 따뜻한 빛이 살짝 비칩니다.
    FROST_SEE.value = OFF_FROST.seeThrough * (1 - look);
    const wantTransparent = FROST_SEE.value > 0.001;
    if (ACRYLIC.transparent !== wantTransparent) { ACRYLIC.transparent = wantTransparent; ACRYLIC.needsUpdate = true; }
    for (const material of steelMaterials) {
      // 금속은 실물처럼 새틴: 거울처럼 번쩍이지 않게 조금 흐리되, 명암은 남깁니다.
      material.roughness = THREE.MathUtils.lerp(material.roughness, THREE.MathUtils.lerp(0.42, 0.44, off), look);
      material.envMapIntensity = THREE.MathUtils.lerp(material.envMapIntensity, THREE.MathUtils.lerp(1.0, 1.35, off), look);
      // 금속 바탕을 조금 어둡게 해 그늘 쪽이 부드럽게 어두워지게(명암 대비)
      const base = material.userData.baseColor ??= material.color.clone();
      material.color.copy(base).multiplyScalar(THREE.MathUtils.lerp(1, 0.72, look));
    }
    innerLight.intensity = THREE.MathUtils.lerp(innerLight.intensity, innerLight.intensity + 0.6 * off, look);
  }
  // 그림자는 목록에서만, 불이 꺼진 모습일 때 가장 진하고 불이 켜지면 옅어집니다.
  const shade = THREE.MathUtils.smoothstep(catalogProgress, 0.6, 1) * (0.25 + 0.75 * off) * Math.max(0, 1 - lift / 120);
  for (const layer of [contactCore, contactSoft]) {
    layer.visible = shade > 0.001;
    layer.material.opacity = shade;
    layer.scale.setScalar(diceDepthScale);
  }
  contactCore.position.set(positionX + 2, 0.6, positionZ - 1);
  contactSoft.position.set(positionX + 6, 0.4, positionZ - 3);
}

export function applyLampLevel(shownGlow) {
  // 윗면 1의 밝기(emissiveIntensity 1, 속 광원 2.2)에서 시작해 6으로 갈수록 훨씬 밝아집니다.
  // 배경은 단계 그대로(diceGlowLevel), 주사위 밝기는 윗면 3~6에서 같은 만큼(0.1단계) 낮춰 씁니다.
  // 2(0.2)와 3(0.4) 사이에서 서서히 내려가므로, 3 이상도 늘 2보다는 밝습니다(3 → 0.3, 6 → 0.9).
  const diceLevel = shownGlow - DICE_DIM_ABOVE_TWO * THREE.MathUtils.smoothstep(shownGlow, 0.2, 0.4);
  GLOW_LEVEL.value = diceLevel;
  diceGlowLevel = shownGlow;
  // 바깥 조명(위·왼쪽 앞에서 비추는 빛)은 단계와 상관없이 그대로 두어, 윗면·왼쪽 앞면은 늘 밝고 오른쪽 옆면만 그늘을 받습니다.
  // 단계가 오르면 속의 빛만 더해져 주사위가 점점 밝아집니다.
  // 6에서도 숫자 눈이 하얗게 묻히지 않도록, 패널 빛은 1의 1.5배까지만 오릅니다(눈은 따로 더 밝아짐).
  ACRYLIC.emissiveIntensity = 1 + 0.5 * diceLevel;
  // 윗면 1(조명 꺼짐): 미색 아이보리 패널과 새틴 금속(덜 반짝이는 은은한 광)으로 보입니다. 2 이상으로 가면 부드럽게 원래대로.
  const off = 1 - THREE.MathUtils.smoothstep(shownGlow, 0, 0.2);
  OFF_LOOK.value = off;
  FROST_MILK.value = OFF_FROST.milk; FROST_RIM.value = OFF_FROST.rim; FROST_SEE.value = OFF_FROST.seeThrough;
  // 뒤가 비치려면 투명 재질이어야 합니다(비침이 있을 때만 켬).
  const wantTransparent = OFF_FROST.seeThrough > 0.001;
  if (ACRYLIC.transparent !== wantTransparent) { ACRYLIC.transparent = wantTransparent; ACRYLIC.needsUpdate = true; }
  for (const material of steelMaterials) {
    material.roughness = THREE.MathUtils.lerp(0.45, OFF_STEEL_ROUGHNESS, off);
    if (material.userData.baseColor) material.color.copy(material.userData.baseColor);   // 목록에서 어둡게 한 금속 바탕을 원래대로
    material.envMapIntensity = THREE.MathUtils.lerp(1.6, OFF_STEEL_SHINE, off);
  }
  innerLight.intensity = (2.2 + 3 * diceLevel) * (1 - 0.6 * off);
}
