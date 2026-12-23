// 주사위의 재질: Memo 화면의 흑백 툰 재질과, Shop·랜딩의 실물 재질(빛나는 아크릴 패널).
import * as THREE from 'three';

const TOON_STEPS = (() => {
  const texture = new THREE.DataTexture(new Uint8Array([90, 255]), 2, 1, THREE.RedFormat);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
})();
export const TOON_BODY = new THREE.MeshToonMaterial({ color: 0xffffff, gradientMap: TOON_STEPS });
// 숫자 눈(파인 홈): 평평한 면과 달리 홈 안쪽은 표면이 기울어 있으므로, 기운 부분을 검은 선으로 칠해 눈을 또렷하게 합니다.
// ENGRAVE_EDGE를 낮추면 선이 가늘어지고, 높이면 두꺼워집니다(0~1, 1에 가까울수록 두꺼움).
const ENGRAVE_EDGE = 0.985;
TOON_BODY.onBeforeCompile = shader => {
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vObjectNormal;')
    .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvObjectNormal = objectNormal;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vObjectNormal;')
    .replace('#include <opaque_fragment>', `#include <opaque_fragment>
      vec3 axis = abs(normalize(vObjectNormal));
      if (max(axis.x, max(axis.y, axis.z)) < ${ENGRAVE_EDGE.toFixed(4)}) gl_FragColor.rgb = vec3(0.0);`);
};
export const TOON_INK = new THREE.MeshBasicMaterial({ color: 0x000000 });
// 바깥 테두리: 뒤에서 비치는 빛이 가장자리에 맺힌 것처럼 흰 선을 두릅니다.
export const OUTLINE = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide });
// Shop 화면의 패널: 속에 은은한 광원이 든 반투명 무광 아크릴.
// - 패널 가운데가 가장 밝고 가장자리로 갈수록 어두워지는 빛(자체발광 그라데이션)
// - 가장자리로 갈수록 따뜻한 베이지·토프빛으로 가라앉아, 속이 깊이 비치는 듯한 느낌(실제로 비치면 안쪽 뼈대가 어지럽게 보여 무광으로 막아 둡니다)
// - 빛을 덜 받는 면도 회색으로 죽지 않도록, 속에서 투과된 따뜻한 빛이 패널 전체에 깔려 있습니다
// - 패널 둘레에는 속의 빛이 새어 나오는 얇은 테두리 빛
// - 표면에는 은은한 서리 낀 듯한 노이즈
// - 파인 눈은 패널과 같은 밀도의 재질이라 더 밝게 빛나지 않음(눈은 홈의 입체 음영으로만 보임)
// 패널은 반지름 약 54mm, 윗면은 중심에서 약 60.5mm, 눈의 바닥은 약 55.5mm에 있습니다(모델 기준, 미터 단위).
const PANEL_RADIUS = 0.054;
export const ACRYLIC = new THREE.MeshPhysicalMaterial({
  color: 0xece2d6, roughness: 0.85, envMapIntensity: 0.45,
  emissive: 0xffe4c8, emissiveIntensity: 1,
  sheen: 0.35, sheenColor: 0xfff1e2, sheenRoughness: 0.85,
});
// 밝기 단계(0: 윗면 1 → 1: 윗면 6). 숫자가 클수록 빛이 세지고 패널이 더 투명하게 빛을 통과시키는 것처럼 보입니다.
export const GLOW_LEVEL = { value: 0 };
// 윗면 3~6에서 주사위 밝기만 낮추는 양(단계 단위). 배경 밝기에는 영향 없음
export const DICE_DIM_ABOVE_TWO = 0.1;
// 윗면 1(조명 꺼짐) 모습의 정도: 1이면 꺼진 제품 사진처럼 미색 아이보리 패널 + 새틴 금속, 윗면 2 이상은 0.
export const OFF_LOOK = { value: 0 };
const OFF_IVORY = [0.88, 0.85, 0.78];   // 꺼졌을 때 패널 바탕색(미색)
const OFF_GLOW = 0.22;                  // 꺼졌을 때 남기는 패널 빛(밝기 유지용, 색은 중성 미색)
export const OFF_STEEL_ROUGHNESS = 0.62, OFF_STEEL_SHINE = 1.0;   // 꺼졌을 때 새틴 금속: 거칠기 ↑, 반사 ↓
// 꺼졌을 때 패널의 반투명 아크릴 느낌(서리 낀 유리처럼). 0이면 지금처럼 불투명.
//  milk: 우윳빛으로 밝고 부드럽게, rim: 얇은 가장자리로 빛이 비쳐 밝아짐, seeThrough: 중앙의 약한 비침(0~1), 가장자리는 더 불투명
// B-1: 밝은 중앙, 옅은 회색 가장자리, 약한 비침. 윗면 1에서만 적용.
export const OFF_FROST = { milk: 1, rim: 0.06, seeThrough: 0.055 };
export const FROST_MILK = { value: 0 }, FROST_RIM = { value: 0 }, FROST_SEE = { value: 0 };
// 제품 목록의 실사 렌더: 파인 눈 속을 살구빛으로 살짝 가라앉힙니다(0이면 끔).
export const PIT_WARM = { value: 0 };
// 제품 목록에서 불이 켜진 모습(마우스를 올려 굴린 뒤)의 정도: 검은 배경 위에서 패널이 금빛으로 빛나고, 속 전구가 비치는 자리는 하얗게 뜨겁습니다.
export const CATALOG_LIT = { value: 0 };
// 휴대폰 큰 칸 상세 화면에서 불 켠 모습의 밝기 배율: 윗면 1·2는 1(지금 밝기), 3 → 6으로 갈수록 속 광원이 점점 밝아집니다.
export const LAMP_BOOST = { value: 1 };
export const LAMP_BOOST_TOP = 1.8;
// 주광의 방향(월드 기준, js/dice/look.js가 매 프레임 채움): 파인 눈의 벽에 빛 방향에 맞는 음영을 넣는 데 씁니다.
export const SUN_DIR = { value: new THREE.Vector3(0, 1, 0) };
// 파인 눈 음영의 세기: shadow는 빛을 등진 벽이 어두워지는 정도, floor는 눈 바닥이 살짝 가라앉는 정도(0이면 끔)
const PIT_SHADE = { shadow: 0.38, lit: 0.06, floor: 0.07 };   // 윗면 6의 밝기(윗면 2의 몇 배인지)
ACRYLIC.onBeforeCompile = shader => {
  shader.uniforms.uGlowLevel = GLOW_LEVEL;
  shader.uniforms.uOff = OFF_LOOK;
  shader.uniforms.uFrostMilk = FROST_MILK;
  shader.uniforms.uFrostRim = FROST_RIM;
  shader.uniforms.uFrostSee = FROST_SEE;
  shader.uniforms.uPitWarm = PIT_WARM;
  shader.uniforms.uCatalogLit = CATALOG_LIT;
  shader.uniforms.uLampBoost = LAMP_BOOST;
  shader.uniforms.uSunDir = SUN_DIR;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vObjectNormal;\nvarying vec3 vObjectPosition;\nvarying vec2 vLampOffset;\nvarying vec3 vWorldNormal;\nvarying vec3 vWorldFace;')
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      vObjectNormal = objectNormal;
      vObjectPosition = position;
      // 이 점이 속한 패널의 바깥 방향(가장 멀리 뻗은 축)과 점의 법선을 월드 기준으로 넘깁니다.
      vec3 reachV = abs(position);
      vec3 faceV = reachV.x > reachV.y && reachV.x > reachV.z ? vec3(sign(position.x), 0.0, 0.0) : reachV.y > reachV.z ? vec3(0.0, sign(position.y), 0.0) : vec3(0.0, 0.0, sign(position.z));
      vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);
      vWorldFace = normalize(mat3(modelMatrix) * faceV);`)
    // 화면에서 주사위 중심(속 전구)까지의 거리(모델 단위): 전구가 패널 너머로 비치는 자리를 정합니다.
    .replace('#include <project_vertex>', '#include <project_vertex>\nvLampOffset = (mvPosition.xy - (modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xy) / length(modelViewMatrix[0].xyz);');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', `#include <common>
      varying vec3 vObjectNormal;
      varying vec3 vObjectPosition;
      varying vec2 vLampOffset;
      varying vec3 vWorldNormal, vWorldFace;
      uniform vec3 uSunDir;
      uniform float uCatalogLit, uLampBoost;
      uniform float uGlowLevel;
      uniform float uOff;
      uniform float uFrostMilk, uFrostRim, uFrostSee, uPitWarm;
      float acrylicHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }`)
    .replace('#include <color_fragment>', `#include <color_fragment>
      vec3 axis = abs(normalize(vObjectNormal));
      vec3 reach = abs(vObjectPosition);
      float wall = 1.0 - smoothstep(${ENGRAVE_EDGE.toFixed(4)} - 0.02, ${ENGRAVE_EDGE.toFixed(4)}, max(axis.x, max(axis.y, axis.z)));
      float floorPit = 1.0 - smoothstep(0.0585, 0.0598, max(reach.x, max(reach.y, reach.z)));
      float pit = max(wall, floorPit);
      // 패널 중심에서 얼마나 떨어졌는지(0: 가운데, 1: 가장자리)
      vec2 across = reach.x > reach.y && reach.x > reach.z ? vObjectPosition.yz : reach.y > reach.z ? vObjectPosition.xz : vObjectPosition.xy;
      float edge = clamp(length(across) / ${PANEL_RADIUS}, 0.0, 1.0);
      float grain = acrylicHash(floor(vObjectPosition * 6000.0));
      diffuseColor.rgb *= 0.92 + 0.14 * grain;
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.74, 0.58), pit * 0.75 * (1.0 - uOff));
      // 밝아질수록(투과도가 오를수록) 가장자리가 덜 가라앉습니다.
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78, 0.69, 0.6), smoothstep(0.35, 1.0, edge) * 0.55 * (1.0 - 0.6 * uGlowLevel) * (1.0 - 0.7 * uOff));
      // 윗면 1(꺼짐): 미색 아이보리 바탕, 눈은 살구빛 대신 살짝 그늘진 같은 색
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${OFF_IVORY.join(", ")}) * (0.97 + 0.06 * grain) * (1.0 - 0.1 * pit), uOff);
      // B-1: 중앙은 은은한 미색, 가장자리는 옅은 웜그레이으로 부드럽게 가라앉음.
      float frostEdge = smoothstep(0.38, 1.0, edge);
      vec3 frostColor = mix(vec3(0.96, 0.935, 0.89), vec3(0.85, 0.825, 0.78), frostEdge);
      frostColor *= (0.992 + 0.016 * grain) * (1.0 - 0.055 * pit);
      diffuseColor.rgb = mix(diffuseColor.rgb, frostColor, uFrostMilk * uOff);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.86, 0.72, 0.58), pit * uPitWarm * uOff);
      // 제품 목록의 실사 렌더(불 꺼짐): 패널 채도를 낮추고 크림빛 쪽으로 모읍니다.
      float catalogOff = uPitWarm * ${(1 / 0.55).toFixed(4)} * uOff;
      vec3 catalogCream = vec3(1.0, 0.965, 0.9) / 0.968;
      diffuseColor.rgb = mix(diffuseColor.rgb, dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722)) * catalogCream, catalogOff * 0.8);
      // 두꺼운 가장자리는 중앙보다 덜 비침. 내부 구조가 선명하게 드러나지 않도록 제한.
      // 상세 화면의 반투명 느낌: 패널 가장자리로 갈수록 은은하게 진해지다가, 가장 바깥 경계에서 다시 밝아집니다.
      // (제품 목록에서는 끔: uPitWarm이 0.55일 때 0)
      float panelDetail = 1.0 - uPitWarm * ${(1 / 0.55).toFixed(4)};
      float panelRim = smoothstep(0.93, 1.0, edge);
      float panelDeep = smoothstep(0.55, 0.93, edge) * (1.0 - panelRim);
      vec3 panelShade = mix(vec3(1.0), mix(vec3(0.85, 0.8, 0.74), vec3(0.86, 0.85, 0.83), uOff), panelDeep * panelDetail) * (1.0 + 0.22 * panelRim * panelDetail);
      diffuseColor.rgb *= panelShade;
      // 불이 켜졌을 때도 같은 만큼 비칩니다(제품 목록에서는 uFrostSee가 0이라 비치지 않음).
      diffuseColor.a = 1.0 - uFrostSee * (1.0 - 0.55 * frostEdge);
      // 제품 목록의 불 켠 모습: 바깥 빛을 받는 바탕색은 낮추고, 빛은 아래 자체발광이 맡습니다.
      diffuseColor.rgb *= mix(1.0, 0.06, uCatalogLit);
`)
    .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      float glow = (0.2 + 0.12 * uGlowLevel) + pow(1.0 - edge, 1.5 - 0.4 * uGlowLevel) * (0.32 + 0.2 * uGlowLevel) + smoothstep(0.9, 1.0, edge) * (0.18 + 0.1 * uGlowLevel);
      // 밝아져도 하얗게 날아가지 않고 따뜻한 빛으로 남도록, 빛 색을 단계에 따라 살구빛 쪽으로 기울입니다.
      totalEmissiveRadiance *= glow * (0.92 + 0.12 * grain) * mix(vec3(1.0), vec3(1.0, 0.84, 0.66), uGlowLevel);
      // 윗면 1(꺼짐): 빛나는 느낌 없이 고르게 밝은 미색 패널(눈의 빛은 끄고, 패널 빛은 중성 미색으로 약하게)
      totalEmissiveRadiance = mix(totalEmissiveRadiance, vec3(${OFF_IVORY.join(", ")}) * ${OFF_GLOW.toFixed(3)} * (0.75 + 0.25 * (1.0 - edge)) * (1.0 - 0.6 * pit), uOff);
      // B-1의 미색 산란광: 패널 색조만 따뜻하게, 산란광 세기는 유지.
      vec3 frostScatter = vec3(0.96, 0.935, 0.89) * ${OFF_GLOW.toFixed(3)} * (1.0 - 0.12 * frostEdge) * (1.0 - 0.35 * pit);
      totalEmissiveRadiance = mix(totalEmissiveRadiance, frostScatter, uFrostMilk * uOff);
      // 얇은 가장자리로 빛이 비쳐 은은하게 밝아짐(꺼졌을 때만)
      totalEmissiveRadiance += vec3(1.0, 0.98, 0.95) * uFrostRim * uOff * smoothstep(0.55, 1.0, edge) * 0.35;
      totalEmissiveRadiance *= panelShade;
      // 제품 목록(불 꺼짐): 패널 빛도 같은 크림빛으로 채도를 낮춥니다.
      totalEmissiveRadiance = mix(totalEmissiveRadiance, dot(totalEmissiveRadiance, vec3(0.2126, 0.7152, 0.0722)) * catalogCream, catalogOff * 0.8);
      // 제품 목록의 불 켠 모습(제품 사진 기준): 패널 가장자리는 짙은 호박색, 안쪽은 금빛,
      // 속 전구가 비치는 자리(화면에서 주사위 중심 쪽)는 하얗게 달아오릅니다. 패널 둘레에는 얇은 빛 테가 돕니다.
      float lampBody = 1.0 - smoothstep(0.2, 1.0, edge);
      float lampReach = length(vLampOffset) / 0.06;
      float lampHot = exp(-lampReach * lampReach * 6.5), lampWarm = exp(-lampReach * lampReach * 2.6);
      vec3 lamp = mix(vec3(0.19, 0.08, 0.022), vec3(0.56, 0.26, 0.07), lampBody);
      lamp = mix(lamp, vec3(1.0, 0.6, 0.2), lampWarm * (0.25 + 0.6 * lampBody));
      lamp = mix(lamp, vec3(1.5, 1.3, 0.8), lampHot * (0.35 + 0.65 * lampBody));
      lamp += vec3(0.2, 0.13, 0.05) * smoothstep(0.9, 1.0, edge);
      lamp *= (0.95 + 0.1 * grain) * (0.78 + 0.4 * uGlowLevel);
      // 불 켠 모습의 채도를 낮춰 크림빛에 가깝게 합니다(0이면 원래 금빛, 1이면 완전한 크림빛).
      lamp = mix(lamp, dot(lamp, vec3(0.2126, 0.7152, 0.0722)) * catalogCream, 0.4);
      // 불 켠 모습 전체 밝기(1이면 원래 밝기).
      lamp *= 1.4 * uLampBoost;
      totalEmissiveRadiance = mix(totalEmissiveRadiance, lamp, uCatalogLit);`)
    // 파인 눈의 입체 음영(패널 밝기는 그대로): 빛 쪽 벽은 그늘지고(오목하니까), 반대쪽 벽은 살짝 밝게, 바닥은 아주 조금 가라앉힙니다.
    .replace('#include <opaque_fragment>', `
      vec3 wallSide = vWorldNormal - vWorldFace * dot(vWorldNormal, vWorldFace);
      vec3 sunSide = uSunDir - vWorldFace * dot(uSunDir, vWorldFace);
      float facing = length(wallSide) > 1e-4 && length(sunSide) > 1e-4 ? dot(normalize(wallSide), normalize(sunSide)) : 0.0;
      float pitShade = 1.0 + wall * (facing < 0.0 ? ${PIT_SHADE.shadow.toFixed(3)} * facing : ${PIT_SHADE.lit.toFixed(3)} * facing) - floorPit * (1.0 - wall) * ${PIT_SHADE.floor.toFixed(3)};
      outgoingLight *= mix(1.0, pitShade, 1.0 - 0.5 * uCatalogLit);   // 불 켠 모습에서는 절반 세기
      #include <opaque_fragment>`);
};
