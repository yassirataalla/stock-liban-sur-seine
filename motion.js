// Mouvement de l'interface : bandeau qui se resserre au défilement (motif en parallaxe),
// indicateur glissant de la barre d'onglets, sens des transitions entre pages,
// et petit rebond de la quantité quand un stock change. Aucune donnée n'est touchée.
const reduit = matchMedia("(prefers-reduced-motion: reduce)");
const header = document.querySelector("header");
const app = document.getElementById("app");
const tabbar = document.getElementById("tabbar");

// 1. Bandeau : --c passe de 0 à 1 sur les 72 premiers pixels, le motif glisse plus lentement que la page.
let attente = false;
function defile(){
  attente = false;
  const y = Math.max(0, window.scrollY);
  header.style.setProperty("--c", Math.min(1, y / 72).toFixed(3));
  if (!reduit.matches) header.style.setProperty("--py", (-(y * 0.35) % 56).toFixed(1));
}
addEventListener("scroll", () => { if (!attente) { attente = true; requestAnimationFrame(defile); } }, { passive: true });
defile();

// 2. Indicateur de la barre d'onglets.
function indicateur(){
  const btns = [...tabbar.querySelectorAll("button")];
  const i = btns.findIndex(b => b.getAttribute("aria-current") === "page");
  tabbar.style.setProperty("--ti", Math.max(0, i));
  const ind = tabbar.querySelector(".tab-ind"); if (ind) ind.style.opacity = i < 0 ? "0" : "1";
}
new MutationObserver(indicateur).observe(tabbar, { subtree: true, attributes: true, attributeFilter: ["aria-current"] });
indicateur();

// 3. Sens de la transition et rebond des quantités, après chaque affichage.
const ORDRE = ["accueil","stock","mouvements","inventaire","commandes","fournisseurs","propositions","devis","factures","historique","carte"];
let vue = null, stocks = new Map();
new MutationObserver(() => {
  const v = window.__lss?.S?.view;
  if (v && v !== vue) {
    const a = ORDRE.indexOf(vue), b = ORDRE.indexOf(v);
    if (a >= 0 && b >= 0 && a !== b) app.dataset.dir = b > a ? "next" : "prev"; else delete app.dataset.dir;
    vue = v; stocks = new Map();
  }
  const vus = new Map();
  app.querySelectorAll(".item[data-pid]").forEach(it => {
    const q = it.querySelector(".qty"); if (!q) return;
    const t = q.textContent, id = it.dataset.pid; vus.set(id, t);
    if (stocks.has(id) && stocks.get(id) !== t && !reduit.matches) { q.classList.remove("bump"); void q.offsetWidth; q.classList.add("bump"); }
  });
  stocks = vus;
}).observe(app, { childList: true });
