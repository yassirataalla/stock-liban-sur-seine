// Rapport de stock PDF — Liban sur Seine
// buildReport({ jsPDF, autoTable, logo, produits, mouvements, fournisseurs, auteur, now }) -> instance jsPDF

const C = {
  cedar: [31, 90, 61], leaf: [132, 176, 119], leafSoft: [237, 244, 235], ink: [27, 36, 31],
  muted: [100, 112, 105], line: [222, 228, 220], sumac: [168, 50, 62], sumacSoft: [249, 230, 232],
  amber: [176, 116, 0], amberSoft: [252, 242, 214], okSoft: [226, 239, 230], white: [255, 255, 255],
};
const MOIS = ["janvier","février","mars","avril","mai","juin","juillet","août","septembre","octobre","novembre","décembre"];
const JOURS = ["dimanche","lundi","mardi","mercredi","jeudi","vendredi","samedi"];
const TYPES = { entree: "Entrée", sortie: "Sortie", perte: "Perte", ajustement: "Ajustement" };
const ST = { ok: "OK", low: "À commander", out: "Rupture" };

const grp = s => s.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
export const fmtN = (n, d = 2) => {
  const v = Math.round((+n || 0) * 10 ** d) / 10 ** d;
  let [i, f] = Math.abs(v).toFixed(d).split(".");
  f = (f || "").replace(/0+$/, "");
  return (v < 0 ? "-" : "") + grp(i) + (f ? "," + f : "");
};
export const eur = n => { const v = +n || 0; const [i, f] = Math.abs(v).toFixed(2).split("."); return (v < 0 ? "-" : "") + grp(i) + "," + f + " €"; };
const pad = n => String(n).padStart(2, "0");
const dCourt = d => `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
const dLong = d => `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
const clean = s => String(s ?? "").replace(/[  ]/g, " ").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, "...");
const status = p => { const s = +p.stock || 0, m = +p.seuil || 0; return s <= 0 ? "out" : (s <= m ? "low" : "ok"); };
const suggest = p => { const m = +p.seuil || 0, s = Math.max(0, +p.stock || 0); return Math.max(Math.ceil(m * 2 - s), Math.ceil(m) || 1); };
const byName = (a, b) => String(a.nom).localeCompare(String(b.nom), "fr");

export function buildReport({ jsPDF, autoTable, logo, produits = [], mouvements = [], fournisseurs = [], auteur = "", now = new Date() }) {
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  doc.setProperties({ title: `Rapport de stock - Liban sur Seine - ${dCourt(now)}`, author: "Liban sur Seine", creator: "Stock LSS" });
  const W = 210, H = 297, M = 16, CW = W - 2 * M;
  const T = (txt, x, y, o) => doc.text(Array.isArray(txt) ? txt.map(clean) : clean(txt), x, y, o);
  const font = (size, style = "normal", color = C.ink) => { doc.setFont("helvetica", style); doc.setFontSize(size); doc.setTextColor(...color); };

  // ---------- Calculs ----------
  const P = [...produits].sort(byName);
  const val = p => (+p.stock || 0) * (+p.prix || 0);
  const total = P.reduce((a, p) => a + val(p), 0);
  const low = P.filter(p => status(p) === "low"), out = P.filter(p => status(p) === "out");
  const aCmd = [...out, ...low].sort(byName);
  const coutCmd = aCmd.reduce((a, p) => a + suggest(p) * (+p.prix || 0), 0);
  const depuis = new Date(now.getTime() - 30 * 864e5);
  const prixDe = id => { const p = P.find(x => x.id === id); return p ? +p.prix || 0 : 0; };
  const unitDe = x => { const p = P.find(y => y.id === x.produitId); return p ? p.unite : (x.unite || ""); };
  const M30 = mouvements.filter(x => { const d = new Date(x.date); return !isNaN(d) && d >= depuis; })
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const parType = t => M30.filter(x => x.type === t);
  const valType = t => parType(t).reduce((a, x) => a + Math.abs(+x.quantite || 0) * prixDe(x.produitId), 0);
  const cats = {};
  P.forEach(p => { const k = p.categorie || "Sans catégorie"; (cats[k] = cats[k] || { n: 0, v: 0, alert: 0 }); cats[k].n++; cats[k].v += val(p); if (status(p) !== "ok") cats[k].alert++; });
  const catList = Object.entries(cats).sort((a, b) => b[1].v - a[1].v);

  // ---------- Éléments communs ----------
  let y = 0;
  const section = (num, titre, explication) => {
    if (y > H - 60) { doc.addPage(); y = 24; }
    font(9, "bold", C.leaf); T(num, M, y);
    font(15, "bold", C.cedar); T(titre, M + 9, y);
    y += 2.5; doc.setDrawColor(...C.leaf); doc.setLineWidth(0.4); doc.line(M, y, M + 22, y);
    y += 5.5; font(9, "normal", C.muted);
    const lines = doc.splitTextToSize(clean(explication), CW); T(lines, M, y, { lineHeightFactor: 1.35 }); y += lines.length * 4.2 + 3;
  };
  const statusCell = (data, key) => {
    if (data.section !== "body" || data.column.dataKey !== key) return;
    const st = data.row.raw && data.row.raw._st; if (!st) return;
    const col = st === "out" ? C.sumac : st === "low" ? C.amber : C.cedar;
    const bg = st === "out" ? C.sumacSoft : st === "low" ? C.amberSoft : C.okSoft;
    const c = data.cell, lbl = ST[st];
    font(7.5, "bold", col);
    const w = doc.getTextWidth(clean(lbl)) + 7, h = 5, x = c.x + 2, yy = c.y + (c.height - h) / 2;
    doc.setFillColor(...bg); doc.roundedRect(x, yy, w, h, 2.5, 2.5, "F");
    doc.setFillColor(...col); doc.circle(x + 2.6, yy + h / 2, 0.9, "F");
    T(lbl, x + 4.6, yy + 3.5);
  };
  const tableBase = {
    margin: { left: M, right: M, top: 22, bottom: 20 },
    theme: "plain",
    styles: { font: "helvetica", fontSize: 8.6, textColor: C.ink, cellPadding: { top: 2.4, bottom: 2.4, left: 2, right: 2 }, lineColor: C.line, overflow: "linebreak" },
    headStyles: { fillColor: C.cedar, textColor: C.white, fontStyle: "bold", fontSize: 8, cellPadding: { top: 3, bottom: 3, left: 2, right: 2 } },
    alternateRowStyles: { fillColor: [248, 250, 247] },
    didParseCell: d => { if (d.section === "body" && d.row.raw && d.row.raw._group) { d.cell.styles.fillColor = C.leafSoft; d.cell.styles.fontStyle = "bold"; d.cell.styles.textColor = C.cedar; } if (d.section === "body" && d.row.raw && d.row.raw._total) { d.cell.styles.fontStyle = "bold"; d.cell.styles.fillColor = C.white; d.cell.styles.lineWidth = { top: 0.3 }; } },
  };

  // ---------- Page 1 : couverture et synthèse ----------
  doc.setFillColor(...C.leafSoft); doc.rect(0, 0, W, 62, "F");
  doc.setFillColor(...C.cedar); doc.rect(0, 62, W, 1.2, "F");
  if (logo) { doc.setFillColor(...C.white); doc.circle(M + 19, 31, 21, "F"); doc.addImage(logo, "PNG", M, 12, 38, 38); }
  const tx = M + 46;
  font(8.5, "bold", C.leaf); T("LIBAN SUR SEINE", tx, 22, { charSpace: 0.8 });
  font(24, "bold", C.cedar); T("Rapport de stock", tx, 33);
  font(10, "normal", C.ink); T(`Établi le ${dLong(now)} à ${pad(now.getHours())}h${pad(now.getMinutes())}`, tx, 41);
  font(8.5, "normal", C.muted); T(auteur ? `Édité par ${auteur}` : "Édité depuis l'application Stock LSS", tx, 47);
  y = 76;

  // Indicateurs
  const kpis = [
    ["Valeur du stock", eur(total), `${P.length} produit${P.length > 1 ? "s" : ""} suivi${P.length > 1 ? "s" : ""}`, C.cedar],
    ["À commander", String(low.length), "sous le seuil minimum", low.length ? C.amber : C.cedar],
    ["En rupture", String(out.length), "stock à zéro", out.length ? C.sumac : C.cedar],
    ["Pertes (30 jours)", eur(valType("perte")), `${parType("perte").length} déclaration${parType("perte").length > 1 ? "s" : ""}`, valType("perte") ? C.sumac : C.cedar],
  ];
  const kw = (CW - 3 * 4) / 4;
  kpis.forEach(([l, v, s, col], i) => {
    const x = M + i * (kw + 4);
    doc.setFillColor(...C.white); doc.setDrawColor(...C.line); doc.setLineWidth(0.3); doc.roundedRect(x, y, kw, 27, 2.5, 2.5, "FD");
    doc.setFillColor(...col); doc.rect(x, y + 4, 1.1, 19, "F");
    font(7, "bold", C.muted); T(l.toUpperCase(), x + 5, y + 7.5, { charSpace: 0.3 });
    font(v.length > 11 ? 13 : 16, "bold", col); T(v, x + 5, y + 17);
    font(7.5, "normal", C.muted); T(s, x + 5, y + 23);
  });
  y += 36;

  // En bref
  const bref = [];
  bref.push(`Le stock compte ${P.length} produit${P.length > 1 ? "s" : ""} pour une valeur totale de ${eur(total)} (prix d'achat HT).`);
  if (aCmd.length) bref.push(`${aCmd.length} produit${aCmd.length > 1 ? "s sont" : " est"} au niveau ou sous le seuil minimum${out.length ? `, dont ${out.length} en rupture totale` : ""}. La commande conseillée représente environ ${eur(coutCmd)}.`);
  else bref.push("Aucun produit n'est sous son seuil minimum : rien d'urgent à commander.");
  if (M30.length) bref.push(`Sur les 30 derniers jours : ${parType("entree").length} entrée${parType("entree").length > 1 ? "s" : ""} (${eur(valType("entree"))}), ${parType("sortie").length} sortie${parType("sortie").length > 1 ? "s" : ""} (${eur(valType("sortie"))}), ${parType("perte").length} perte${parType("perte").length > 1 ? "s" : ""} (${eur(valType("perte"))}) et ${parType("ajustement").length} ajustement${parType("ajustement").length > 1 ? "s" : ""} d'inventaire.`);
  else bref.push("Aucun mouvement n'a été enregistré sur les 30 derniers jours.");
  if (catList.length && total > 0) { const [k, c] = catList[0]; bref.push(`La catégorie la plus valorisée est « ${k} » : ${eur(c.v)}, soit ${Math.round(c.v / total * 100)} % du stock.`); }
  font(12, "bold", C.cedar); T("En bref", M, y); y += 6;
  font(9.5, "normal", C.ink);
  bref.forEach(b => { const l = doc.splitTextToSize(clean(b), CW - 6); doc.setFillColor(...C.leaf); doc.circle(M + 1.2, y - 1.2, 0.9, "F"); T(l, M + 5, y, { lineHeightFactor: 1.35 }); y += l.length * 4.6 + 1.8; });
  y += 4;

  // Valeur par catégorie
  if (catList.length) {
    font(12, "bold", C.cedar); T("Valeur du stock par catégorie", M, y); y += 7;
    const max = Math.max(...catList.map(([, c]) => c.v), 1), lw = 44, bw = CW - lw - 34;
    catList.forEach(([k, c]) => {
      if (y > H - 30) return;
      font(8.5, "normal", C.ink); T(k, M, y + 3.3);
      doc.setFillColor(...C.line); doc.roundedRect(M + lw, y, bw, 4.6, 1.2, 1.2, "F");
      if (c.v > 0) { doc.setFillColor(...(c.alert ? C.amber : C.leaf)); doc.roundedRect(M + lw, y, Math.max(2.4, bw * c.v / max), 4.6, 1.2, 1.2, "F"); }
      font(8.5, "bold", C.ink); T(eur(c.v), W - M, y + 3.3, { align: "right" });
      y += 7.2;
    });
    font(7.5, "normal", C.muted); T("Barre orange : la catégorie contient au moins un produit à commander ou en rupture.", M, y + 1); y += 8;
  }

  // Comment lire ce rapport
  const gl = [
    ["Seuil minimum", "Quantité en dessous de laquelle il faut recommander le produit."],
    ["OK", "Le stock est au-dessus du seuil minimum."],
    ["À commander", "Le stock est au niveau du seuil ou en dessous."],
    ["Rupture", "Il ne reste plus rien en stock."],
    ["Quantité conseillée", "De quoi remonter le stock à deux fois le seuil minimum."],
    ["Valeur", "Quantité en stock multipliée par le prix d'achat unitaire HT."],
  ];
  const gh = 12 + Math.ceil(gl.length / 2) * 9.5;
  if (y + gh > H - 22) { doc.addPage(); y = 24; }
  doc.setFillColor(250, 251, 249); doc.setDrawColor(...C.line); doc.roundedRect(M, y, CW, gh, 2.5, 2.5, "FD");
  font(10, "bold", C.cedar); T("Comment lire ce rapport", M + 5, y + 7);
  gl.forEach(([t, d], i) => {
    const col = i % 2, row = Math.floor(i / 2), x = M + 5 + col * (CW / 2), yy = y + 14 + row * 9.5;
    const dot = t === "OK" ? C.cedar : t === "À commander" ? C.amber : t === "Rupture" ? C.sumac : null;
    let xo = x; if (dot) { doc.setFillColor(...dot); doc.circle(x + 1, yy - 1.1, 1.1, "F"); xo = x + 3.5; }
    font(8, "bold", C.ink); T(t, xo, yy);
    font(7.5, "normal", C.muted); T(doc.splitTextToSize(clean(d), CW / 2 - 10)[0], x, yy + 3.8);
  });
  y += gh + 6;

  // ---------- 1. À commander ----------
  doc.addPage(); y = 24;
  section("01", "À commander en priorité", "Produits dont le stock est au niveau du seuil minimum ou en dessous, regroupés par fournisseur. La quantité conseillée permet de remonter à deux fois le seuil ; le coût est estimé avec le dernier prix d'achat connu.");
  if (!aCmd.length) {
    doc.setFillColor(...C.okSoft); doc.roundedRect(M, y, CW, 14, 2.5, 2.5, "F");
    font(10, "bold", C.cedar); T("Rien à commander : tous les produits sont au-dessus de leur seuil.", M + 5, y + 8.8); y += 22;
  } else {
    const g = {}; aCmd.forEach(p => { const k = p.fournisseur || "Sans fournisseur"; (g[k] = g[k] || []).push(p); });
    const body = [];
    Object.keys(g).sort().forEach(k => {
      const f = fournisseurs.find(x => x.nom === k);
      const info = [f && f.telephone, f && f.jours ? "livre : " + f.jours : ""].filter(Boolean).join("  ·  ");
      body.push({ _group: true, produit: clean(k + (info ? "     " + info : "")), stock: "", seuil: "", st: "", qte: "", cout: "" });
      let sub = 0;
      g[k].forEach(p => { const c = suggest(p) * (+p.prix || 0); sub += c;
        body.push({ _st: status(p), produit: clean(p.nom), stock: `${fmtN(p.stock)} ${p.unite}`, seuil: `${fmtN(p.seuil)} ${p.unite}`, st: "", qte: `${fmtN(suggest(p))} ${p.unite}`, cout: eur(c) }); });
      body.push({ _total: true, produit: "", stock: "", seuil: "", st: "", qte: "Sous-total", cout: eur(sub) });
    });
    autoTable(doc, { ...tableBase, startY: y,
      columns: [{ header: "Produit", dataKey: "produit" }, { header: "En stock", dataKey: "stock" }, { header: "Seuil", dataKey: "seuil" }, { header: "Statut", dataKey: "st" }, { header: "À commander", dataKey: "qte" }, { header: "Coût estimé", dataKey: "cout" }],
      body, columnStyles: { stock: { halign: "right" }, seuil: { halign: "right" }, st: { cellWidth: 28 }, qte: { halign: "right", fontStyle: "bold" }, cout: { halign: "right" } },
      didParseCell: d => { tableBase.didParseCell(d); if (d.section === "body" && d.row.raw._group && d.column.dataKey === "produit") d.cell.colSpan = 6; },
      didDrawCell: d => statusCell(d, "st") });
    y = doc.lastAutoTable.finalY + 4;
    doc.setFillColor(...C.cedar); doc.roundedRect(W - M - 78, y, 78, 11, 2, 2, "F");
    font(8.5, "normal", C.white); T("Total estimé de la commande", W - M - 74, y + 7.1);
    font(10.5, "bold", C.white); T(eur(coutCmd), W - M - 4, y + 7.3, { align: "right" });
    y += 20;
  }

  // ---------- 2. État complet ----------
  section("02", "État complet du stock", "Tous les produits suivis, classés par catégorie. La valeur correspond à la quantité en stock multipliée par le prix d'achat unitaire HT. Le sous-total de chaque catégorie est indiqué à la fin de son groupe.");
  {
    const body = [];
    const byCat = {}; P.forEach(p => { const k = p.categorie || "Sans catégorie"; (byCat[k] = byCat[k] || []).push(p); });
    Object.keys(byCat).sort((a, b) => a.localeCompare(b, "fr")).forEach(k => {
      body.push({ _group: true, produit: clean(k), stock: "", seuil: "", st: "", prix: "", valeur: "" });
      let sub = 0;
      byCat[k].forEach(p => { sub += val(p); body.push({ _st: status(p), produit: clean(p.nom) + (p.fournisseur ? "\n" + clean(p.fournisseur) : ""), stock: `${fmtN(p.stock)} ${p.unite}`, seuil: `${fmtN(p.seuil)} ${p.unite}`, st: "", prix: eur(p.prix), valeur: eur(val(p)) }); });
      body.push({ _total: true, produit: "", stock: "", seuil: "", st: "", prix: "Sous-total", valeur: eur(sub) });
    });
    body.push({ _total: true, _grand: true, produit: "", stock: "", seuil: "", st: "", prix: "TOTAL", valeur: eur(total) });
    autoTable(doc, { ...tableBase, startY: y,
      columns: [{ header: "Produit / fournisseur", dataKey: "produit" }, { header: "Stock", dataKey: "stock" }, { header: "Seuil", dataKey: "seuil" }, { header: "Statut", dataKey: "st" }, { header: "Prix unit. HT", dataKey: "prix" }, { header: "Valeur", dataKey: "valeur" }],
      body, columnStyles: { stock: { halign: "right", fontStyle: "bold" }, seuil: { halign: "right", textColor: C.muted }, st: { cellWidth: 28 }, prix: { halign: "right" }, valeur: { halign: "right" } },
      didParseCell: d => { tableBase.didParseCell(d); const r = d.row.raw;
        if (d.section === "body" && r._group && d.column.dataKey === "produit") d.cell.colSpan = 6;
        if (d.section === "body" && r._grand) { d.cell.styles.fillColor = C.cedar; d.cell.styles.textColor = C.white; }
        if (d.section === "body" && !r._group && !r._total && d.column.dataKey === "produit") d.cell.styles.fontStyle = "bold"; },
      willDrawCell: d => { const r = d.row.raw; if (d.section === "body" && !r._group && !r._total && d.column.dataKey === "produit" && String(d.cell.raw).includes("\n")) { /* le fournisseur est dessiné en gris dans didDrawCell */ d.cell.text = [d.cell.text[0]]; } },
      didDrawCell: d => { statusCell(d, "st"); const r = d.row.raw;
        if (d.section === "body" && !r._group && !r._total && d.column.dataKey === "produit" && String(d.cell.raw).includes("\n")) {
          font(7.2, "normal", C.muted); T(String(d.cell.raw).split("\n")[1], d.cell.x + 2, d.cell.y + d.cell.height - 2.4); } } });
    y = doc.lastAutoTable.finalY + 12;
  }

  // ---------- 3. Mouvements ----------
  section("03", "Mouvements des 30 derniers jours", `Du ${dCourt(depuis)} au ${dCourt(now)}. Entrée : livraison reçue. Sortie : utilisation en cuisine ou au bar. Perte : produit jeté (casse, date dépassée). Ajustement : correction faite lors d'un inventaire physique.`);
  {
    const types = ["entree", "sortie", "perte", "ajustement"], cw = (CW - 9) / 4;
    const tc = { entree: C.cedar, sortie: C.amber, perte: C.sumac, ajustement: C.muted };
    if (y > H - 50) { doc.addPage(); y = 24; }
    types.forEach((t, i) => { const x = M + i * (cw + 3);
      doc.setDrawColor(...C.line); doc.setFillColor(...C.white); doc.roundedRect(x, y, cw, 16, 2, 2, "FD");
      doc.setFillColor(...tc[t]); doc.circle(x + 4.5, y + 5.6, 1.2, "F");
      font(7.5, "bold", C.muted); T(TYPES[t].toUpperCase() + "S", x + 7.5, y + 6.6, { charSpace: 0.3 });
      font(11, "bold", tc[t]); T(String(parType(t).length), x + 4, y + 13);
      if (t !== "ajustement") { font(8, "normal", C.muted); T(eur(valType(t)), x + cw - 3, y + 13, { align: "right" }); } });
    y += 22;
    if (!M30.length) { font(9.5, "normal", C.muted); T("Aucun mouvement enregistré sur cette période.", M, y + 4); y += 12; }
    else {
      const body = M30.map(x => { const d = new Date(x.date); const raw = +x.quantite || 0;
        const neg = x.type === "sortie" || x.type === "perte" || (x.type === "ajustement" && raw < 0);
        return { _t: x.type, date: dCourt(d), produit: clean((P.find(p => p.id === x.produitId) || {}).nom || x.produitNom), type: TYPES[x.type] || x.type, qte: `${neg ? "-" : "+"}${fmtN(Math.abs(raw))} ${unitDe(x)}`, note: clean(x.note || "") }; });
      autoTable(doc, { ...tableBase, startY: y,
        columns: [{ header: "Date", dataKey: "date" }, { header: "Produit", dataKey: "produit" }, { header: "Type", dataKey: "type" }, { header: "Quantité", dataKey: "qte" }, { header: "Note", dataKey: "note" }],
        body, columnStyles: { date: { cellWidth: 22, textColor: C.muted }, produit: { fontStyle: "bold" }, type: { cellWidth: 24 }, qte: { halign: "right", cellWidth: 26, fontStyle: "bold" }, note: { textColor: C.muted, fontSize: 7.8 } },
        didParseCell: d => { if (d.section === "body" && (d.column.dataKey === "type" || d.column.dataKey === "qte")) d.cell.styles.textColor = tc[d.row.raw._t] || C.ink; } });
      y = doc.lastAutoTable.finalY + 8;
    }
  }

  // Signature
  if (y > H - 46) { doc.addPage(); y = 24; }
  y += 4; doc.setDrawColor(...C.line); doc.line(M, y, W - M, y); y += 8;
  font(8.5, "normal", C.muted); T("Inventaire vérifié par :", M, y); T("Date et signature :", M + CW / 2, y);
  doc.setDrawColor(...C.muted); doc.setLineDashPattern([0.8, 1.2], 0); doc.line(M, y + 14, M + CW / 2 - 10, y + 14); doc.line(M + CW / 2, y + 14, W - M, y + 14); doc.setLineDashPattern([], 0);

  // ---------- En-têtes et pieds de page ----------
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i);
    if (i > 1) {
      if (logo) doc.addImage(logo, "PNG", M, 7, 9, 9);
      font(8, "bold", C.cedar); T("Liban sur Seine", M + 12, 11);
      font(7.5, "normal", C.muted); T(`Rapport de stock du ${dCourt(now)}`, M + 12, 14.6);
      doc.setDrawColor(...C.line); doc.setLineWidth(0.3); doc.line(M, 18.5, W - M, 18.5);
    }
    doc.setDrawColor(...C.line); doc.setLineWidth(0.3); doc.line(M, H - 13, W - M, H - 13);
    font(7.5, "normal", C.muted); T("Liban sur Seine · Gestion du stock · Document interne", M, H - 8);
    T(`Page ${i} / ${n}`, W - M, H - 8, { align: "right" });
  }
  return doc;
}
