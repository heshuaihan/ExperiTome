// An ordinary SVG image remains visible until the animated version is ready.
(() => {
  const motion = window.matchMedia('(prefers-reduced-motion: no-preference)');
  async function enhance(image) {
    const url = new URL(image.src);
    if (url.origin !== location.origin || !url.pathname.endsWith('.svg')) return;
    try {
      const response = await fetch(url);
      if (!response.ok) return;
      const doc = new DOMParser().parseFromString(await response.text(), 'image/svg+xml');
      const root = doc.documentElement;
      if (root.localName !== 'svg' || !root.querySelector('[class^="wm-"]')) return;
      const mark = document.importNode(root, true);
      mark.removeAttribute('role');
      mark.setAttribute('aria-hidden', 'true');
      mark.setAttribute('focusable', 'false');
      mark.setAttribute('class', 'work-mark');
      if (image.closest('[data-space="pathway"]')) {
        // Reuse the fork geometry. The static mark always stays visible behind the pulse.
        for (const dy of [-30, 30]) {
          const route = document.createElementNS(mark.namespaceURI, 'path');
          route.setAttribute('d', 'M-39 0H-14C6 0 -6 '+dy+' 16 '+dy+'H41');
          route.setAttribute('class', 'wm-signal');
          route.setAttribute('pathLength', '100');
          route.setAttribute('opacity', '0');
          mark.append(route);
        }
      }
      image.replaceWith(mark);
    } catch {
      // The static mark remains available if an inline copy cannot be loaded.
    }
  }
  function enhanceMarks() {
    if (motion.matches) document.querySelectorAll('img.work-mark').forEach(enhance);
  }
  enhanceMarks();
  motion.addEventListener('change', enhanceMarks);
})();
