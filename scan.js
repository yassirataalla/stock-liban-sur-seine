// Lecture d'une facture fournisseur : PDF (texte lu directement) ou photo (OCR sur le téléphone).
// Tout se fait dans le navigateur, gratuitement ; rien n'est envoyé à un service extérieur
// à part le téléchargement des bibliothèques et du dictionnaire français la première fois.
const PDFJS = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js";
const PDFJS_WORKER = "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";
const TESS = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js";

const charge = {};
function script(src) {
  return charge[src] ||= new Promise((ok, ko) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => { delete charge[src]; ko(new Error("Bibliothèque injoignable")); }; document.head.appendChild(s); });
}

// Regroupe les morceaux de texte d'une page PDF en lignes (même hauteur), de gauche à droite.
function lignesPdf(items) {
  const rows = [];
  for (const it of items) {
    if (!it.str || !it.str.trim()) continue;
    const x = it.transform[4], y = it.transform[5], w = it.width || 0;
    let r = rows.find(r => Math.abs(r.y - y) <= 2.5);
    if (!r) rows.push(r = { y, parts: [] });
    r.parts.push({ x, w, s: it.str });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map(r => { r.parts.sort((a, b) => a.x - b.x); let out = "", fin = null;
    for (const p of r.parts) { out += (fin != null && p.x - fin > 1.5 ? " " : (out && !out.endsWith(" ") && fin != null && p.x - fin > 0.5 ? " " : "")) + p.s; fin = p.x + p.w; }
    return out.replace(/\s+/g, " ").trim(); });
}

async function pdfVersImages(pdf, pages) {
  const imgs = [];
  for (let i = 1; i <= Math.min(pdf.numPages, pages); i++) {
    const page = await pdf.getPage(i), vp = page.getViewport({ scale: 2.2 });
    const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
    await page.render({ canvasContext: c.getContext("2d"), viewport: vp }).promise; imgs.push(c);
  }
  return imgs;
}

// Photo : réduite à 2200 px de large, en niveaux de gris et contrastée pour l'OCR.
async function preparerImage(file) {
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 2200 / bmp.width), c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  const g = c.getContext("2d"); g.filter = "grayscale(1) contrast(1.35)"; g.drawImage(bmp, 0, 0, c.width, c.height);
  return c;
}

export async function lireFichiers(files, progres = () => {}) {
  const lignes = [], images = [];
  for (const f of files) {
    if (/pdf$/i.test(f.type) || /\.pdf$/i.test(f.name)) {
      progres("Lecture du PDF…");
      await script(PDFJS); const lib = window.pdfjsLib; lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
      const pdf = await lib.getDocument({ data: await f.arrayBuffer() }).promise;
      let texte = [];
      for (let i = 1; i <= pdf.numPages; i++) { const tc = await (await pdf.getPage(i)).getTextContent(); texte.push(...lignesPdf(tc.items)); }
      if (texte.join("").replace(/\s/g, "").length > 80) lignes.push(...texte);
      else images.push(...await pdfVersImages(pdf, 4)); // PDF scanné : on passe par l'OCR
    } else images.push(await preparerImage(f));
  }
  if (images.length) {
    progres("Chargement de la lecture d'image (la première fois seulement)…");
    await script(TESS);
    const w = await window.Tesseract.createWorker("fra", 1, { logger: m => { if (m.status === "recognizing text") progres(`Lecture de la photo… ${Math.round(m.progress * 100)} %`); } });
    try { await w.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
      for (const im of images) { const r = await w.recognize(im); lignes.push(...r.data.text.split("\n")); } }
    finally { await w.terminate(); }
  }
  return lignes.map(l => l.trim()).filter(Boolean);
}

/* ---------- Analyse du texte ---------- */
const nrm = s => String(s || "").replace(/œ/g, "oe").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const EXCLU = /\b(total|totaux|tva|t\.v\.a|sous[- ]total|remise globale|net a payer|a payer|acompte|consigne|cais|vide|plein|escompte|frais de port|reglement|echeance|solde|montant ht|montant ttc|base ht|prix au kg ou au litre|rendu|especes|carte bancaire|cb\b|iban|bic|siret)\b/;
function nombre(t) {
  let s = t.replace(/[€\s ]/g, "");
  if (!/^-?\d[\d.,]*$/.test(s)) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, "");
  const v = parseFloat(s); return isFinite(v) ? { v, dec: (s.split(".")[1] || "").length } : null;
}
const proche = (a, b) => Math.abs(a - b) <= Math.max(0.011, Math.abs(b) * 0.006);
const entier = n => n.dec === 0 || (n.dec <= 2 && Number.isInteger(n.v)); // 18,000 = un poids, 100,00 = un nombre

function nettoyerOcr(l) {
  return l.replace(/[|\[\]{}]/g, " ")
    .replace(/(^|\s)[.\d]{8,}(?=\s)/g, " ")                 // codes article / EAN
    .replace(/^\s*[lI(](?=[A-ZÀ-Ý]{3})/, "")                    // bord de tableau lu comme une lettre
    .replace(/(\d),\s(\d)/g, "$1,$2").replace(/\s+/g, " ").trim();
}
function ligneArticle(l) {
  const brut = nettoyerOcr(l).replace(/(\d) (\d{3},\d)/g, "$1$2"); // 1 234,56 → 1234,56
  const n0 = nrm(brut);
  if (EXCLU.test(n0) || !/[a-z]{3}/.test(n0)) return null;
  const toks = brut.split(/\s+/);
  const nums = []; toks.forEach((t, i) => { const n = nombre(t); if (n) nums.push({ ...n, i }); });
  if (nums.length < 2) return null;
  const kg = /(^|\s)(kg|kgs|kilo|kilos)(\s|$)|\/kg/.test(n0);
  let best = null;
  for (let ti = nums.length - 1; ti >= Math.max(1, nums.length - 3) && !best; ti--) {
    const T = nums[ti]; if (T.v <= 0 || T.dec === 0 && T.v > 99999) continue;
    const F = nums.slice(Math.max(0, ti - 5), ti).filter(n => n.v > 0 && !(n.dec === 0 && n.v >= 10000));
    // trois facteurs (prix × colis × quantité, ou poids × prix au kg × quantité)
    for (let a = 0; a < F.length && !best; a++) for (let b = a + 1; b < F.length && !best; b++) for (let c = b + 1; c < F.length && !best; c++) {
      const f = [F[a], F[b], F[c]]; if (!proche(f[0].v * f[1].v * f[2].v, T.v)) continue;
      const ints = f.filter(entier), decs = f.filter(x => !entier(x));
      if (decs.length === 1) best = { f, qte: ints.reduce((s, x) => s * x.v, 1), pu: decs[0].v, unite: kg ? "kg" : "pièce", T };
      else if (decs.length === 2) { const [q, p] = decs; best = { f, qte: q.v * ints.reduce((s, x) => s * x.v, 1), pu: p.v, unite: "kg", T }; } // poids puis prix au kg
    }
    for (let a = 0; a < F.length && !best; a++) for (let b = a + 1; b < F.length && !best; b++) {
      const x = F[a], y = F[b]; if (!proche(x.v * y.v, T.v)) continue;
      if (x.v === 1 && y.v === T.v && !entier(y) && F.length > 2) continue; // évite « 1 × total »
      let qte = x, pu = y; if (entier(y) && !entier(x)) { qte = y; pu = x; }
      best = { f: [x, y], qte: qte.v, pu: pu.v, unite: kg || qte.dec === 3 ? "kg" : "pièce", T };
    }
  }
  if (!best) return null;
  const debut = Math.min(...best.f.map(n => n.i));
  let mots = toks.slice(0, debut).filter(t => !/^[\d*+#]{4,}$/.test(t) && !/^[+M*]$/.test(t));
  while (mots.length && (/^(x|kg|pc|pce|u|un|l|bte|col|colis)$/i.test(mots[mots.length - 1]) || nombre(mots[mots.length - 1]) || /^[a-z]{1,2}$/i.test(mots[mots.length - 1]))) mots.pop();
  const des = mots.join(" ").replace(/^[-–•·*\s]+|[-–:\s]+$/g, "").trim();
  if (!/[a-zA-ZÀ-ÿ]{3}/.test(des)) return null;
  return { des, qte: Math.round(best.qte * 1000) / 1000, pu: Math.round(best.pu * 1000) / 1000, total: best.T.v, unite: best.unite };
}

export function analyser(lignes, fournisseurs = []) {
  const texte = nrm(lignes.join("\n"));
  let fournisseur = "";
  for (const f of [...fournisseurs].sort((a, b) => b.length - a.length)) { const k = nrm(f).replace(/\(.*?\)/g, "").trim(); if (k.length >= 4 && texte.includes(k)) { fournisseur = f; break; } }
  if (!fournisseur && /\bmetro\b/.test(texte)) fournisseur = "Metro";
  let date = "";
  for (const m of texte.matchAll(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2}|\d{2})\b/g)) {
    const y = m[3].length === 2 ? "20" + m[3] : m[3], mo = +m[2], d = +m[1];
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) { date = `${y}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`; break; }
  }
  const num = [...lignes.join("\n").matchAll(/(?:factur\w*\s*(?:n\s*[°ºo]|num[ée]ro|no\.?)?|n\s*[°º]\s*(?:de\s+)?facture)\s*[:#]?\s*([A-Z0-9][A-Z0-9\/()-]{3,})/gi)]
    .map(m => m[1]).find(v => !/^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$/.test(v) && /\d/.test(v));
  // Un article peut être coupé sur deux lignes : le nom, puis les chiffres.
  const articles = [];
  for (let i = 0; i < lignes.length; i++) {
    let r = ligneArticle(lignes[i]);
    if (!r && i + 1 < lignes.length && /[a-zA-Z]{3}/.test(lignes[i]) && !ligneArticle(lignes[i + 1]) && !EXCLU.test(nrm(lignes[i]))) {
      const suite = lignes[i + 1].replace(/(^|\s)[a-zA-Z]{1,3}(?=\s)/g, " ");
      r = ligneArticle(lignes[i] + " " + suite); if (r) i++;
    }
    if (r) articles.push(r);
  }
  const tot = texte.match(/total\s*h\.?\s*t\.?\s*(?:hors remise)?\s*:?\s*(-?\d[\d\s.]*,\d\d)/);
  const totalHT = tot ? parseFloat(tot[1].replace(/[\s.]/g, "").replace(",", ".")) : null;
  return { fournisseur, date, numero: num || "", articles, totalHT };
}
