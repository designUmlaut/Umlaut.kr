// 상단 띠의 Shop·Memo 버튼: 바깥 페이지(index.html)의 주소 끝(#shop, #memo)을 바꿔 화면을 옮깁니다.
import { openCatalog } from './shop/lampe-catalog.js';
import { state } from './dice/state.js';

function goView(name) {
  try {
    if (window.top !== window && window.top.location.hash !== '#' + name) { window.top.location.hash = name; return; }
  } catch (error) { /* 바깥 페이지에 닿을 수 없으면 이 창에서 엽니다. */ }
  location.replace('app.html?view=' + name);
}
const navShop = document.getElementById('navShop'), navMemo = document.getElementById('navMemo');
navShop.addEventListener('click', () => {
  if (LANDING_VIEW || !shopMode) { goView('shop'); return; }
  if (state.started && (!shopCatalog || catalogDetail)) {   // 제품 상세 화면에서는 제품 목록으로 돌아갑니다.
    state.tipState = null; state.drag = null; state.heldLift = 0;
    document.body.style.cursor = '';
    openCatalog();
  }
});
navMemo.addEventListener('click', () => { if (shopMode) goView('memo'); });   // Memo 화면에서는 그대로

// 지금 보고 있는 화면의 알약을 진하게 표시합니다(랜딩은 표시 없음).
if (!LANDING_VIEW) (shopMode ? navShop : navMemo).classList.add('is-active');
