import { DOCS_DICT, DOCS_LANGS } from "./docs-i18n.js";

const root = document.documentElement;
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : darkQuery.matches);
root.dataset.mode = isDark() ? "dark" : "light";

// Если пришли с главной — плавно уводим шторку до конца вправо
(function finishSlideIn() {
  const dir = (() => { try { const v = sessionStorage.getItem("notesSlide"); sessionStorage.removeItem("notesSlide"); return v; } catch { return null; } })();
  if (!dir || reducedMotion()) return;
  const curtain = document.createElement("div");
  curtain.className = "page-curtain";
  curtain.style.transform = "translateX(0)";
  document.documentElement.append(curtain);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    curtain.style.transition = "transform 460ms cubic-bezier(.22, 1, .36, 1)";
    curtain.style.transform = "translateX(100%)";
    curtain.addEventListener("transitionend", () => curtain.remove(), { once: true });
    setTimeout(() => curtain.remove(), 600);
  }));
})();

document.querySelector(".logo")?.addEventListener("click", (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
  const home = currentLang === "ru" ? "/" : `/${currentLang}/`;
  e.currentTarget.setAttribute("href", home);
  if (reducedMotion()) return;
  e.preventDefault();
  try { sessionStorage.setItem("notesSlide", "back"); } catch {}
  const curtain = document.createElement("div");
  curtain.className = "page-curtain";
  curtain.style.transform = "translateX(100%)";
  document.documentElement.append(curtain);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    curtain.style.transition = "transform 340ms cubic-bezier(.22, 1, .36, 1)";
    curtain.style.transform = "translateX(0)";
    const go = () => { location.href = home; };
    curtain.addEventListener("transitionend", go, { once: true });
    setTimeout(go, 420);
  }));
});

function runCircularWipe(anchor, mutate, duration = 640) {
  if (reducedMotion() || typeof document.startViewTransition !== "function") {
    mutate();
    return;
  }
  const r = anchor?.getBoundingClientRect?.();
  const x = r ? r.left + r.width / 2 : innerWidth / 2;
  const y = r ? r.top + r.height / 2 : innerHeight / 2;
  const endR = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) * 1.1;
  root.classList.add("vt-circle");
  const vt = document.startViewTransition(mutate);
  vt.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endR}px at ${x}px ${y}px)`] },
      { duration, easing: "cubic-bezier(.22, 1, .36, 1)", fill: "forwards", pseudoElement: "::view-transition-new(root)" }
    );
  }).catch(() => {});
  vt.finished.catch(() => {}).finally(() => {
    root.classList.remove("vt-circle");
  });
}

document.getElementById("theme-toggle")?.addEventListener("click", (e) => {
  const next = isDark() ? "light" : "dark";
  runCircularWipe(e.currentTarget, () => {
    root.dataset.theme = next;
    root.dataset.mode = next;
    try { localStorage.setItem("theme", next); } catch {}
  });
});

// Mobile menu
const sidebar = document.getElementById("docs-navigation");
const menuBtn = document.getElementById("menu-toggle");
menuBtn?.addEventListener("click", () => {
  const open = sidebar?.classList.toggle("open");
  menuBtn.setAttribute("aria-expanded", String(!!open));
});
sidebar?.addEventListener("click", (e) => {
  if (e.target.closest("a")) sidebar.classList.remove("open");
});

// Active section highlight
const navLinks = [...document.querySelectorAll(".nav-link, .toc-link")];
const chapters = [...document.querySelectorAll("section.chapter, .hero")];
const io = new IntersectionObserver((entries) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const id = e.target.id;
    navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === `#${id}`));
  }
}, { rootMargin: "-18% 0px -68% 0px" });
chapters.forEach((c) => io.observe(c));

// Search dialog (⌘K / Ctrl+K)
const overlay = document.getElementById("search-overlay");
const input = document.getElementById("search-input");
const results = document.getElementById("search-results");
const index = chapters.map((el) => ({
  id: el.id,
  title: (el.querySelector("h1, h2")?.textContent || "").trim(),
  text: (el.textContent || "").replace(/\s+/g, " ").trim(),
}));

let sel = 0;
function renderHits(q) {
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const hits = words.length ? index.filter((i) => words.every((w) => i.text.toLowerCase().includes(w))) : index;
  sel = 0;
  results.innerHTML = hits.length
    ? hits.map((h, i) => `<button class="search-hit${i === 0 ? " sel" : ""}" data-go="#${h.id}">
        <b>${h.title}</b><small>${h.text.slice(0, 110)}...</small></button>`).join("")
    : `<div class="search-hit"><small>ничего не нашлось</small></div>`;
}
function openSearch() {
  overlay.classList.add("open");
  input.value = "";
  renderHits("");
  requestAnimationFrame(() => input.focus());
}
function closeSearch() { overlay.classList.remove("open"); }

document.getElementById("open-search")?.addEventListener("click", openSearch);
overlay?.addEventListener("click", (e) => { if (e.target === overlay) closeSearch(); });
input?.addEventListener("input", () => renderHits(input.value));
results?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-go]");
  if (!btn) return;
  closeSearch();
  location.hash = btn.dataset.go;
});

window.addEventListener("keydown", (e) => {
  if ((e.metaKey || e.ctrlKey) && e.code === "KeyK") {
    e.preventDefault();
    overlay.classList.contains("open") ? closeSearch() : openSearch();
    return;
  }
  if (!overlay?.classList.contains("open")) return;
  if (e.key === "Escape") { closeSearch(); return; }
  const items = [...results.querySelectorAll(".search-hit[data-go]")];
  if (!items.length) return;
  if (e.key === "ArrowDown") { e.preventDefault(); sel = (sel + 1) % items.length; }
  else if (e.key === "ArrowUp") { e.preventDefault(); sel = (sel - 1 + items.length) % items.length; }
  else if (e.key === "Enter") { e.preventDefault(); items[sel]?.click(); return; }
  items.forEach((el, i) => el.classList.toggle("sel", i === sel));
});

// Showcase tabs
const shotImg = document.getElementById("showcase-img");
const shotCap = document.getElementById("showcase-cap");
document.querySelectorAll(".showcase-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".showcase-tab").forEach((b) => b.classList.toggle("active", b === btn));
    if (shotImg) shotImg.src = btn.dataset.shot;
    if (shotCap) shotCap.textContent = btn.dataset.cap;
  });
});

// OS switch
const setOs = (os) => {
  document.querySelectorAll(".os-btn").forEach((b) => b.classList.toggle("active", b.dataset.os === os));
  document.querySelectorAll(".os-panel").forEach((p) => p.classList.toggle("active", p.dataset.osPanel === os));
};
document.querySelectorAll(".os-btn").forEach((btn) => btn.addEventListener("click", () => setOs(btn.dataset.os)));
const qOs = new URLSearchParams(location.search).get("os");
if (qOs === "win" || qOs === "mac") setOs(qOs);
else if (/Win/i.test(navigator.platform || navigator.userAgent)) setOs("win");

// Interactive installer mocks
const winMore = document.getElementById("win-more-btn");
const winRun = document.getElementById("win-run-btn");
winMore?.addEventListener("click", () => {
  if (winRun) winRun.hidden = false;
  winMore.textContent = "Приложение: notes_2.0.1_x64-setup.exe | Издатель: Неизвестный издатель";
});
winRun?.addEventListener("click", () => { winRun.textContent = "Готово, установщик запущен"; });
const macOpen = document.getElementById("mac-open-demo");
macOpen?.addEventListener("click", () => { macOpen.textContent = "Открыто"; });

document.querySelectorAll(".copy-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    await navigator.clipboard?.writeText(btn.dataset.copy || "").catch(() => {});
    const prev = btn.textContent;
    btn.textContent = "скопировано";
    setTimeout(() => { btn.textContent = prev; }, 1400);
  });
});

document.querySelector(".back-to-top")?.addEventListener("click", () => {
  window.scrollTo({ top: 0, behavior: "smooth" });
});

// Smooth RU / EN / SR language switcher with circular wipe
const origTextNodes = new Map();
const origPlaceholders = new Map();
function snapshotOriginals() {
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  let node;
  while ((node = walker.nextNode())) {
    const trimmed = node.nodeValue?.trim();
    if (trimmed && !origTextNodes.has(node)) origTextNodes.set(node, node.nodeValue);
  }
  document.querySelectorAll("[placeholder]").forEach((el) => {
    if (!origPlaceholders.has(el)) origPlaceholders.set(el, el.getAttribute("placeholder") || "");
  });
}
snapshotOriginals();

let currentLang = "ru";
const langBtn = document.getElementById("lang-toggle");
function applyDocsLang(lang) {
  currentLang = DOCS_LANGS.includes(lang) ? lang : "ru";
  root.lang = currentLang;
  if (langBtn) langBtn.textContent = currentLang.toUpperCase();
  const dict = DOCS_DICT[currentLang] || null;
  for (const [node, orig] of origTextNodes.entries()) {
    if (!dict) { node.nodeValue = orig; continue; }
    const trimmed = orig.trim();
    const mapped = dict[trimmed];
    if (mapped) node.nodeValue = orig.replace(trimmed, mapped);
  }
  for (const [el, orig] of origPlaceholders.entries()) {
    el.setAttribute("placeholder", (dict && dict[orig]) || orig);
  }
  try { localStorage.setItem("docs-lang", currentLang); } catch {}
}

const urlLang = new URLSearchParams(location.search).get("lang");
const refLang = document.referrer.includes("/en/") ? "en" : document.referrer.includes("/sr/") ? "sr" : null;
const savedLang = (() => { try { return localStorage.getItem("docs-lang"); } catch { return null; } })();
const initLang = urlLang || refLang || savedLang || "ru";
if (initLang !== "ru") applyDocsLang(initLang);

langBtn?.addEventListener("click", (e) => {
  const next = DOCS_LANGS[(DOCS_LANGS.indexOf(currentLang) + 1) % DOCS_LANGS.length];
  runCircularWipe(e.currentTarget, () => applyDocsLang(next), 560);
});
