// p5 바닥(sketch.js)과 3D 주사위(js/dice/)가 함께 쓰는 크기와 상태입니다.
// 일반 스크립트의 최상위 값이라 모듈에서도 이름 그대로 읽고 바꿀 수 있습니다. 여기 없는 주사위 상태는 js/dice/state.js에 있습니다.
const DICE_SIZE = 112;
const FLOOR_Y = 150;
const THROW_DURATION = 2600;
let writingViewProgress = 0;   // Memo에서 기록 화면이 열린 정도(0~1)
// 기록 화면에서 왼쪽 아래로 옮겨 그린 주사위가 시작화면 위치에서 얼마나 이동했는지(px).
let diceScreenShift = [0, 0];
// 바닥과 주사위를 함께 옮기는 화면 이동량(px)과 그 목표값. 목록에서는 람페 칸으로, 상세 화면에서는 패널 옆 공간의 가운데로 옮깁니다.
let shopRoomShift = 0;
let shopRoomGoal = 0;
let shopRoomShiftY = 0, shopRoomGoalY = 0;
// 시작 화면과 Shop 화면 위쪽 띠의 높이(px, 휴대폰은 띠가 없어 0). 주사위 공간은 이 띠 아래만 씁니다.
let topBandHeight = 0;
let topBandProgress = 1;   // 기록 화면에서는 띠가 없어지므로 0으로 옮겨 갑니다.
let sceneDrawn = false;    // p5가 위치를 한 번 계산한 뒤부터 3D 주사위를 그립니다.
// 지금 주사위를 그리는 배율. 휴대폰에서 화면이 열리면 작아집니다(js/dice/도 같은 값을 씁니다).
// 화면 크기에 맞춘 주사위 배율. 3D 주사위가 p5의 첫 프레임보다 먼저 그려질 수 있어 처음부터 실제 값으로 시작합니다.
const viewScaleFor = (w, h) => Math.min(w / 520, h / 760, 1.25);
let diceViewScale = viewScaleFor(innerWidth, innerHeight) || 1;
// 휴대폰(폭 600px 이하)에서는 화면이 열리면 주사위를 이 비율로 줄여 왼쪽 아래 구석에 둡니다.
const PHONE_DOCK_SCALE = .55;
// 이 페이지가 보여 주는 화면. 주소의 ?view=로 정해지고, 화면을 옮기면 index.html이 페이지를 새로 엽니다.
//   landing 첫 화면 · shop 제품 목록과 상세 · (없으면) memo
const VIEW = new URLSearchParams(location.search).get('view');
const LANDING_VIEW = VIEW === 'landing';
const shopMode = LANDING_VIEW || VIEW === 'shop';   // 실물 주사위를 쓰는 화면(랜딩·Shop). Memo는 흑백 툰 주사위입니다.
const LANDING_DICE_SCALE = 1.5;   // 랜딩 페이지의 주사위 크기(제품 상세 화면의 몇 배인지)
// Shop 제품 목록: Shop에 들어오면 먼저 보이고, 람페 칸을 누르면 지금의 제품 상세 화면으로 넘어갑니다.
let shopCatalog = VIEW === 'shop', catalogProgress = shopCatalog ? 1 : 0, catalogScale = 1;
// 휴대폰: 목록에서 람페를 누르면 큰 칸 하나(사진 영역 + 이름·가격 + 인용문)로 보는 상세 화면
let catalogDetail = false;
const CATALOG_DICE = 0.345;   // 목록 칸의 사진 영역 폭에 대한 주사위 한 변의 비율(클수록 큼)
const CATALOG_DETAIL_DICE = 0.32;   // 휴대폰 상세 화면의 큰 칸에서의 비율
// Shop 화면에서 주사위가 안쪽(뒤)으로 갈수록 작아지는 비율. 그림자 크기도 함께 맞춥니다(js/dice/가 정합니다).
let diceDepthScale = 1;
// Shop 주사위의 밝기 단계(0: 윗면 1 → 1: 윗면 6). 밝을수록 방이 어두워지고 바닥에 따뜻한 빛이 번집니다(js/dice/가 정합니다).
let diceGlowLevel = 0;
// 화면에 보이는 주사위 중심(CSS px, 왼쪽 위 기준). js/dice/가 매 프레임 넣어 줍니다. 없으면 화면 가운데.
let diceScreenCenter = null;
// 빛이 닿는 반지름(화면 짧은 변 기준 비율): 윗면 1 → 6
const POOL_RADIUS_MIN = 0.22, POOL_RADIUS_MAX = 0.95;
// 빛 웅덩이 가운데 밝기(어두운 배경색 0 → 밝은 색 1): 윗면 1일 때 값. 6에서는 1
const POOL_PEAK_MIN = 0.35;
// 윗면 1은 조명이 꺼진 상태(turn off). 단계 0(윗면 1) → 1, 단계 0.2(윗면 2) 이상 → 0으로 부드럽게 바뀝니다.
const lightOff = level => 1 - Math.min(1, Math.max(0, level / 0.2)) ** 2 * (3 - 2 * Math.min(1, Math.max(0, level / 0.2)));
let lastHintInk = '';
// Shop 방의 색감(고정)과 주사위 둘레 바닥 빛의 색감(고정). 밝기 단계에 따라 명도만 바뀝니다.
const SHOP_ROOM_HUE = 222, SHOP_ROOM_SAT = 8;
// 제품 목록의 Niche 칸 배경(css/niche.css의 .niche-view)도 이 람페 바닥색을 그대로 씁니다. 여기 값을 바꾸면 두 칸이 함께 바뀝니다.
document.documentElement.style.setProperty('--shop-floor', `hsl(${SHOP_ROOM_HUE} ${SHOP_ROOM_SAT}% 97%)`);
const SHOP_GLOW_HUE = 34, SHOP_GLOW_SAT = 45;
let diceShadow = null;     // 랜딩: 지금 주사위의 자리·자세(js/dice/roll.js가 매 프레임 넣음)
let diceRotation = [0, -Math.PI / 2, 0];
let positionX = 0;
let positionZ = 0;
let lift = 0;
let throwState = null;
// 아이패드처럼 마우스 대신 손가락으로 조작하는 기기인지 확인합니다.
const IS_TOUCH = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
