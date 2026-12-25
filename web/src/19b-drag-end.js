  // ---------- a drag that ends without saying so (3.6) ----------
  // Cards, lists, pages, Desktop icons and sites are dragged with the browser's own drag and drop. It
  // promises a `dragend`, but not always keeps it: after Esc on some systems, and whenever the page
  // was drawn again under the hand, so that what was dragged is gone. What was being dragged was
  // then remembered for ever, and from there on nothing could be dragged properly.
  // While such a drag is on, the page hears no pointer at all. So a pointer that moves or is pressed,
  // or a key, says that it is over: everything about it is put back.
  const DRAG_SETTLE_MS = 250; // a last pointer event may still be under way when a drag begins
  const dragEnd = { node: null, since: 0 };
  const dragOn = () => !!(state.dragId || state.dragList || pgUI.drag || pgUI.dragCol || deskUI.drag || watchUI.drag || pfUI.drag);
  function dragOver() {
    const n = dragEnd.node;
    dragEnd.node = null;
    if (n) n.dispatchEvent(new DragEvent('dragend', { bubbles: true })); // its own clean-up
    if (state.dragId) state.dragId = null;
    state.dragList = null; pgUI.drag = null; pgUI.dragCol = null; deskUI.drag = null; watchUI.drag = null; pfUI.drag = null;
    for (const c of ['dragging', 'drop', 'drop-in', 'drop-at', 'drop-here', 'over']) document.querySelectorAll(`#view .${c}, .sidebar .${c}, .dock.${c}`).forEach((x) => x.classList.remove(c));
  }
  document.addEventListener('dragstart', (e) => { dragEnd.node = e.target; dragEnd.since = performance.now(); }, true);
  document.addEventListener('dragend', (e) => { if (e.isTrusted) { dragEnd.node = null; setTimeout(() => { if (dragOn()) dragOver(); }, 0); } }, true);
  for (const ev of ['pointermove', 'pointerdown', 'keydown']) document.addEventListener(ev, () => { if ((dragEnd.node || dragOn()) && performance.now() - dragEnd.since > DRAG_SETTLE_MS) dragOver(); }, { capture: true, passive: true });

  // The click that ends a pointer drag must not also press what is under it. After Esc the button is
  // still down: the click comes only when it is let go.
  function dragSwallowEnd(node, swallow, held) {
    const off = () => setTimeout(() => node.removeEventListener('click', swallow, true), 60);
    if (held) document.addEventListener('pointerup', off, { capture: true, once: true }); else off();
  }
