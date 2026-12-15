/* Note 3 Smartboard — Application Bootstrap */
(function () {
  window.addEventListener('DOMContentLoaded', () => {
    const { loadFromLocalStorage, Renderer, Tools, UI } = window.Note3;

    loadFromLocalStorage();
    Renderer.resizeCanvases();
    Tools.init();
    UI.init();
    UI.selectTool('pen');

    window.addEventListener('resize', () => {
      Renderer.resizeCanvases();
    });

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
  });
})();
