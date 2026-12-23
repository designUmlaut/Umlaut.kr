// Shop 바닥(=배경) 셰이더: 방은 기본 배경색(어두운 푸른 회색)이고, 주사위 둘레에만 빛이 퍼집니다.
// 빛의 중심은 화면에 보이는 주사위 중심을 따라가고, 윗면 숫자가 클수록 빛이 닿는 범위가 넓어집니다.
// 주사위 바로 둘레 바닥에는 늘 같은 따뜻한 빛이 밝기 단계만큼 번집니다(바닥 위 거리로 계산해 원근감이 그대로 따라옵니다).
const FLOOR_SIZE = 5000;
const FLOOR_VERT = `
  precision highp float;
  attribute vec3 aPosition;
  uniform mat4 uModelViewMatrix;
  uniform mat4 uProjectionMatrix;
  varying vec2 vFloor;
  void main() {
    vFloor = aPosition.xy;
    gl_Position = uProjectionMatrix * uModelViewMatrix * vec4(aPosition, 1.0);
  }`;
// 랜딩의 람페 그림자: 니체(niche3d.js의 SHADOW)와 같은 원리입니다. 왼쪽 위의 넓은 빛을 받아, 주사위 바로 옆은 또렷하고 진하며
// 오른쪽 아래로 뻗을수록 넓게 퍼지고 옅어집니다. 주사위를 높이별로 썰어 층마다 그림자를 구하므로, 구르거나 들어 올리면 그림자도 함께 바뀝니다.
const LAND_SHADOW = {
  reach: [0.70, 0.46],     // 주사위 맨 위가 만든 그림자가 뻗는 길이(주사위 한 변의 몇 배): 화면 오른쪽, 아래(앞)쪽
  blur: [0.02, 0.44],     // 경계가 퍼지는 폭(한 변의 몇 배): 바닥 바로 옆, 그림자 끝
  dark: [0.42, 0.09],      // 진하기(0~1): 바닥 바로 옆, 그림자 끝
  contact: [0.30, 0.02],   // 바닥과 맞닿은 둘레의 가는 그늘: 진하기, 번지는 폭(한 변의 몇 배)
};
const FLOOR_FRAG = `
  precision highp float;
  varying vec2 vFloor;
  uniform vec2 uResolution, uPoolCenter;
  uniform float uLevel, uFloorSize, uSpillRadius, uPoolRadius, uOff, uCatalog;
  uniform vec2 uDice;
  uniform vec3 uDark, uLight, uWarm;
  uniform float uLand, uDiceSize;
  uniform vec3 uDiceAt, uAxisX, uAxisY, uAxisZ;
  uniform vec2 uReach, uBlur, uDark2, uContact;
  // 모서리가 둥근 주사위 표면까지의 거리(안쪽이 음수)
  float diceDistance(vec3 at) {
    vec3 p = at - uDiceAt;
    float corner = 0.2 * uDiceSize;
    vec3 q = abs(vec3(dot(p, uAxisX), dot(p, uAxisY), dot(p, uAxisZ))) - (0.5 * uDiceSize - corner);
    return length(max(q, 0.0)) + min(max(q.x, max(q.y, q.z)), 0.0) - corner;
  }
  float diceShade(vec2 at) {
    vec2 toward = normalize(uReach), from = at - uDiceAt.xz;
    float high = uDiceAt.y / uDiceSize;
    if (length(from - uReach * high) > uDiceSize * (1.8 + high * 0.6)) return 0.0;
    float away = smoothstep(-0.35, 0.75, dot(from, toward) / (0.5 * uDiceSize));
    float low = max(0.0, uDiceAt.y - 0.86 * uDiceSize), top = uDiceAt.y + 0.86 * uDiceSize, shade = 0.0;
    for (int k = 0; k <= 32; k++) {
      float h = mix(low, top, float(k) / 32.0), t = h / uDiceSize;
      float soft = mix(uBlur.x, uBlur.y, t) * uDiceSize;
      float cover = smoothstep(-soft, soft, -diceDistance(vec3(at.x - uReach.x * t, h, at.y - uReach.y * t)));
      shade = max(shade, away * cover * max(0.03, mix(uDark2.x, uDark2.y, t)));
    }
    float gap = max(diceDistance(vec3(at.x, 1.0, at.y)), 0.0);
    float contact = uContact.x * exp(-gap / (uContact.y * uDiceSize));
    return 1.0 - (1.0 - shade) * (1.0 - contact);
  }
  void main() {
    // 주사위 둘레의 빛 웅덩이: 화면에 보이는 주사위 중심에서 퍼지고, 반지름 밖으로 갈수록 부드럽게 흐려져 기본 배경색으로 이어집니다.
    float dist = length(gl_FragCoord.xy - uPoolCenter) / uPoolRadius;
    float pool = 1.0 - smoothstep(0.15, 1.0, dist);
    // 빛의 세기도 단계에 따라 오릅니다: 윗면 1은 가운데가 은은하게(POOL_PEAK_MIN), 6은 가장 밝게.
    float peak = mix(${POOL_PEAK_MIN.toFixed(3)}, 1.0, uLevel);
    // 윗면 1(uOff = 1)은 조명이 꺼진 상태: 빛 웅덩이·따뜻한 빛 없이 흰 방입니다.
    // 제품 목록(uCatalog = 1)에서 불이 켜지면 배경은 검정이고, 주사위 둘레에만 따뜻한 빛이 아주 옅게 번집니다.
    vec3 poolLight = mix(uLight, uWarm * 0.5, uCatalog);
    vec3 room = mix(mix(uDark, vec3(0.012), uCatalog), poolLight, pool * pool * (3.0 - 2.0 * pool) * peak * mix(1.0, 0.16, uCatalog) * (1.0 - uOff));
    // 주사위 바로 둘레의 따뜻한 빛(바닥 위 거리로 계산해 원근감을 따름)
    float near = length(vFloor * uFloorSize - uDice) / uSpillRadius;
    room = mix(room, uWarm, exp(-near * near) * (0.15 + 0.45 * uLevel) * (1.0 - uOff));
    room = mix(room, uLight, uOff);
    if (uLand > 0.5) {
      // 아주 옅은 잡티를 섞어, 넓게 번지는 부분에 계단 무늬(띠)가 생기지 않게 합니다.
      float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
      room = room * (1.0 - diceShade(vFloor * uFloorSize)) + grain / 255.0;
    }
    gl_FragColor = vec4(room, 1.0);
  }`;
