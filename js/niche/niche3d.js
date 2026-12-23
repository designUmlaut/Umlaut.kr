// Niche 니체: 제품 목록의 두 번째 칸에 그리는 링 제본 메모패드(3D, 배경 없음).
// - 표지는 memopad_cover_B.stl(지름 100mm, 물결 무늬 돔)을 줄여 담은 assets/models/niche-cover.bin을 씁니다.
// - 속지는 지름 100mm 둥근 종이(크림색·흰색·회색 카드)를 겹쳐 쌓고, 표지 위쪽 구멍(지름 12mm)으로 스틸 와이어 링을 꿰었습니다.
// - 데스크톱은 칸에 마우스를 올리면 속지가 링을 축으로 부채꼴처럼 펼쳐집니다. 칸을 누르면 상세 화면이 열립니다(shop/niche-detail.js).
// - 같은 3D 화면을 목록 칸과 상세 화면이 번갈아 씁니다(아래 nicheView.mount).
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const cell = document.getElementById('catalogNiche');
const holder = cell.querySelector('.niche-view');

// ── 조절 값 ──
const FAN_MAX = THREE.MathUtils.degToRad(112);   // 펼쳤을 때 맨 아래 속지가 돌아가는 각도
const FAN_SPREAD = 0.78;                          // 1보다 작을수록 위쪽 속지부터 크게 벌어집니다
const YAW = -0.42;                                // 메모패드를 위에서 본 방향(구멍이 오른쪽 위로 가도록)
const HOLE = new THREE.Vector3(0, 0, -40);        // 표지 구멍 중심(mm, 표지 아래면 기준)
const PAGE_R = 50, PAGE_T = 0.55, PAGE_GAP = 0.05, HOLE_R = 6;
// 표지 바로 밑부터 아래로: 진회색 카드 → 크림색 속지들 → 흰 카드 → 회색 카드들 → 흰 뒷표지
const PAGES = ['#3f3f3f', ...Array(14).fill('#f1ede4'), '#f6f4ef', '#7a7a78', '#6d6d6b', '#f4f2ec'];

const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
// 화면 픽셀보다 2배 촘촘하게 그린 뒤 줄여서, 윤곽선·링·종이 경계가 계단 없이 선명합니다(움직일 때만 그리므로 부담이 적습니다).
renderer.setPixelRatio(Math.min((devicePixelRatio || 1) * 2, 4));
renderer.outputColorSpace = THREE.SRGBColorSpace;
// 필름 톤(ACES)은 흰 표지의 그늘을 뭉개므로 쓰지 않고, 빛의 밝고 어두움을 그대로 보여 줍니다.
renderer.toneMapping = THREE.LinearToneMapping;
renderer.toneMappingExposure = 1;      // 밝기: 클수록 전체가 밝아집니다
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setClearColor(0x000000, 0);
holder.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const pmrem = new THREE.PMREMGenerator(renderer);
// 람페 목록 렌더(dice/scene.js의 STUDIO_ENV)와 같은 촬영 스튜디오: 밝은 왼쪽 벽·천장, 어두운 오른쪽 벽. 금속 링의 반사 명암이 람페의 금속과 같아집니다.
const studio = new THREE.Scene();
const wall = (color, gain) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(gain), side: THREE.BackSide });
studio.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), [
  wall(0x33312f, 1), wall(0xffffff, 1.0), wall(0xf2efea, 0.9), wall(0xffffff, 0.82), wall(0xa9a6a1, 1), wall(0x6f6c68, 1),
]));
scene.environment = pmrem.fromScene(studio, 0.03).texture;

// 정면 Top 뷰: 바로 위에서 내려다보는 정투영 카메라(원근 없음). 화면 위쪽이 메모패드의 뒤쪽(구멍 쪽)입니다.
const DOWN = 5.5;           // 화면에서 노트를 아래로 내린 거리(mm). 클수록 아래로 갑니다.
const VIEW_WIDTH = 230;   // 칸 폭에 담기는 실제 크기(mm). 클수록 메모패드가 작게 보입니다.
const camera = new THREE.OrthographicCamera(-115, 115, 144, -144, 10, 2000);
camera.position.set(0, 600, 0);
camera.up.set(0, 0, -1);
camera.lookAt(0, 0, 0);

// 빛: 왼쪽 위 앞에서 오는 주광(그림자) + 약한 보조광. 람페 목록 사진처럼 부드러운 접지 그림자가 생깁니다.
// 입체 명암: SUN_ANGLE(빛의 높이)이 낮을수록 물결의 그늘이 진해집니다. AMBIENT(주변광)가 클수록 그늘이 옅어집니다.
const SUN_ANGLE = THREE.MathUtils.degToRad(26), SUN_POWER = 4.1, AMBIENT = 0.16;
const sun = new THREE.DirectionalLight(0xffffff, SUN_POWER);
sun.position.set(-0.92 * Math.cos(SUN_ANGLE), Math.sin(SUN_ANGLE), -0.39 * Math.cos(SUN_ANGLE)).multiplyScalar(365);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
Object.assign(sun.shadow.camera, { left: -140, right: 140, top: 140, bottom: -140, near: 50, far: 700 });
sun.shadow.radius = 4;
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.05;
scene.add(sun);
scene.add(new THREE.AmbientLight(0xffffff, AMBIENT));
const fill = new THREE.DirectionalLight(0xffffff, 0.4);   // 반대쪽(오른쪽 아래)의 약한 흰 보조광. 조명은 모두 흰색입니다.
fill.position.set(260, 120, 130);
scene.add(fill);

// 메모패드 전체(표지 아래면이 y=0). 쌓인 속지 두께만큼 띄워 바닥에 놓습니다.
const pad = new THREE.Group();
const stack = PAGES.length * (PAGE_T + PAGE_GAP);
pad.position.y = stack;
pad.rotation.y = YAW;
scene.add(pad);

// 속지: 구멍 뚫린 둥근 종이. 각 장은 구멍 중심을 축으로 도는 받침(pivot)에 붙습니다.
const pageShape = new THREE.Shape().absarc(0, 0, PAGE_R, 0, Math.PI * 2, false);
const hole = new THREE.Path().absarc(0, -HOLE.z, HOLE_R, 0, Math.PI * 2, true);
pageShape.holes.push(hole);
const pageGeo = new THREE.ExtrudeGeometry(pageShape, { depth: PAGE_T, bevelEnabled: false, curveSegments: 96 });
pageGeo.rotateX(-Math.PI / 2);                        // 종이를 바닥과 나란히(구멍이 뒤쪽 z=-40)
pageGeo.translate(-HOLE.x, 0, -HOLE.z);              // 구멍 중심이 받침의 원점에 오도록
const pages = PAGES.map((color, i) => {
  const grey = color === '#3f3f3f' || color === '#7a7a78' || color === '#6d6d6b';
  // 크림색 속지는 장마다 색을 아주 조금씩 다르게, 종이 옆면(두께)은 한 톤 어둡게 해서 펼쳤을 때 장의 경계가 보이게 합니다.
  const face = new THREE.Color(color);
  if (!grey) face.offsetHSL(0, 0, (i % 2 ? -1 : 1) * 0.012 - i * 0.004);   // 아래 장일수록 살짝 어둡게(겹친 그늘)
  const mat = new THREE.MeshStandardMaterial({ color: face, roughness: grey ? 0.75 : 0.92, metalness: 0, envMapIntensity: 0.35 });
  const edge = new THREE.MeshStandardMaterial({ color: face.clone().multiplyScalar(grey ? 0.75 : 0.6), roughness: 0.95, metalness: 0 });
  const mesh = new THREE.Mesh(pageGeo, [mat, edge]);
  mesh.castShadow = mesh.receiveShadow = true;
  const pivot = new THREE.Group();
  pivot.position.set(HOLE.x, -(i + 1) * (PAGE_T + PAGE_GAP), HOLE.z);
  pivot.add(mesh);
  pad.add(pivot);
  // 펼쳤을 때의 각도: 아래로 갈수록 많이 돌고, 장마다 조금씩 어긋나게.
  const t = Math.pow((i + 1) / PAGES.length, FAN_SPREAD);
  return { pivot, angle: 0, target: t * FAN_MAX * (1 + 0.04 * Math.sin(i * 2.3)), tau: 120 + i * 14 };
});

// 스틸 와이어 링: 여섯 가닥을 꼰 와이어가 구멍을 지나 표지 위로 나온 뒤, 완만하게 내려와 바닥에 놓였다가 속지 밑으로 들어갑니다.
const WIRE = {
  radius: 24.1,           // 고리 가운데 선의 반지름(mm). 굵기를 더한 바깥 지름이 실제 치수 50mm(노트 지름 100mm의 절반)입니다
  lean: 0.12,             // 고리가 놓인 방향: 0이면 화면 바로 위, 클수록 오른쪽으로 기웁니다
  thick: 0.9,             // 와이어 반지름(mm)
  turns: 18,              // 꼬임 수
  clasp: 146,             // 잠금 부속의 자리(구멍에서 오른쪽으로 고리를 따라 잰 각도)
};
// 고리를 따라가는 높이: [구멍에서 잰 각도, 표지 아래면 기준 높이(mm)]. 펼친 속지를 뚫지 않도록 맞춘 값입니다.
const WIRE_HEIGHT = [[-13, -12.4], [13, 7.2], [32, 6.6], [48, 1.8], [64, -1], [80, -3], [104, -5.3], [128, -7.1], [150, -8.5], [175, -9], [240, -10.3], [296, -10.4], [312, -12.4], [347, -12.4]];
const wireHeight = a => {
  const at = v => { const k = Math.max(1, WIRE_HEIGHT.findIndex(p => p[0] >= v)), [a0, y0] = WIRE_HEIGHT[k - 1], [a1, y1] = WIRE_HEIGHT[k]; return y0 + (y1 - y0) * (v - a0) / (a1 - a0); };
  let sum = 0;
  for (let d = -4; d <= 4; d++) sum += at(((a + d + 13 + 720) % 360) - 13);   // 앞뒤를 평균 내어 꺾이는 곳을 둥글립니다.
  return sum / 9;
};
const wireOut = new THREE.Vector3(WIRE.lean, 0, -1).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), -YAW);
const wireSide = new THREE.Vector3(-wireOut.z, 0, wireOut.x);
const wirePoint = a => {
  const t = THREE.MathUtils.degToRad(a);
  return new THREE.Vector3(HOLE.x, wireHeight(a), HOLE.z).addScaledVector(wireSide, WIRE.radius * Math.sin(t)).addScaledVector(wireOut, WIRE.radius * (1 - Math.cos(t)));
};
const wireCurve = new THREE.CatmullRomCurve3(Array.from({ length: 180 }, (_, i) => wirePoint(i * 2)), true);
// 스틸 재질: 회색 방에 띠조명 두 줄을 켠 반사 환경을 링에만 씁니다. 중간 회색 바탕에 좁고 밝은 반사가 생겨 금속으로 보입니다.
const steelRoom = new THREE.Scene();
steelRoom.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), [0x2c2d30, 0xa2a4a8, 0xaaacb0, 0x1c1d1f, 0x3a3b3e, 0x8a8c90].map(c => wall(c, 1))));
const strip = (w, h, gain, x, y, z) => {
  const lamp = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(gain), side: THREE.DoubleSide }));
  lamp.position.set(x, y, z); lamp.lookAt(0, 0, 0); steelRoom.add(lamp);
};
strip(1.6, 7, 5, -3.2, 3.6, -1.4);   // 왼쪽 위: 주광과 같은 쪽의 밝은 띠
strip(0.7, 6, 2.2, 3.6, 2.6, 1.6);   // 오른쪽 아래: 가장자리에 도는 약한 띠
const steel = new THREE.MeshStandardMaterial({
  color: 0xc0c3c7,
  metalness: 1, roughness: 0.24, envMap: pmrem.fromScene(steelRoom, 0.01).texture, envMapIntensity: 2.6,   // 클수록 밝은 은회색
});
// 꼰 가닥: 가운데 심 하나와 그 둘레를 나선으로 도는 여섯 가닥.
function strandGeometry(offset, radius, phase) {
  const along = 1000, around = 8, position = [], normal = [], index = [];
  const T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), O = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < along; i++) {
    const u = i / along, twist = phase + u * WIRE.turns * Math.PI * 2;
    wireCurve.getPoint(u, P); wireCurve.getTangent(u, T);
    A.crossVectors(T, up).normalize(); B.crossVectors(A, T);
    P.addScaledVector(A, Math.cos(twist) * offset).addScaledVector(B, Math.sin(twist) * offset);
    for (let k = 0; k < around; k++) {
      const w = k / around * Math.PI * 2;
      O.copy(A).multiplyScalar(Math.cos(w)).addScaledVector(B, Math.sin(w));
      position.push(P.x + O.x * radius, P.y + O.y * radius, P.z + O.z * radius); normal.push(O.x, O.y, O.z);
      const a = i * around + k, b = i * around + (k + 1) % around, c = ((i + 1) % along) * around + k, d = ((i + 1) % along) * around + (k + 1) % around;
      index.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geo.setIndex(index);
  return geo;
}
const wire = new THREE.Group();
const strand = WIRE.thick * 0.36;
wire.add(new THREE.Mesh(strandGeometry(0, strand, 0), steel));
for (let k = 0; k < 6; k++) wire.add(new THREE.Mesh(strandGeometry(WIRE.thick - strand, strand, k * Math.PI / 3), steel));
// 잠금 부속: 가운데는 빗금 무늬(널링)를 새긴 돌림 통, 양 끝은 매끈한 통.
const clasp = new THREE.Group();
const barrel = new THREE.CylinderGeometry(2.75, 2.75, 7, 144, 56, true), spots = barrel.attributes.position;
for (let i = 0; i < spots.count; i++) {
  const x = spots.getX(i), y = spots.getY(i), z = spots.getZ(i), w = Math.atan2(z, x) * 9, v = y * 3.3;
  const cut = Math.min(Math.abs(Math.sin(w + v)), Math.abs(Math.sin(w - v))), k = 1 - 0.09 * (1 - Math.min(1, cut * 2)) - (Math.abs(y) > 3.3 ? 0.06 : 0);
  spots.setXYZ(i, x * k, y, z * k);
}
barrel.computeVertexNormals();
clasp.add(new THREE.Mesh(barrel, steel));
const sleeve = new THREE.LatheGeometry([[0, -6.9], [1.9, -6.9], [2.2, -6.6], [2.2, -3.7], [1.9, -3.5], [1.9, 3.5], [2.2, 3.7], [2.2, 6.6], [1.9, 6.9], [0, 6.9]].map(p => new THREE.Vector2(...p)), 48);
clasp.add(new THREE.Mesh(toCreasedNormals(sleeve, 0.6), steel));
clasp.position.copy(wirePoint(WIRE.clasp)).lerp(new THREE.Vector3(HOLE.x, wireHeight(WIRE.clasp), HOLE.z).addScaledVector(wireOut, WIRE.radius), 0.02);   // 곧은 통이 휜 와이어의 가운데에 오도록 살짝 안쪽으로
clasp.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), wirePoint(WIRE.clasp + 6).sub(wirePoint(WIRE.clasp - 6)).normalize());
wire.add(clasp);
wire.traverse(part => { if (part.isMesh) part.castShadow = part.receiveShadow = true; });
pad.add(wire);

// 표지(STL): 정수로 줄여 담은 꼭짓점과 삼각형 번호를 읽어 그립니다.
let ready = false;
fetch('assets/models/niche-cover.bin').then(r => r.arrayBuffer()).then(buffer => {
  const head = new Uint32Array(buffer, 0, 2), nv = head[0], nt = head[1];
  const q = new Int16Array(buffer, 8, nv * 3);
  const index = new Uint32Array(buffer.slice(8 + nv * 6, 8 + nv * 6 + nt * 12));
  const position = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) {
    // STL은 z가 위쪽 → 화면에서는 y가 위쪽. STL의 y(구멍 쪽 +40)는 뒤쪽(-z)으로.
    const x = q[i * 3] / 32767 * 50, y = q[i * 3 + 1] / 32767 * 50, z = q[i * 3 + 2] / 32767 * 12.5;
    position.set([x, z, -y], i * 3);
  }
  let geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo = toCreasedNormals(geo, THREE.MathUtils.degToRad(35));   // 물결은 매끈하게, 테두리 모서리는 또렷하게
  const cover = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({
    color: 0xffffff, roughness: 0.7, metalness: 0, envMapIntensity: 0.1,
  }));
  cover.castShadow = cover.receiveShadow = true;
  pad.add(cover);
  ready = true;
  wake();
});

// ── 펼치기 ──
let fan = 0;          // 펼친 정도: 0 접힘 ~ 1 끝까지 펼침
let inDetail = false; // 상세 화면에서 쓰는 중이면 목록 칸의 마우스 올리기에는 반응하지 않습니다.
const phone = () => innerWidth <= 600;
// 마우스가 칸에 0.5초 머물렀을 때만 펼칩니다(지나가기만 하면 반응하지 않음). 람페 칸도 같은 시간입니다(shop/lampe-catalog.js의 HOVER_DELAY).
const HOVER_DELAY = 500;
let hoverTimer = 0;
cell.addEventListener('pointerenter', event => { clearTimeout(hoverTimer); if (event.pointerType === 'mouse' && !phone()) hoverTimer = setTimeout(hover, HOVER_DELAY, true); });
cell.addEventListener('pointerleave', event => { clearTimeout(hoverTimer); if (event.pointerType === 'mouse' && !phone()) hover(false); });
// 키보드(Tab)로 칸에 오면 펼치고, 떠나면 닫습니다. 누르거나 클릭해서 생긴 초점에는 반응하지 않습니다.
cell.addEventListener('focus', () => { if (cell.matches(':focus-visible')) hover(true); });
cell.addEventListener('blur', () => { if (!cell.matches(':hover')) hover(false); });
// 펼쳐진 동안에는 칸 배경도 람페에 불이 켜졌을 때처럼 검정이 됩니다(css/niche.css의 .is-open).
function hover(on) { if (inDetail) return; cell.classList.toggle('is-open', on); setFan(on ? 1 : 0); }
function setFan(value) { fan = Math.min(1, Math.max(0, value)); wake(); }

// ── 그리기: 움직이는 동안과 크기가 바뀔 때만 그립니다. ──
let width = 0, height = 0, running = false, last = 0;
let stage = holder;   // 지금 3D 화면이 놓인 자리
let mmPerPx = 0;      // 0이면 칸 폭에 VIEW_WIDTH(mm)를 담고, 값이 있으면 화면 1px에 담기는 실제 크기(mm)로 맞춥니다(상세 화면).
let viewWidth = VIEW_WIDTH;
function resize() {
  const w = stage.clientWidth, h = stage.clientHeight;
  if (!w || !h || (w === width && h === height)) return;
  width = w; height = h;
  renderer.setSize(w, h, false);
  viewWidth = mmPerPx ? w * mmPerPx : VIEW_WIDTH;
  // 정투영 카메라: 칸 폭에 VIEW_WIDTH(mm)가 들어갑니다. 람페 주사위와 비슷한 크기가 되도록 맞춘 값입니다.
  const halfW = viewWidth / 2, halfH = halfW * h / w;
  Object.assign(camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
  camera.updateProjectionMatrix();
  draw();   // 크기를 바꾸면 그림이 지워지므로 바로 다시 그려 깜빡이지 않게 합니다.
  wake();
}
const watcher = new ResizeObserver(resize);
watcher.observe(holder);
// 3D 화면을 다른 자리로 옮깁니다. to가 없으면 목록 칸으로 돌아옵니다.
function mount(to, scale = 0, density = 0) {   // density: 화면 1px에 그리는 화소 수(0이면 자리에 맞춰 정함)
  watcher.unobserve(stage);
  stage = to || holder; mmPerPx = scale; inDetail = !!to;
  // 넓은 상세 무대는 화소가 많으므로 조금 덜 촘촘하게 그립니다.
  renderer.setPixelRatio(density || (scale ? Math.min((devicePixelRatio || 1) * 1.5, 3) : Math.min((devicePixelRatio || 1) * 2, 4)));
  stage.prepend(renderer.domElement);
  width = height = 0;
  resize();
  watcher.observe(stage);
}

// ── 바닥 그림자(실제 빛의 원리로 계산) ──
// 빛은 점이 아니라 넓은 면이라서, 물체의 낮은 부분이 만든 그림자(제품 바로 옆)는 또렷하고 진하며,
// 높은 부분이 만든 그림자(멀리 뻗은 끝)일수록 경계가 넓게 퍼지고 옅어집니다. 제품을 높이별로 얇게 썰어 층마다 그림자를 구한 뒤 합칩니다.
// 표지는 끝까지, 속지는 놓인 높이만큼만 뻗고, 펼치면 그림자도 함께 펼쳐집니다.
const SHADOW = {
  reach: [36, 20],        // 가장 멀리 뻗는 길이(mm): 오른쪽, 아래
  blur: [0.4, 26],        // 경계가 퍼지는 폭(mm): 제품 바로 옆, 그림자 끝
  dark: [0.38, 0.11],     // 진하기(0~1): 제품 바로 옆, 그림자 끝
  contact: [0.3, 0.7],    // 바닥과 맞닿은 둘레의 가는 그늘: 진하기, 번지는 폭(mm). 폭이 좁아야 제품 윤곽이 또렷합니다
};
const DISCS = PAGES.length + 1;
// 와이어 고리의 그림자: 고리를 짧은 토막으로 나눠, 토막마다 바닥에서 뜬 높이만큼 밀리고 퍼지게 합니다.
const WIRE_DOTS = 60, TOP = stack + 12.1;
const wireDots = Array.from({ length: WIRE_DOTS }, (_, i) => wirePoint(i * 360 / WIRE_DOTS));
const shadowMap = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
const shadowUniforms = {
  uDiscs: { value: Array.from({ length: DISCS }, () => new THREE.Vector3()) },   // 원의 중심(x, z)과 뻗는 비율
  uWire: { value: Array.from({ length: WIRE_DOTS }, (_, i) => new THREE.Vector4(0, 0, 0, Math.abs(i * 360 / WIRE_DOTS - WIRE.clasp) < 14 ? 2.4 : WIRE.thick)) },   // 자리(x, z), 높이(0~1), 굵기
  uView: { value: new THREE.Vector2(1, 1) },
  uReach: { value: new THREE.Vector2(...SHADOW.reach) }, uBlur: { value: new THREE.Vector2(...SHADOW.blur) },
  uDark: { value: new THREE.Vector2(...SHADOW.dark) }, uContact: { value: new THREE.Vector2(...SHADOW.contact) },
};
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
  uniforms: shadowUniforms, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `
    varying vec2 vAt;
    uniform vec3 uDiscs[${DISCS}];
    uniform vec4 uWire[${WIRE_DOTS}];
    uniform vec2 uView, uReach, uBlur, uDark, uContact;
    const float R = ${PAGE_R.toFixed(1)};
    void main() {
      vec2 at = vec2(vAt.x, -vAt.y) * uView * 0.5;   // 바닥 위의 자리(mm)
      float shade = 0.0, near = 1e4;
      for (int i = 0; i < ${DISCS}; i++) {
        vec2 from = at - uDiscs[i].xy;
        near = min(near, length(from) - R);
        // 빛을 받는 쪽(왼쪽 위)과 옆으로는 번지지 않게 해서 제품 윤곽을 또렷하게 둡니다.
        float away = smoothstep(-0.35, 0.75, dot(from, normalize(uReach)) / R);
        for (int k = 0; k <= 20; k++) {
          float t = float(k) / 20.0 * uDiscs[i].z;   // 이 층의 높이(0 바닥 ~ 1 맨 위)
          float soft = mix(uBlur.x, uBlur.y, t);
          float cover = smoothstep(-soft, soft, R - length(from - uReach * t));
          shade = max(shade, away * cover * mix(uDark.x, uDark.y, t));
        }
      }
      for (int i = 0; i < ${WIRE_DOTS}; i++) {
        vec4 a = uWire[i], b = uWire[i == ${WIRE_DOTS - 1} ? 0 : i + 1];
        vec2 p = a.xy + uReach * a.z, along = b.xy + uReach * b.z - p;
        float u = clamp(dot(at - p, along) / max(dot(along, along), 1e-4), 0.0, 1.0);
        float high = mix(a.z, b.z, u), thick = mix(a.w, b.w, u), soft = 0.7 + 16.0 * high;
        float line = 1.0 - smoothstep(max(0.0, thick - soft), thick + soft, length(at - p - along * u));
        shade = max(shade, uDark.x * 1.15 * line * min(1.0, thick * 1.5 / soft));
      }
      float contact = uContact.x * exp(-max(near, 0.0) / uContact.y);
      gl_FragColor = vec4(1.0 - (1.0 - shade) * (1.0 - contact), 0.0, 0.0, 1.0);
    }`,
}));
quad.frustumCulled = false;
const shadowScene = new THREE.Scene().add(quad);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({
  uniforms: { uMap: { value: shadowMap.texture } }, transparent: true, depthWrite: false,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  // 아주 옅은 잡티를 섞어, 넓게 번지는 부분에 계단 무늬(띠)가 생기지 않게 합니다.
  fragmentShader: `
    varying vec2 vUv; uniform sampler2D uMap;
    void main() {
      float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
      gl_FragColor = vec4(vec3(0.0), max(0.0, texture2D(uMap, vUv).r + grain / 255.0));
    }`,
}));
ground.rotation.x = -Math.PI / 2;
scene.add(ground);
const spot = new THREE.Vector3();
let rolling = false;   // 굴러가는 동안에는 그림자를 절반 크기로 계산해 가볍게 그립니다.
function updateGroundShadow() {
  const tall = viewWidth * height / width, w = Math.min(mmPerPx && !rolling ? 1024 : 512, Math.round(width * 1.5)), h = Math.round(w * height / width);
  if (shadowMap.width !== w || shadowMap.height !== h) shadowMap.setSize(w, h);
  ground.scale.set(viewWidth, tall, 1);
  shadowUniforms.uView.value.set(viewWidth, tall);
  pad.updateMatrixWorld(true);
  pad.localToWorld(spot.set(0, 0, 0)); shadowUniforms.uDiscs.value[0].set(spot.x, spot.z, 1);
  pages.forEach((page, i) => {
    page.pivot.localToWorld(spot.set(0, 0, -HOLE.z));
    shadowUniforms.uDiscs.value[i + 1].set(spot.x, spot.z, 0.72 * (1 - i / PAGES.length));   // 아래 장일수록 바닥에 가까워 짧게
  });
  wireDots.forEach((dot, i) => {
    pad.localToWorld(spot.copy(dot));
    const w = shadowUniforms.uWire.value[i]; w.x = spot.x; w.y = spot.z; w.z = Math.max(0, spot.y - WIRE.thick) / TOP;
  });
  renderer.setRenderTarget(shadowMap);
  renderer.render(shadowScene, camera);
  renderer.setRenderTarget(null);
}

// ── 바람 소리: 노트가 구르거나 속지가 펼쳐질 때 낮게 깔립니다(음원 파일 없이 만들어 냄). ──
// 빠르게 움직일수록 조금 커지고 밝아지며, 멈추면 천천히 잦아듭니다.
const WIND = {
  volume: 0.28,           // 전체 크기(0이면 소리 없음)
  tone: [130, 360],       // 소리의 높이(Hz): 느릴 때, 빠를 때. 작을수록 낮고 어둡게 깔립니다
  rise: 0.13, fall: 0.42, // 불어 오르는 시간, 잦아드는 시간(초)
  roll: 9, fan: 2.2,      // 바람이 충분히 부는 빠르기(초당 라디안): 구를 때, 속지가 펼쳐질 때. 작을수록 쉽게 커집니다
};
let wind = null;
const speeds = { roll: 0, fan: 0 }, speedAt = { roll: 0, fan: 0 };
function makeWind(audio) {
  // 낮은 소리가 많은 잡음. 앞뒤를 겹쳐 이어서 되풀이되는 이음매가 들리지 않습니다.
  const rate = audio.sampleRate, size = rate * 6, lap = rate, raw = new Float32Array(size + lap);
  let low = 0;
  for (let i = 0; i < raw.length; i++) { low = low * 0.985 + (Math.random() * 2 - 1) * 0.12; raw[i] = low; }
  const buffer = audio.createBuffer(1, size, rate), out = buffer.getChannelData(0);
  for (let i = 0; i < size; i++) { const k = i / lap; out[i] = i < lap ? raw[i] * Math.sqrt(k) + raw[size + i] * Math.sqrt(1 - k) : raw[i]; }
  const source = audio.createBufferSource(), cut = audio.createBiquadFilter(), soft = audio.createBiquadFilter(), thin = audio.createBiquadFilter(), gain = audio.createGain();
  source.buffer = buffer; source.loop = true;
  cut.type = soft.type = 'lowpass'; cut.Q.value = 0.9; soft.Q.value = 0.3;
  thin.type = 'highpass'; thin.frequency.value = 95; thin.Q.value = 0.5;   // '웅' 하는 아주 낮은 울림은 걷어 냅니다.
  cut.frequency.value = WIND.tone[0]; soft.frequency.value = 900;
  gain.gain.value = 0;
  // 바람결: 크기가 아주 느리게 일렁입니다.
  const sway = audio.createGain(), wave = audio.createOscillator(), depth = audio.createGain();
  wave.frequency.value = 0.9; depth.gain.value = 0.22;
  wave.connect(depth).connect(sway.gain);
  source.connect(thin).connect(cut).connect(soft).connect(sway).connect(gain).connect(audio.destination);
  source.start(0, Math.random() * 5); wave.start();
  return { audio, cut, gain };
}
// 브라우저는 사람이 한 번 누른 뒤에만 소리를 허락하므로, 그 전에는 조용히 움직입니다.
function wakeAudio() { try { ensureDiceAudio(); } catch (_) {} }
for (const type of ['touchend', 'click']) addEventListener(type, () => { if (!diceAudio || diceAudio.state !== 'running') wakeAudio(); }, { capture: true, passive: true });
function blow(kind, speed) {
  const now = performance.now();
  speeds[kind] = speed; speedAt[kind] = now;
  const force = ['roll', 'fan'].reduce((sum, name) => sum + (now - speedAt[name] < 80 ? speeds[name] / WIND[name] : 0), 0);
  if (force < 0.02 || !WIND.volume || document.hidden) return;
  if (typeof diceAudio === 'undefined' || !diceAudio) { if (navigator.userActivation?.hasBeenActive) wakeAudio(); return; }
  if (diceAudio.state !== 'running') return;
  wind ||= makeWind(diceAudio);
  const level = 1 - Math.exp(-force), at = wind.audio.currentTime;
  // 이어서 움직이면 다음 프레임이 이 예약을 바꾸고, 움직임이 끝나면 예약해 둔 대로 저절로 잦아듭니다.
  for (const [param, goal, rest] of [[wind.gain.gain, WIND.volume * level, 0], [wind.cut.frequency, WIND.tone[0] + (WIND.tone[1] - WIND.tone[0]) * level, WIND.tone[0]]]) {
    param.cancelScheduledValues(at);
    param.setTargetAtTime(goal, at, WIND.rise);
    param.setTargetAtTime(rest, at + 0.07, WIND.fall);
  }
}

function draw() { if (width && height && ready) { updateGroundShadow(); renderer.render(scene, camera); } }
function wake() {
  if (running) return;
  running = true; last = performance.now();
  requestAnimationFrame(frame);
}
function frame(now) {
  const dt = Math.min(now - last, 60); last = now;
  let moving = false, fastest = 0;
  for (const page of pages) {
    const before = page.angle;
    const goal = page.target * fan;
    page.angle += (goal - page.angle) * (1 - Math.exp(-dt / page.tau));
    if (Math.abs(goal - page.angle) > 1e-4) moving = true; else page.angle = goal;
    page.pivot.rotation.y = page.angle;
    fastest = Math.max(fastest, Math.abs(page.angle - before));
  }
  if (dt > 0) blow('fan', fastest / dt * 1000);
  // 펼친 부채가 칸 가운데에 오도록 메모패드를 살짝 왼쪽으로 옮깁니다.
  const spread = pages[pages.length - 1].angle / FAN_MAX;
  pad.position.x = -30 * spread;
  pad.position.z = DOWN + 18 * spread;
  draw();
  if (moving || !ready) requestAnimationFrame(frame); else running = false;
}
resize();
// 노트를 바퀴처럼 돌립니다(랜딩에서 굴러갈 때). 라디안, 화면에서 시계 방향이 +
let turnedAt = 0, turned = 0;
function turn(angle, moving = false) {
  const now = performance.now(), dt = now - turnedAt;
  if (moving && dt > 2 && dt < 120) blow('roll', Math.abs(angle - turned) / dt * 1000);
  turnedAt = now; turned = angle;
  rolling = moving; pad.rotation.y = YAW - angle; if (!running) draw();
}
// 상세 화면(shop/niche-detail.js)과 랜딩(landing/duo.js)이 쓰는 조작
export const nicheView = { cell, holder, VIEW_WIDTH, mount, setFan, turn };
