// ═══════════════════════════════════════════════════════════════════════════
// Utilitários Compartilhados de Renderização Canvas 2D — GruppeNexus
// Reutilizado por renderer_quadrinhos.js, renderer_anime_cyber.js, engine.js
// e pelo futuro renderizador 32-Bit HD-2D.
// Mantém 100% de paridade espacial entre estilos visuais e tolera execução
// isolada em testes unitários com mocks mínimos de Canvas 2D.
// ═══════════════════════════════════════════════════════════════════════════

(function (root) {
  const LAYOUT_ESCRITORIO = Object.freeze({
    sofa: Object.freeze({ x: 682, y: 342, w: 94, h: 44, lugares: 3 }),
    mesaCentro: Object.freeze({ x: 696, y: 314, w: 64, h: 20 }),
    mesaBistro: Object.freeze({ cx: 805, cy: 134, rx: 16, ry: 9 }),
    placarPingPong: Object.freeze({ x: 848, y: 110, w: 160, h: 22 }),
    coffeeBar: Object.freeze({ x: 658, y: 92, w: 74, h: 34 }),
    pingPong: Object.freeze({ x: 860, y: 195, w: 210, h: 90, yAnime: 200, hAnime: 92 })
  });

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
    ctx.lineTo(x + rr, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
    ctx.lineTo(x, y + rr);
    ctx.quadraticCurveTo(x, y, x + rr, y);
    ctx.closePath();
  }

  function criarCanvasOffscreen(w, h) {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function criarCanvasPattern(w, h, drawFn, repetition = 'repeat') {
    const c = criarCanvasOffscreen(w, h);
    if (!c || typeof c.getContext !== 'function') return null;
    const g = c.getContext('2d');
    if (!g) return null;
    if (typeof drawFn === 'function') drawFn(g);
    return typeof g.createPattern === 'function' ? g.createPattern(c, repetition) : null;
  }

  root.GruppeRendererShared = {
    LAYOUT_ESCRITORIO,
    roundRectPath,
    criarCanvasOffscreen,
    criarCanvasPattern
  };
})(typeof window !== 'undefined' ? window : globalThis);
