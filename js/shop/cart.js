// 장바구니(모든 화면 공통). 담은 개수는 localStorage의 wuerfel-cart(Lampe), wuerfel-cart-niche(Niche)에 저장합니다.
// - 구매 패널(휴대폰은 상세 화면)의 '카트에 추가'를 누르면 그 제품(Lampe·Niche)이 담기고, 위쪽 띠의 장바구니 아이콘 아래로 장바구니 카드가 열립니다.
// - 아이콘을 누르면 카드를 열고 닫습니다. ×, Esc, 카드 바깥을 눌러도 닫힙니다.
// - 수량은 −/+로 바꾸고, 0이 되면 장바구니에서 빠집니다. 담은 개수는 이 브라우저에만 기억합니다.
// 제품을 늘리려면 여기에 한 줄, app.html의 장바구니 카드에 같은 data-product 줄을 하나 더합니다.
const PRODUCTS = {
  lampe: { krw: 320000, eur: 210, key: 'wuerfel-cart' },
  niche: { krw: 24000, eur: 16, key: 'wuerfel-cart-niche' },
};
const button = document.getElementById('cartButton');
const popover = document.getElementById('cartPopover');
const count = button.querySelector('.cart-count');
const empty = popover.querySelector('.cart-empty');
const checkout = popover.querySelector('.cart-checkout'), note = popover.querySelector('.cart-note');

const qty = {};
for (const [name, product] of Object.entries(PRODUCTS)) {
  try { qty[name] = Math.max(0, parseInt(localStorage.getItem(product.key), 10) || 0); } catch (error) { qty[name] = 0; }
  const row = product.row = popover.querySelector(`.cart-item[data-product="${name}"]`);
  row.querySelector('.cart-minus').addEventListener('click', () => setQty(name, qty[name] - 1));
  row.querySelector('.cart-plus').addEventListener('click', () => setQty(name, qty[name] + 1));
}

function render() {
  const total = Object.values(qty).reduce((sum, n) => sum + n, 0);
  count.hidden = total === 0;   // 담긴 제품이 있을 때만 아이콘 위에 빨간 알림 숫자가 뜹니다.
  count.textContent = total;
  empty.hidden = total > 0;
  checkout.hidden = total === 0;
  if (total === 0) note.hidden = true;
  for (const [name, { krw, eur, row }] of Object.entries(PRODUCTS)) {
    const n = qty[name];
    row.hidden = n === 0;
    row.querySelector('.cart-qty-value').textContent = n;
    row.querySelector('.cart-price-krw').textContent = '₩' + (krw * n).toLocaleString('ko-KR');
    row.querySelector('.cart-price-eur').textContent = (eur * n).toLocaleString('de-DE') + ' €';
  }
  button.setAttribute('aria-label', total ? `장바구니, ${total}개 담김` : '장바구니');
}
function setQty(name, next) {
  qty[name] = Math.max(0, next);
  try { localStorage.setItem(PRODUCTS[name].key, String(qty[name])); } catch (error) { /* 저장이 막혀 있으면 이번 방문에서만 기억합니다. */ }
  render();
}
function open() { popover.hidden = false; button.setAttribute('aria-expanded', 'true'); }
function close() { popover.hidden = true; button.setAttribute('aria-expanded', 'false'); note.hidden = true; }

button.addEventListener('click', event => { event.stopPropagation(); popover.hidden ? open() : close(); });
popover.querySelector('.cart-close').addEventListener('click', close);
checkout.addEventListener('click', () => { note.hidden = false; });
// 구매 패널(데스크톱)의 수량 칸: 1개부터 고르고, '카트에 추가'를 누르면 그만큼 담은 뒤 다시 1로 돌아갑니다.
const picks = new Map();
for (const panel of document.querySelectorAll('.shop-panel')) {
  const show = n => { picks.set(panel, n); panel.querySelector('.shop-panel-qty-value').textContent = n; };
  show(1);
  panel.querySelector('.shop-panel-qty-minus').addEventListener('click', () => show(Math.max(1, picks.get(panel) - 1)));
  panel.querySelector('.shop-panel-qty-plus').addEventListener('click', () => show(picks.get(panel) + 1));
  panel.resetPick = () => show(1);
}
// '카트에 추가': 데스크톱 구매 패널과, 휴대폰 상세 화면에 복제된 버튼 모두 받습니다(복제본에는 이벤트가 따라가지 않아 문서에서 받음).
// 데스크톱은 수량 칸에서 고른 개수만큼, 휴대폰은 하나씩 담고 장바구니 카드에서 수량을 바꿉니다.
function add(name, n) {
  setQty(name, qty[name] + n);
  open();
  // 숫자가 바뀐 것이 보이도록 버튼을 살짝 튕깁니다.
  button.classList.remove('cart-bump'); void button.offsetWidth; button.classList.add('cart-bump');
}
document.addEventListener('click', event => {
  const add1 = event.target.closest('.shop-panel-buy:not(.shop-panel-buy-now)');
  if (!add1) return;
  const panel = add1.closest('.shop-panel');
  add(add1.closest('[data-product]')?.dataset.product || 'lampe', panel ? picks.get(panel) : 1);
  panel?.resetPick();
});
// '구매하기': 결제가 열리기 전까지는 담은 뒤 장바구니를 열고 '결제는 준비 중' 안내를 함께 보여 줍니다.
document.addEventListener('click', event => {
  const buy = event.target.closest('.shop-panel-buy-now');
  if (!buy) return;
  const panel = buy.closest('.shop-panel');
  add(buy.closest('[data-product]')?.dataset.product || 'lampe', panel ? picks.get(panel) : 1);
  panel?.resetPick();
  note.hidden = false;
});
// 랜딩: 주사위 옆 'Add' 버튼은 Lampe 하나를 담습니다.
document.getElementById('landingTag').addEventListener('click', () => add('lampe', 1));
document.getElementById('nicheTag').addEventListener('click', () => add('niche', 1));
document.addEventListener('pointerdown', event => {
  if (!popover.hidden && !popover.contains(event.target) && !button.contains(event.target) && !event.target.closest('.shop-panel-buy, .shop-panel-qty, .landing-tag')) close();
});
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !popover.hidden) close(); });
// Memo에서 기록 화면이 열리면(body의 class가 바뀜) 카드도 닫습니다.
new MutationObserver(() => { if (!document.body.classList.contains('is-shop')) close(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
// 구매 패널(데스크톱)의 두 버튼 폭을 제품 설명 글 폭에 맞춥니다(원래 232×56을 같은 비율로 줄임).
for (const panel of document.querySelectorAll('.shop-panel')) {
  const info = panel.querySelector('.shop-panel-info');
  new ResizeObserver(() => {
    const w = info.getBoundingClientRect().width;
    if (w > 0) panel.style.setProperty('--shop-buy-scale', Math.min(1, w / 232).toFixed(4));
  }).observe(info);
}
render();
