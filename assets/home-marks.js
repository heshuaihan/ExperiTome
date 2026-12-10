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
