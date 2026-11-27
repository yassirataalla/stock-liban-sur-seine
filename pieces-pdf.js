// Devis et factures — Liban sur Seine
// Reprend le modèle de la facture FAC-20261120-01 (Domaine du Chesney).
// buildPiece({ jsPDF, piece, config, logo, filigrane }) -> instance jsPDF

const COL = {
  band: [35, 75, 48], green: [47, 93, 58], leaf: [127, 175, 120], red: [179, 33, 43],
  page: [251, 247, 236], card: [239, 243, 230], ink: [34, 34, 34], grey: [85, 85, 85],
  soft: [138, 138, 128], rule: [214, 208, 194], white: [255, 255, 255], footText: [214, 220, 207],
};
const MOIS = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
const JOURS = ["Dimanche","Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi"];

export const MENTIONS = "En cas de retard de paiement : pénalités au taux de 3 fois le taux d'intérêt légal, exigibles dès le lendemain de l'échéance. Pour les clients professionnels : indemnité forfaitaire pour frais de recouvrement de 40 €. Pas d'escompte pour paiement anticipé.";

export const DEFAULT_CONFIG = {
  nom: "Liban sur Seine", sousTitre: "Restaurant libanais", adresse: "14T Prom. des Tilleuls", cpVille: "78270 Bennecourt",
  tel: "06 80 73 68 06", site: "libansurseine.com", titulaire: "F & B", banque: "Société Générale – Bonnières-sur-Seine",
  iban: "", bic: "", /* saisis dans Paramètres, non publiés dans le code */ raisonSociale: "SAS F & B", siret: "934 270 471 00014", tvaIntra: "FR14 934 270 471",
};

const r2 = n => Math.round((+n || 0) * 100) / 100;
const grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
export const eur = n => { const v = r2(n); const [i, f] = Math.abs(v).toFixed(2).split("."); return (v < 0 ? "-" : "") + grp(i) + "," + f + " €"; };
export const qteTxt = n => { const v = +n || 0; return Number.isInteger(v) ? String(v) : String(r2(v)).replace(".", ","); };
const clean = s => String(s ?? "").replace(/[  ]/g, " ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, "...");
const dateObj = iso => { const d = new Date((iso || "") + "T12:00:00"); return isNaN(d) ? null : d; };
export const dateLongue = iso => { const d = dateObj(iso); return d ? `${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}` : ""; };
export const jourTitre = iso => { const d = dateObj(iso); return d ? `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}` : ""; };

export function totaux(piece) {
  const parTaux = {}; let ht = 0;
  (piece.lignes || []).forEach(l => { const h = r2((+l.qte || 0) * (+l.pu || 0)); ht += h; const t = +l.tva || 0; parTaux[t] = (parTaux[t] || 0) + h; });
  const tvas = Object.keys(parTaux).map(Number).sort((a, b) => a - b).map(t => ({ taux: t, base: r2(parTaux[t]), montant: r2(parTaux[t] * t / 100) }));
  const tva = r2(tvas.reduce((s, x) => s + x.montant, 0));
  return { ht: r2(ht), tvas, tva, ttc: r2(ht + tva) };
}

// Proposition : chaque section = une formule, avec son propre total.
export function formules(piece) {
  const G = []; let g = null;
  (piece.lignes || []).forEach(l => {
    if (l.section) { g = { titre: String(l.designation || "").trim() || `Formule ${G.length + 1}`, lignes: [] }; G.push(g); return; }
    if (!g) { g = { titre: "Formule", lignes: [] }; G.push(g); }
    g.lignes.push(l);
  });
  return G.filter(x => x.lignes.length).map(x => ({ ...x, ...totaux({ lignes: x.lignes }) }));
}

export function buildPiece({ jsPDF, piece, config = {}, logo, filigrane }) {
  const c = { ...DEFAULT_CONFIG, ...Object.fromEntries(Object.entries(config || {}).filter(([, v]) => v !== "" && v != null)) };
  const isF = piece.type === "facture", isP = piece.type === "proposition";
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const W = 210, H = 297, L = 20.6, R = 189.5;
  doc.setProperties({ title: `${isF ? "Facture" : isP ? "Proposition" : "Devis"} ${piece.numero || ""} – ${c.nom}`, author: c.nom, creator: "Stock LSS" });
  const font = (fam, style, size, col) => { doc.setFont(fam, style); doc.setFontSize(size); doc.setTextColor(...col); };
  const T = (t, x, y, o) => doc.text(Array.isArray(t) ? t.map(clean) : clean(t), x, y, o);
  const spaced = (t, x, y, cs, align) => { // texte espacé, aligné à droite si demandé
    t = clean(t); const w = doc.getTextWidth(t) + cs * (t.length - 1);
    doc.text(t, align === "right" ? x - w : align === "center" ? x - w / 2 : x, y, { charSpace: cs });
  };
  const label = (t, x, y) => { font("helvetica", "bold", 7, COL.red); spaced(t.toUpperCase(), x, y, 0.75); };

  const fond = () => {
    doc.setFillColor(...COL.page); doc.rect(0, 0, W, H, "F");
    if (filigrane) doc.addImage(filigrane, "JPEG", 105.2 - 70, 157.5 - 70, 140, 140);
    doc.setFillColor(...COL.red); doc.rect(0, 283, W, 1.2, "F");
    doc.setFillColor(...COL.band); doc.rect(0, 284.2, W, H - 284.2, "F");
    const pied = [c.adresse, c.cpVille, c.tel, c.site].filter(Boolean).map(s => clean(s).toUpperCase()).join("   ·   ");
    const legal = [c.raisonSociale, c.siret ? "SIRET " + c.siret : "", c.tvaIntra ? "TVA intracom. " + c.tvaIntra : ""].filter(Boolean).join("   ·   ");
    if (isF) { // mentions obligatoires sur une facture (art. L441-9 et L441-10 du Code de commerce)
      font("helvetica", "normal", 6.2, COL.soft);
      const m = doc.splitTextToSize(clean(MENTIONS), 168);
      T(m, W / 2, 278.4 - (m.length - 1) * 2.7, { align: "center", lineHeightFactor: 1.25 });
    }
    font("helvetica", "normal", 6.8, COL.footText); spaced(pied, W / 2, legal ? 289.6 : 291, 0.42, "center");
    if (legal) { font("helvetica", "normal", 6, COL.footText); spaced(legal, W / 2, 293.4, 0.35, "center"); }
  };

  // ---------- En-tête ----------
  fond();
  doc.setFillColor(...COL.band); doc.rect(0, 0, W, 52.8, "F");
  doc.setFillColor(...COL.red); doc.rect(0, 52.8, W, 1.5, "F");
  doc.setFillColor(...COL.leaf); doc.rect(0, 54.3, W, 1, "F");
  const cx = 43.2, cy = 53;
  doc.setFillColor(253, 251, 245); doc.setDrawColor(...COL.red); doc.setLineWidth(0.3); doc.circle(cx, cy, 25.4, "FD");
  doc.setDrawColor(...COL.leaf); doc.setLineWidth(0.9); doc.circle(cx, cy, 24, "S");
  if (logo) doc.addImage(logo, "PNG", cx - 21, cy - 21, 42, 42);
  const titre = isF ? "FACTURE" : isP ? "PROPOSITION" : "DEVIS";
  font("times", "normal", 46, [246, 243, 232]); spaced(titre, R - 1.5, 26.4, 3.4, "right");
  font("helvetica", "bold", 8, [240, 239, 230]); spaced(`N° ${piece.numero || "BROUILLON"}`, R - 0.5, 33.5, 1.0, "right");
  font("helvetica", "normal", 7, [216, 224, 210]); spaced(`${isF || isP ? "ÉMISE" : "ÉMIS"} LE ${dateLongue(piece.date).toUpperCase()}`, R - 0.5, 39.4, 0.8, "right");

  // ---------- Cartes ----------
  const cl = piece.client || {};
  const liv = piece.livraison || {};
  const cw = 53.6, gap = 4.35, top = 81.8;
  const wrap = (lines, w) => { font("helvetica", "normal", 8.8, COL.ink); return lines.filter(x => x != null && String(x).trim() !== "").flatMap(x => doc.splitTextToSize(clean(x), w)); };
  const cartes = [
    { lab: "Émetteur", titre: c.nom, lignes: [c.sousTitre, c.adresse, c.cpVille, c.tel] },
    { lab: "Client", titre: cl.nom || "", lignes: [...(cl.attention ? ["À l'attention de", cl.attention] : []), ...String(cl.adresse || "").split("\n"), cl.email, cl.tel] },
    { lab: liv.label || "Livraison", titre: liv.date ? jourTitre(liv.date) : (liv.titre || ""), lignes: [ (liv.date ? String(dateObj(liv.date).getFullYear()) : "") + (liv.moment ? (liv.date ? ", " : "") + liv.moment : ""), ...String(liv.details || "").split("\n") ] },
  ].map(k => {
    font("times", "bold", 13.5, COL.green);
    const tl = String(k.titre || "").trim() ? doc.splitTextToSize(clean(k.titre), cw - 6) : [];
    return { ...k, tl, ls: wrap(k.lignes, cw - 5) };
  }).filter(k => k.tl.length || k.ls.length);
  const ch = Math.max(35.3, ...cartes.map(k => 19 + (Math.max(1, k.tl.length) - 1) * 5.2 + (k.ls.length - 1) * 4.45 + 3));
  cartes.forEach((k, i) => {
    const x = L + i * (cw + gap);
    doc.setFillColor(...COL.card); doc.rect(x, top, cw, ch, "F");
    doc.setFillColor(...COL.red); doc.rect(x, top, cw, 1, "F");
    label(k.lab, x + 4.1, top + 6.8);
    font("times", "bold", 13.5, COL.green); T(k.tl, x + 4.1, top + 13.2, { lineHeightFactor: 1.1 });
    font("helvetica", "normal", 8.8, COL.ink); T(k.ls, x + 4.1, top + 13.2 + (Math.max(1, k.tl.length) - 1) * 5.2 + 5.8, { lineHeightFactor: 1.52 });
  });
  let y = top + ch + 10;

  // ---------- Objet ----------
  label("Objet", L, y - 0.9);
  font("times", "bold", 16, COL.ink);
  const ol = doc.splitTextToSize(clean(piece.objet || ""), R - 40.9);
  T(ol, 40.9, y, { lineHeightFactor: 1.15 });
  y += (ol.length - 1) * 6.1 + 4.4;
  doc.setDrawColor(...COL.leaf); doc.setLineWidth(0.3); doc.line(L, y, R, y);
  y += 2.3;

  // ---------- Tableau ----------
  const lignes = (piece.lignes || []).filter(l => String(l.designation || "").trim() || +l.pu);
  const multiTva = new Set(lignes.filter(l => !l.section).map(l => +l.tva || 0)).size > 1;
  const avecUnite = lignes.some(l => !l.section && String(l.unite || "").trim());
  const X = multiTva ? { des: 25.4, qte: avecUnite ? 110 : 106, pu: 138, tva: 158, tot: 184.7, wdes: avecUnite ? 60 : 68 } : avecUnite ? { des: 25.4, qte: 117, pu: 149, tot: 184.7, wdes: 66 } : { des: 25.4, qte: 123.7, pu: 151.6, tot: 184.7, wdes: 92 };
  const entete = yy => {
    doc.setFillColor(...COL.green); doc.rect(L, yy, R - L, 9.1, "F");
    font("helvetica", "bold", 7, COL.white);
    spaced("DÉSIGNATION", X.des - 0.6, yy + 5.7, 0.7);
    spaced("QTÉ", X.qte, yy + 5.7, 0.7, "right");
    spaced("PRIX UNIT. HT", X.pu, yy + 5.7, 0.7, "right");
    if (multiTva) spaced("TVA", X.tva, yy + 5.7, 0.7, "right");
    spaced("TOTAL HT", X.tot, yy + 5.7, 0.7, "right");
    return yy + 9.1;
  };
  const nouvellePage = () => { doc.addPage(); fond(); font("helvetica", "normal", 7.5, COL.soft); spaced(`${isF ? "FACTURE" : isP ? "PROPOSITION" : "DEVIS"} N° ${piece.numero || ""}  ·  ${clean(cl.nom || "").toUpperCase()}  ·  SUITE`, L, 14, 0.5); return 22; };
  y = entete(y) + 6.9;
  let grp = [];
  const sousTotal = () => {
    if (!isP || !grp.length) { grp = []; return; }
    const st = totaux({ lignes: grp }); grp = [];
    if (y + 8 > 270) { y = entete(nouvellePage()) + 6.9; }
    doc.setFillColor(...COL.card); doc.rect(X.des - 2, y - 4.2, X.tot - X.des + 4, 7.4, "F");
    font("helvetica", "bold", 9, COL.green); T(`Total de la formule : ${eur(st.ht)} HT  ·  ${eur(st.ttc)} TTC`, X.tot, y + 0.6, { align: "right" });
    y += 8.6;
  };
  lignes.forEach((l, i) => {
    if (l.section && isP) sousTotal();
    if (!l.section) grp.push(l);
    if (l.section) { // titre de section : TARTINABLES, SALADES…
      if (y + (isP ? 34 : 14) > 270) { y = entete(nouvellePage()) + 6.9; }
      else if (i > 0) y += 2.2;
      font("helvetica", "bold", 7.5, COL.red); spaced(clean(l.designation || "").toUpperCase(), X.des, y, 0.85);
      doc.setDrawColor(...COL.leaf); doc.setLineWidth(0.25); doc.line(X.des, y + 1.8, X.tot, y + 1.8);
      y += 7.4; return;
    }
    if (l.inclus) { // élément compris dans le forfait : puce rouge, retrait, « Inclus »
      const ind = X.des + 4.4;
      font("helvetica", "bold", 10.5, COL.ink);
      const dl = doc.splitTextToSize(clean(l.designation || ""), X.pu - 24 - ind);
      font("times", "italic", 9, COL.grey);
      const ds = String(l.description || "").split("\n").map(s => s.replace(/^\s*[–—-]\s*/, "").trim()).filter(Boolean).flatMap(s => doc.splitTextToSize(clean(s), X.tot - ind - 8).map((t, k) => (k ? "    " : "—  ") + t));
      if (y + dl.length * 4.3 + ds.length * 3.6 > 270) { y = entete(nouvellePage()) + 6.9; }
      doc.setFillColor(...COL.red); doc.circle(X.des + 1.1, y - 1.25, 0.75, "F");
      font("helvetica", "bold", 10.5, COL.ink); T(dl, ind, y, { lineHeightFactor: 1.2 });
      font("helvetica", "normal", 9.5, COL.soft); T("Inclus", X.pu, y, { align: "right" });
      let yy = y + (dl.length - 1) * 4.3;
      if (ds.length) { font("times", "italic", 9, COL.grey); T(ds, ind + 2.6, yy + 4, { lineHeightFactor: 1.17 }); yy += 4 + (ds.length - 1) * 3.6; }
      y = yy + 5.4; return;
    }
    font("helvetica", "bold", 11, COL.ink);
    const dl = doc.splitTextToSize(clean(l.designation || ""), X.wdes);
    font("times", "italic", 9.8, COL.grey);
    const ds = l.description ? String(l.description).split("\n").flatMap(s => doc.splitTextToSize(clean(s), X.wdes)) : [];
    const hauteur = dl.length * 4.4 + ds.length * 3.9;
    if (y + hauteur > 270) { y = entete(nouvellePage()) + 6.9; }
    font("helvetica", "bold", 11, COL.ink); T(dl, X.des, y, { lineHeightFactor: 1.25 });
    const ttl = r2((+l.qte || 0) * (+l.pu || 0));
    font("helvetica", "normal", 11, COL.ink);
    {
    T(qteTxt(l.qte) + (String(l.unite || "").trim() ? " " + String(l.unite).trim() : ""), X.qte, y, { align: "right" });
    T(+l.pu ? eur(l.pu) : "Gratuit", X.pu, y, { align: "right" });
    if (multiTva) T(String(+l.tva || 0).replace(".", ",") + " %", X.tva, y, { align: "right" });
    font("helvetica", "bold", 11, COL.ink); T(eur(ttl), X.tot, y, { align: "right" });
    }
    let yy = y + (dl.length - 1) * 4.4;
    if (ds.length) { font("times", "italic", 9.8, COL.grey); T(ds, X.des, yy + 4.8, { lineHeightFactor: 1.2 }); yy += 4.8 + (ds.length - 1) * 3.8; }
    y = yy + (ds.length ? 6.1 : 6.4);
  });
  sousTotal();
  y -= 0.8;
  doc.setDrawColor(...COL.rule); doc.setLineWidth(0.3); doc.line(L, y, R, y);

  // ---------- Conditions et totaux ----------
  const t = totaux(piece);
  const paras = String(piece.conditions || "").split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);
  font("helvetica", "normal", 9, COL.ink);
  const pl = paras.map(p => p.split("\n").flatMap(s => doc.splitTextToSize(clean(s), 80)));
  const hCond = 13.3 + pl.reduce((s, p) => s + p.length * 4.3 + 2.3, 0);
  const FO = isP ? formules(piece) : [];
  const hTot = isP ? 9 + FO.length * 7 : 7.4 + t.tvas.length * 6.35 + 6.8 + 14.2;
  const hBank = c.iban && !isP ? 4.8 + 17.3 : 0;
  const hSign = isF ? 0 : 3.3 + 19.5;
  if (y + Math.max(hCond, hTot) + hBank + hSign > (isF ? 271 : 279)) { y = nouvellePage(); }
  const base = y;
  label("Conditions", L, base + 6.4);
  let yc = base + 13.3;
  pl.forEach(p => { font("helvetica", "normal", 9, COL.ink); T(p, L, yc, { lineHeightFactor: 1.35 }); yc += p.length * 4.3 + 2.3; });
  if (isF && piece.paiement && piece.paiement.statut === "payee") {
    const txt = `Acquittée${piece.paiement.date ? " le " + dateLongue(piece.paiement.date) : ""}${piece.paiement.mode ? " par " + piece.paiement.mode.toLowerCase() : ""}.`;
    font("helvetica", "bold", 9, COL.green); T(doc.splitTextToSize(txt, 80), L, yc, { lineHeightFactor: 1.35 }); yc += 6;
  }
  let yt = base + 7.4;
  const xt = 112.5;
  if (isP) {
    label("Récapitulatif des formules", xt, base + 6.4);
    yt = base + 13.3;
    FO.forEach((f, k) => {
      font("helvetica", "normal", 9.5, COL.ink); T(doc.splitTextToSize(clean(f.titre.split(/\s[–-]\s/)[0]), 46)[0], xt, yt);
      font("helvetica", "bold", 10, COL.green); T(eur(f.ttc) + " TTC", 184.7, yt, { align: "right" });
      doc.setDrawColor(...COL.rule); doc.setLineWidth(0.2); if (k < FO.length - 1) doc.line(xt, yt + 2.6, R, yt + 2.6);
      yt += 7;
    });
    y = Math.max(yc, yt);
  } else {
  font("helvetica", "normal", 10, COL.soft);
  T("Total HT", xt, yt); T(eur(t.ht), 184.7, yt, { align: "right" });
  t.tvas.forEach(v => { yt += 6.35; T(`TVA ${String(v.taux).replace(".", ",")} %`, xt, yt); T(eur(v.montant), 184.7, yt, { align: "right" }); });
  yt += 4.8; doc.setDrawColor(189, 184, 168); doc.setLineWidth(0.3); doc.line(107.7, yt, R, yt);
  const bt = yt + 2;
  doc.setFillColor(...COL.green); doc.rect(107.7, bt, R - 107.7, 14.2, "F");
  doc.setFillColor(...COL.red); doc.rect(107.7, bt, 1.5, 14.2, "F");
  font("helvetica", "bold", 7.8, COL.white); spaced("TOTAL TTC", 114, bt + 8.3, 0.95);
  font("times", "bold", 22, COL.white); T(eur(t.ttc), 184.7, bt + 10.2, { align: "right" });
  y = Math.max(yc, bt + 14.2);
  }

  // ---------- Coordonnées bancaires ----------
  if (c.iban && !isP) {
    y += 4.8;
    doc.setFillColor(...COL.card); doc.rect(L, y, R - L, 17.3, "F");
    doc.setFillColor(...COL.green); doc.rect(L, y, 1.8, 17.3, "F");
    label("Coordonnées bancaires – règlement par virement", 26.9, y + 3.8 + 0.2);
    font("helvetica", "normal", 8.8, COL.ink); T(`Titulaire : ${c.titulaire}${c.banque ? "   ·   " + c.banque : ""}`, 26.9, y + 8.9);
    font("helvetica", "bold", 9.3, COL.ink); T(`IBAN : ${c.iban}`, 26.9, y + 13.5); if (c.bic) T(`BIC : ${c.bic}`, 101, y + 13.5);
    y += 17.3;
  }

  // ---------- Signatures (devis) ----------
  if (!isF) {
    y += 3.3;
    const box = (x, lab, sub) => {
      doc.setDrawColor(...COL.leaf); doc.setLineWidth(0.3); doc.rect(x, y, 81.5, 19.5, "S");
      doc.setFillColor(...COL.red); doc.rect(x, y, 12, 0.9, "F");
      label(lab, x + 4.3, y + 6.1);
      font("times", "italic", 9, COL.grey); T(sub, x + 4.3, y + 11.2);
    };
    box(L, `Pour ${c.nom}`, "Date et signature");
    box(R - 81.5, isP ? "Formule choisie" : "Bon pour accord", isP ? "Formule n° ……  –  date et signature" : `${cl.nom ? cl.nom + " – d" : "D"}ate et signature`);
  }
  return doc;
}

export const nomFichier = piece => {
  const cl = (piece.client && piece.client.nom || "client").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^\w-]+/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "");
  return `${piece.type === "facture" ? "Facture" : piece.type === "proposition" ? "Proposition" : "Devis"}_${piece.numero || "brouillon"}_${cl}.pdf`;
};
