// 주사위 자세 계산: 회전, 윗면 숫자, 화면에서 차지하는 자리.
// 주사위 면의 방향(그리기는 js/dice/의 3D 모델이 맡고, 여기 값은 결과 면과 자세 계산에 씁니다).
const FACE_LAYOUT = [
  { value: 1, rx: (Math.PI / 2), ry: 0, normal: [0, -1, 0] },
  { value: 6, rx: -Math.PI / 2, ry: 0, normal: [0, 1, 0] },
  { value: 2, rx: 0, ry: 0, normal: [0, 0, 1] },
  { value: 5, rx: 0, ry: Math.PI, normal: [0, 0, -1] },
  { value: 3, rx: 0, ry: Math.PI / 2, normal: [1, 0, 0] },
  { value: 4, rx: 0, ry: -Math.PI / 2, normal: [-1, 0, 0] },
];

// p5의 rotateX → rotateY → rotateZ와 같은 행렬 순서.
function rotateVector([x, y, z], rotation = diceRotation) {
  const [rx, ry, rz] = rotation;
  const x1 = x * Math.cos(rz) - y * Math.sin(rz);
  const y1 = x * Math.sin(rz) + y * Math.cos(rz);
  const x2 = x1 * Math.cos(ry) + z * Math.sin(ry);
  const z2 = -x1 * Math.sin(ry) + z * Math.cos(ry);
  return [x2, y1 * Math.cos(rx) - z2 * Math.sin(rx), y1 * Math.sin(rx) + z2 * Math.cos(rx)];
}

function supportHeight() {
  // 회전 중 바닥을 뚫지 않도록 여덟 꼭짓점으로 접지 높이를 계산합니다.
  let lowest = 0;
  const h = DICE_SIZE / 2;
  for (const x of [-h, h]) for (const y of [-h, h]) for (const z of [-h, h]) lowest = Math.max(lowest, rotateVector([x, y, z])[1]);
  return lowest;
}

function getTopFace() {
  return FACE_LAYOUT.reduce((best, face) =>
    rotateVector(face.normal)[1] < rotateVector(best.normal)[1] ? face : best
  ).value;
}

function getDiceScreenBounds() {
  const scale = diceViewScale;
  const horizontal = Math.hypot(380, 760);
  const distance = Math.hypot(horizontal, 510);
  const centerY = FLOOR_Y - DICE_SIZE / 2;
  const points = [];
  const half = DICE_SIZE / 2;
  for (const x of [-half, half]) for (const y of [-half, half]) for (const z of [-half, half]) {
    const v = rotateVector([x, y, z]);
    const px = v[0] + positionX;
    const py = v[1] + FLOOR_Y - supportHeight() - lift - centerY;
    const pz = v[2] + positionZ;
    points.push([
      width / 2 + diceScreenShift[0] + scale * (px * 760 - pz * 380) / horizontal,
      height / 2 + 5 + diceScreenShift[1] + scale * (px * 380 * 510 / (horizontal * distance) + py * horizontal / distance + pz * 760 * 510 / (horizontal * distance))
    ]);
  }
  return { left: Math.min(...points.map(p => p[0])), right: Math.max(...points.map(p => p[0])),
    top: Math.min(...points.map(p => p[1])), bottom: Math.max(...points.map(p => p[1])) };
}

// 90도 단위 자세 중 요청한 면이 실제로 위(-Y)를 향하는 자세만 선택합니다.
function landingRotation(value) {
  const normal = FACE_LAYOUT.find(face => face.value === value).normal;
  const candidates = [];
  const quarter = Math.PI / 2;
  for (let x = 0; x < 4; x++) for (let y = 0; y < 4; y++) for (let z = 0; z < 4; z++) {
    const rotation = [x * quarter, y * quarter, z * quarter];
    if (rotateVector(normal, rotation)[1] < -0.999) candidates.push(rotation);
  }
  return candidates[Math.floor(random(candidates.length))];
}
