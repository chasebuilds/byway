// Phone viewport helpers: the on-screen keyboard shrinks the visual viewport but not the layout
// viewport on iOS, so the page tracks both and keeps the input and its suggestions in view.

/** Pixels of the layout viewport covered by the keyboard. */
export function keyboardInset(innerHeight, vvHeight, vvOffsetTop = 0) {
  return Math.max(0, Math.round(innerHeight - vvHeight - vvOffsetTop));
}

/** How far to scroll down so an element's bottom edge clears the visible area (0 if already clear). */
export function scrollDelta(elBottom, visibleBottom, pad = 12) {
  return Math.max(0, Math.ceil(elBottom + pad - visibleBottom));
}

/** Publishes --vvh (visible height) and --kb (keyboard inset) on the root element. */
export function watchViewport(win = window) {
  const vv = win.visualViewport, root = win.document.documentElement;
  const set = () => {
    const vh = vv ? vv.height : win.innerHeight;
    root.style.setProperty("--vvh", Math.round(vh) + "px");
    root.style.setProperty("--kb", (vv ? keyboardInset(win.innerHeight, vv.height, vv.offsetTop) : 0) + "px");
  };
  set();
  if (vv) { vv.addEventListener("resize", set); vv.addEventListener("scroll", set); }
  win.addEventListener("orientationchange", set);
  return set;
}

/** Scrolls the page just enough that `el` sits above the keyboard. */
export function keepVisible(el, win = window) {
  const vv = win.visualViewport;
  const bottom = vv ? vv.height + vv.offsetTop : win.innerHeight;
  const d = scrollDelta(el.getBoundingClientRect().bottom, bottom);
  if (d) win.scrollBy({ top: d, behavior: "smooth" });
}
