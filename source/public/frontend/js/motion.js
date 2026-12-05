// Light motion helpers. Content is always visible at rest: these only add short entrance
// animations (see css/motion.css). Nothing here runs a loop or animates layout properties.

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

// Number the children of every [data-stagger] container (capped at 7 so the last of a long
// list arrives at most 280 ms after the first).
export function stagger(root) {
  for (const list of root.querySelectorAll('[data-stagger]')) {
    [...list.children].forEach((child, i) => child.style.setProperty('--i', Math.min(i, 7)));
  }
}

// Elements marked [data-reveal] that start below the fold fade up when scrolled into view.
let observer;
export function reveal(root) {
  if (!('IntersectionObserver' in window)) return;
  observer ||= new IntersectionObserver((entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      e.target.classList.add('m-in');
      e.target.classList.remove('m-pending');
      observer.unobserve(e.target);
    }
  }, { rootMargin: '0px 0px -8% 0px' });
  const fold = window.innerHeight;
  for (const el of root.querySelectorAll('[data-reveal]')) {
    if (el.getBoundingClientRect().top < fold) continue; // already on screen: no hiding
    el.classList.add('m-pending');
    observer.observe(el);
  }
}

// Restart a CSS animation class on an element.
export function replay(el, cls) {
  el.classList.remove(cls);
  void el.offsetWidth; // reflow so the animation starts again
  el.classList.add(cls);
}

export const wait = (ms) => new Promise((r) => setTimeout(r, reducedMotion() ? 0 : ms));
