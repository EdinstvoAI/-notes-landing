const root = document.documentElement;
const darkQuery = matchMedia("(prefers-color-scheme: dark)");
const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const isDark = () => (root.dataset.theme ? root.dataset.theme === "dark" : darkQuery.matches);
root.dataset.mode = isDark() ? "dark" : "light";

function runCircularWipe(anchor, mutate, duration = 640) {
  if (reducedMotion() || typeof document.startViewTransition !== "function") {
    mutate();
    return Promise.resolve();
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
  return vt.finished.catch(() => {}).finally(() => {
    root.classList.remove("vt-circle");
  });
}

document.querySelector(".rs-theme")?.addEventListener("click", (event) => {
  const next = isDark() ? "light" : "dark";
  void runCircularWipe(event.currentTarget, () => {
    root.dataset.theme = next;
    root.dataset.mode = next;
    try { localStorage.setItem("theme", next); } catch {}
  });
});

function detectPlatform() {
  const p = (navigator.userAgentData?.platform || navigator.platform || navigator.userAgent || "").toLowerCase();
  if (p.includes("win")) return "win";
  return "mac";
}

function hydrateDownloadButton() {
  const btn = document.querySelector(".rs-cmd");
  if (!btn) return;
  const os = detectPlatform();
  const href = os === "win" ? btn.dataset.hrefWin : btn.dataset.hrefMac;
  const label = os === "win" ? btn.dataset.labelWin : btn.dataset.labelMac;
  if (href) btn.setAttribute("href", href);
  const textEl = btn.querySelector(".cmd-label");
  if (textEl && label) textEl.textContent = label;
}

hydrateDownloadButton();

// Prefetch /docs/ HTML on hover for 0ms seamless transition
let cachedDocsHtml = null;
async function loadDocsHtml(url) {
  if (cachedDocsHtml) return cachedDocsHtml;
  const res = await fetch(url, { headers: { Accept: "text/html" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  cachedDocsHtml = await res.text();
  return cachedDocsHtml;
}

function ensureStylesheet(href) {
  return new Promise((resolve) => {
    if (document.head.querySelector(`link[rel="stylesheet"][href="${href}"]`)) { resolve(); return; }
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.onload = () => resolve();
    link.onerror = () => resolve();
    document.head.append(link);
  });
}

document.addEventListener("pointerenter", (event) => {
  const link = event.target.closest?.('a[href^="/docs/"]');
  if (link) void loadDocsHtml(link.href).catch(() => {});
}, true);

// Seamless 120fps circular ViewTransition straight from the clicked button into live /docs/
let docsInFlight = false;
document.addEventListener("click", async (event) => {
  const link = event.target.closest?.('a[href^="/docs/"]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (reducedMotion() || typeof document.startViewTransition !== "function") return;
  event.preventDefault();
  if (docsInFlight) return;
  docsInFlight = true;
  try {
    const html = await loadDocsHtml(link.href);
    const docsDoc = new DOMParser().parseFromString(html, "text/html");
    const fontLinks = [...docsDoc.head.querySelectorAll('link[href*="fonts.googleapis.com"]')];
    for (const fl of fontLinks) {
      if (!document.head.querySelector(`link[href="${fl.getAttribute("href")}"]`)) {
        document.head.append(document.importNode(fl, true));
      }
    }
    await ensureStylesheet("/docs/docs.css?v=202");
    const langNow = document.documentElement.lang || "ru";
    const targetUrl = new URL(link.href, location.origin);
    if (langNow !== "ru" && !targetUrl.searchParams.has("lang")) targetUrl.searchParams.set("lang", langNow);

    await runCircularWipe(link, () => {
      for (const s of document.head.querySelectorAll('link[rel="stylesheet"]')) {
        if (s.getAttribute("href")?.includes("styles.css")) s.remove();
      }
      document.title = docsDoc.title;
      document.body.className = docsDoc.body.className;
      const bodyClone = document.importNode(docsDoc.body, true);
      bodyClone.querySelectorAll('img[src^="../assets/"]').forEach((img) => {
        img.setAttribute("src", img.getAttribute("src").replace("../assets/", "/assets/"));
      });
      document.body.replaceChildren(...bodyClone.childNodes);
      history.pushState(null, "", targetUrl.pathname + targetUrl.search + targetUrl.hash);
      window.scrollTo({ top: 0, behavior: "instant" });
      void import("/docs/docs.js?v=202");
    }, 640);
  } catch {
    location.href = link.href;
  } finally {
    docsInFlight = false;
  }
});

// Smooth in-place language switch (RU / EN / SR) expanding straight from the clicked button
let langInFlight = false;
document.addEventListener("click", async (event) => {
  const link = event.target.closest?.(".rs-lang");
  if (!link || link.getAttribute("aria-current") === "page") return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
  event.preventDefault();
  if (langInFlight) return;
  if (reducedMotion()) { location.href = link.href; return; }
  langInFlight = true;
  try {
    const res = await fetch(link.href, { headers: { Accept: "text/html" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const doc = new DOMParser().parseFromString(await res.text(), "text/html");
    await runCircularWipe(link, () => {
      document.documentElement.lang = doc.documentElement.lang;
      document.title = doc.title;
      history.pushState(history.state, "", link.href);
      for (const sel of [".rs-hero", ".rs-pillars", ".rs-open", ".rs-footer"]) {
        const cur = document.querySelector(sel);
        const nxt = doc.querySelector(sel);
        if (cur && nxt) {
          const clone = document.importNode(nxt, true);
          for (const el of [clone, ...clone.querySelectorAll(".anim-in")]) el.classList?.remove("anim-in");
          cur.replaceWith(clone);
        }
      }
      const curLangs = document.querySelector(".rs-top-tools");
      const nxtLangs = doc.querySelector(".rs-top-tools");
      if (curLangs && nxtLangs) {
        const curLinks = curLangs.querySelectorAll(".rs-lang");
        const nxtLinks = nxtLangs.querySelectorAll(".rs-lang");
        curLinks.forEach((a, i) => {
          const target = nxtLinks[i];
          if (!target) return;
          if (target.getAttribute("aria-current") === "page") a.setAttribute("aria-current", "page");
          else a.removeAttribute("aria-current");
        });
      }
      hydrateDownloadButton();
    }, 640);
  } catch {
    location.href = link.href;
  } finally {
    langInFlight = false;
  }
});
