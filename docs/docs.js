import { DOCS_DICT, DOCS_LANGS } from "./docs-i18n.js";

const root = document.documentElement;
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : darkQuery.matches);
root.dataset.mode = isDark() ? "dark" : "light";

// Simple clean navigation back to landing (browser history / normal navigation)
document.querySelector(".logo")?.addEventListener("click", (e) => {
  const home = currentLang === "ru" ? "/" : `/${currentLang}/`;
  e.currentTarget.setAttribute("href", home);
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
  const vt = document.startViewTransition(mutate);
  vt.ready.then(() => {
    document.documentElement.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${endR}px at ${x}px ${y}px)`] },
      { duration, easing: "cubic-bezier(.22, 1, .36, 1)", fill: "forwards", pseudoElement: "::view-transition-new(root)" }
    );
  }).catch(() => {});
  vt.finished.catch(() => {});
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

// Multi-page docs navigation (1 clean section per view, like glass.makark.ru/ru/docs/)
const pages = [...document.querySelectorAll(".doc-page")];
const navLinks = [...document.querySelectorAll(".nav-link")];
const navGroups = [...document.querySelectorAll(".nav-group[data-audience]")];
const audienceBtns = [...document.querySelectorAll(".audience-btn")];
const crumbGroup = document.getElementById("crumb-group");
const crumbTitle = document.getElementById("crumb-title");
const prevBtn = document.getElementById("pager-prev");
const nextBtn = document.getElementById("pager-next");
const pageFooter = document.getElementById("page-footer");
const tocList = document.getElementById("toc-list");

let activeId = "start";
let currentAudience = "user";
function tr(text) {
  const dict = DOCS_DICT[currentLang];
  return (dict && dict[text]) || text;
}

function visiblePages() {
  return pages.filter((p) => (p.dataset.audience || "user") === currentAudience);
}

function setAudience(mode, navigate = false) {
  currentAudience = mode === "dev" ? "dev" : "user";
  audienceBtns.forEach((b) => {
    const on = b.dataset.audience === currentAudience;
    b.classList.toggle("active", on);
    b.setAttribute("aria-selected", String(on));
  });
  navGroups.forEach((g) => {
    g.hidden = g.dataset.audience !== currentAudience;
  });
  try { localStorage.setItem("docs_audience", currentAudience); } catch {}
  if (navigate) {
    const list = visiblePages();
    if (list.length && !list.some((p) => p.id === activeId)) {
      showPage(list[0].id);
    } else {
      showPage(activeId, false);
    }
  }
}

audienceBtns.forEach((b) => b.addEventListener("click", () => setAudience(b.dataset.audience, true)));

function showPage(id, pushHash = true) {
  const target = pages.find((p) => p.id === id) || pages[0];
  if (!target) return;
  const pageAudience = target.dataset.audience || "user";
  if (pageAudience !== currentAudience) setAudience(pageAudience, false);
  activeId = target.id;
  pages.forEach((p) => p.classList.toggle("active", p === target));
  navLinks.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === `#${activeId}`));

  if (crumbGroup) crumbGroup.textContent = tr(target.dataset.group || "");
  if (crumbTitle) crumbTitle.textContent = tr(target.dataset.title || "");

  const list = visiblePages();
  const idx = list.indexOf(target);
  const prev = idx > 0 ? list[idx - 1] : null;
  const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  if (prevBtn) { prevBtn.disabled = !prev; prevBtn.onclick = () => prev && showPage(prev.id); }
  if (nextBtn) { nextBtn.disabled = !next; nextBtn.onclick = () => next && showPage(next.id); }

  if (pageFooter) {
    const prevLbl = currentLang === "en" ? "Previous" : currentLang === "sr" ? "Nazad" : "Назад";
    const nextLbl = currentLang === "en" ? "Next" : currentLang === "sr" ? "Dalje" : "Дальше";
    pageFooter.innerHTML =
      (prev ? `<a class="prev" href="#${prev.id}"><small>${prevLbl}</small>${tr(prev.dataset.title || "")}</a>` : `<span></span>`) +
      (next ? `<a class="next" href="#${next.id}"><small>${nextLbl}</small>${tr(next.dataset.title || "")}</a>` : `<span></span>`);
  }

  if (tocList) {
    const headings = [...target.querySelectorAll("h2, h3")];
    tocList.innerHTML = headings.length
      ? headings.map((h, i) => {
          if (!h.id) h.id = `${activeId}-h-${i}`;
          const label = h.childNodes[0]?.textContent?.trim() || h.textContent.trim();
          return `<li><a href="#${h.id}" data-toc-scroll="${h.id}">${label}</a></li>`;
        }).join("")
      : `<li><a href="#${activeId}">${tr(target.dataset.title || "")}</a></li>`;
  }

  if (pushHash && location.hash !== `#${activeId}`) {
    history.replaceState(null, "", `#${activeId}`);
  }
  sidebar?.classList.remove("open");
  menuBtn?.setAttribute("aria-expanded", "false");
  window.scrollTo({ top: 0, behavior: "instant" });
}

document.addEventListener("click", (e) => {
  const link = e.target.closest('a[href^="#"]');
  if (!link) return;
  const id = link.getAttribute("href").slice(1);
  if (pages.some((p) => p.id === id)) {
    e.preventDefault();
    showPage(id);
  }
});

window.addEventListener("hashchange", () => {
  const id = location.hash.slice(1);
  if (pages.some((p) => p.id === id)) showPage(id, false);
});

// Copy page markdown/text
document.querySelector(".copy-page")?.addEventListener("click", async (e) => {
  const active = pages.find((p) => p.id === activeId);
  if (!active) return;
  await navigator.clipboard?.writeText(active.innerText.trim()).catch(() => {});
  const span = e.currentTarget.querySelector("span");
  if (!span) return;
  const prev = span.textContent;
  span.textContent = tr("скопировано");
  setTimeout(() => { span.textContent = prev; }, 1400);
});

// Search dialog (⌘K / Ctrl+K)
const overlay = document.getElementById("search-overlay");
const input = document.getElementById("search-input");
const results = document.getElementById("search-results");
const index = pages.map((el) => ({
  id: el.id,
  title: el.dataset.title || el.querySelector("h1")?.textContent?.trim() || "",
  text: (el.textContent || "").replace(/\s+/g, " ").trim(),
}));

let sel = 0;
function renderHits(q) {
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const hits = words.length ? index.filter((i) => words.every((w) => i.text.toLowerCase().includes(w))) : index;
  sel = 0;
  results.innerHTML = hits.length
    ? hits.map((h, i) => `<button class="search-hit${i === 0 ? " sel" : ""}" data-go="${h.id}">
        <b>${tr(h.title)}</b><small>${h.text.slice(0, 100)}...</small></button>`).join("")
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
  showPage(btn.dataset.go);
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

// OS switch & interactive SmartScreen
const setOs = (os) => {
  document.querySelectorAll(".os-btn").forEach((b) => b.classList.toggle("active", b.dataset.os === os));
  document.querySelectorAll(".os-panel").forEach((p) => p.classList.toggle("active", p.dataset.osPanel === os));
};
document.querySelectorAll(".os-btn").forEach((btn) => btn.addEventListener("click", () => setOs(btn.dataset.os)));
const qOs = new URLSearchParams(location.search).get("os");
if (qOs === "win" || qOs === "mac") setOs(qOs);
else if (/Win/i.test(navigator.platform || navigator.userAgent)) setOs("win");

const winMore = document.getElementById("win-more-btn");
const winRun = document.getElementById("win-run-btn");
winMore?.addEventListener("click", () => {
  if (winRun) winRun.hidden = false;
  winMore.textContent = "Приложение: notes_2.4.2_x64-setup.exe | Издатель: Неизвестный издатель";
});
winRun?.addEventListener("click", () => { winRun.textContent = "Готово, установщик запущен"; });

document.querySelectorAll(".copy-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    await navigator.clipboard?.writeText(btn.dataset.copy || "").catch(() => {});
    const prev = btn.textContent;
    btn.textContent = tr("скопировано");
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
  showPage(activeId, false);
}

const urlParams = new URLSearchParams(location.search);
const urlLang = urlParams.get("lang");
const urlMode = urlParams.get("mode");
const refLang = document.referrer.includes("/en/") ? "en" : document.referrer.includes("/sr/") ? "sr" : null;
const savedLang = (() => { try { return localStorage.getItem("docs-lang"); } catch { return null; } })();
const savedMode = (() => { try { return localStorage.getItem("docs_audience"); } catch { return null; } })();
const initLang = urlLang || refLang || savedLang || "ru";
const initialHash = location.hash.slice(1);
if (pages.some((p) => p.id === initialHash)) {
  const hashPage = pages.find((p) => p.id === initialHash);
  setAudience(hashPage?.dataset.audience || "user", false);
} else if (urlMode === "dev" || urlMode === "user") {
  setAudience(urlMode, false);
} else if (savedMode === "dev") {
  setAudience("dev", false);
} else {
  setAudience("user", false);
}
if (initLang !== "ru") applyDocsLang(initLang);
const defaultPage = pages.some((p) => p.id === initialHash) ? initialHash : (visiblePages()[0]?.id || "start");
showPage(defaultPage, false);

langBtn?.addEventListener("click", (e) => {
  const next = DOCS_LANGS[(DOCS_LANGS.indexOf(currentLang) + 1) % DOCS_LANGS.length];
  runCircularWipe(e.currentTarget, () => applyDocsLang(next), 640);
});
