// Devis, factures et historique — Stock LSS
import { buildPiece, totaux, formules, eur, qteTxt, dateLongue, jourTitre, DEFAULT_CONFIG, nomFichier } from "./pieces-pdf.js";
import { CATEGORIES, CARTE } from "./carte.js";

const P = { db: null, devis: [], factures: [], propositions: [], clients: [], carte: [], carteLue: false, pick: { cat: "", q: "" }, carteCat: "", config: { ...DEFAULT_CONFIG }, loaded: 0, filtre: "tous", q: "" };
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const lss = () => window.__lss;
const toast = m => lss() && lss().toast ? lss().toast(m) : alert(m);
const rerender = () => { const l = lss(); if (l && ["devis", "factures", "historique", "accueil"].includes(l.S.view)) l.render(); };
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const fdate = iso => { if (!iso) return "—"; const [y, m, d] = iso.split("-"); return `${d}/${m}/${y}`; };
const slug = s => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60) || "client";
const clone = o => JSON.parse(JSON.stringify(o));
const COND_PROP = "Proposition valable 30 jours.\nIndiquez-nous la formule choisie :\nnous vous enverrons le devis correspondant.";
const COND_DEVIS = "Devis valable 30 jours à compter\nde sa date d’émission.";
const COND_FACT = "Paiement à réception de facture,\npar virement bancaire.";
const TVAS = [10, 5.5, 20, 0];

/* ---------- styles du module ---------- */
const css = document.createElement("style");
css.textContent = `
.p-info{background:var(--cedar-soft);color:var(--cedar);opacity:.85}
.p-mute{background:var(--line);color:var(--muted)}
.prow{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,2fr) 118px 128px 74px;gap:12px;align-items:center;padding:12px 16px;border-top:1px solid var(--line)}
.prow:first-child{border-top:0}
.prow .num{font-weight:700;font-variant-numeric:tabular-nums}
.prow .ttc{text-align:right;font-weight:700;font-variant-numeric:tabular-nums}
.kind{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--muted)}
.kind.f{color:var(--sumac)}
.chips{display:flex;gap:6px;flex-wrap:wrap}
.chip{all:unset;cursor:pointer;padding:6px 12px;border-radius:99px;border:1px solid var(--line);font-weight:600;font-size:13px;color:var(--muted);background:var(--surface)}
.chip[aria-pressed="true"]{background:var(--cedar);color:var(--cedar-ink);border-color:var(--cedar)}
.psheet{position:fixed;inset:0;z-index:25;background:var(--bg);overflow-y:auto;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}
.psheet .sh{position:sticky;top:0;z-index:2;background:color-mix(in srgb,var(--surface) 92%,transparent);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);border-bottom:1px solid var(--line)}
.psheet .sh .wrap{display:flex;align-items:center;gap:10px;padding-block:10px;flex-wrap:wrap}
.psheet .sh h2{flex:1 1 200px;min-width:0}
.psheet main{display:grid;gap:16px;padding-block:16px 80px}
.psheet section h3{margin:0 0 10px;font-family:var(--f-display);font-size:22px;font-weight:700}
.fgrid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,200px),1fr));gap:12px}
.fgrid .wide{grid-column:1/-1}
textarea{font:inherit;color:var(--fg);background:var(--surface);border:1px solid var(--line);border-radius:9px;padding:9px 11px;width:100%;resize:vertical;min-height:64px}
.pline{display:grid;grid-template-columns:minmax(0,1fr) 76px 84px 104px 88px 104px 40px;gap:8px;align-items:start;padding:12px 0;border-top:1px dashed var(--line)}
.pline:first-child{border-top:0}
.pline.psec{grid-template-columns:1fr 40px;align-items:center}
.pline.psec input{font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--sumac);background:var(--sumac-soft);border-color:transparent}
.pline .des{display:grid;gap:6px}
.pline .lt{text-align:right;font-weight:700;padding-top:10px;font-variant-numeric:tabular-nums}
.pline small{display:none}
.phead{display:grid;grid-template-columns:minmax(0,1fr) 76px 84px 104px 88px 104px 40px;gap:8px;padding:4px 0 8px;border-bottom:1px solid var(--line);font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.phead span:nth-child(6){text-align:right}
.pline textarea{min-height:40px;padding-block:8px;font-style:italic}
.pline textarea:placeholder-shown{min-height:40px;height:40px}
.ptot{display:grid;gap:4px;margin-left:auto;max-width:340px;padding-top:10px;font-variant-numeric:tabular-nums}
.ptot div{display:flex;justify-content:space-between;gap:16px}
.ptot .big{font-size:18px;font-weight:700;border-top:1px solid var(--line);padding-top:8px;margin-top:4px;color:var(--cedar)}
.warn{background:var(--amber-soft);color:var(--amber);border-radius:10px;padding:10px 14px;font-weight:500}
.okbox{background:var(--cedar-soft);color:var(--cedar);border-radius:10px;padding:10px 14px;font-weight:500}
@media (max-width:820px){
  .prow{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"n t" "c c" "s a"}
  .prow .c-n{grid-area:n}.prow .c-c{grid-area:c}.prow .ttc{grid-area:t}.prow .c-s{grid-area:s}.prow .c-a{grid-area:a;justify-self:end}
  .pline{grid-template-columns:1fr 1fr 1fr;grid-template-areas:"d d d" "q u p" "v t x"}
  .pline .des{grid-area:d}.pline .q{grid-area:q}.pline .u{grid-area:u}.pline .p{grid-area:p}.pline .v{grid-area:v}.pline .lt{grid-area:t;text-align:left}
  .pline.psec{grid-template-columns:1fr 40px;grid-template-areas:none}.pline .x{grid-area:x;justify-self:end}
  .pline small{display:block;font-size:12px;color:var(--muted);font-weight:600;margin-bottom:3px}
  .phead{display:none}
}`;
document.head.appendChild(css);

/* ---------- statuts ---------- */
const COLS = { devis: "devis", facture: "factures", proposition: "propositions" };
const liste = type => P[COLS[type] || "devis"];
const NOMS = { devis: "Devis", facture: "Facture", proposition: "Proposition" };
const PROP_ST = { brouillon: ["Brouillon", "p-mute"], envoye: ["Envoyée", "p-info"], accepte: ["Devis créé", "p-ok"], refuse: ["Refusée", "p-out"] };
const DEVIS_ST = { brouillon: ["Brouillon", "p-mute"], envoye: ["Envoyé", "p-info"], accepte: ["Accepté", "p-ok"], refuse: ["Refusé", "p-out"], facture: ["Facturé", "p-ok"] };
function statut(p) {
  if (p.type === "proposition") { const s = PROP_ST[p.statut] || PROP_ST.brouillon; return { k: p.statut || "brouillon", t: s[0], c: s[1] }; }
  if (p.type === "devis") { const s = DEVIS_ST[p.statut] || DEVIS_ST.brouillon; return { k: p.statut || "brouillon", t: s[0], c: s[1] }; }
  const st = (p.paiement && p.paiement.statut) || "a_payer";
  if (st === "payee") return { k: "payee", t: "Payée", c: "p-ok" };
  if (st === "annulee") return { k: "annulee", t: "Annulée", c: "p-mute" };
  const ech = new Date((p.date || today()) + "T12:00:00"); ech.setDate(ech.getDate() + 30);
  if (ech.toISOString().slice(0, 10) < today()) return { k: "retard", t: "En retard", c: "p-out" };
  return { k: "a_payer", t: "À encaisser", c: "p-low" };
}
const all = () => [...P.devis, ...P.factures].sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.numero || "").localeCompare(a.numero || ""));

/* ---------- numérotation ---------- */
// Factures : numérotation continue par année (FAC-2026-003, FAC-2026-004…), sans trou.
// Les factures importées ou à l'ancien format comptent dans la suite.
// Devis : même principe (DEV-2026-004…).
const PRE = (type, y) => `${type === "facture" ? "FAC" : type === "proposition" ? "PROP" : "DEV"}-${y}-`;
const PRE_F = y => PRE("facture", y);
const estSuite = (x, y, type = x.type) => !x.importe && (x.numero || "").startsWith(PRE(type, y)) && /^\d+$/.test(x.numero.slice(PRE(type, y).length));
function rang(type, y) {
  const delAnnee = liste(type).filter(x => (x.date || "").startsWith(y));
  let max = delAnnee.filter(x => !estSuite(x, y, type)).length;
  delAnnee.filter(x => estSuite(x, y, type)).forEach(x => { max = Math.max(max, parseInt(x.numero.slice(PRE(type, y).length), 10)); });
  return max;
}
const rangFacture = y => rang("facture", y);
function numero(type, date) {
  const y = (date || today()).slice(0, 4);
  return PRE(type, y) + String(rang(type, y) + 1).padStart(3, "0");
  const ymd = (date || today()).replace(/-/g, "");
  const pre = type === "facture" ? `FAC-${ymd}-` : `${ymd}-`;
  const list = type === "facture" ? P.factures : P.devis;
  let max = 0; list.forEach(x => { if ((x.numero || "").startsWith(pre)) max = Math.max(max, +x.numero.slice(pre.length) || 0); });
  return pre + String(max + 1).padStart(2, "0");
}

/* Documents importés sans numéro : on leur donne le suivant de la série (par date d'émission). */
function numeroter(type) {
  const key = COLS[type];
  const sans = P[key].filter(x => !x.numero).sort((x, y) => (x.date || "").localeCompare(y.date || "") || x.id.localeCompare(y.id));
  if (!sans.length || !P.db) return;
  if (P.numerotage) { sans.forEach(x => { x.numero = P.numerotage[x.id] || ""; }); return; }
  P[key] = P[key].filter(x => x.numero);
  const nums = {};
  for (const x of sans) { x.numero = nums[x.id] = numero(type, x.date || today()); P[key].push(x); }
  P.numerotage = nums;
  Promise.all(sans.map(x => P.db.doc(`${key}/${x.id}`).update({ numero: nums[x.id] }).catch(() => {}))).finally(() => { P.numerotage = null; });
}
/* ---------- données ---------- */
export function start(db) {
  P.db = db; P.loaded = 0;
  const done = () => { P.loaded++; rerender(); };
  let a = false, b = false, c = false, d = false;
  const subs = [
    db.collection("devis").onSnapshot(s => { P.devis = s.docs.map(x => ({ id: x.id, ...x.data() })); numeroter("devis"); if (!a) { a = true; done(); } else rerender(); }, () => {}),
    db.collection("factures").onSnapshot(s => { P.factures = s.docs.map(x => ({ id: x.id, ...x.data() })); numeroter("facture"); if (!b) { b = true; done(); } else rerender(); }, () => {}),
    db.collection("propositions").onSnapshot(s => { P.propositions = s.docs.map(x => ({ id: x.id, ...x.data() })); numeroter("proposition"); rerender(); }, () => {}),
    db.collection("clients").onSnapshot(s => { P.clients = s.docs.map(x => ({ id: x.id, ...x.data() })); if (!c) { c = true; done(); } else rerender(); }, () => {}),
    db.collection("catalogue").onSnapshot(s => {
      P.carte = s.docs.map(x => ({ id: x.id, ...x.data() }));
      if (!P.carteLue) { P.carteLue = true; if (!P.carte.length) CARTE.forEach(m => save("catalogue", m.id, m).catch(() => {})); }
      rerender(); if (document.getElementById("ppick") && !document.getElementById("ppick").hidden) drawPick();
    }, () => {}),
    db.docSnap("config/entreprise", s => { P.config = { ...DEFAULT_CONFIG, ...Object.fromEntries(Object.entries(s.exists ? s.data() : {}).filter(([, v]) => v !== "" && v != null)) }; if (!d) { d = true; done(); } }, () => {}),
  ];
  return () => subs.forEach(u => u && u());
}
const save = (col, id, data) => { const x = JSON.parse(JSON.stringify(data)); delete x.id; x.maj = new Date().toISOString(); return P.db.doc(`${col}/${id}`).set(x); };

/* ---------- vues ---------- */
const totalProp = p => { const F = formules(p); return F.length ? Math.min(...F.map(f => f.ttc)) : 0; };
function viewPropositions() {
  if (P.loaded < 3) return `<div class="panel empty">Chargement…</div>`;
  const q = P.q.trim().toLowerCase();
  let list = P.propositions.slice().sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.numero || "").localeCompare(a.numero || ""));
  if (q) list = list.filter(p => [p.numero, p.objet, p.client && p.client.nom].join(" ").toLowerCase().includes(q));
  return `<div class="row"><div><h1>Propositions</h1><p class="muted" style="margin:4px 0 0">Plusieurs formules dans un seul document, avec un prix pour chacune. Quand le client choisit, « Transformer en devis » crée le devis numéroté de la formule retenue.</p></div><span class="sp"></span>
    <button class="btn" data-go="devis">Voir les devis</button><button class="btn primary" data-p="new-proposition">+ Nouvelle proposition</button></div>
  <div class="row"><span class="sp"></span><input id="p-q" type="search" placeholder="Client, numéro, objet…" value="${esc(P.q)}" style="max-width:280px" aria-label="Rechercher"></div>
  <section class="panel list">${list.length ? list.map(row).join("") : `<div class="empty">Aucune proposition pour l'instant. Créez-en une : chaque section devient une formule avec son propre prix.</div>`}</section>`;
}
export function view(name) {
  if (name === "carte") return viewCarte();
  if (name === "propositions") return viewPropositions();
  if (P.loaded < 3) return `<div class="panel empty">Chargement des devis et factures…</div>`;
  const kind = name === "devis" ? "devis" : name === "factures" ? "facture" : null;
  let list = all();
  if (kind) list = list.filter(p => p.type === kind);
  const chips = kind === "devis" ? [["tous", "Tous"], ["brouillon", "Brouillons"], ["envoye", "Envoyés"], ["accepte", "Acceptés"], ["facture", "Facturés"], ["refuse", "Refusés"]]
    : kind === "facture" ? [["tous", "Toutes"], ["a_payer", "À encaisser"], ["retard", "En retard"], ["payee", "Payées"], ["annulee", "Annulées"]]
    : [["tous", "Tout"], ["devis", "Devis"], ["facture", "Factures"], ["a_encaisser", "À encaisser"]];
  if (!chips.some(c => c[0] === P.filtre)) P.filtre = "tous";
  const f = P.filtre;
  if (f !== "tous") list = list.filter(p => f === "devis" || f === "facture" ? p.type === f : f === "a_encaisser" ? p.type === "facture" && ["a_payer", "retard"].includes(statut(p).k) : statut(p).k === f);
  const q = P.q.trim().toLowerCase();
  if (q) list = list.filter(p => [p.numero, p.objet, p.client && p.client.nom, p.client && p.client.attention].join(" ").toLowerCase().includes(q));

  const F = P.factures.filter(x => statut(x).k !== "annulee");
  const mois = today().slice(0, 7);
  const ttc = x => totaux(x).ttc;
  const aEnc = F.filter(x => ["a_payer", "retard"].includes(statut(x).k));
  const titre = kind === "devis" ? "Devis" : kind === "facture" ? "Factures" : "Historique";
  const intro = kind === "devis" ? "Propositions pour traiteur, livraisons et événements. Les numéros se suivent sans trou : " + numero("devis", today()) + " sera le prochain." : kind === "facture" ? "Factures émises et suivi des paiements. Les numéros se suivent sans trou : " + numero("facture", today()) + " sera la prochaine." : "Tous les devis et factures du restaurant, du plus récent au plus ancien.";
  const kpis = kind === "devis" ? [["En attente de réponse", P.devis.filter(x => x.statut === "envoye").length], ["Acceptés à facturer", P.devis.filter(x => x.statut === "accepte").length], ["Total devis", P.devis.length]]
    : [["Facturé ce mois (TTC)", eur(F.filter(x => (x.date || "").startsWith(mois)).reduce((s, x) => s + ttc(x), 0))], ["À encaisser", eur(aEnc.reduce((s, x) => s + ttc(x), 0))], [kind ? "Factures en retard" : "Documents", kind ? F.filter(x => statut(x).k === "retard").length : P.devis.length + P.factures.length]];
  return `<div class="row"><div><h1>${titre}</h1><p class="muted" style="margin:4px 0 0">${intro}</p></div><span class="sp"></span>
    ${kind ? "" : `<button class="btn" data-p="params">Paramètres</button><button class="btn" data-p="import">Importer un historique</button>`}
    ${kind === "devis" ? `<button class="btn" data-go="propositions">Propositions${P.propositions.length ? " (" + P.propositions.length + ")" : ""}</button>` : ""}
    ${kind !== "facture" ? `<button class="btn ${kind === "devis" ? "primary" : ""}" data-p="new-devis">+ Nouveau devis</button>` : ""}
    ${kind === "facture" ? `<button class="btn" data-p="compta">Export comptable</button>` : ""}
    ${kind !== "devis" ? `<button class="btn primary" data-p="new-facture">+ Nouvelle facture</button>` : ""}</div>
  ${!P.config.iban ? `<div class="banner row"><span style="flex:1 1 240px">Votre IBAN n'est pas encore enregistré : il n'apparaîtra pas sur les devis et factures.</span><button class="btn" data-p="params">Ajouter l'IBAN</button></div>` : ""}
  <div class="kpis" style="grid-template-columns:repeat(auto-fit,minmax(min(100%,150px),1fr))">${kpis.map(([l, v]) => `<div class="panel kpi"><span class="l">${l}</span><span class="v" style="font-size:30px;white-space:nowrap">${v}</span></div>`).join("")}</div>
  <div class="row"><div class="chips">${chips.map(([k, l]) => `<button class="chip" data-p="filtre" data-f="${k}" aria-pressed="${f === k}">${l}</button>`).join("")}</div><span class="sp"></span>
    <input id="p-q" type="search" placeholder="Client, numéro, objet…" value="${esc(P.q)}" style="max-width:280px" aria-label="Rechercher"></div>
  <section class="panel list">${list.length ? list.map(row).join("") : `<div class="empty">${(kind ? (kind === "devis" ? P.devis : P.factures) : all()).length ? "Aucun document ne correspond à ce filtre." : `Aucun ${kind === "facture" ? "facture" : "document"} pour l'instant. ${kind ? "" : "Créez un devis ou une facture, ou importez l'historique que Claude vous a préparé."}`}</div>`}</section>`;
}
function row(p) {
  const s = statut(p), isF = p.type === "facture", isP = p.type === "proposition";
  return `<div class="prow"><button class="link c-n" data-p="open" data-id="${esc(p.id)}" data-t="${p.type}"><div class="kind ${isF ? "f" : ""}">${NOMS[p.type] || "Devis"}</div><div class="num">${esc(p.numero || "—")}</div><div class="sub">${fdate(p.date)}</div></button>
  <button class="link c-c" data-p="open" data-id="${esc(p.id)}" data-t="${p.type}" style="min-width:0"><div class="name">${esc(p.client && p.client.nom || "Client à préciser")}</div><div class="sub">${esc(p.objet || "")}</div></button>
  <div class="ttc">${isP ? `<div class="sub" style="font-weight:400">${formules(p).length} formules · dès</div>${eur(totalProp(p))}` : eur(totaux(p).ttc)}<div class="sub" style="font-weight:400">TTC</div></div>
  <div class="c-s"><span class="pill ${s.c}">${s.t}</span></div>
  <div class="c-a">${isF && s.k === "retard" ? `<button class="btn" data-p="relance-row" data-id="${esc(p.id)}" title="${p.relances && p.relances.length ? "Dernière relance : " + fdate(p.relances[p.relances.length - 1]) : "Jamais relancée"}">Relancer</button>` : ""}<button class="btn" data-p="pdf" data-id="${esc(p.id)}" data-t="${p.type}" aria-label="PDF de ${esc(p.numero)}">PDF</button></div></div>`;
}

/* ---------- éditeur ---------- */
let E = null, EOrig = null;
const sheet = () => { let el = document.getElementById("psheet"); if (!el) { el = document.createElement("div"); el.id = "psheet"; el.className = "psheet"; el.hidden = true; document.body.appendChild(el); } return el; };
function nouvelle(type, base) {
  const d = today();
  const isP = type === "proposition";
  return { id: (type === "facture" ? "f_" : isP ? "pr_" : "d_") + Date.now().toString(36), type, numero: numero(type, d), date: d,
    statut: type !== "facture" ? "brouillon" : undefined, paiement: type === "facture" ? { statut: "a_payer", date: "", mode: "" } : undefined,
    client: { nom: "", attention: "", email: "", tel: "", adresse: "" }, livraison: { label: "Livraison", date: "", moment: "", details: "" },
    objet: "", lignes: isP ? [{ section: true, designation: "Formule 1", qte: 0, pu: 0, tva: 10 }, { designation: "", description: "", qte: 1, pu: 0, tva: 10 }, { section: true, designation: "Formule 2", qte: 0, pu: 0, tva: 10 }, { designation: "", description: "", qte: 1, pu: 0, tva: 10 }] : [{ designation: "", description: "", qte: 1, pu: 0, tva: 10 }],
    conditions: type === "devis" ? COND_DEVIS : isP ? COND_PROP : COND_FACT, ...(base || {}) };
}
function open(p, isNew) {
  E = clone(p); EOrig = isNew ? null : p.id;
  E.client = E.client || {}; E.livraison = E.livraison || { label: "Livraison" }; E.lignes = E.lignes || [];
  if (E.type === "facture") E.paiement = E.paiement || { statut: "a_payer" };
  draw(); const s = sheet(); s.hidden = false; s.scrollTop = 0; document.body.style.overflow = "hidden";
}
function close() { const pk = document.getElementById("ppick"); if (pk) pk.hidden = true; const s = sheet(); s.hidden = true; s.innerHTML = ""; document.body.style.overflow = ""; E = null; }
const fld = (k, label, v, attrs = "", cls = "") => `<label class="f ${cls}">${label}<input data-k="${k}" value="${esc(v ?? "")}" ${attrs}></label>`;
const area = (k, label, v, rows = 3, cls = "wide") => `<label class="f ${cls}">${label}<textarea data-k="${k}" rows="${rows}">${esc(v ?? "")}</textarea></label>`;
function draw() {
  const p = E, isF = p.type === "facture", isP = p.type === "proposition", s = statut(p), t = totaux(p);
  const desigs = [...new Set(all().flatMap(x => (x.lignes || []).map(l => l.designation)).filter(Boolean))];
  sheet().innerHTML = `
  <div class="sh"><div class="wrap">
    <button class="btn" data-p="close">← Retour</button>
    <h2>${NOMS[p.type]} <span class="num">${esc(p.numero)}</span> <span class="pill ${s.c}" style="vertical-align:middle">${s.t}</span></h2>
    <button class="btn" data-p="e-pdf">Télécharger le PDF</button>
    <button class="btn" data-p="e-mail">${navigator.canShare ? "Envoyer" : "Envoyer par e-mail"}</button>
    ${isF && EOrig && ["a_payer", "retard"].includes(s.k) ? `<button class="btn" data-p="e-relance">Relancer</button>` : ""}
    <button class="btn primary" data-p="e-save">Enregistrer</button>
  </div></div>
  <main class="wrap">
    ${isF && EOrig ? `<div class="warn">Facture déjà émise : modifiez-la seulement pour corriger une faute. Pour une vraie correction, annulez-la et créez une nouvelle facture.</div>` : ""}
    ${p.note ? `<div class="okbox">${esc(p.note)}</div>` : ""}
    <section class="panel pad"><h3>Document</h3><div class="fgrid">
      ${fld("numero", "Numéro", p.numero)}
      ${fld("date", isF ? "Date d'émission" : isP ? "Date de la proposition" : "Date du devis", p.date, 'type="date"')}
      ${isF ? `<label class="f">Paiement<select data-k="paiement.statut">${[["a_payer", "À encaisser"], ["payee", "Payée"], ["annulee", "Annulée"]].map(([k, l]) => `<option value="${k}" ${p.paiement.statut === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
        ${p.paiement.statut === "payee" ? fld("paiement.date", "Payée le", p.paiement.date, 'type="date"') + `<label class="f">Mode<select data-k="paiement.mode">${["", "Virement", "Carte bancaire", "Espèces", "Chèque"].map(m => `<option ${p.paiement.mode === m ? "selected" : ""}>${m}</option>`).join("")}</select></label>` : ""}
        ${fld("refDevis", "Réf. devis (facultatif)", p.refDevis)}`
      : `<label class="f">Statut<select data-k="statut">${Object.entries(isP ? PROP_ST : DEVIS_ST).map(([k, [l]]) => `<option value="${k}" ${p.statut === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>`}
    </div></section>
    <section class="panel pad"><h3>Client</h3><div class="fgrid">
      ${fld("client.nom", "Nom ou société", p.client.nom, 'list="dl-cli" autocomplete="off"')}
      ${fld("client.attention", "À l'attention de", p.client.attention)}
      ${fld("client.email", "E-mail", p.client.email, 'type="email"')}
      ${fld("client.tel", "Téléphone", p.client.tel, 'type="tel"')}
      ${area("client.adresse", "Adresse", p.client.adresse, 2)}
    </div><datalist id="dl-cli">${P.clients.map(c => `<option value="${esc(c.nom)}">`).join("")}</datalist></section>
    <section class="panel pad"><h3>Livraison ou événement</h3><div class="fgrid">
      <label class="f">Type<select data-k="livraison.label">${["Livraison", "Événement", "Retrait sur place"].map(l => `<option ${p.livraison.label === l ? "selected" : ""}>${l}</option>`).join("")}</select></label>
      ${fld("livraison.date", "Date", p.livraison.date, 'type="date"')}
      ${fld("livraison.moment", "Moment", p.livraison.moment, 'placeholder="au matin, 19 h 30…"')}
      ${area("livraison.details", "Lieu et détails", p.livraison.details, 2)}
    </div><p class="sub" style="margin:8px 0 0">Laissez vide pour ne pas afficher cette carte sur le PDF.</p></section>
    <section class="panel pad"><h3>Objet</h3>${fld("objet", "", p.objet, 'placeholder="Commande de taboulé, houmous et moutabal"')}</section>
    <section class="panel pad"><div class="row" style="margin-bottom:6px"><h3 style="margin:0">${isP ? "Formules" : "Prestations"}</h3><span class="sp"></span><button class="btn primary" data-p="pick">Choisir dans la carte</button><button class="btn" data-p="add-line">+ Ligne libre</button><button class="btn" data-p="add-sec">${isP ? "+ Formule" : "+ Section"}</button></div>
      ${isP ? `<p class="sub" style="margin:0 0 8px">Chaque titre de section est une formule. Les lignes en dessous en font partie, avec un total par formule.</p>` : ""}
      <datalist id="dl-unites">${["kg", "g", "pièces", "personnes", "litres", "bouteilles", "plateaux"].map(u => `<option value="${u}">`).join("")}</datalist><datalist id="dl-des">${desigs.map(d => `<option value="${esc(d)}">`).join("")}</datalist>
      <div class="phead" aria-hidden="true"><span>Désignation et détail</span><span>Qté</span><span>Unité</span><span>Prix unit. HT</span><span>TVA</span><span>Total HT</span><span></span></div><div id="p-lines">${p.lignes.map((l, i) => l.section ? `<div class="pline psec"><input data-li="${i}" data-lk="designation" value="${esc(l.designation)}" placeholder="${isP ? "Nom de la formule (ex. Formule 2 – Mezzés chauds et froids)" : "Titre de section (ex. Tartinables)"}" aria-label="Titre de section"><button class="icon out x" data-p="del-line" data-i="${i}" aria-label="Supprimer la section">×</button></div>` : `<div class="pline">
        <div class="des"><input data-li="${i}" data-lk="designation" data-sugg="des" autocomplete="off" value="${esc(l.designation)}" placeholder="Désignation (ex. Entrée – Taboulé)" aria-label="Désignation"><textarea data-li="${i}" data-lk="description" rows="1" placeholder="Détail en italique (facultatif)" aria-label="Description">${esc(l.description)}</textarea></div>
        <label class="q"><small>Qté</small><input data-li="${i}" data-lk="qte" type="number" step="any" inputmode="decimal" value="${esc(l.qte)}" aria-label="Quantité"></label>
        <label class="u"><small>Unité</small><input data-li="${i}" data-lk="unite" data-sugg="unite" autocomplete="off" value="${esc(l.unite || "")}" placeholder="kg, pièces…" aria-label="Unité"></label>
        <label class="p"><small>Prix unit. HT (€)</small><input data-li="${i}" data-lk="pu" type="number" step="0.01" inputmode="decimal" value="${esc(l.pu)}" aria-label="Prix unitaire HT"></label>
        <label class="v"><small>TVA</small><select data-li="${i}" data-lk="tva" aria-label="TVA">${TVAS.map(x => `<option value="${x}" ${+l.tva === x ? "selected" : ""}>${String(x).replace(".", ",")} %</option>`).join("")}</select></label>
        <div class="lt" data-lt="${i}"><label style="display:flex;gap:6px;align-items:center;font-weight:400;font-size:13px"><input type="checkbox" data-li="${i}" data-lk="inclus" ${l.inclus ? "checked" : ""} style="width:auto;min-height:0">Inclus</label>${l.inclus ? "" : (+l.pu ? eur((+l.qte || 0) * (+l.pu || 0)) : "Gratuit")}</div>
        <button class="icon out x" data-p="del-line" data-i="${i}" aria-label="Supprimer la ligne">×</button></div>`).join("")}</div>
      <div class="ptot" id="p-tot">${isP ? propHtml(p) : totHtml(t)}</div></section>
    <section class="panel pad"><h3>Conditions</h3>${area("conditions", "", p.conditions, 4)}<p class="sub" style="margin:6px 0 0">Laissez une ligne vide entre deux paragraphes.</p></section>
    <section class="row">
      ${p.type === "devis" && EOrig && p.statut !== "facture" ? `<button class="btn primary" data-p="to-facture">Transformer en facture</button>` : ""}
      ${isP && EOrig && !p.devisId ? `<button class="btn primary" data-p="to-devis">Transformer en devis</button>` : ""}
      ${isP && p.devisId ? `<button class="btn" data-p="goto" data-id="${esc(p.devisId)}" data-t="devis">Voir le devis</button>` : ""}
      ${p.type === "devis" && p.propositionId ? `<button class="btn" data-p="goto" data-id="${esc(p.propositionId)}" data-t="proposition">Voir la proposition</button>` : ""}
      ${p.type === "devis" && p.factureId ? `<button class="btn" data-p="goto" data-id="${esc(p.factureId)}" data-t="facture">Voir la facture</button>` : ""}
      ${isF && p.devisId ? `<button class="btn" data-p="goto" data-id="${esc(p.devisId)}" data-t="devis">Voir le devis</button>` : ""}
      ${EOrig ? `<button class="btn" data-p="dup">Dupliquer</button>` : ""}
      <span class="sp"></span>${EOrig ? `<button class="btn danger" data-p="del">Supprimer</button>` : ""}
    </section>
  </main>`;
}
function propHtml(p) {
  const F = formules(p);
  return F.length ? F.map(f => `<div><span>${esc(f.titre)}</span><span>${eur(f.ht)} HT · <b>${eur(f.ttc)} TTC</b></span></div>`).join("") : `<div><span>Ajoutez une formule</span><span></span></div>`;
}
function totHtml(t) {
  return `<div><span>Total HT</span><span>${eur(t.ht)}</span></div>${t.tvas.map(v => `<div><span>TVA ${String(v.taux).replace(".", ",")} %</span><span>${eur(v.montant)}</span></div>`).join("")}<div class="big"><span>Total TTC</span><span>${eur(t.ttc)}</span></div>`;
}
function setPath(o, path, v) { const k = path.split("."); let x = o; k.slice(0, -1).forEach(s => { x[s] = x[s] || {}; x = x[s]; }); x[k[k.length - 1]] = v; }
function refreshTotals() {
  E.lignes.forEach((l, i) => { const el = document.querySelector(`[data-lt="${i}"]`); if (el) { const t = el.querySelector("label"); el.textContent = l.inclus ? "" : (+l.pu ? eur((+l.qte || 0) * (+l.pu || 0)) : "Gratuit"); if (t) el.prepend(t); } });
  const t = document.getElementById("p-tot"); if (t) t.innerHTML = E.type === "proposition" ? propHtml(E) : totHtml(totaux(E));
}
function onInput(e) {
  if (!E) return;
  const el = e.target;
  if (el.dataset.k) {
    setPath(E, el.dataset.k, el.value);
    if (el.dataset.k === "client.nom" && e.type === "change") {
      const c = P.clients.find(c => c.nom.toLowerCase() === el.value.trim().toLowerCase());
      if (c) { ["attention", "email", "tel", "adresse"].forEach(k => { if (!E.client[k]) E.client[k] = c[k] || ""; }); draw(); }
    }
    if (["paiement.statut", "statut"].includes(el.dataset.k) && e.type === "change") {
      if (el.dataset.k === "paiement.statut" && el.value === "payee" && !E.paiement.date) { E.paiement.date = today(); E.paiement.mode = E.paiement.mode || "Virement"; }
      draw();
    }
  }
  if (el.dataset.lk) {
    const l = E.lignes[+el.dataset.li]; const k = el.dataset.lk;
    if (k === "inclus") { l.inclus = el.checked; if (l.inclus) { l.pu = 0; } if (e.type === "change") draw(); return; }
    l[k] = ["qte", "pu", "tva"].includes(k) ? (el.value === "" ? 0 : +el.value) : el.value;
    if (k === "designation" && e.type === "change" && !l.section) {
      const src = all().flatMap(x => x.lignes || []).find(x => x.designation === el.value);
      if (src && !+l.pu) { l.pu = src.pu; l.tva = src.tva; if (!l.description) l.description = src.description || ""; draw(); return; }
    }
    refreshTotals();
  }
}
document.addEventListener("input", onInput);
document.addEventListener("change", onInput);

async function enregistrer(quiet) {
  const p = E;
  if (!String(p.client.nom || "").trim()) { toast("Indiquez le nom du client."); return false; }
  p.lignes = p.lignes.filter(l => String(l.designation || "").trim() || +l.pu);
  if (!p.lignes.length) { toast("Ajoutez au moins une prestation."); draw(); return false; }
  const col = COLS[p.type];
  const dup = liste(p.type).find(x => x.numero === p.numero && x.id !== p.id);
  if (dup) { toast(`Le numéro ${p.numero} existe déjà. Changez-le avant d'enregistrer.`); return false; }
  try {
    await save(col, p.id, p);
    const cid = "cl_" + slug(p.client.nom);
    const old = P.clients.find(c => c.id === cid) || {};
    await save("clients", cid, { nom: p.client.nom, attention: p.client.attention || old.attention || "", email: p.client.email || old.email || "", tel: p.client.tel || old.tel || "", adresse: p.client.adresse || old.adresse || "" });
    EOrig = p.id; if (!quiet) toast(`${NOMS[p.type]} ${p.numero} enregistré${p.type !== "devis" ? "e" : ""}`);
    draw(); return true;
  } catch (e) { toast("Enregistrement impossible. Vérifiez la connexion."); return false; }
}

/* ---------- PDF ---------- */
const JSPDF_URL = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
const loadScript = src => new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`) && window.jspdf) return res(); const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
const asData = url => fetch(url).then(r => r.blob()).then(b => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }));
let IMG = null;
async function pdfDoc(p) {
  await loadScript(JSPDF_URL);
  if (!IMG) IMG = { logo: await asData("icons/logo-pdf.png"), filigrane: await asData("icons/filigrane.jpg") };
  return buildPiece({ jsPDF: window.jspdf.jsPDF, piece: p, config: P.config, logo: IMG.logo, filigrane: IMG.filigrane });
}
async function telecharger(p, btn) {
  if (btn) { btn.disabled = true; btn.dataset.t0 = btn.textContent; btn.textContent = "Création…"; }
  try { const d = await pdfDoc(p); d.save(nomFichier(p)); toast("PDF téléchargé : " + nomFichier(p)); }
  catch (e) { console.error(e); toast("Impossible de créer le PDF. Vérifiez la connexion internet."); }
  finally { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t0; } }
}
async function partager(p) {
  try {
    const d = await pdfDoc(p); const file = new File([d.output("blob")], nomFichier(p), { type: "application/pdf" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) await navigator.share({ files: [file], title: nomFichier(p) });
    else { d.save(nomFichier(p)); toast("Partage indisponible : le PDF a été téléchargé."); }
  } catch (e) { if (e && e.name !== "AbortError") toast("Partage impossible."); }
}

function messageClient(p, relance) {
  const c = P.config, t = totaux(p), isF = p.type === "facture", nom = (p.client && (p.client.attention || p.client.nom)) || "";
  const ech = new Date((p.date || today()) + "T12:00:00"); ech.setDate(ech.getDate() + 30);
  const isP = p.type === "proposition";
  const nRel = (p.relances || []).length;
  const sujet = relance ? `${nRel ? (nRel + 1) + "e relance" : "Relance"} – ${NOMS[p.type].toLowerCase()} ${p.numero} – ${c.nom || "Liban sur Seine"}` : `${NOMS[p.type]} ${p.numero} – ${c.nom || "Liban sur Seine"}`;
  if (relance && !isF) return { sujet, corps: `Bonjour${nom ? " " + nom : ""},\n\nJe me permets de revenir vers vous au sujet de ${isP ? "notre proposition" : "notre devis"} ${p.numero}${p.objet ? " – " + p.objet : ""}, envoyé${isP ? "e" : ""} le ${fdate(p.envoyeLe || p.date)}${isP ? "" : ` (${eur(t.ttc)} TTC)`}.\n\nAvez-vous pu en prendre connaissance ? Nous restons à votre disposition pour l'ajuster à vos envies (menu, nombre de personnes, date), et nous serions ravis de vous accueillir ou de vous livrer.\n\n${isP ? "Il vous suffit de nous indiquer la formule retenue." : "Pour confirmer, il suffit de nous renvoyer le devis signé."}\n\nCordialement,\n${c.nom || "Liban sur Seine"}\n${c.tel || ""}` };
  const corps = isP && !relance
    ? `Bonjour${nom ? " " + nom : ""},\n\nVeuillez trouver ci-joint notre proposition ${p.numero}${p.objet ? " – " + p.objet : ""}, avec ${formules(p).length} formules au choix :\n${formules(p).map(f => `- ${f.titre} : ${eur(f.ttc)} TTC`).join("\n")}\n\nIl vous suffit de nous indiquer la formule retenue : nous vous enverrons aussitôt le devis correspondant. Nous pouvons bien sûr adapter les formules à vos envies.\n\nCordialement,\n${c.nom || "Liban sur Seine"}\n${c.tel || ""}`
    : relance
    ? `Bonjour${nom ? " " + nom : ""},\n\nSauf erreur de notre part, la facture ${p.numero} du ${fdate(p.date)} d'un montant de ${eur(t.ttc)} TTC reste à régler (échéance : ${fdate(ech.toISOString().slice(0, 10))}).\n\nVous trouverez la facture en pièce jointe. Le règlement peut se faire par virement :\n${c.titulaire ? "Titulaire : " + c.titulaire + "\n" : ""}${c.iban ? "IBAN : " + c.iban + "\n" : ""}${c.bic ? "BIC : " + c.bic + "\n" : ""}\n${nRel ? "Sans règlement de votre part sous 8 jours, des pénalités de retard pourront être appliquées conformément à nos conditions de paiement.\n\n" : ""}Si le paiement a déjà été effectué, merci de ne pas tenir compte de ce message.\n\nCordialement,\n${c.nom || "Liban sur Seine"}\n${c.tel || ""}`
    : `Bonjour${nom ? " " + nom : ""},\n\nVeuillez trouver ci-joint ${isF ? "notre facture" : "notre devis"} ${p.numero}${p.objet ? " – " + p.objet : ""}, d'un montant de ${eur(t.ttc)} TTC.\n\n${isF ? "Paiement à 30 jours par virement. Merci de rappeler le numéro de facture." : "N'hésitez pas à nous contacter pour toute question. Pour valider, il suffit de nous renvoyer le devis signé."}\n\nCordialement,\n${c.nom || "Liban sur Seine"}\n${c.tel || ""}`;
  return { sujet, corps };
}
async function envoyer(p, relance, btn) {
  const { sujet, corps } = messageClient(p, relance), mail = (p.client && p.client.email) || "";
  if (btn) { btn.disabled = true; btn.dataset.t0 = btn.textContent; btn.textContent = "Préparation…"; }
  try {
    const d = await pdfDoc(p); const file = new File([d.output("blob")], nomFichier(p), { type: "application/pdf" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: sujet, text: corps }); } catch (e) { if (e && e.name === "AbortError") return; throw e; }
    } else {
      d.save(nomFichier(p));
      location.href = `mailto:${encodeURIComponent(mail)}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps + "\n\n(PDF joint : " + nomFichier(p) + ")")}`;
      toast("PDF téléchargé : joignez-le au message qui s'ouvre.");
    }
    if (relance) { const r = [...(p.relances || []), today()]; p.relances = r; await P.db.doc(COLS[p.type] + "/" + p.id).update({ relances: r }); toast("Relance notée le " + fdate(today())); rerender(); }
    else if (p.type !== "facture" && (p.statut || "brouillon") === "brouillon") { p.statut = "envoye"; p.envoyeLe = today(); await P.db.doc(COLS[p.type] + "/" + p.id).update({ statut: "envoye", envoyeLe: today() }); if (E && E.id === p.id) { E.statut = "envoye"; E.envoyeLe = p.envoyeLe; draw(); } }
  } catch (e) { console.error(e); toast("Envoi impossible. Vérifiez la connexion internet."); }
  finally { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t0; } }
}

/* ---------- export comptable ---------- */
function exportCompta() {
  const L = P.factures.slice().sort((x, y) => (x.numero || "").localeCompare(y.numero || ""));
  if (!L.length) { toast("Aucune facture à exporter."); return; }
  const n2 = v => (Math.round((+v || 0) * 100) / 100).toFixed(2).replace(".", ",");
  const q = v => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const tauxs = [...new Set(L.flatMap(f => (f.lignes || []).filter(l => !l.section).map(l => +l.tva || 0)))].sort((x, y) => x - y);
  const head = ["Numéro", "Date", "Client", "Objet", "Total HT", ...tauxs.flatMap(t => [`HT ${String(t).replace(".", ",")} %`, `TVA ${String(t).replace(".", ",")} %`]), "Total TVA", "Total TTC", "Statut", "Payée le", "Mode de paiement", "Réf. devis"];
  const rows = L.map(f => {
    const t = totaux(f), s = statut(f), par = {};
    (f.lignes || []).filter(l => !l.section).forEach(l => { const k = +l.tva || 0, ht = (+l.qte || 0) * (+l.pu || 0); par[k] = (par[k] || 0) + ht; });
    return [f.numero, f.date, f.client && f.client.nom, f.objet, n2(t.ht), ...tauxs.flatMap(k => [n2(par[k] || 0), n2((par[k] || 0) * k / 100)]), n2(t.tva), n2(t.ttc), s.t, f.paiement && f.paiement.date, f.paiement && f.paiement.mode, f.refDevis].map(q).join(";");
  });
  const blob = new Blob(["\ufeff" + [head.map(q).join(";"), ...rows].join("\r\n")], { type: "text/csv;charset=utf-8" });
  const el = document.createElement("a"); el.href = URL.createObjectURL(blob); el.download = `factures-liban-sur-seine-${today()}.csv`; document.body.appendChild(el); el.click(); setTimeout(() => { URL.revokeObjectURL(el.href); el.remove(); }, 1500);
  toast(`Export comptable : ${L.length} factures`);
}

/* ---------- paramètres et import ---------- */
function params() {
  const c = P.config, keys = [["nom", "Nom du restaurant"], ["sousTitre", "Sous-titre"], ["adresse", "Adresse"], ["cpVille", "Code postal et ville"], ["tel", "Téléphone"], ["site", "Site web"], ["titulaire", "Titulaire du compte"], ["banque", "Banque et agence"], ["iban", "IBAN"], ["bic", "BIC"], ["raisonSociale", "Raison sociale"], ["siret", "SIRET (affiché en pied de page)"], ["tvaIntra", "N° TVA intracommunautaire"]];
  const lay = document.getElementById("layer");
  lay.innerHTML = `<div class="overlay"><form class="modal" id="pf"><h2>Paramètres des devis et factures</h2><p class="sub" style="margin:0">Ces informations apparaissent sur tous les PDF.</p>
    <div class="grid2">${keys.map(([k, l]) => `<label class="f ${["banque", "iban"].includes(k) ? "" : ""}">${l}<input id="cfg-${k}" value="${esc(c[k] || "")}"></label>`).join("")}</div>
    ${!c.siret ? `<p class="sub" style="margin:0;color:var(--amber)">Le SIRET est une mention obligatoire sur une facture. Ajoutez-le pour qu'il s'affiche en pied de page.</p>` : ""}
    <div class="row"><span class="sp"></span><button type="button" class="btn" id="pf-x">Annuler</button><button type="submit" class="btn primary">Enregistrer</button></div></form></div>`;
  const close2 = () => lay.innerHTML = "";
  document.getElementById("pf-x").onclick = close2;
  document.getElementById("pf").onsubmit = async e => { e.preventDefault(); const d = {}; keys.forEach(([k]) => d[k] = document.getElementById("cfg-" + k).value.trim()); try { await P.db.doc("config/entreprise").set(d); P.config = { ...DEFAULT_CONFIG, ...d }; toast("Paramètres enregistrés"); close2(); } catch (x) { toast("Enregistrement impossible."); } };
}
function importer() {
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = ".json,application/json";
  inp.onchange = async () => {
    const f = inp.files && inp.files[0]; if (!f) return;
    try {
      const data = JSON.parse(await f.text());
      if (data.format !== "historique-liban-sur-seine") throw new Error("format");
      let n = 0, skip = 0;
      for (const [col, list, mine] of [["devis", data.devis, P.devis], ["factures", data.factures, P.factures], ["propositions", data.propositions, P.propositions], ["clients", data.clients, P.clients]]) {
        for (const x of list || []) { if (!x.id || mine.some(m => m.id === x.id)) { skip++; continue; }
          if (!x.numero && col !== "clients") { x.numero = numero(x.type, x.date || today()); mine.push({ ...x }); } // numéro attribué à l'import : suit la série
          await save(col, x.id, x); n++; }
      }
      toast(`Historique importé : ${n} élément${n > 1 ? "s" : ""} ajouté${n > 1 ? "s" : ""}${skip ? `, ${skip} déjà présent${skip > 1 ? "s" : ""}` : ""}.`);
    } catch (e) { toast("Ce fichier n'est pas un historique Liban sur Seine valide."); }
  };
  inp.click();
}

/* ---------- ajout de ligne dans la section (formule) en cours ---------- */
let derniereLigne = -1;
document.addEventListener("focusin", e => { const i = e.target.dataset && e.target.dataset.li; if (i != null) derniereLigne = +i; });
function insererLigne(nl) {
  const L = E.lignes;
  let i = derniereLigne >= 0 && derniereLigne < L.length ? derniereLigne : L.length - 1;
  // fin du groupe contenant i
  let fin = i + 1; while (fin < L.length && !L[fin].section) fin++;
  let debut = i; while (debut > 0 && !L[debut].section) debut--;
  const vide = L.slice(debut, fin).findIndex(x => !x.section && !String(x.designation || "").trim() && !+x.pu);
  if (vide >= 0) L.splice(debut + vide, 1, nl); else L.splice(fin, 0, nl);
}

/* ---------- suggestions sous les champs Désignation et Unité ---------- */
const UNITES = ["personne", "personnes", "pièces", "portions", "plateaux", "kg", "g", "litres", "bouteilles", "pers."];
const nz = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
function suggBox() { let el = document.getElementById("sugg"); if (!el) { el = document.createElement("div"); el.id = "sugg"; el.style.cssText = "position:fixed;z-index:60;background:var(--card,#fffdf6);border:1px solid var(--line,#ddd);border-radius:14px;box-shadow:0 12px 30px rgba(0,0,0,.18);max-height:46vh;overflow:auto;display:none"; document.body.appendChild(el); } return el; }
function montrerSugg(inp) {
  const box = suggBox(), k = inp.dataset.sugg, q = nz(inp.value).trim();
  let opts = [];
  if (k === "unite") opts = UNITES.filter(u => !q || nz(u).startsWith(q)).map(u => ({ t: u, v: u }));
  else if (q) {
    const vus = new Set();
    carte().forEach(m => { if (nz(m.designation).includes(q) && !vus.has(m.designation)) { vus.add(m.designation); opts.push({ t: m.designation, s: (+m.pu ? eur(m.pu) : "") + " · " + (m.categorie || ""), m }); } });
    all().concat(P.propositions).flatMap(x => x.lignes || []).forEach(l => { if (!l.section && l.designation && nz(l.designation).includes(q) && !vus.has(l.designation)) { vus.add(l.designation); opts.push({ t: l.designation, s: (+l.pu ? eur(l.pu) : "") + " · déjà utilisé", m: l }); } });
    opts.sort((a, b) => ((nz(a.t).startsWith(q) ? 0 : 1) - (nz(b.t).startsWith(q) ? 0 : 1)) || (a.m && a.m.categorie ? 0 : 1) - (b.m && b.m.categorie ? 0 : 1) || a.t.length - b.t.length); opts = opts.slice(0, 8);
  }
  if (!opts.length) { box.style.display = "none"; return; }
  const r = inp.getBoundingClientRect(), bas = window.innerHeight - r.bottom;
  box.style.left = r.left + "px"; box.style.width = Math.max(r.width, 220) + "px";
  if (bas < 200 && r.top > bas) { box.style.top = ""; box.style.bottom = (window.innerHeight - r.top + 4) + "px"; } else { box.style.bottom = ""; box.style.top = (r.bottom + 4) + "px"; }
  box.innerHTML = opts.map((o, j) => `<button type="button" data-sg="${j}" style="display:block;width:100%;text-align:left;padding:11px 14px;border:0;border-bottom:1px solid var(--line,#eee);background:none;font:inherit;cursor:pointer"><b style="font-weight:600">${esc(o.t)}</b>${o.s ? `<br><small style="color:var(--muted,#777)">${esc(o.s)}</small>` : ""}</button>`).join("");
  box.style.display = "block";
  box.querySelectorAll("[data-sg]").forEach(b => b.addEventListener("pointerdown", ev => { ev.preventDefault();
    const o = opts[+b.dataset.sg], l = E && E.lignes[+inp.dataset.li]; if (!l) return;
    if (k === "unite") l.unite = o.v;
    else { l.designation = o.t; if (o.m) { if (!l.description) l.description = o.m.description || ""; if (!+l.pu) l.pu = +o.m.pu || 0; l.tva = +o.m.tva || l.tva || 10; if (o.m.unite && !l.unite) l.unite = o.m.unite; } }
    inp.value = k === "unite" ? o.v : o.t; box.style.display = "none"; inp.blur(); draw(); }));
}
document.addEventListener("focusin", e => { if (e.target.dataset && e.target.dataset.sugg) montrerSugg(e.target); });
document.addEventListener("input", e => { if (e.target.dataset && e.target.dataset.sugg) montrerSugg(e.target); });
document.addEventListener("focusout", e => { if (e.target.dataset && e.target.dataset.sugg) setTimeout(() => { if (!document.activeElement || !document.activeElement.dataset || !document.activeElement.dataset.sugg) suggBox().style.display = "none"; }, 150); });
const recaler = () => { const b = document.getElementById("sugg"), ae = document.activeElement; if (!b || b.style.display === "none") return; if (ae && ae.dataset && ae.dataset.sugg) montrerSugg(ae); else b.style.display = "none"; };
document.addEventListener("scroll", recaler, true); window.addEventListener("resize", recaler);

/* ---------- actions ---------- */
const find = (id, t) => (liste(t) || P.devis).find(x => x.id === id);
function versDevis(prop) {
  const F = formules(prop);
  if (!F.length) { toast("Ajoutez au moins une formule avec un prix."); return; }
  const lay = document.getElementById("layer");
  lay.innerHTML = `<div class="overlay"><div class="modal"><h2>Quelle formule le client a choisie ?</h2><p class="sub" style="margin:0">Un devis numéroté est créé avec cette formule. La proposition passe en « Devis créé ».</p>
    <div style="display:grid;gap:8px">${F.map((f, i) => `<button class="btn" data-fo="${i}" style="justify-content:space-between;text-align:left;min-height:54px"><span>${esc(f.titre)}</span><b>${eur(f.ttc)} TTC</b></button>`).join("")}</div>
    <div class="row"><span class="sp"></span><button class="btn" id="fo-x">Annuler</button></div></div></div>`;
  document.getElementById("fo-x").onclick = () => lay.innerHTML = "";
  lay.querySelectorAll("[data-fo]").forEach(b => b.onclick = async () => {
    const f = F[+b.dataset.fo]; lay.innerHTML = "";
    const d = today();
    const dv = nouvelle("devis", { client: clone(prop.client || {}), livraison: clone(prop.livraison || {}), objet: [prop.objet, f.titre].filter(Boolean).join(" – "),
      lignes: [{ section: true, designation: f.titre, description: "", qte: 0, pu: 0, tva: 10 }, ...clone(f.lignes)], propositionId: prop.id, refProposition: prop.numero });
    dv.date = d; dv.numero = numero("devis", d);
    try { await save("devis", dv.id, dv); await P.db.doc(`propositions/${prop.id}`).update({ statut: "accepte", devisId: dv.id, formuleChoisie: f.titre });
      toast(`Devis ${dv.numero} créé : ${f.titre}`); open(dv, false); }
    catch (x) { toast("Création du devis impossible."); }
  });
}
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-p]"); if (!b) return;
  const a = b.dataset.p;
  if (a === "filtre") { P.filtre = b.dataset.f; rerender(); return; }
  if (a === "new-devis") return open(nouvelle("devis"), true);
  if (a === "new-facture") return open(nouvelle("facture"), true);
  if (a === "new-proposition") return open(nouvelle("proposition"), true);
  if (a === "open" || a === "goto") { const p = find(b.dataset.id, b.dataset.t); if (p) open(p, false); else toast("Document introuvable."); return; }
  if (a === "pdf") { const p = find(b.dataset.id, b.dataset.t); if (p) telecharger(p, b); return; }
  if (a === "params") return params();
  if (a === "compta") return exportCompta();
  if (a === "ventes") return ventes();
  if (a === "relancer") { const p = find(b.dataset.id, b.dataset.t); if (p) envoyer(p, true, b); return; }
  if (a === "relance-row") { const p = find(b.dataset.id, "facture"); if (p) envoyer(p, true, b); return; }
  if (a === "pick-cat") { P.pick.cat = b.dataset.c; drawPick(); return; }
  if (a === "pick-add") { const m = carte().find(x => x.id === b.dataset.id); if (m && E) { const l = E.lignes.find(l => l.designation === m.designation && +l.pu === +m.pu); if (l) l.qte = (+l.qte || 0) + 1; else insererLigne({ designation: m.designation, description: m.description || "", qte: 1, pu: +m.pu || 0, tva: +m.tva || 10 }); drawPick(); } return; }
  if (a === "pick-minus") { if (E) { const i = E.lignes.findIndex(l => l.designation === b.dataset.d); if (i >= 0) { E.lignes[i].qte = (+E.lignes[i].qte || 0) - 1; if (E.lignes[i].qte <= 0) E.lignes.splice(i, 1); } drawPick(); } return; }
  if (a === "pick-done") { pickEl().hidden = true; draw(); return; }
  if (a === "carte-cat") { P.carteCat = b.dataset.c; rerender(); return; }
  if (a === "carte-edit") return carteForm(carte().find(x => x.id === b.dataset.id));
  if (a === "carte-new") return carteForm(null);
  if (a === "import") return importer();
  if (!E) return;
  if (a === "close") return close();
  if (a === "pick") { P.pick = { cat: "", q: "" }; pickEl().hidden = false; drawPick(); setTimeout(() => document.getElementById("pk-q")?.focus(), 50); return; }
  if (a === "add-sec") { E.lignes.push({ section: true, designation: "", description: "", qte: 0, pu: 0, tva: 10 }); draw(); const ins = document.querySelectorAll(".psec input"); ins[ins.length - 1]?.focus(); return; }
  if (a === "add-line") { const L = E.lignes; let i = derniereLigne >= 0 && derniereLigne < L.length ? derniereLigne : L.length - 1; let fin = i + 1; while (fin < L.length && !L[fin].section) fin++; if (!L.length) fin = 0;
    L.splice(fin, 0, { designation: "", description: "", qte: 1, pu: 0, tva: 10 }); draw(); const el = document.querySelector(`[data-li="${fin}"][data-lk="designation"]`); if (el) { el.focus(); el.scrollIntoView({ block: "center" }); } return; }
  if (a === "del-line") { E.lignes.splice(+b.dataset.i, 1); draw(); return; }
  if (a === "e-save") return enregistrer();
  if (a === "to-devis") { if (await enregistrer(true)) versDevis(E); return; }
  if (a === "e-pdf") { if (await enregistrer(true)) telecharger(E, b); return; }
  if (a === "e-share") { if (await enregistrer(true)) partager(E); return; }
  if (a === "e-mail") { if (await enregistrer(true)) envoyer(E, false, b); return; }
  if (a === "e-relance") { if (await enregistrer(true)) envoyer(E, true, b); return; }
  if (a === "dup") { const x = clone(E); const d = today(); open({ ...x, id: (x.type === "facture" ? "f_" : x.type === "proposition" ? "pr_" : "d_") + Date.now().toString(36), numero: numero(x.type, d), date: d, statut: x.type !== "facture" ? "brouillon" : undefined, devisId: undefined, propositionId: undefined, refProposition: undefined, formuleChoisie: undefined, paiement: x.type === "facture" ? { statut: "a_payer", date: "", mode: "" } : undefined, factureId: undefined, devisId: undefined, refDevis: undefined, note: undefined, importe: undefined }, true); toast("Copie créée. Pensez à l'enregistrer."); return; }
  if (a === "to-facture") {
    if (!(await enregistrer(true))) return;
    const dv = clone(E); const d = today();
    const f = nouvelle("facture", { client: dv.client, livraison: dv.livraison, objet: dv.objet, lignes: dv.lignes, devisId: dv.id, refDevis: dv.numero, conditions: `Réf. devis N° ${dv.numero}\n\n${COND_FACT}` });
    f.date = d; f.numero = numero("facture", d);
    try { await save("factures", f.id, f); await P.db.doc(`devis/${dv.id}`).update({ statut: "facture", factureId: f.id }); toast(`Facture ${f.numero} créée à partir du devis`); open(f, false); }
    catch (x) { toast("Création de la facture impossible."); }
    return;
  }
  if (a === "del") {
    if (EOrig && E.type !== "proposition") {
      const y = (E.date || "").slice(0, 4);
      const derniere = estSuite(E, y) && parseInt(E.numero.slice(PRE(E.type, y).length), 10) === rang(E.type, y);
      if (!derniere) { toast(E.type === "facture" ? "Pour que les numéros se suivent sans trou, cette facture ne peut pas être supprimée. Mettez son paiement sur « Annulée »." : "Pour que les numéros se suivent sans trou, ce devis ne peut pas être supprimé. Mettez son statut sur « Refusé »."); return; }
    }
    if (!b.classList.contains("armed")) { b.classList.add("armed"); b.textContent = `Confirmer : supprimer ${E.type === "facture" ? "la facture" : E.type === "proposition" ? "la proposition" : "le devis"} ${E.numero}`; return; }
    try { await P.db.doc(`${COLS[E.type]}/${E.id}`).delete(); toast("Supprimé"); close(); } catch (x) { toast("Suppression impossible."); }
  }
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && E && !document.getElementById("layer").innerHTML) close(); });
document.addEventListener("input", e => { if (e.target.id === "p-q") { P.q = e.target.value; rerender(); } if (e.target.id === "pk-q") { P.pick.q = e.target.value; drawPick(true); } });


/* ---------- carte du restaurant ---------- */
const carte = () => (P.carte.length ? P.carte : CARTE).slice().sort((a, b) => cats().indexOf(a.categorie) - cats().indexOf(b.categorie) || 0);
const cats = () => { const extra = (P.carte || []).map(x => x.categorie).filter(c => c && !CATEGORIES.includes(c)); return [...CATEGORIES, ...new Set(extra)]; };
const pickEl = () => { let el = document.getElementById("ppick"); if (!el) { el = document.createElement("div"); el.id = "ppick"; el.className = "psheet"; el.style.zIndex = 30; el.hidden = true; document.body.appendChild(el); } return el; };
function drawPick(listOnly) {
  if (!E) return;
  const q = P.pick.q.trim().toLowerCase(), cat = P.pick.cat;
  const items = carte().filter(m => (q || !cat || m.categorie === cat) && (!q || (m.designation + " " + (m.description || "")).toLowerCase().includes(q)));
  const qteDe = m => { const l = E.lignes.find(l => l.designation === m.designation && +l.pu === +m.pu); return l ? +l.qte || 0 : 0; };
  const n = E.lignes.filter(l => l.designation).length;
  let cur = null;
  const list = items.length ? items.map(m => { const h = m.categorie !== cur && (q || !cat) ? `<div class="pad" style="padding-block:14px 4px"><span class="tag">${esc(m.categorie)}</span></div>` : ""; cur = m.categorie; const k = qteDe(m);
    return h + `<div class="mv" style="grid-template-columns:minmax(0,1fr) auto"><button class="link" data-p="pick-add" data-id="${esc(m.id)}" style="min-width:0"><div class="name">${esc(m.designation)}</div>${m.description ? `<div class="sub">${esc(m.description)}</div>` : ""}<div class="sub" style="font-weight:600;color:var(--fg)">${+m.pu ? eur(m.pu) : "Gratuit"}${+m.tva !== 10 ? ` · TVA ${String(m.tva).replace(".", ",")} %` : ""}</div></button>
      <div class="row" style="gap:6px;flex-wrap:nowrap">${k ? `<button class="icon out" data-p="pick-minus" data-d="${esc(m.designation)}" aria-label="Retirer un ${esc(m.designation)}">−</button><span class="qty" style="min-width:22px;text-align:center">${qteTxt(k)}</span>` : ""}<button class="icon in" data-p="pick-add" data-id="${esc(m.id)}" aria-label="Ajouter ${esc(m.designation)}">+</button></div></div>`; }).join("")
    : `<div class="empty">Aucun plat ne correspond.</div>`;
  if (listOnly && document.getElementById("pk-list")) { document.getElementById("pk-list").innerHTML = list; return; }
  pickEl().innerHTML = `<div class="sh"><div class="wrap"><h2>Choisir dans la carte</h2><button class="btn primary" data-p="pick-done">Terminé (${n} ligne${n > 1 ? "s" : ""})</button></div>
    <div class="wrap" style="padding-bottom:10px;display:grid;gap:8px"><input id="pk-q" type="search" placeholder="Chercher un plat : taboulé, kebbé, baklawa…" value="${esc(P.pick.q)}" aria-label="Chercher un plat">
    <div class="chips" style="flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none"><button class="chip" data-p="pick-cat" data-c="" aria-pressed="${!cat}">Tout</button>${cats().map(c => `<button class="chip" data-p="pick-cat" data-c="${esc(c)}" aria-pressed="${cat === c}" style="white-space:nowrap">${esc(c)}</button>`).join("")}</div></div></div>
    <main class="wrap" style="padding-block:8px 80px"><p class="sub" style="margin:0">Touchez un plat pour l'ajouter. Touchez encore pour augmenter la quantité. Vous pourrez modifier prix et quantités ensuite.</p><section class="panel" id="pk-list">${list}</section></main>`;
}
function viewCarte() {
  const cat = P.carteCat;
  const items = carte().filter(m => !cat || m.categorie === cat);
  let cur = null;
  return `<div class="row"><div><h1>Carte</h1><p class="muted" style="margin:4px 0 0">Plats et boissons proposés dans les devis et factures. Repris de libansurseine.com/menu.</p></div><span class="sp"></span>${LSS() ? `<button class="btn" data-p="ventes">Enregistrer des ventes</button>` : ""}<button class="btn primary" data-p="carte-new">+ Ajouter un article</button></div>
  <div class="chips"><button class="chip" data-p="carte-cat" data-c="" aria-pressed="${!cat}">Tout (${carte().length})</button>${cats().map(c => `<button class="chip" data-p="carte-cat" data-c="${esc(c)}" aria-pressed="${cat === c}">${esc(c)}</button>`).join("")}</div>
  <section class="panel">${items.map(m => { const h = m.categorie !== cur && !cat ? `<div class="pad" style="padding-block:14px 4px"><span class="tag">${esc(m.categorie)}</span></div>` : ""; cur = m.categorie;
    return h + `<div class="mv" style="grid-template-columns:minmax(0,1fr) auto"><button class="link" data-p="carte-edit" data-id="${esc(m.id)}" style="min-width:0"><div class="name">${esc(m.designation)}</div>${m.description ? `<div class="sub">${esc(m.description)}</div>` : ""}${(m.recette || []).length ? (() => { const c = coutRecette(m); return `<div class="sub" style="font-weight:600">Coût ${eur(c.cout)} · food cost ${c.ht ? Math.round(c.pct) + " %" : "—"}${c.manque ? " (incomplet)" : ""}</div>`; })() : ""}</button><span class="qty">${+m.pu ? eur(m.pu) : "Gratuit"}<small style="display:block;font-weight:400">TVA ${String(m.tva).replace(".", ",")} %</small></span></div>`; }).join("")}</section>`;
}
const LSS = () => window.__lss || null;
const prodDe = id => { const L = LSS(); return L ? L.S.produits.find(x => x.id === id) : null; };
function coutRecette(m) {
  let cout = 0, manque = 0;
  (m.recette || []).forEach(r => { const p = prodDe(r.produitId); if (p && +p.prix) cout += (+r.qte || 0) * (+p.prix); else manque++; });
  const ht = (+m.pu || 0) / (1 + (+m.tva || 0) / 100);
  return { cout, manque, ht, marge: ht - cout, pct: ht ? cout / ht * 100 : 0 };
}
function blocRecette(m) {
  const R = m.recette || [], c = coutRecette(m);
  return `<div style="border-top:1px solid var(--line);padding-top:12px;display:grid;gap:8px"><div class="row"><h3 style="margin:0">Fiche technique</h3><span class="sp"></span><button type="button" class="btn" id="cf-ing">+ Ingrédient</button></div>
    <p class="sub" style="margin:0">Quantité d'ingrédient pour <b>une portion</b>, dans l'unité du stock. Quand vous enregistrez des ventes, le stock est déduit automatiquement.</p>
    ${R.length ? R.map((r, i) => { const p = prodDe(r.produitId); return `<div class="row" style="gap:8px;flex-wrap:nowrap"><span style="flex:1;min-width:0"><span class="name">${esc(p ? p.nom : r.nom + " (introuvable)")}</span><span class="sub" style="display:block">${p && +p.prix ? eur((+r.qte || 0) * p.prix) + " · " + eur(p.prix) + " / " + esc(p.unite) : "prix d'achat inconnu"}</span></span><input data-ri="${i}" type="number" step="0.001" min="0" inputmode="decimal" value="${esc(r.qte)}" style="width:90px" aria-label="Quantité par portion"><span class="sub" style="width:42px">${esc(p ? p.unite : r.unite || "")}</span><button type="button" class="icon" data-rx="${i}" aria-label="Retirer">×</button></div>`; }).join("")
      : `<p class="sub" style="margin:0;font-style:italic">Aucun ingrédient pour l'instant.</p>`}
    ${R.length ? `<div class="kpis" style="grid-template-columns:repeat(3,1fr);margin:0"><div class="panel kpi" style="padding:10px"><span class="l">Coût matière</span><span class="v" style="font-size:18px">${eur(c.cout)}</span></div><div class="panel kpi" style="padding:10px"><span class="l">Marge HT</span><span class="v" style="font-size:18px">${eur(c.marge)}</span></div><div class="panel kpi" style="padding:10px"><span class="l">Food cost</span><span class="v" style="font-size:18px;color:${c.pct > 35 ? "var(--sumac)" : c.pct > 30 ? "var(--amber)" : "inherit"}">${c.ht ? Math.round(c.pct) + " %" : "—"}</span></div></div>
      ${c.manque ? `<p class="sub" style="margin:0;color:var(--amber)">${c.manque} ingrédient${c.manque > 1 ? "s" : ""} sans prix d'achat : coût incomplet. Ajoutez le prix dans la fiche produit du stock.</p>` : ""}` : ""}</div>`;
}
function ventes() {
  const L = LSS(); if (!L) return;
  const items = carte().filter(m => (m.recette || []).length);
  const lay = document.getElementById("layer");
  if (!items.length) { toast("Aucun plat n'a encore de fiche technique. Ouvrez un plat de la carte et ajoutez ses ingrédients."); return; }
  lay.innerHTML = `<div class="overlay"><form class="modal" id="vf" autocomplete="off"><h2>Enregistrer des ventes</h2><p class="sub" style="margin:0">Indiquez le nombre de portions vendues. Les ingrédients seront retirés du stock (mouvements « Sortie »).</p>
    <div style="max-height:50vh;overflow:auto;display:grid;gap:6px">${items.map(m => `<label class="row" style="gap:8px;flex-wrap:nowrap"><span style="flex:1;min-width:0"><span class="name">${esc(m.designation)}</span><span class="sub" style="display:block">${m.recette.length} ingrédient${m.recette.length > 1 ? "s" : ""}</span></span><input name="${esc(m.id)}" type="number" min="0" step="1" inputmode="numeric" placeholder="0" style="width:90px"></label>`).join("")}</div>
    <div class="row"><span class="sp"></span><button type="button" class="btn" id="vf-x">Annuler</button><button type="submit" class="btn primary">Déduire du stock</button></div></form></div>`;
  const fermer = () => lay.innerHTML = "";
  document.getElementById("vf-x").onclick = fermer;
  document.getElementById("vf").onsubmit = async e => {
    e.preventDefault(); const fd = new FormData(e.target), besoin = {}, plats = [];
    items.forEach(m => { const n = +fd.get(m.id) || 0; if (n > 0) { plats.push(n + " " + m.designation); m.recette.forEach(r => { besoin[r.produitId] = (besoin[r.produitId] || 0) + n * (+r.qte || 0); }); } });
    const ids = Object.keys(besoin).filter(id => besoin[id] > 0 && prodDe(id));
    if (!ids.length) { toast("Indiquez au moins une vente."); return; }
    const note = ("Ventes : " + plats.join(", ")).slice(0, 200);
    try { for (const id of ids) await L.enregistrerMouvement(prodDe(id), "sortie", Math.round(besoin[id] * 1000) / 1000, note); toast(`Stock mis à jour : ${ids.length} ingrédient${ids.length > 1 ? "s" : ""} déduit${ids.length > 1 ? "s" : ""}`); fermer(); }
    catch (x) { toast("Mise à jour du stock impossible."); }
  };
}
function carteForm(m) {
  const isNew = !m; m = m || { id: "m_" + Date.now().toString(36), categorie: P.carteCat || CATEGORIES[0], designation: "", description: "", pu: 0, tva: 10 };
  const lay = document.getElementById("layer");
  lay.innerHTML = `<div class="overlay"><form class="modal" id="cf"><h2>${isNew ? "Nouvel article" : esc(m.designation)}</h2>
    <label class="f">Nom<input id="cf-d" value="${esc(m.designation)}" required></label>
    <label class="f">Description (en italique sur le PDF)<textarea id="cf-x" rows="2">${esc(m.description)}</textarea></label>
    <div class="grid2"><label class="f">Catégorie<input id="cf-c" list="cf-cats" value="${esc(m.categorie)}"><datalist id="cf-cats">${cats().map(c => `<option value="${esc(c)}">`).join("")}</datalist></label>
    <label class="f">Prix (€)<input id="cf-p" type="number" step="0.01" min="0" inputmode="decimal" value="${esc(m.pu)}"></label>
    <label class="f">TVA<select id="cf-t">${TVAS.map(t => `<option value="${t}" ${+m.tva === t ? "selected" : ""}>${String(t).replace(".", ",")} %</option>`).join("")}</select></label></div>
    ${LSS() ? `<div id="cf-rec">${blocRecette(m)}</div>` : ""}
    <div class="row">${isNew ? "" : `<button type="button" class="btn danger" id="cf-del">Supprimer</button>`}<span class="sp"></span><button type="button" class="btn" id="cf-no">Annuler</button><button type="submit" class="btn primary">Enregistrer</button></div></form></div>`;
  const fermer = () => lay.innerHTML = "";
  document.getElementById("cf-no").onclick = fermer;
  m = clone(m); m.recette = m.recette || [];
  const lireForm = () => { m.pu = +document.getElementById("cf-p").value || 0; m.tva = +document.getElementById("cf-t").value; };
  const majRec = () => { const z = document.getElementById("cf-rec"); if (!z) return; lireForm(); z.innerHTML = blocRecette(m); brancher(); };
  const brancher = () => {
    const z = document.getElementById("cf-rec"); if (!z) return;
    z.querySelector("#cf-ing").onclick = () => LSS().pickProduct(null, id => { const p = prodDe(id); if (!p) return; if (!m.recette.some(r => r.produitId === p.id)) m.recette.push({ produitId: p.id, nom: p.nom, unite: p.unite, qte: p.unite === "kg" || p.unite === "L" ? 0.1 : 1 }); majRec(); });
    z.querySelectorAll("[data-ri]").forEach(inp => inp.onchange = () => { m.recette[+inp.dataset.ri].qte = +inp.value || 0; setTimeout(majRec, 0); });
    z.querySelectorAll("[data-rx]").forEach(x => x.onclick = () => { m.recette.splice(+x.dataset.rx, 1); majRec(); });
  };
  brancher();
  ["cf-p", "cf-t"].forEach(id => document.getElementById(id).addEventListener("change", majRec));
  const del = document.getElementById("cf-del");
  if (del) del.onclick = async () => { if (!del.classList.contains("armed")) { del.classList.add("armed"); del.textContent = "Confirmer la suppression"; return; } try { await P.db.doc("catalogue/" + m.id).delete(); toast("Article supprimé"); fermer(); } catch (x) { toast("Suppression impossible."); } };
  document.getElementById("cf").onsubmit = async e => { e.preventDefault(); const d = { ...m, recette: m.recette, categorie: document.getElementById("cf-c").value.trim() || "Divers", designation: document.getElementById("cf-d").value.trim(), description: document.getElementById("cf-x").value.trim(), pu: Math.round((+document.getElementById("cf-p").value || 0) * 100) / 100, tva: +document.getElementById("cf-t").value };
    if (!d.designation) return; try { await save("catalogue", m.id, d); toast("Carte mise à jour"); fermer(); } catch (x) { toast("Enregistrement impossible."); } };
}

// Factures en retard et devis / propositions envoyés sans réponse depuis 7 jours, pas relancés cette semaine
function aRelancer() {
  const jours = d => Math.floor((new Date(today() + "T12:00:00") - new Date(d + "T12:00:00")) / 864e5);
  const dernier = p => (p.relances || []).slice(-1)[0];
  const libre = p => !dernier(p) || jours(dernier(p)) >= 7;
  const rel = p => dernier(p) ? `relancé${p.type === "devis" ? "" : "e"} le ${fdate(dernier(p))}` : "jamais relancé" + (p.type === "devis" ? "" : "e");
  const qui = p => (p.client && (p.client.nom || p.client.attention)) || "Client";
  const L = [];
  P.factures.forEach(p => { if (statut(p).k !== "retard" || !libre(p)) return; const ech = new Date((p.date || today()) + "T12:00:00"); ech.setDate(ech.getDate() + 30);
    L.push({ p, prio: 0, j: jours(ech.toISOString().slice(0, 10)), titre: `${qui(p)} · facture ${p.numero}`, detail: `${eur(totaux(p).ttc)} TTC · en retard de ${jours(ech.toISOString().slice(0, 10))} jours · ${rel(p)}` }); });
  [...P.devis, ...(P.propositions || [])].forEach(p => { const d = p.envoyeLe || p.date; if ((p.statut || "brouillon") !== "envoye" || !d || jours(d) < 7 || !libre(p)) return;
    L.push({ p, prio: 1, j: jours(d), titre: `${qui(p)} · ${NOMS[p.type].toLowerCase()} ${p.numero || ""}`.trim(), detail: `${p.type === "proposition" ? "" : eur(totaux(p).ttc) + " TTC · "}envoyé${p.type === "devis" ? "" : "e"} il y a ${jours(d)} jours, sans réponse · ${rel(p)}` }); });
  return L.sort((a, b) => a.prio - b.prio || b.j - a.j);
}
window.__pieces = { start, view, aRelancer, carte: () => carte(), ventes, data: () => P, statut, totaux, ouvrir: (id, t) => { const p = find(id, t); if (p) open(p, false); return !!p; }, setFiltre: f => { P.filtre = f; } };
