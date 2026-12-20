(() => {
  // The outer page owns the cursor, including the scaled viewer iframe.
  try {
    if (window.parent !== window && window.parent.wuerfelCursorController) return;
  } catch (_) { /* Standalone or cross-origin embedding. */ }
  window.wuerfelCursorController = true;
  const finePointer = matchMedia('(any-pointer: fine)');
  const image = new Image();
  image.className = 'custom-cursor-image';
  image.alt = '';
  image.setAttribute('aria-hidden', 'true');
  image.draggable = false;
  image.hidden = true;
  const documents = new WeakSet();
  const hide = () => { image.hidden = true; };
  function attach(doc, frame) {
    if (documents.has(doc)) return;
    documents.add(doc);
    doc.documentElement.classList.add('custom-cursor-active');
    doc.addEventListener('pointermove', event => {
      if (!finePointer.matches || event.pointerType !== 'mouse') return hide();
      let x = event.clientX, y = event.clientY;
      if (frame) {
        const rect = frame.getBoundingClientRect();
        x = rect.left + x * rect.width / frame.offsetWidth;
        y = rect.top + y * rect.height / frame.offsetHeight;
      }
      image.style.left = `${x - 11}px`;
      image.style.top = `${y - 11}px`;
      image.hidden = false;
    }, { capture: true, passive: true });
    doc.addEventListener('pointerout', event => {
      if (!event.relatedTarget) hide();
    }, { capture: true, passive: true });
    doc.addEventListener('pointercancel', hide, true);
    doc.addEventListener('visibilitychange', hide);
  }
  image.onload = () => {
    document.body.append(image);
    attach(document);
    const frame = document.getElementById('viewer');
    if (frame) {
      const attachFrame = () => {
        try { if (frame.contentDocument) attach(frame.contentDocument, frame); }
        catch (_) { /* A cross-origin frame cannot share pointer events. */ }
      };
      frame.addEventListener('load', attachFrame);
      attachFrame();
    }
  };
  window.addEventListener('blur', hide);
  finePointer.addEventListener('change', hide);
  image.src = new URL('assets/cursors/custom-cursor-outlined.svg?v=5', document.currentScript.src).href;
})();
