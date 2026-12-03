/* Briefly mark a changed summary; chart, canvas and table contents are untouched. */
(() => {
  'use strict';
  function start() {
    const preference = window.matchMedia('(prefers-reduced-motion: no-preference)');
    const feedback = document.querySelectorAll(
      '[data-motion-result], #bc-answer, #im-result, #ld-summary, #fc-status, #ep-note, #mapMeta, #message[role="status"]'
    );
    if (!feedback.length || !Element.prototype.animate) return;
    const stop = [];
    function syncPreference() {
      for (const dispose of stop.splice(0)) dispose();
      if (!preference.matches) return;
      for (const node of feedback) {
        let previous = node.textContent.trim();
        let timer;
        let animation;
        const observer = new MutationObserver(() => {
          clearTimeout(timer);
          timer = setTimeout(() => {
            const text = node.textContent.trim();
            if (text === previous) return;
            previous = text;
            if (!text || !node.getClientRects().length) return;
            animation?.cancel();
            animation = node.animate(
              [{ boxShadow: 'inset 3px 0 #438a88' }, { boxShadow: 'inset 0 0 transparent' }],
              { duration: 360, easing: 'ease-out' }
            );
          }, 100);
        });
        observer.observe(node, { childList: true, characterData: true, subtree: true });
        stop.push(() => { clearTimeout(timer); observer.disconnect(); animation?.cancel(); });
      }
    }
    syncPreference();
    preference.addEventListener('change', syncPreference);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, {once:true});
  else start();
})();
