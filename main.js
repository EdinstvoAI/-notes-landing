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

// Если пришли из /docs/ с боковым переходом — плавно убираем шторку до конца вправо
(function finishSlideIn() {
  const dir = (() => { try { const v = sessionStorage.getItem("notesSlide"); sessionStorage.removeItem("notesSlide"); return v; } catch { return null; } })();
  if (!dir || reducedMotion()) return;
  const curtain = document.createElement("div");
  curtain.className = "page-curtain";
  curtain.style.transform = "translateX(0)";
  document.documentElement.append(curtain);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    curtain.style.transition = "transform 460ms cubic-bezier(.22, 1, .36, 1)";
    curtain.style.transform = dir === "back" ? "translateX(-100%)" : "translateX(100%)";
    curtain.addEventListener("transitionend", () => curtain.remove(), { once: true });
    setTimeout(() => curtain.remove(), 600);
  }));
})();

// Плавный боковой переход в /docs/ (слева направо до самого конца)
document.addEventListener("click", (event) => {
  const link = event.target.closest?.('a[href^="/docs/"]');
  if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (reducedMotion()) return;
  event.preventDefault();
  try { sessionStorage.setItem("notesSlide", "forward"); } catch {}
  const curtain = document.createElement("div");
  curtain.className = "page-curtain";
  curtain.style.transform = "translateX(-100%)";
  document.documentElement.append(curtain);
  requestAnimationFrame(() => requestAnimationFrame(() => {
    curtain.style.transition = "transform 340ms cubic-bezier(.22, 1, .36, 1)";
    curtain.style.transform = "translateX(0)";
    const go = () => { location.href = link.href; };
    curtain.addEventListener("transitionend", go, { once: true });
    setTimeout(go, 420);
  }));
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
