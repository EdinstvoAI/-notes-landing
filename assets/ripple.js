// Фирменный переход <notes>: вертикальная стеклянная рябь (fluted slats) при входе в /docs/.
// На главной планки мягко накатывают волной от точки клика; на странице /docs/ они же плавно тают, открывая контент.

const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const prefetched = new Set();

export function prefetchPage(href) {
  if (!href || prefetched.has(href)) return;
  prefetched.add(href);
  const link = document.createElement("link");
  link.rel = "prefetch";
  link.href = href;
  document.head.append(link);
}

function isDarkTheme() {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
}

function createOverlayCanvas() {
  const canvas = document.createElement("canvas");
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:9999;pointer-events:none;";
  const dpr = Math.min(devicePixelRatio || 1, 2);
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
  document.documentElement.append(canvas);
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  return { canvas, ctx, w: innerWidth, h: innerHeight };
}

function drawSlatsFrame(ctx, w, h, originX, originY, progress, mode, dark) {
  ctx.clearRect(0, 0, w, h);
  const slatW = w < 640 ? 22 : 30;
  const count = Math.ceil(w / slatW);
  const maxDist = Math.max(originX, w - originX) + slatW * 3;
  const bg = dark ? [9, 9, 11] : [255, 255, 255];
  const edge = dark ? [255, 255, 255] : [0, 0, 0];

  for (let i = 0; i < count; i++) {
    const x = i * slatW;
    const cx = x + slatW * 0.5;
    const dist = Math.abs(cx - originX) / maxDist;

    // Волна идёт от точки клика наружу (in) или расходится при открытии (out)
    let local;
    if (mode === "in") {
      local = Math.max(0, Math.min(1, (progress * 1.45 - dist * 0.55) / 0.55));
    } else {
      local = 1 - Math.max(0, Math.min(1, (progress * 1.42 - dist * 0.48) / 0.58));
    }
    if (local <= 0.002) continue;

    // Плавная кривая и оптический гребень ряби
    const eased = local * local * (3 - 2 * local);
    const crest = Math.sin(local * Math.PI);
    const shiftY = (1 - eased) * (mode === "in" ? 18 : -14) * (i % 2 === 0 ? 1 : -1);

    // Основная матовая планка
    const grad = ctx.createLinearGradient(x, 0, x + slatW, 0);
    const baseA = Math.min(1, eased * 0.98);
    const rimA = crest * (dark ? 0.16 : 0.11);
    const coralA = crest * crest * (dark ? 0.22 : 0.15);

    grad.addColorStop(0, `rgba(${edge[0]},${edge[1]},${edge[2]},${rimA.toFixed(3)})`);
    grad.addColorStop(0.18, `rgba(${bg[0]},${bg[1]},${bg[2]},${baseA.toFixed(3)})`);
    grad.addColorStop(0.55, `rgba(${bg[0]},${bg[1]},${bg[2]},${Math.min(1, baseA * 0.96).toFixed(3)})`);
    grad.addColorStop(0.86, `rgba(229,77,51,${coralA.toFixed(3)})`);
    grad.addColorStop(1, `rgba(${edge[0]},${edge[1]},${edge[2]},${(rimA * 0.6).toFixed(3)})`);

    ctx.fillStyle = grad;
    ctx.fillRect(x, shiftY - 24, slatW + 0.6, h + 48);

    // Тонкий световой блик на гребне каждой планки
    if (crest > 0.05) {
      const glowY = originY + Math.sin(i * 0.45 + progress * 6) * 42;
      const spot = ctx.createRadialGradient(cx, glowY, 2, cx, glowY, slatW * 2.8);
      spot.addColorStop(0, `rgba(229,77,51,${(crest * 0.28).toFixed(3)})`);
      spot.addColorStop(0.5, `rgba(255,255,255,${(crest * (dark ? 0.08 : 0.24)).toFixed(3)})`);
      spot.addColorStop(1, "rgba(229,77,51,0)");
      ctx.fillStyle = spot;
      ctx.fillRect(x, 0, slatW, h);
    }
  }
}

export function launchNotesRipple(href, originX, originY) {
  if (reduced()) {
    location.href = href;
    return;
  }
  const { canvas, ctx, w, h } = createOverlayCanvas();
  const dark = isDarkTheme();
  const duration = 380;
  const start = performance.now();

  try {
    sessionStorage.setItem("notesRipple", JSON.stringify({ t: Date.now(), x: originX / Math.max(w, 1), y: originY / Math.max(h, 1) }));
  } catch {}

  function frame(now) {
    const p = Math.min(1, (now - start) / duration);
    drawSlatsFrame(ctx, w, h, originX, originY, p, "in", dark);
    if (p < 1) {
      requestAnimationFrame(frame);
    } else {
      location.href = href;
      setTimeout(() => canvas.remove(), 1200);
    }
  }
  requestAnimationFrame(frame);
}

export function revealNotesRipple() {
  if (reduced()) return;
  let data = null;
  try {
    const raw = sessionStorage.getItem("notesRipple");
    if (raw) {
      sessionStorage.removeItem("notesRipple");
      data = JSON.parse(raw);
    }
  } catch {}
  if (!data || Date.now() - data.t > 2400) return;

  const { canvas, ctx, w, h } = createOverlayCanvas();
  const dark = isDarkTheme();
  const originX = (data.x ?? 0.5) * w;
  const originY = (data.y ?? 0.5) * h;
  const duration = 460;
  const start = performance.now();

  function frame(now) {
    const p = Math.min(1, (now - start) / duration);
    drawSlatsFrame(ctx, w, h, originX, originY, p, "out", dark);
    if (p < 1) requestAnimationFrame(frame);
    else canvas.remove();
  }
  requestAnimationFrame(frame);
}
