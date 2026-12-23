// 여러 주사위 모듈이 함께 읽고 바꾸는 값. 어떤 값이 화면 전체를 움직이는지 이 파일 하나에서 볼 수 있습니다.
// (p5 바닥과 함께 쓰는 값은 js/scene/shared.js에 있습니다.)
import * as THREE from 'three';

export const state = {
  // 3D 모델(model.js가 불러와 채웁니다)
  root: null,                 // 굴림 애니메이션이 움직이는 뼈대
  dice: null,                 // 주사위 모델
  diceRadius: 0,              // 주사위 중심에서 가장 먼 표면까지(월드 단위, 원근 크기 1 기준)

  // 자리와 자세
  started: false,             // 첫 자리를 잡았는지
  shopCell: [0, 0],           // 지금 놓인 칸(정수가 아니어도 됩니다)
  faceQuaternion: new THREE.Quaternion(),   // 윗면 숫자를 정하는 자세
  shopYaw: 0,                 // 멈춘 주사위가 돌아 앉은 각도
  shownGlow: 0,               // 지금 보이는 밝기 단계(0 윗면 1 ~ 1 윗면 6)
  lastShopSize: '',           // 마지막으로 자리를 맞춘 창 크기

  // 굴리기·잡기·던지기
  tipState: null,             // 한 칸 넘어가는 중인 동작(roll.js의 startTip이 만듭니다)
  drag: null,                 // 손으로 잡고 있는 상태
  heldLift: 0,                // 손으로 들어 올린 높이
  throwLift: 0,               // 던지는 순간의 높이
  throwYaw: 0,                // 던진 주사위가 내려앉을 각도
  currentRoll: null,          // 지금 그리고 있는 던지기

  // Lampe 상세 화면
  shopWideCell: null,         // 패널이 넓게 열린 동안 주사위 공간의 가운데에 올 칸(없으면 좁게 열림)
  throwingHome: false,        // 던져서 시작 자리로 돌아가는 중

  // 제품 목록·휴대폰 상세 화면
  catalogHover: false,        // 람페 칸에 마우스가 머무는 중
  catalogRolled: false,       // 그래서 한 번 굴러 불이 켜진 상태
  catalogSnap: 0,             // 남은 프레임 동안은 미끄러지지 않고 바로 칸 자리에 붙습니다
  detailTarget: 0,            // 휴대폰 상세: 도착할 윗면 숫자
  detailQueue: null,          // 휴대폰 상세: 한 번 더 굴러야 할 방향

  // 랜딩
  diceAway: false,            // 주사위가 화면 밖에 나가 있고 Niche가 보이는 중
};
