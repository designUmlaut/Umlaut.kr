// Niche 니체: 제품 목록의 두 번째 칸에 그리는 링 제본 메모패드(3D, 배경 없음).
// - 표지는 memopad_cover_B.stl(지름 100mm, 물결 무늬 돔)을 줄여 담은 assets/models/niche-cover.bin을 씁니다.
// - 속지는 지름 100mm 둥근 종이(크림색·흰색·회색 카드)를 겹쳐 쌓고, 표지 위쪽 구멍(지름 12mm)으로 금속 링을 꿰었습니다.
// - 데스크톱은 칸에 마우스를 올리면, 휴대폰은 칸을 누르면 속지가 링을 축으로 부채꼴처럼 펼쳐집니다.
import * as THREE from 'three';
import { toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

const cell = document.getElementById('catalogNiche');
const holder = cell && cell.querySelector('.niche-view');
if (holder) {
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
  // 람페 목록 렌더(dice3d.js의 STUDIO_ENV)와 같은 촬영 스튜디오: 밝은 왼쪽 벽·천장, 어두운 오른쪽 벽. 금속 링의 반사 명암이 람페의 금속과 같아집니다.
  const studio = new THREE.Scene();
  const wall = (color, gain) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(gain), side: THREE.BackSide });
  studio.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), [
    wall(0x33312f, 1), wall(0xffffff, 1.0), wall(0xf2efea, 0.9), wall(0xffffff, 0.82), wall(0xa9a6a1, 1), wall(0x6f6c68, 1),
  ]));
  scene.environment = pmrem.fromScene(studio, 0.03).texture;

  // 정면 Top 뷰: 바로 위에서 내려다보는 정투영 카메라(원근 없음). 화면 위쪽이 메모패드의 뒤쪽(구멍 쪽)입니다.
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

  // 금속 링: 구멍을 지나 뒤쪽으로 비스듬히 누운 고리.
  const RING_R = 10.5, RING_TILT = THREE.MathUtils.degToRad(48);
  const ringY = -stack / 2 + 2;
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(RING_R, 0.75, 20, 120),
    new THREE.MeshStandardMaterial({ color: 0xb9b9b9, metalness: 1, roughness: 0.28 })
  );
  ring.rotation.y = Math.PI / 2;                        // 고리 면이 앞뒤(구멍 방향)로 서도록
  ring.position.set(HOLE.x, ringY + RING_R * Math.sin(RING_TILT), HOLE.z - RING_R * Math.cos(RING_TILT));
  ring.castShadow = true;
  pad.add(ring);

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
  let open = false;
  const phone = () => innerWidth <= 600;
  cell.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse' && !phone()) setOpen(true); });
  cell.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse' && !phone()) setOpen(false); });
  cell.addEventListener('click', () => { if (phone() || matchMedia('(hover: none)').matches) setOpen(!open); });
  // 키보드(Tab)로 칸에 오면 펼치고, 떠나면 닫습니다. 누르거나 클릭해서 생긴 초점에는 반응하지 않습니다.
  cell.addEventListener('focus', () => { if (cell.matches(':focus-visible')) setOpen(true); });
  cell.addEventListener('blur', () => { if (!cell.matches(':hover')) setOpen(false); });
  // 펼쳐진 동안에는 칸 배경도 람페에 불이 켜졌을 때처럼 검정이 됩니다(ui-style.css의 .is-open).
  function setOpen(on) { open = on; cell.classList.toggle('is-open', on); wake(); }

  // ── 그리기: 움직이는 동안과 크기가 바뀔 때만 그립니다. ──
  let width = 0, height = 0, running = false, last = 0;
  function resize() {
    const w = holder.clientWidth, h = holder.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    width = w; height = h;
    renderer.setSize(w, h, false);
    // 정투영 카메라: 칸 폭에 VIEW_WIDTH(mm)가 들어갑니다. 람페 주사위와 비슷한 크기가 되도록 맞춘 값입니다.
    const halfW = VIEW_WIDTH / 2, halfH = halfW * h / w;
    Object.assign(camera, { left: -halfW, right: halfW, top: halfH, bottom: -halfH });
    camera.updateProjectionMatrix();
    wake();
  }
  new ResizeObserver(resize).observe(holder);

  // ── 바닥 그림자(실제 빛의 원리로 계산) ──
  // 빛은 점이 아니라 넓은 면이라서, 물체의 낮은 부분이 만든 그림자(제품 바로 옆)는 또렷하고 진하며,
  // 높은 부분이 만든 그림자(멀리 뻗은 끝)일수록 경계가 넓게 퍼지고 옅어집니다. 제품을 높이별로 얇게 썰어 층마다 그림자를 구한 뒤 합칩니다.
  // 표지는 끝까지, 속지는 놓인 높이만큼만 뻗고, 펼치면 그림자도 함께 펼쳐집니다.
  const SHADOW = {
    reach: [36, 20],        // 가장 멀리 뻗는 길이(mm): 오른쪽, 아래
    blur: [1.5, 26],        // 경계가 퍼지는 폭(mm): 제품 바로 옆, 그림자 끝
    dark: [0.38, 0.11],     // 진하기(0~1): 제품 바로 옆, 그림자 끝
    contact: [0.08, 6],     // 바닥과 맞닿은 둘레의 옅은 그늘: 진하기, 번지는 폭(mm)
  };
  const DISCS = PAGES.length + 1;
  const shadowMap = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false });
  const shadowUniforms = {
    uDiscs: { value: Array.from({ length: DISCS }, () => new THREE.Vector3()) },   // 원의 중심(x, z)과 뻗는 비율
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
      uniform vec2 uView, uReach, uBlur, uDark, uContact;
      const float R = ${PAGE_R.toFixed(1)};
      void main() {
        vec2 at = vec2(vAt.x, -vAt.y) * uView * 0.5;   // 바닥 위의 자리(mm)
        float shade = 0.0, near = 1e4;
        for (int i = 0; i < ${DISCS}; i++) {
          vec2 from = at - uDiscs[i].xy;
          near = min(near, length(from) - R);
          for (int k = 0; k <= 20; k++) {
            float t = float(k) / 20.0 * uDiscs[i].z;   // 이 층의 높이(0 바닥 ~ 1 맨 위)
            float soft = mix(uBlur.x, uBlur.y, t);
            float cover = smoothstep(-soft, soft, R - length(from - uReach * t));
            shade = max(shade, cover * mix(uDark.x, uDark.y, t));
          }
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
  function updateGroundShadow() {
    const tall = VIEW_WIDTH * height / width, w = Math.min(512, Math.round(width * 1.5));
    if (shadowMap.width !== w) shadowMap.setSize(w, Math.round(w * height / width));
    ground.scale.set(VIEW_WIDTH, tall, 1);
    shadowUniforms.uView.value.set(VIEW_WIDTH, tall);
    pad.updateMatrixWorld(true);
    pad.localToWorld(spot.set(0, 0, 0)); shadowUniforms.uDiscs.value[0].set(spot.x, spot.z, 1);
    pages.forEach((page, i) => {
      page.pivot.localToWorld(spot.set(0, 0, -HOLE.z));
      shadowUniforms.uDiscs.value[i + 1].set(spot.x, spot.z, 0.72 * (1 - i / PAGES.length));   // 아래 장일수록 바닥에 가까워 짧게
    });
    renderer.setRenderTarget(shadowMap);
    renderer.render(shadowScene, camera);
    renderer.setRenderTarget(null);
  }

  function wake() {
    if (running) return;
    running = true; last = performance.now();
    requestAnimationFrame(frame);
  }
  function frame(now) {
    const dt = Math.min(now - last, 60); last = now;
    let moving = false;
    for (const page of pages) {
      const goal = open ? page.target : 0;
      page.angle += (goal - page.angle) * (1 - Math.exp(-dt / page.tau));
      if (Math.abs(goal - page.angle) > 1e-4) moving = true; else page.angle = goal;
      page.pivot.rotation.y = page.angle;
    }
    // 펼친 부채가 칸 가운데에 오도록 메모패드를 살짝 왼쪽으로 옮깁니다.
    const spread = pages[pages.length - 1].angle / FAN_MAX;
    pad.position.x = -30 * spread;
    pad.position.z = 2 + 18 * spread;
    if (width && height && ready) { updateGroundShadow(); renderer.render(scene, camera); }
    if (moving || !ready) requestAnimationFrame(frame); else running = false;
  }
  resize();
}
