# WÜRFEL 웹사이트

Lampe(람페)와 Niche(니체)를 3D로 만져보고 담는 사이트입니다. 빌드 과정 없이 파일을 고치면 바로 반영됩니다.

## 화면

`index.html`은 바깥 틀이고, 실제 화면은 그 안에 열리는 `app.html`입니다. 데스크톱에서는 90% 크기로 보여줍니다.

| 주소 | 화면 |
|---|---|
| `index.html` | 랜딩 (Lampe ↔ Niche) |
| `index.html#shop` | Shop 목록과 두 제품의 상세 |
| `index.html#memo` | Memo (W·Ü·R·F·E·L 여섯 기능) |

컴퓨터에서 볼 때는 파일을 더블클릭하지 말고 VS Code의 Live Server로 `index.html`을 엽니다.

## 폴더

| 위치 | 내용 |
|---|---|
| `app.html` | 모든 화면의 글과 구조 |
| `js/main.js` | 3D·Shop·랜딩 코드의 시작점 |
| `js/dice/` | Lampe 3D: 모델, 재질, 빛, 굴리기, 잡기 |
| `js/niche/niche3d.js` | Niche 3D: 표지, 속지, 링, 그림자, 바람 소리 |
| `js/shop/` | 제품 목록, 두 상세 화면, 장바구니 |
| `js/landing/` | 랜딩의 첫 자리와 Lampe ↔ Niche 전환 |
| `js/scene/` | 바닥 빛과 그림자, 주사위 자세, 주사위 소리 |
| `js/memo/` | Memo 기능 (writing, remember, find, experiment, lolling) |
| `js/nav.js` | 위쪽 Shop·Memo 버튼 |
| `css/`, `css/memo/` | 화면별 모양 |
| `lib/` | 외부 라이브러리 (three.js, p5, matter). 고치지 않습니다 |
| `assets/` | 지금 화면에 쓰는 이미지와 3D 모델 |
| `brand/` | 브랜드 아이덴티티 문서(공유 주소: /brand/). 이미지는 `brand/assets/`에 넣기 |
| `design/unused-assets/` | 지금은 쓰지 않는 예전 이미지 보관 |

## 자주 고치는 곳

| 바꿀 것 | 위치 |
|---|---|
| 제품 문구 | `app.html`의 `#shopPanel`(Lampe), `#nichePanel`(Niche) |
| 가격 | `js/shop/cart.js`의 `PRODUCTS`와 `app.html`에서 옛 가격이 나오는 곳 전부 |
| Niche 사진 | `app.html`의 `#nichePanel` 안 `photo-slot` 칸을 `<img src="assets/파일명" alt="사진 설명" loading="lazy" decoding="async">`로 교체 (세로 4:5) |
| 장바구니 작은 사진 | `assets/cart-dice.png`, `assets/cart-niche.png` (349×349, 배경 없는 PNG) |
| 랜딩 주사위 크기 | `js/scene/shared.js`의 `LANDING_DICE_SCALE` |
| 목록 주사위 크기 | `js/scene/shared.js`의 `CATALOG_DICE` |
| 목록 Niche 크기, 높이 | `js/niche/niche3d.js`의 `VIEW_WIDTH`(클수록 작게), `DOWN`(클수록 아래) |
| 굴러가는 빠르기 | `js/dice/roll.js`의 `TIP_TIME`, 랜딩 전환은 `DUO_TIP_TIME` |
| 바람 소리 크기, 높낮이 | `js/niche/niche3d.js`의 `WIND` |
| 마우스를 올린 뒤 반응하는 시간 | `HOVER_DELAY` (`js/shop/lampe-catalog.js`와 `js/niche/niche3d.js` 두 곳) |

## 제품을 하나 더할 때

1. `app.html`의 "Coming Soon" 칸을 새 제품 칸으로 바꿉니다.
2. `app.html`의 `#cartPopover`에 `data-product="이름"`인 줄을 하나 더합니다.
3. `js/shop/cart.js`의 `PRODUCTS`에 같은 이름으로 가격과 저장 이름을 더합니다.
4. 상세 화면은 `#nichePanel`과 `js/shop/niche-detail.js`를 본으로 삼아 만듭니다.

## 개발자가 알아야 할 것

- **코드는 두 종류입니다.** `js/scene/`과 `js/memo/`는 일반 스크립트라서 전역 이름을 함께 쓰고, `app.html`에 적힌 순서대로 불러와야 합니다. 나머지는 ES 모듈이고, `js/scene/shared.js`의 전역 값을 읽고 바꿉니다.
- **주사위의 현재 상태**는 `js/dice/state.js` 한 곳에 모여 있습니다.
- **CSS도 순서가 중요합니다.** 뒤에 오는 파일이 앞의 모양을 덮어씁니다.
- **`?v=1`** 은 방문자의 브라우저가 새 파일을 받게 하는 번호입니다. `app.html`에 적힌 파일을 고쳤으면 그 줄의 숫자를 올립니다. `js/main.js`가 안에서 불러오는 파일에는 번호가 없어서, 배포한 뒤 약 10분은 옛 파일이 보일 수 있습니다.
- **폭 600px 이하**는 휴대폰 화면이고, 데스크톱과 따로 디자인되어 있습니다.
- 기록과 장바구니는 방문자의 브라우저(localStorage)에만 저장됩니다. 서버와 결제는 아직 없습니다.
