import { firebaseConfig } from "./config.js";
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager, collection, doc, addDoc, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy, limit, getDocs } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

(() => {
const CATS = ["Épicerie","Épices","Fruits & légumes","Légumes & herbes","Viandes","Crèmerie","Boulangerie","Pâtisserie","Boissons sans alcool","Boissons","Vins français","Vins libanais","Champagnes et pétillants","Spiritueux","Entretien"];
const UNITS = ["kg","g","L","botte","pièce","paquet","bouteille","bocal","boîte","carton"];
const TYPES = {entree:"Entrée",sortie:"Sortie",perte:"Perte",ajustement:"Ajustement"};
const eur = new Intl.NumberFormat("fr-FR",{style:"currency",currency:"EUR"});
const nf = new Intl.NumberFormat("fr-FR",{maximumFractionDigits:2});
const esc = s => String(s ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const $ = (s,r=document) => r.querySelector(s);
const app = $("#app"), layer = $("#layer");

const S = {fusionnes:[], db:null, ready:false, offline:false, readOnly:false, user:null, produits:[], mouvements:[], fournisseurs:[],
  view:"accueil", q:"", cat:"", st:"", counts:{}, downloads:null};

try { const v = localStorage.getItem("lss-view"); if (v) S.view = v; S.grp = localStorage.getItem("lss-grp") || ""; } catch(e){}
const hv = location.hash.slice(1); if (hv) S.view = hv;

function status(p){ const s=+p.stock||0, m=+p.seuil||0; return s<=0?"out":(s<=m?"low":"ok"); }
const ST_LABEL = {ok:"OK",low:"À commander",out:"Rupture"};
const pill = st => `<span class="pill p-${st}">${ST_LABEL[st]}</span>`;
const byName = (a,b) => a.nom.localeCompare(b.nom,"fr");
const prod = id => S.produits.find(p=>p.id===id) || (S.fusionnes||[]).find(p=>p.id===id);
const fmtDate = iso => { try { return new Date(iso).toLocaleDateString("fr-FR",{day:"2-digit",month:"short"}); } catch(e){ return ""; } };
const today = () => { const d=new Date(); d.setMinutes(d.getMinutes()-d.getTimezoneOffset()); return d.toISOString().slice(0,10); };
const toCmd = () => S.produits.filter(p=>status(p)!=="ok").sort(byName);
const suggest = p => { const m=+p.seuil||0, s=Math.max(0,+p.stock||0); return Math.max(Math.ceil(m*2 - s), Math.ceil(m) || 1); };

function toast(msg){ document.querySelectorAll(".toast").forEach(x=>x.remove()); const t=document.createElement("div"); t.className="toast"; t.textContent=msg; document.body.appendChild(t); setTimeout(()=>t.classList.add("out"),2600); setTimeout(()=>t.remove(),2950); }
const buzz = (ms=8) => { try { navigator.vibrate && navigator.vibrate(ms); } catch(e){} };
const TAB_VIEWS = ["accueil","stock","devis","factures"];
let lastView = null;
// Fait défiler les chiffres des indicateurs à l'arrivée sur un écran.
function countUp(root){
  root.querySelectorAll(".kpi .v").forEach(el=>{
    const txt=el.textContent.trim(); const m=txt.match(/^(-?[\d\s\u202f\u00a0]+)(,(\d+))?(.*)$/); if(!m) return;
    const target=parseFloat(m[1].replace(/[\s\u202f\u00a0]/g,"")+(m[3]?"."+m[3]:"")); if(!isFinite(target)||target===0) return;
    const dec=m[3]?m[3].length:0, suffix=m[4]||"", t0=performance.now(), dur=750;
    const fmt=v=>{ const [i,f]=Math.abs(v).toFixed(dec).split("."); return (v<0?"-":"")+i.replace(/\B(?=(\d{3})+(?!\d))/g," ")+(dec?","+f:"")+suffix; };
    const step=now=>{ const k=Math.min(1,(now-t0)/dur), e=1-Math.pow(1-k,3); el.textContent=fmt(target*e); if(k<1 && el.isConnected) requestAnimationFrame(step); else el.textContent=txt; };
    requestAnimationFrame(step);
  });
}
function fail(e){ if(e && (e.code==="invalid_argument"||e.code==="permission-denied")){ S.readOnly=true; toast("Vous n'avez pas le droit de modifier ce stock"); render(); } else if(e && e.code==="quota_exceeded"){ toast("Stockage plein : supprimez d'anciens mouvements"); } else toast("Enregistrement impossible. Réessayez dans un instant."); }

/* ---------- Vues ---------- */
function render(){
  document.querySelectorAll("#tabs button,#tabbar button[data-v]").forEach(b=>b.setAttribute("aria-current", b.dataset.v===S.view?"page":"false"));
  $("#btn-more").setAttribute("aria-current", TAB_VIEWS.includes(S.view)?"false":"page");
  const n = toCmd().length; ["#nb-cmd","#nb-cmd2"].forEach(sel=>{ const c=$(sel); if(c){ c.hidden=!n; c.textContent=n; } });
  $("#btn-move").disabled = S.readOnly || !S.db || !S.produits.length;
  $("#btn-export").hidden = !S.produits.length; $("#btn-pdf").hidden = !S.produits.length;
  let h = "";
  if (S.offline) h += `<div class="banner">Connexion aux données impossible. Vérifiez internet puis rouvrez l'application.</div>`;
  else if (S.readOnly) h += `<div class="banner">Lecture seule : demandez au propriétaire un accès « Contributeur » pour modifier le stock.</div>`;
  if (!S.ready && !S.offline) { app.innerHTML = h + `<div class="kpis"><div class="skel"></div><div class="skel"></div><div class="skel"></div><div class="skel"></div></div><div class="skel" style="height:260px"></div>`; return; }
  h += ({accueil:vAccueil,stock:vStock,mouvements:vMouvements,inventaire:vInventaire,commandes:vCommandes,fournisseurs:vFournisseurs,devis:vPieces,propositions:vPieces,factures:vPieces,historique:vPieces,carte:vPieces}[S.view]||vAccueil)();
  const focused = document.activeElement && document.activeElement.id;
  const pos = focused && document.activeElement.selectionStart;
  app.innerHTML = h;
  if (S.view !== lastView) { lastView = S.view; app.removeAttribute("data-anim"); void app.offsetWidth; app.setAttribute("data-anim",""); clearTimeout(render._t); render._t = setTimeout(()=>app.removeAttribute("data-anim"), 1100); countUp(app); }
  if (focused) { const el=document.getElementById(focused); if(el){ el.focus(); try{ el.setSelectionRange(pos,pos);}catch(e){} } }
}

function panneauRelances(){
  const R = window.__pieces && window.__pieces.aRelancer ? window.__pieces.aRelancer() : [];
  if(!R.length) return "";
  return `<section class="panel"><div class="pad row"><h2>À relancer</h2><span class="sp"></span><span class="pill p-out">${R.length}</span></div><div class="list">${R.slice(0,8).map(r=>`<div class="mv" style="grid-template-columns:minmax(0,1fr) auto"><button class="link" data-p="open" data-id="${esc(r.p.id)}" data-t="${esc(r.p.type)}"><div class="name">${esc(r.titre)}</div><div class="sub">${esc(r.detail)}</div></button><button class="btn" data-p="relancer" data-id="${esc(r.p.id)}" data-t="${esc(r.p.type)}">Relancer</button></div>`).join("")}</div></section>`;
}
function vPieces(){ return window.__pieces ? window.__pieces.view(S.view) : `<div class="panel empty">Chargement des devis et factures…</div>`; }

function emptyCatalog(){
  return `<div class="panel empty"><h2>Aucun produit pour l'instant</h2><p>Ajoutez vos ingrédients un par un, ou partez du catalogue type d'une cuisine libanaise (pois chiches, tahini, persil, agneau, pain pita…) et ajustez les quantités.</p>
  <div class="row" style="justify-content:center">${S.readOnly||!S.db?"":`<button class="btn primary" data-act="catalog">Charger le catalogue type</button><button class="btn" data-act="new-prod">Ajouter un produit</button>`}</div></div>`;
}

function vAccueil(){
  const P=S.produits;
  if(!P.length) return `<h1>Tableau de bord</h1>`+emptyCatalog();
  const val = P.reduce((a,p)=>a+(+p.stock||0)*(+p.prix||0),0);
  const low = P.filter(p=>status(p)==="low").length, out=P.filter(p=>status(p)==="out").length;
  const m = new Date().toISOString().slice(0,7);
  const pertes = S.mouvements.filter(x=>x.type==="perte" && (x.date||"").slice(0,7)===m)
     .reduce((a,x)=>{ const p=prod(x.produitId); return a + (+x.quantite||0)*(p?+p.prix||0:0); },0);
  const alerts = toCmd().slice(0,8);
  const recent = S.mouvements.slice(0,8);
  return `<div class="row"><h1>Tableau de bord</h1><span class="sp"></span><span class="muted">${new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long"})}</span></div>
  <div class="kpis">
    <div class="panel kpi"><span class="l">Valeur du stock</span><span class="v">${eur.format(val)}</span><span class="sub">${P.length} produits suivis</span></div>
    <div class="panel kpi ${low?"warn":""}"><span class="l">À commander</span><span class="v">${low}</span><span class="sub">sous le seuil minimum</span></div>
    <div class="panel kpi ${out?"alert":""}"><span class="l">En rupture</span><span class="v">${out}</span><span class="sub">stock à zéro</span></div>
    <div class="panel kpi"><span class="l">Pertes ce mois</span><span class="v">${eur.format(pertes)}</span><span class="sub">casse, péremption</span></div>
  </div>
  ${panneauRelances()}
  ${(()=>{ const H=haussesRecentes().slice(0,8); if(!H.length) return "";
    return `<section class="panel"><div class="pad row"><h2>Hausses de prix</h2><span class="sp"></span><span class="sub">45 derniers jours</span></div><div class="list">${H.map(h=>`<div class="mv" style="grid-template-columns:minmax(0,1fr) auto"><button class="link" data-act="edit-prod" data-id="${esc(h.p.id)}"><div class="name">${esc(h.p.nom)}</div><div class="sub">${esc(h.fournisseur)} · ${eur.format(h.avant)} → ${eur.format(h.apres)} /${esc(h.unite)} · ${fmtDate(h.le+"T12:00:00")}${(()=>{ const mc=moinsCher(h.p); return mc&&mc.min.nom!==h.fournisseur?` · moins cher chez ${esc(mc.min.nom)}`:""; })()}</div></button><span class="pill p-out">+${ecart(h.apres,h.avant)} %</span></div>`).join("")}</div></section>`; })()}
  <section class="panel pad row report-card"><div style="min-width:0;flex:1 1 260px"><h2>Rapport de stock</h2><p class="sub" style="margin:4px 0 0">Un PDF clair à imprimer ou à envoyer : synthèse en mots, valeur par catégorie, liste de commande par fournisseur, état complet du stock et mouvements des 30 derniers jours.</p></div><button class="btn primary" data-act="pdf">Télécharger le rapport PDF</button></section>
  ${(()=>{ const D=P.filter(p=>{ const j=joursDlc(p); return j!=null&&j<=3; }).sort((x,y)=>joursDlc(x)-joursDlc(y));
    return D.length?`<section class="panel"><div class="pad row"><h2>Dates limites à surveiller</h2><span class="sp"></span><span class="pill p-out">${D.length}</span></div><div class="list">${D.map(p=>{ const j=joursDlc(p); return `<div class="mv" style="grid-template-columns:minmax(0,1fr) auto"><button class="link" data-act="edit-prod" data-id="${esc(p.id)}"><div class="name">${esc(p.nom)}</div><div class="sub">${nf.format(+p.stock||0)} ${esc(p.unite)} · DLC ${fmtDate(p.dlc+"T12:00:00")}</div></button><span class="pill ${j<=0?"p-out":"p-low"}">${j<0?"Dépassée":j===0?"Aujourd'hui":j===1?"Demain":"Dans "+j+" jours"}</span></div>`; }).join("")}</div></section>`:""; })()}
  ${(()=>{ let last=null; try{ last=localStorage.getItem("lss-backup"); }catch(e){} const jours=last?Math.floor((Date.now()-new Date(last))/864e5):null;
    return (jours==null||jours>=14)?`<div class="banner row"><span style="flex:1 1 240px">${jours==null?"Aucune sauvegarde téléchargée sur cet appareil.":`Dernière sauvegarde il y a ${jours} jours.`} Gardez une copie de vos factures, devis et stock (obligation de conservation : 10 ans).</span><button class="btn" data-act="backup">Télécharger une sauvegarde</button></div>`:""; })()}
  <div class="two">
    <section class="panel"><div class="pad row"><h2>Alertes de stock</h2><span class="sp"></span><button class="btn" data-go="commandes">Liste de commande</button></div>
      <div class="list">${alerts.length?alerts.map(rowProduit).join(""):`<div class="empty">Tout est au-dessus du seuil. Rien à commander.</div>`}</div></section>
    <section class="panel"><div class="pad row"><h2>Derniers mouvements</h2><span class="sp"></span><button class="btn" data-go="mouvements">Tout voir</button></div>
      <div>${recent.length?recent.map(rowMv).join(""):`<div class="empty">Aucun mouvement enregistré. Utilisez « + Mouvement » à chaque livraison ou sortie.</div>`}</div></section>
  </div>`;
}

function joursDlc(p){ if(!p.dlc||!(+p.stock>0)) return null; const d=new Date(p.dlc+"T12:00:00"); if(isNaN(d)) return null; return Math.round((d-new Date(today()+"T12:00:00"))/864e5); }
function rowProduit(p, mode){
  const st=status(p), s=+p.stock||0, m=+p.seuil||0, max=Math.max(m*2,s,1);
  const can = !S.readOnly && S.db;
  const mt = meta(p), alc = mode==="alcool";
  const nom = alc ? mt.base : p.nom;
  const dj = joursDlc(p);
  const dlcTag = dj==null ? "" : `<span class="fmt ${dj<=0?"dlc-out":dj<=3?"dlc-low":""}">DLC ${fmtDate(p.dlc+"T12:00:00")}</span>`;
  const sub = (mode ? [mt.format?`<span class="fmt">${esc(mt.format)}</span>`:"", fournisseursDe(p).length?esc(fournisseursDe(p).join(" · ")):""].filter(Boolean).join(" ") : `${esc(p.categorie||"")}${fournisseursDe(p).length?" · "+esc(fournisseursDe(p).join(" · ")):""}`) + (dlcTag?" "+dlcTag:"");
  return `<div class="item" data-pid="${esc(p.id)}">
    <button class="link c-n" data-act="edit-prod" data-id="${esc(p.id)}"><div class="name">${esc(nom)}</div><div class="sub">${sub}</div></button>
    <div class="c-b"><div class="bar ${st}" title="Seuil : ${nf.format(m)} ${esc(p.unite)}"><i style="width:${Math.min(100,s/max*100)}%"></i><b style="left:${m/max*100}%"></b></div><div class="sub" style="margin-top:4px">seuil ${nf.format(m)} ${esc(p.unite)}</div></div>
    <div class="qty c-q">${nf.format(s)} <small>${esc(p.unite)}</small></div>
    <div class="c-s">${st==="ok"?"":pill(st)}</div>
    <div class="acts c-a">${can?`<button class="icon out" aria-label="Sortie de ${esc(p.nom)}" data-act="mv" data-type="sortie" data-id="${esc(p.id)}">−</button><button class="icon in" aria-label="Entrée de ${esc(p.nom)}" data-act="mv" data-type="entree" data-id="${esc(p.id)}">+</button>`:""}</div>
  </div>`;
}

/* ---------- Classement du stock par page (affichage seulement, les données ne changent pas) ---------- */
const GROUPES = ["Fruits","Légumes","Herbes fraîches","Viande","Volaille","Crèmerie & œufs","Épices","Épicerie","Pain & pâtisserie","Boissons sans alcool","Alcool","Entretien & emballages"];
const ALCOOL_RE = /\b(vins?|arak|arack|champagne|prosecco|cremant|bieres?|whisky|vodka|gin|rhum|cognac|calvados|baileys|liqueur|martini|kir|cidre|pastis|get ?27|get ?31|ksara|kefraya|ixsir)\b/;
const nrm = s => String(s||"").normalize("NFD").replace(/[̀-ͯ]/g,"").toLowerCase().trim();
// Type de produit (onglets du stock) : d'après la catégorie, affinée par le nom.
const RE_HERBE = /\b(persil|menthe|coriandre|thym|basilic|romarin|aneth|estragon|cebette|cresson|ciboulette|sauge|laurier|verveine|fleur|fleurs|pensee|sakura|shakura|shiso|atsina|vene)\b/;
const RE_LEGUME = /\b(pomme de terre|pommes de terre|pdt|tomate|tomates|tom|oignon|oignons|echalote|echalotte|ail|aubergine|auberg|poivron|poivrons|pv|concombre|carotte|carottes|betterave|chioggia|shioga|chou|champignon|champignons|gingembre|epinard|epinards|courgette|navet|radis|asperge|asperges|haricot|haricots|fenouil|celeri|poireau|salade|roquette|mache|batavia|iceberg|laitue|feuille de chene|sucrine|piment|patate|mais|petits pois|feve|feves)\b/;
const RE_FRUIT = /\b(citron|citrons|orange|oranges|clementine|clementines|mandarine|pomme|pommes|poire|poires|ananas|grenade|grenades|mangue|mangues|kiwi|melon|pasteque|fraise|fraises|framboise|framboises|myrtille|myrtilles|mure|mures|groseille|groseilles|datte|dattes|abricot|abricots|avocat|avocats|avo|raisin|raisins|banane|bananes|figue|figues|lime|pamplemousse|peche|peches|nectarine|cerise|cerises|prune|prunes|coco|litchi|fruit|fruits)\b/;
const RE_VOLAILLE = /\b(poulet|poulets|volaille|dinde|aile|ailes|cuisse|cuisses|pilon|pilons|plt|taouk|chapon|canard|caille)\b/;
const RE_TRANSFO = /\b(huile|olive|olives|feuille|feuilles|sirop|puree|confit|confite|sec|seche|sechee|seches|concentre|jus de|eau de|arome|melasse|ketchup|sauce|pate|roch|conserve|boite|bte|moulu|moulue|poudre|nectar|surgele|glace|sorbet|cg|coulis|confiture)\b/;
function groupe(p){
  const c = nrm(p.categorie), n = " " + nrm(p.nom).replace(/[^a-z0-9 ]+/g, " ") + " ";
  // corrections d'après le nom, quelle que soit la catégorie saisie
  if (/\b(cidre|heineken|biere)\b/.test(n) && !/levure/.test(n)) return "Alcool";
  if (/\b(orange a jus|or a jus)\b/.test(n)) return "Fruits";
  if (/\bepices?\b/.test(n)) return "Épices";
  if (c==="entretien" && /\b(boulgour|acide citrique|amidon|baking powder|farine|riz|sucre|cristal sac)\b/.test(n)) return "Épicerie";
  if ((c==="viandes" || c==="epicerie") && !RE_TRANSFO.test(n)) {
    if (/pomme(s)? de terre/.test(n) || (RE_LEGUME.test(n) && !/\b(boeuf|agneau|veau|poulet)\b/.test(n.replace(/coeur de boeuf/, "")))) { if (c==="viandes" || /tomate|oignon|ail|poivron/.test(n)) return "Légumes"; }
    if (c==="epicerie" && RE_HERBE.test(n)) return "Herbes fraîches";
    if (c==="epicerie" && RE_FRUIT.test(n) && !/\b(noix|amande|amandes|pistache|pistaches|cajou|pignon|pignons|datte seche|kernels)\b/.test(n)) return "Fruits";
  }
  if (["vins francais","vins libanais","champagnes et petillants","spiritueux","alcool","alcools"].includes(c)) return "Alcool";
  if (c==="boissons") return ALCOOL_RE.test(nrm(p.nom)) ? "Alcool" : "Boissons sans alcool";
  if (c==="boissons sans alcool" || c==="softs") return "Boissons sans alcool";
  if (c==="entretien" || c==="emballages") return "Entretien & emballages";
  if (c==="epices") return "Épices";
  if (c==="viandes" || c==="viande" || c==="boucherie") return RE_VOLAILLE.test(n) ? "Volaille" : "Viande";
  if (c==="cremerie" || c==="produits laitiers") return "Crèmerie & œufs";
  if (c==="boulangerie" || c==="patisserie") return "Pain & pâtisserie";
  if (c==="legumes & herbes" || c.startsWith("fruits") || c.startsWith("legumes")) {
    if (/mogu/.test(n)) return "Boissons sans alcool";
    if (/degrais/.test(n)) return "Entretien & emballages";
    if (PAS_FRAIS.test(n) || /\b(eau de fleur|olive|olives|navets? en saumure|pom potes|cg)\b/.test(n)) return "Épicerie";
    if (/pomme(s)? de terre|\bpdt\b/.test(n)) return "Légumes";
    if (RE_HERBE.test(n) && !/moulu|moulue|seche|sechee|graine|\bchou\b/.test(n)) return "Herbes fraîches";
    if (RE_FRUIT.test(n) && !RE_LEGUME.test(n.replace(/\bpomme(s)?\b/, ""))) return "Fruits";
    if (RE_LEGUME.test(n)) return "Légumes";
    if (RE_FRUIT.test(n)) return "Fruits";
    return c.startsWith("fruits") ? "Fruits" : "Légumes";
  }
  if (c==="epicerie") return "Épicerie";
  return p.categorie || "Épicerie";
}
const cap = s => s ? s.charAt(0).toUpperCase()+s.slice(1) : "";
// Nom de base, couleur et format d'un produit (lus dans les champs, ou retrouvés dans le nom)
function meta(p){
  let base = String(p.nom||""), couleur = p.couleur||"", format = p.format||"";
  const f = base.match(/^(.*?)\s+[–-]\s+(.*(?:bouteille|magnum|jeroboam|canette|fût).*)$/i);
  if (f) { base = f[1]; format = format || f[2]; }
  const c = base.match(/^(.*\S)\s+(blanc|rouge|rosé|rose)$/i);
  if (c) { base = c[1]; couleur = couleur || c[2]; }
  if (!format && groupe(p)==="Alcool" && /bouteille|carton/i.test(p.unite||"")) format = "bouteille";
  return { base, couleur: cap(couleur.toLowerCase()), format: cap(format.toLowerCase()) };
}
function sousAlcool(p){
  const c = nrm(p.categorie), n = nrm(p.nom), col = nrm(meta(p).couleur);
  const coul = col.startsWith("blanc") ? "Blanc" : col.startsWith("rouge") ? "Rouge" : col.startsWith("ros") ? "Rosé" : "Autres vins";
  if (c==="vins libanais" || (c!=="vins francais" && /liban|ksara|kefraya|ixsir|obeideh|wardy/.test(n) && /\bvins?\b|blanc|rouge|rose/.test(n+" "+col))) return ["Vin libanais", coul];
  if (c==="vins francais" || /\bvins?\b/.test(n)) return ["Vin français", coul];
  if (/champagne/.test(n)) return ["Divers","Champagne"];
  if (/prosecco|cremant|petillant|mousseux|cava/.test(n) || c.includes("petillant")) return ["Divers","Prosecco & pétillants"];
  return ["Divers","Arak & spiritueux"];
}
const ORDRE_ALC = { "Vin libanais":["Blanc","Rouge","Rosé","Autres vins"], "Vin français":["Blanc","Rouge","Rosé","Autres vins"], "Divers":["Champagne","Prosecco & pétillants","Arak & spiritueux"] };
function listeProduits(L, mode){
  return `<section class="panel list">${L.map(p=>rowProduit(p, mode)).join("")}</section>`;
}
/* ---------- Regroupement des doublons (même produit, plusieurs fournisseurs) ---------- */
const CANON = [
  [/^abricot/, "Abricot"], [/^ananas/, "Ananas"], [/^(avo|avocat)s?\b/, "Avocat"], [/^bananes?\b/, "Banane"],
  [/^(citr|citron jaune|citrons? jaunes?)\b|^citron$/, "Citron jaune"], [/^(lime|citrons? verts?)\b/, "Citron vert"],
  [/^clementine/, "Clémentine"], [/^datte fraiche/, "Datte fraîche"], [/^fraises?\b/, "Fraise"], [/^framboises?\b/, "Framboise"],
  [/^grenades?\b/, "Grenade"], [/^groseilles?\b/, "Groseille"], [/^(grosse )?pommes? golden/, "Pomme golden"], [/^pom gran|^pommes? granny/, "Pomme granny"],
  [/^kiwis?\b/, "Kiwi"], [/^mangues?\b/, "Mangue"], [/^(mel cj|melons?)\b/, "Melon"], [/^mures?\b/, "Mûre"], [/^myrtilles?\b/, "Myrtille"],
  [/^necta/, "Nectarine"], [/^(or a jus|oranges? a jus)/, "Orange à jus"], [/^(past|pasteques?)\b/, "Pastèque"], [/^(poi comice|poires?)\b/, "Poire"],
  [/^(rais|raisins?)\b/, "Raisin"], [/^rhubarbe/, "Rhubarbe"], [/^marrons?\b/, "Marron"],
  [/^ail (pele|epluche|frais pele)/, "Ail pelé"], [/^asperges? vertes?/, "Asperges vertes"], [/^(auberg|aubergines?)\b/, "Aubergine"],
  [/^betterave rge .*500|^betterave cuite/, "Betterave cuite"], [/^betterave (rge|crue)|^betteraves?$/, "Betterave"],
  [/^carottes?\b/, "Carotte"], [/^champignons? de paris/, "Champignon de Paris"], [/^chou blanc/, "Chou blanc"], [/^chou fleur/, "Chou-fleur"],
  [/^concombres?( mc| colis|$)/, "Concombre"], [/^echalotes?\b/, "Échalote"], [/^epinard|^epinards$/, "Épinards"], [/^gingembre/, "Gingembre"],
  [/^maches?\b/, "Mâche"], [/^(oig jne|oignons? jaunes?)\b/, "Oignon jaune"], [/^(oig rge|oignons? rouges?)\b/, "Oignon rouge"],
  [/^(pdt|pommes? de terre)\b/, "Pomme de terre"], [/^piment oiseau/, "Piment oiseau"],
  [/^(pv rge|poivrons? rouges?)\b/, "Poivron rouge"], [/^(pv vert|poivrons? verts?|poivron corne vert)\b/, "Poivron vert"],
  [/^(radis rge|radis)$|^radis rge/, "Radis"], [/^roquette/, "Roquette"], [/^(sal coeur sucrine|sucrine)/, "Sucrine"],
  [/^(sal iceberg|salade iceberg)/, "Salade iceberg"], [/^(tom rde grappe|tomates? grappe)/, "Tomate grappe"],
  [/^(tom rde|tom cot|tomates?( 6k)?$)/, "Tomate"],
  [/^aneth/, "Aneth"], [/^basilic/, "Basilic"], [/^coriandre( fraiche)?$/, "Coriandre"], [/^menthe( fraiche)?$/, "Menthe"],
  [/^persil plat/, "Persil plat"], [/^romarin/, "Romarin"], [/^thym( |$)/, "Thym"], [/^estragon/, "Estragon"],
  [/^(oig cebette|cebette)/, "Cébette"], [/^(fleur pensee|fleurs de pensee)/, "Fleurs de pensée"], [/^(sakura|shakura)/, "Sakura mix"],
  [/^(cresson vene|vene cress)/, "Cresson vene"],
];
// Unité naturelle de chaque produit frais, et poids moyen d'une pièce (kg) pour convertir
const UNITE_NAT = {
  "Abricot":["kg"], "Ananas":["pièce",1.5], "Avocat":["pièce",0.2], "Banane":["kg",0.18], "Citron jaune":["kg",0.12], "Citron vert":["kg",0.08],
  "Clémentine":["kg",0.08], "Datte fraîche":["kg"], "Fraise":["kg"], "Framboise":["barquette"], "Grenade":["pièce",0.35], "Groseille":["barquette"],
  "Pomme golden":["kg",0.2], "Pomme granny":["kg",0.2], "Kiwi":["pièce",0.1], "Mangue":["pièce",0.45], "Melon":["pièce",1.2], "Mûre":["barquette"],
  "Myrtille":["barquette"], "Nectarine":["kg",0.15], "Orange à jus":["kg",0.25], "Pastèque":["pièce",6], "Poire":["kg",0.2], "Raisin":["kg"],
  "Rhubarbe":["botte"], "Marron":["kg"], "Ail pelé":["kg"], "Asperges vertes":["kg"], "Aubergine":["kg",0.3], "Betterave":["kg",0.2],
  "Betterave cuite":["pièce",0.5], "Carotte":["kg",0.12], "Champignon de Paris":["kg"], "Chou blanc":["pièce",1.5], "Chou-fleur":["pièce",1],
  "Concombre":["pièce",0.35], "Échalote":["kg"], "Épinards":["kg"], "Gingembre":["kg"], "Mâche":["kg"], "Oignon jaune":["kg",0.15],
  "Oignon rouge":["kg",0.15], "Pomme de terre":["kg",0.2], "Piment oiseau":["barquette"], "Poivron rouge":["kg",0.2], "Poivron vert":["kg",0.2],
  "Radis":["botte"], "Roquette":["kg"], "Sucrine":["pièce"], "Salade iceberg":["pièce"], "Tomate":["kg",0.15], "Tomate grappe":["kg"],
  "Aneth":["botte"], "Basilic":["botte"], "Coriandre":["botte"], "Menthe":["botte"], "Persil plat":["botte"], "Romarin":["botte"], "Thym":["botte"],
  "Estragon":["botte"], "Cébette":["botte"], "Fleurs de pensée":["barquette"], "Sakura mix":["barquette"], "Cresson vene":["barquette"],
};
// Combien d'unités « vers » vaut une unité « u » de ce produit (null si on ne sait pas)
function facteur(nom, u, vers, poids){
  const a = nrm(u), b = nrm(vers), n = nrm(nom);
  if (a === b) return 1;
  const kgNom = (() => { const m = n.match(/(\d+(?:[.,]\d+)?)\s?(?:k|kg|kilo)\b/); if (m) return +m[1].replace(",", ".");
    const g = n.match(/(\d+)\s?(?:g|gr)\b/); return g ? +g[1]/1000 : null; })();
  const emballe = ["piece","colis","carton","sachet","barquette","boite","plateau","botte"].includes(a);
  if (b === "kg") { if (emballe && kgNom) return kgNom; if (a === "piece" && poids) return poids; return null; }
  if (b === "piece") { if (a === "kg" && poids) return Math.round(1/poids*1000)/1000; if (["colis","carton","sachet"].includes(a) && kgNom && poids) return Math.round(kgNom/poids); return null; }
  if ((b === "barquette" || b === "botte") && a === "piece") return 1;
  return null;
}
const PAS_FRAIS = /grill|saumure|\bmarin|caviar|kozat|concentre|melasse|vinaigre|sirop|confit|\broch\b|mogu|potes|\bnectar\b|jus de|eau de|surgel|\bsec\b|seche|moulu|poudre|huile/;
function nomCommun(nom){
  const n = nrm(String(nom||"").replace(/œ/g,"oe")).replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  if (!PAS_FRAIS.test(n)) for (const [re, c] of CANON) if (re.test(n)) return c;
  return n.replace(/\b(\w{3,})s\b/g, "$1").replace(/\b(frais|fraiche|fraiches)\b/g, "").replace(/\s+/g, " ").trim();
}
// Tous les fournisseurs d'un produit (le principal d'abord)
function fournisseursDe(p){ return [...new Set([p.fournisseur, ...(p.fournisseurs||[]).map(f=>f.nom)].filter(Boolean))]; }
function doublons(){
  const par = new Map();
  S.produits.forEach(p => { const k = nrm(nomCommun(p.nom)); if (!k) return; (par.get(k) || par.set(k, []).get(k)).push(p); });
  return [...par.values()].filter(L => L.length > 1).map(L => {
    const canon = CANON.some(([,c]) => nrm(c)===nrm(nomCommun(L[0].nom))) ? nomCommun(L[0].nom) : null;
    const garde = L.find(p => canon && nrm(p.nom)===nrm(canon)) || [...L].sort((a,b)=>(+b.stock||0)-(+a.stock||0) || (a.nom===a.nom.toUpperCase()) - (b.nom===b.nom.toUpperCase()) || (b.prixLe||"").localeCompare(a.prixLe||""))[0];
    return { nom: canon || garde.nom, garde, autres: L.filter(p => p !== garde) };
  }).sort((a,b) => a.nom.localeCompare(b.nom, "fr"));
}
function entreeFourn(p){ return { nom: p.fournisseur || "", produit: p.nom, prix: +p.prix || 0, unite: p.unite || "", prixLe: p.prixLe || "", id: p.id }; }
function regrouper(){
  const G = doublons(); if (!G.length) { toast("Aucun doublon trouvé"); return; }
  const ligne = (g, gi, p, principal) => `<label class="line" style="cursor:pointer;align-items:flex-start;padding-left:${principal?0:18}px"><span style="min-width:0">${principal?`<b>Principal</b> · `:`<input type="checkbox" name="m" value="${gi}:${esc(p.id)}" checked style="width:auto;min-height:0;margin-right:8px">`}${esc(p.nom)}<br><span class="sub">${esc(p.fournisseur||"sans fournisseur")}${+p.prix?" · "+eur.format(+p.prix)+" /"+esc(p.unite):""}</span></span><span class="qty">${nf.format(+p.stock||0)} <small>${esc(p.unite)}</small></span></label>`;
  const tous = g => [g.garde, ...g.autres];
  const poidsDe = g => (UNITE_NAT[g.nom]||[])[1];
  const fc = (g, p, u) => facteur(p.nom, p.unite, u, poidsDe(g));
  const stockDe = (g, u) => Math.round(tous(g).reduce((s,p)=>{ const f=fc(g,p,u); return s + (f!=null ? (+p.stock||0)*f : 0); },0)*10)/10;
  const autresU = (g, u) => { const conv=[], non=[];
    tous(g).filter(p=>+p.stock>0).forEach(p=>{ const f=fc(g,p,u); if(f==null) non.push(nf.format(+p.stock)+" "+p.unite); else if(f!==1) conv.push(nf.format(+p.stock)+" "+p.unite+" = "+nf.format(Math.round(+p.stock*f*10)/10)+" "+u); });
    return (conv.length?"Converti : "+conv.join(" ; ")+". ":"") + (non.length?"Non converti, à ajouter à la main : "+non.join(" + ")+".":""); };
  G.forEach(g => { const nat = (UNITE_NAT[g.nom]||[])[0]; g.unite = nat || g.garde.unite; });
  const form = modal(`<div><div class="eyebrow">Doublons</div><h2>${G.length} produits achetés chez plusieurs fournisseurs</h2></div>
    <p class="sub" style="margin:0">Chaque produit garde un seul nom ; ses fournisseurs, leurs noms sur facture et leurs prix sont listés dessous. Les stocks de même unité sont additionnés. Rien n'est supprimé : les doublons sont rattachés au produit principal et peuvent être séparés depuis sa fiche.</p>
    <div style="max-height:52vh;overflow:auto;border:1px solid var(--line);border-radius:14px;padding:4px 14px">
      ${G.map((g,gi)=>`<div style="border-bottom:1px solid var(--line);padding:8px 0"><label class="row" style="gap:8px;margin:4px 0"><input type="checkbox" name="g" value="${gi}" checked style="width:auto;min-height:0"><input name="n${gi}" value="${esc(g.nom)}" aria-label="Nom du produit" style="flex:1;min-width:0;font-weight:600"></label>
        ${ligne(g,gi,g.garde,true)}${g.autres.map(p=>ligne(g,gi,p,false)).join("")}
        <div class="row" style="gap:8px;margin-top:6px"><span class="sub" style="font-weight:600">Stock du produit regroupé</span><span class="sp"></span><input name="s${gi}" type="number" step="any" min="0" value="${stockDe(g,g.unite)}" aria-label="Stock" style="width:90px"><select name="u${gi}" data-gi="${gi}" aria-label="Unité" style="width:auto">${[...new Set([g.unite,...UNITS])].map(u=>`<option ${u===g.unite?"selected":""}>${esc(u)}</option>`).join("")}</select></div>
        <div class="sub" id="rg-a${gi}" style="text-align:right">${esc(autresU(g,g.unite))}</div></div>`).join("")}
    </div>
    <div class="row"><span class="sub" id="rg-n"></span><span class="sp"></span><button type="button" class="btn" data-close>Annuler</button><button type="submit" class="btn primary">Regrouper</button></div>`,
  async fd => {
    const gs = new Set(fd.getAll("g").map(Number)), ms = new Set(fd.getAll("m"));
    const now = new Date().toISOString(); let n = 0, r = 0;
    try {
      for (const [gi, g] of G.entries()) { if (!gs.has(gi)) continue;
        const autres = g.autres.filter(p => ms.has(gi+":"+p.id)); if (!autres.length) continue;
        const k = g.garde, F = [...(k.fournisseurs||[]).length ? k.fournisseurs : [entreeFourn(k)]];
        const unite = String(fd.get("u"+gi)||k.unite), stock = Math.max(0, +fd.get("s"+gi)||0);
        let seuil = nrm(k.unite)===nrm(unite) ? +k.seuil||0 : 0;
        for (const p of autres) { F.push(...((p.fournisseurs||[]).length ? p.fournisseurs : [entreeFourn(p)]));
          if (nrm(p.unite)===nrm(unite)) seuil = Math.max(seuil, +p.seuil||0); }
        const nom = String(fd.get("n"+gi)||"").trim() || g.nom;
        F.forEach(f => { const x = facteur(f.produit, f.unite, unite, poidsDe(g)); if (f.prix && x) f.prixConv = Math.round(f.prix/x*1000)/1000; else delete f.prixConv; });
        const plusRecent0 = [...F].filter(f=>f.prixConv).sort((a,b)=>(b.prixLe||"").localeCompare(a.prixLe||""))[0];
        const plusRecent = plusRecent0 && { ...plusRecent0, prix: plusRecent0.prixConv };
        const up = { nom, unite, fournisseurs: F, stock: Math.round(stock*1000)/1000, seuil, fusionnes: [...new Set([...(k.fusionnes||[]), ...autres.map(p=>p.id)])], majLe: now };
        if (nom !== k.nom) up.nomAvant = k.nom;
        if (unite !== k.unite) { up.uniteAvant = k.unite; if (!plusRecent) up.prix = 0; }
        if (stock !== (+k.stock||0)) await S.db.collection("mouvements").add({produitId:k.id,produitNom:nom,unite,type:"ajustement",quantite:Math.round((stock-(+k.stock||0))*1000)/1000,date:now.slice(0,19),note:"Regroupement des doublons",creeLe:now});
        if (!k.fournisseur) up.fournisseur = F.find(f=>f.nom)?.nom || "";
        if (plusRecent && ((plusRecent.prixLe||"") > (k.prixLe||"") || unite !== k.unite)) Object.assign(up, { prix: plusRecent.prix, prixLe: plusRecent.prixLe, prixSource: plusRecent.nom });
        await S.db.doc("produits/"+k.id).update(up);
        for (const p of autres) await S.db.doc("produits/"+p.id).update({ fusionneDans: k.id, fusionneLe: now, stockTransfere: +p.stock>0 });
        n++; r += autres.length; }
      toast(`${n} produit${n>1?"s":""} regroupé${n>1?"s":""} (${r} doublon${r>1?"s":""} rattaché${r>1?"s":""})`);
    } catch(e) { fail(e); return false; }
  });
  const compte = () => { $("#rg-n",form).textContent = `${form.querySelectorAll('input[name=g]:checked').length} produits`; };
  form.querySelectorAll("select[data-gi]").forEach(s=>s.addEventListener("change",()=>{ const gi=+s.dataset.gi, g=G[gi]; form["s"+gi].value=stockDe(g,s.value); $("#rg-a"+gi,form).textContent = autresU(g,s.value); }));
  form.addEventListener("change", compte); compte();
}
async function separer(p){
  try { const ids = p.fusionnes || [];
    for (const id of ids) { const x = S.fusionnes.find(f=>f.id===id); if (x) await S.db.doc("produits/"+id).update(x.stockTransfere ? { fusionneDans: null, stockTransfere: false, stock: 0 } : { fusionneDans: null }); }
    await S.db.doc("produits/"+p.id).update({ fusionnes: [], fournisseurs: (p.fournisseurs||[]).filter(f=>!f.id || f.id===p.id) });
    toast("Produits séparés. Le stock reste sur ce produit."); close();
  } catch(e) { fail(e); }
}

/* ---------- Prix par fournisseur : comparaison et hausses ---------- */
function poidsNat(p){ return (UNITE_NAT[p.nom] || UNITE_NAT[nomCommun(p.nom)] || [])[1]; }
// Prix d'une entrée fournisseur ramené à l'unité du produit (null si on ne sait pas convertir)
function convPrix(p, e){ const x = facteur(e.produit || p.nom, e.unite || p.unite, p.unite, poidsNat(p)); return +e.prix && x ? Math.round(e.prix / x * 1000) / 1000 : null; }
function sourcesPrix(p){
  const F = (p.fournisseurs || []).length ? p.fournisseurs : (p.fournisseur && +p.prix ? [{ nom: p.fournisseur, produit: p.nom, prix: +p.prix, unite: p.unite, prixLe: p.prixLe || "" }] : []);
  const par = {}; F.forEach(e => { const pk = convPrix(p, e); if (!e.nom || !pk) return; if (!par[e.nom] || (e.prixLe || "") > (par[e.nom].prixLe || "")) par[e.nom] = { ...e, pk }; });
  return Object.values(par).sort((a, b) => a.pk - b.pk);
}
// Le fournisseur le moins cher (dernier prix connu de chacun), s'il y en a au moins deux
function moinsCher(p){ const L = sourcesPrix(p); return L.length > 1 ? { min: L[0], max: L[L.length - 1], liste: L } : null; }
const ecart = (a, b) => Math.round((a / b - 1) * 100);
// Enregistre un prix d'achat sur un produit et repère une hausse de plus de 10 %
function appliquerPrix(p, e){
  const F = [...((p.fournisseurs || []).length ? p.fournisseurs : (p.fournisseur && +p.prix ? [entreeFourn(p)] : []))].map(f => ({ ...f }));
  let j = F.findIndex(f => f.nom === e.nom && nrm(f.produit || "") === nrm(e.produit || ""));
  if (j < 0) j = F.findIndex(f => f.nom === e.nom && nrm(f.unite) === nrm(e.unite));
  const avant = j >= 0 ? F[j] : null, ent = { ...(avant || {}), ...e };
  if (j >= 0) F[j] = ent; else F.push(ent);
  F.forEach(f => { const c = convPrix(p, f); if (c) f.prixConv = c; else delete f.prixConv; });
  const up = { fournisseurs: F };
  const recent = [...F].filter(f => f.prixConv).sort((a, b) => (b.prixLe || "").localeCompare(a.prixLe || ""))[0];
  if (recent && (recent.prixLe || "") >= (p.prixLe || "")) Object.assign(up, { prix: recent.prixConv, prixLe: recent.prixLe || "", prixSource: (recent.nom + " " + (recent.facture || "")).trim() });
  if (!p.fournisseur) up.fournisseur = e.nom;
  const pa = avant && convPrix(p, avant), pn = convPrix(p, ent);
  if (pa && pn && pn > pa * 1.10 && (e.prixLe || "") >= (avant.prixLe || ""))
    up.hausses = [...(p.hausses || []).slice(-9), { fournisseur: e.nom, avant: pa, apres: pn, unite: p.unite, le: e.prixLe || today() }];
  return up;
}
function haussesRecentes(jours = 45){
  const lim = new Date(Date.now() - jours * 864e5).toISOString().slice(0, 10), L = [];
  S.produits.forEach(p => (p.hausses || []).forEach(h => { if ((h.le || "") >= lim) L.push({ p, ...h }); }));
  return L.sort((a, b) => (b.le || "").localeCompare(a.le || ""));
}

/* ---------- Facture fournisseur : photo ou PDF ---------- */
function produitFacture(des){
  const n = nrm(des); if (!n) return null;
  let p = S.produits.find(x => (x.fournisseurs || []).some(f => nrm(f.produit) === n)) || S.produits.find(x => nrm(x.nom) === n);
  if (p) return p;
  const f = S.fusionnes.find(x => nrm(x.nom) === n); if (f) return prod(f.fusionneDans) || null;
  const c = nrm(nomCommun(des));
  if (CANON.some(([, k]) => nrm(k) === c)) { p = S.produits.find(x => nrm(nomCommun(x.nom)) === c); if (p) return p; }
  const mots = s => new Set(nrm(String(s).replace(/œ/gi, "oe")).replace(/[^a-z ]+/g, " ").split(" ").filter(w => w.length >= 4).map(w => w.replace(/(s|x)$/, "")));
  const A = mots(des); if (!A.size) return null;
  let best = null, sc = 0;
  for (const x of S.produits) { const B = mots(x.nom); if (!B.size) continue; const com = [...A].filter(w => B.has(w)).length; const s = com / Math.min(A.size, B.size); if (com && s > sc) { sc = s; best = x; } }
  return sc >= 0.67 ? best : null;
}
function nomPropre(des){
  const c = nomCommun(des); if (CANON.some(([, k]) => k === c)) return c;
  const s = des.trim(); return s === s.toUpperCase() ? s.charAt(0) + s.slice(1).toLowerCase() : s;
}
async function scanFacture(files){
  if (S.readOnly || !S.db) { toast("Lecture seule"); return; }
  layer.innerHTML = `<div class="overlay"><div class="modal" style="text-align:center;justify-items:center"><div class="scan-anim" aria-hidden="true"><i></i></div><h2>Lecture de la facture</h2><p class="sub" id="sc-p" style="margin:0" role="status">Préparation…</p></div></div>`;
  const etat = t => { const el = $("#sc-p", layer); if (el) el.textContent = t; };
  let L, R;
  try { const m = await import("./scan.js"); L = await m.lireFichiers(files, etat); R = m.analyser(L, S.fournisseurs.map(f => f.nom)); }
  catch (e) { console.error(e); close(); toast("Lecture impossible. Vérifiez la connexion internet (la première lecture télécharge l'outil)."); return; }
  if (!R.articles.length) { close(); toast(L.length ? "Aucune ligne d'article reconnue. Reprenez la photo bien à plat, avec plus de lumière." : "Rien n'a pu être lu sur ce fichier."); return; }
  const photo = [...files].some(f => !/pdf/i.test(f.type) && !/\.pdf$/i.test(f.name));
  const A = R.articles.map((a, i) => { const p = produitFacture(a.des);
    const nat = UNITE_NAT[nomPropre(a.des)] || [], uNew = nat[0] || a.unite;
    const x = p ? facteur(a.des, a.unite, p.unite, poidsNat(p)) : facteur(a.des, a.unite, uNew, nat[1]);
    const doute = a.pu > 300 || (photo && Math.abs(a.qte * a.pu - a.total) > Math.max(0.05, a.total * 0.02));
    return { ...a, i, p, uNew: x ? uNew : a.unite, nouveau: !p, nom: nomPropre(a.des), q: x ? Math.round(a.qte * x * 1000) / 1000 : a.qte, conv: !!x, doute }; });
  let four = R.fournisseur || "";
  const unitDe = a => a.p ? a.p.unite : a.uNew;
  const ligne = a => `<div class="sc-l${a.doute ? " doute" : ""}" data-i="${a.i}">
      <label class="row" style="gap:8px;align-items:flex-start;flex-wrap:nowrap"><input type="checkbox" name="ok" value="${a.i}" ${a.doute ? "" : "checked"} style="width:auto;min-height:0;margin-top:3px">
        <span style="min-width:0;flex:1"><span class="sub" style="display:block;overflow-wrap:anywhere">${esc(a.des)}</span>${a.doute ? `<span class="sub t-sortie">Chiffres douteux : vérifiez</span>` : ""}</span>
        <b class="qty" style="white-space:nowrap">${eur.format(a.total)}</b></label>
      <div class="sc-g"><button type="button" class="pickbtn sc-p" data-i="${a.i}">${a.p ? `<span>${esc(a.p.nom)}</span>` : `<span><span class="pill p-info" style="margin-right:6px">Nouveau</span>${esc(a.nom)}</span>`}<span aria-hidden="true">▾</span></button>
        <span class="row" style="gap:6px;flex-wrap:nowrap"><input name="q${a.i}" type="number" step="any" min="0" inputmode="decimal" value="${a.q}" aria-label="Quantité reçue" style="width:84px;text-align:right"><span class="sub" id="u${a.i}">${esc(unitDe(a))}</span></span></div>
      <div class="sub">${nf.format(a.qte)} ${esc(a.unite)} × ${eur.format(a.pu)}${a.p && a.conv && nrm(a.unite) !== nrm(a.p.unite) ? ` · ≈ ${eur.format(a.total / (a.q || 1))} /${esc(a.p.unite)}` : ""}</div></div>`;
  const form = modal(`<div><div class="eyebrow">Facture fournisseur</div><h2>${A.length} ligne${A.length > 1 ? "s" : ""} lue${A.length > 1 ? "s" : ""}</h2></div>
    <div class="grid2"><div class="f"><span>Fournisseur</span><input type="hidden" name="four" id="sc-f" value="${esc(four)}"><button type="button" class="pickbtn" id="sc-fb">${four ? esc(four) : `<span class="muted">Choisir</span>`}<span aria-hidden="true">▾</span></button></div>
      <label class="f">Date de la facture<input name="date" type="date" value="${esc(R.date || today())}"></label>
      <label class="f">Numéro de facture<input name="num" value="${esc(R.numero || "")}"></label>
      <div class="f"><span>Total HT</span><div class="sc-tot" id="sc-t"></div></div></div>
    <div class="sc-opts"><label><input type="checkbox" name="stock" checked> Ajouter les quantités au stock</label><label><input type="checkbox" name="prix" checked> Mettre à jour les prix d'achat</label></div>
    <div class="sc-list">${A.map(ligne).join("")}</div>
    <p class="sub" style="margin:0">Touchez un produit pour le changer. Les lignes sans produit correspondant créent un nouveau produit. Rien n'est enregistré avant « Enregistrer ».</p>
    <div class="row"><span class="sp"></span><button type="button" class="btn" data-close>Annuler</button><button type="submit" class="btn primary">Enregistrer</button></div>`,
  async fd => {
    four = String(fd.get("four") || "").trim(); if (!four) { toast("Choisissez le fournisseur"); return false; }
    const date = String(fd.get("date") || today()), num = String(fd.get("num") || "").trim(), ok = new Set(fd.getAll("ok").map(Number));
    const enStock = !!fd.get("stock"), enPrix = !!fd.get("prix"), note = `Facture ${four}${num ? " n° " + num : ""}`, now = new Date().toISOString();
    let n = 0, h = 0, crees = 0;
    try {
      if (!S.fournisseurs.some(f => cleSup(f.nom) === cleSup(four))) await S.db.collection("fournisseurs").add({ nom: four, telephone: "", jours: "", notes: "" });
      for (const a of A) { if (!ok.has(a.i)) continue;
        const q = Math.max(0, +fd.get("q" + a.i) || 0), e = { nom: four, produit: a.des, prix: Math.round(a.pu * 1000) / 1000, unite: a.unite, prixLe: date, facture: num };
        if (a.p) { const p = prod(a.p.id) || a.p;
          if (enPrix) { const up = appliquerPrix(p, e); if (up.hausses && up.hausses.length > (p.hausses || []).length) h++; await S.db.doc("produits/" + p.id).update({ ...up, majLe: now }); Object.assign(p, up); }
          if (enStock && q > 0) await enregistrerMouvement(p, "entree", q, note);
        } else {
          const id = "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
          const frais = RE_FRUIT.test(" " + nrm(a.nom) + " ") || RE_LEGUME.test(" " + nrm(a.nom) + " ") || RE_HERBE.test(" " + nrm(a.nom) + " ");
          const pq = q && a.uNew !== a.unite ? Math.round(a.total / q * 1000) / 1000 : e.prix;
          await S.db.doc("produits/" + id).set({ nom: a.nom, categorie: frais ? "Fruits & légumes" : "Épicerie", unite: a.uNew, stock: enStock ? q : 0, seuil: 0, prix: pq, fournisseur: four, fournisseurs: [e], prixLe: date, prixSource: note, origine: "facture", majLe: now });
          if (enStock && q > 0) await S.db.collection("mouvements").add({ produitId: id, produitNom: a.nom, unite: a.uNew, type: "entree", quantite: q, date: date + "T" + new Date().toTimeString().slice(0, 8), note, creeLe: now });
          crees++;
        }
        n++; }
      toast(`${n} ligne${n > 1 ? "s" : ""} enregistrée${n > 1 ? "s" : ""}${crees ? `, ${crees} nouveau${crees > 1 ? "x" : ""} produit${crees > 1 ? "s" : ""}` : ""}${h ? ` · ${h} hausse${h > 1 ? "s" : ""} de prix repérée${h > 1 ? "s" : ""}` : ""}`);
    } catch (e) { fail(e); return false; }
  });
  form.classList.add("wide");
  const total = () => { const s = A.filter(a => form.querySelector(`input[name=ok][value="${a.i}"]`).checked).reduce((t, a) => t + a.total, 0);
    $("#sc-t", form).innerHTML = `<b>${eur.format(s)}</b>${R.totalHT != null ? ` <span class="sub">${Math.abs(s - R.totalHT) < 0.05 ? "· identique à la facture" : "· facture : " + eur.format(R.totalHT)}</span>` : ""}`; };
  form.addEventListener("change", total); total();
  $("#sc-fb", form).addEventListener("click", () => pickSupplier($("#sc-f", form).value, nom => { $("#sc-f", form).value = nom; $("#sc-fb", form).innerHTML = (nom ? esc(nom) : `<span class="muted">Choisir</span>`) + `<span aria-hidden="true">▾</span>`; }));
  form.querySelectorAll(".sc-p").forEach(b => b.addEventListener("click", () => { const a = A[+b.dataset.i];
    pickProduct(a.p ? a.p.id : "", id => { const p = prod(id); if (!p) return; a.p = p; a.nouveau = false;
      const x = facteur(a.des, a.unite, p.unite, poidsNat(p)); a.conv = !!x; if (x) form["q" + a.i].value = Math.round(a.qte * x * 1000) / 1000;
      b.innerHTML = `<span>${esc(p.nom)}</span><span aria-hidden="true">▾</span>`; $("#u" + a.i, form).textContent = p.unite;
      form.querySelector(`input[name=ok][value="${a.i}"]`).checked = true; total(); });
  }));
}

function vStock(){
  if(!S.produits.length) return `<h1>Stock</h1>`+emptyCatalog();
  const tous = S.produits;
  const presents = [...new Set(tous.map(groupe))];
  const pages = [...GROUPES, ...presents.filter(g=>!GROUPES.includes(g)).sort((x,y)=>x.localeCompare(y,"fr"))];
  if (S.grp && !pages.includes(S.grp)) S.grp = "";
  const g = S.grp || "";
  const q = S.q.trim().toLowerCase();
  const dansPage = tous.filter(p => !g || groupe(p)===g);
  const fourns = [...new Set(dansPage.flatMap(fournisseursDe))].sort((x,y)=>x.localeCompare(y,"fr"));
  if (S.four && !fourns.includes(S.four)) S.four = "";
  const L = dansPage.filter(p => (!q || (p.nom+" "+fournisseursDe(p).join(" ")+" "+(p.fournisseurs||[]).map(f=>f.produit).join(" ")).toLowerCase().includes(q)) && (!S.st || status(p)===S.st) && (!S.four || fournisseursDe(p).includes(S.four))).sort(byName);
  const nb = x => tous.filter(p=>groupe(p)===x), alertes = arr => arr.filter(p=>status(p)!=="ok").length;
  const tab = (val, label, arr) => { const al = alertes(arr); return `<button class="chip gtab" data-grp="${esc(val)}" aria-pressed="${g===val}">${esc(label)} <span class="n">${arr.length}</span>${al?`<span class="count">${al}</span>`:""}</button>`; };
  let corps = "";
  if (!L.length) corps = `<section class="panel"><div class="empty">${dansPage.length ? "Aucun produit ne correspond à ce filtre." : "Aucun produit dans cette catégorie pour l'instant."}</div></section>`;
  else if (g === "Alcool") {
    const par = {}; L.forEach(p => { const [a1,a2] = sousAlcool(p); ((par[a1] ||= {})[a2] ||= []).push(p); });
    corps = Object.keys(ORDRE_ALC).filter(k=>par[k]).map(k => `<div class="gsec"><h2>${k} <span class="muted n">${Object.values(par[k]).flat().length}</span></h2>
      ${ORDRE_ALC[k].filter(s=>par[k][s]).map(s => `<div class="gsub"><div class="eyebrow">${esc(s)} · ${par[k][s].length}</div>${listeProduits(par[k][s],"alcool")}</div>`).join("")}</div>`).join("");
  } else if (!g) {
    const par = {}; L.forEach(p => (par[groupe(p)] ||= []).push(p));
    corps = pages.filter(x=>par[x]).map(x => `<div class="gsec"><div class="row"><h2>${esc(x)} <span class="muted n">${par[x].length}</span></h2><span class="sp"></span><button class="btn" data-grp="${esc(x)}">Ouvrir la page</button></div>${listeProduits(par[x], x==="Alcool"?"alcool":"cat")}</div>`).join("");
  } else corps = listeProduits(L, "cat");
  return `<div class="row"><div>${g?`<div class="eyebrow">Stock</div>`:""}<h1>${esc(g || "Tout le stock")}</h1></div><span class="sp"></span>${S.readOnly||!S.db?"":`<button class="btn" data-act="new-prod">+ Produit</button><button class="btn primary" data-act="scan">Scanner une facture</button>`}</div>
  ${S.readOnly||!S.db?"":`<div class="row tools"><button class="btn ghost" data-act="import-csv">Importer un fichier</button>${doublons().length?`<button class="btn ghost" data-act="regrouper">Regrouper ${doublons().length} doublon${doublons().length>1?"s":""}</button>`:""}${exemplesInutiles().length?`<button class="btn ghost" data-act="nettoyer">Nettoyer ${exemplesInutiles().length} exemple${exemplesInutiles().length>1?"s":""}</button>`:""}</div>`}
  <div class="gtabs" role="tablist" aria-label="Catégories">${tab("", "Tout", tous)}${pages.filter(x=>x===g||nb(x).length).map(x=>tab(x, x, nb(x))).join("")}</div>
  <div class="filters" style="grid-template-columns:minmax(0,1fr) minmax(0,1fr)">
    <input class="search" id="f-q" style="grid-column:1/-1" type="search" placeholder="Rechercher un produit ou un fournisseur" value="${esc(S.q)}" aria-label="Rechercher">
    <select id="f-st" aria-label="Statut"><option value="">Tous statuts</option>${Object.entries(ST_LABEL).map(([k,v])=>`<option value="${k}" ${k===S.st?"selected":""}>${v}</option>`).join("")}</select>
    ${fourns.length>1?`<select id="f-four" aria-label="Fournisseur"><option value="">Tous les fournisseurs</option>${fourns.map(f=>`<option value="${esc(f)}" ${S.four===f?"selected":""}>${esc(f)} (${dansPage.filter(p=>fournisseursDe(p).includes(f)).length})</option>`).join("")}</select>`:""}
  </div>
  ${corps}`;
}

function rowMv(x){
  const p=prod(x.produitId); const u=p?p.unite:(x.unite||"");
  const sign = x.type==="entree"?"+":(x.type==="ajustement"?(x.quantite>=0?"+":""):"−");
  const q = x.type==="ajustement"?x.quantite:Math.abs(x.quantite);
  return `<div class="mv"><span class="d">${fmtDate(x.date)}</span><div style="min-width:0"><div class="name">${esc(p?p.nom:x.produitNom)}</div><div class="sub"><span class="t-${esc(x.type)}">${TYPES[x.type]||""}</span>${x.note?" · "+esc(x.note):""}${x.par?` · <span title="${esc(x.par)}">par ${esc(x.par.split("@")[0])}</span>`:""}</div></div><span class="qty t-${esc(x.type)}">${sign}${nf.format(q)} <small>${esc(u)}</small></span></div>`;
}

function vMouvements(){
  const n=S.mouvements.length;
  return `<div class="row"><div><div class="eyebrow">Historique du stock</div><h1>Mouvements</h1></div><span class="sp"></span>${S.readOnly||!S.db||!S.produits.length?"":`<button class="btn primary" data-act="mv" data-type="entree" data-id="">+ Enregistrer un mouvement</button>`}</div>
  <p class="muted" style="margin:0">Tout ce qui fait entrer ou sortir un produit : <b class="t-entree">Entrée</b> (livraison), <b class="t-sortie">Sortie</b> (utilisation en cuisine ou au bar), <b class="t-perte">Perte</b> (produit jeté), <b>Ajustement</b> (correction après un inventaire ou un import). ${n?`${n} mouvement${n>1?"s":""} enregistré${n>1?"s":""}${n>=300?" (les 300 plus récents)":""}.`:""}</p>
  <section class="panel">${n?S.mouvements.map(rowMv).join(""):`<div class="empty">Chaque livraison (entrée), chaque utilisation en cuisine (sortie) et chaque produit jeté (perte) apparaîtra ici.</div>`}</section>`;
}

function vInventaire(){
  if(!S.produits.length) return `<h1>Inventaire</h1>`+emptyCatalog();
  const L=[...S.produits].sort((a,b)=>(a.categorie||"").localeCompare(b.categorie||"","fr")||byName(a,b));
  let cat=null, rows="";
  for(const p of L){
    if(p.categorie!==cat){ cat=p.categorie; rows+=`<div class="pad" style="padding-block:10px 4px;border-top:1px solid var(--line)"><span class="tag">${esc(cat||"Sans catégorie")}</span></div>`; }
    const v=S.counts[p.id]; const d = (v===undefined||v==="")?null:(+v-(+p.stock||0));
    rows+=`<div class="inv"><div><div class="name">${esc(p.nom)}</div><div class="sub">théorique ${nf.format(+p.stock||0)} ${esc(p.unite)}</div></div>
      <input id="c-${esc(p.id)}" data-count="${esc(p.id)}" type="number" inputmode="decimal" min="0" step="any" placeholder="Compté" value="${esc(v??"")}" aria-label="Quantité comptée de ${esc(p.nom)}" ${S.readOnly||!S.db?"disabled":""}>
      <span class="diff th ${d===null?"muted":(d<0?"t-perte":(d>0?"t-entree":"muted"))}">${d===null?"—":(d>0?"+":"")+nf.format(d)}</span><span class="sub th">${esc(p.unite)}</span></div>`;
  }
  const n=Object.values(S.counts).filter(v=>v!=="" && v!==undefined).length;
  return `<div class="row"><div><h1>Inventaire physique</h1><p class="muted" style="margin:4px 0 0">Comptez les quantités réelles en réserve et en chambre froide. Seuls les produits saisis sont mis à jour ; l'écart est enregistré comme ajustement.</p></div></div>
  <section class="panel">${rows}</section>
  <div class="row"><span class="sp"></span><button class="btn" data-act="clear-count" ${n?"":"disabled"}>Effacer la saisie</button><button class="btn primary" data-act="save-count" ${n&&!S.readOnly?"":"disabled"}>Valider l'inventaire (${n})</button></div>`;
}

function vCommandes(){
  const L=toCmd();
  if(!L.length) return `<h1>À commander</h1><div class="panel empty">Aucun produit sous son seuil minimum. Rien à commander pour l'instant.</div>`;
  const g={}; L.forEach(p=>{ const k=p.fournisseur||"Sans fournisseur"; (g[k]=g[k]||[]).push(p); });
  return `<div class="row"><div><h1>À commander</h1><p class="muted" style="margin:4px 0 0">Quantité suggérée : de quoi remonter à deux fois le seuil minimum.</p></div></div>
  <div class="two" style="grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))">${Object.keys(g).sort().map(k=>{
    const f=S.fournisseurs.find(x=>x.nom===k);
    const tel=f&&String(f.telephone||"").replace(/[^\d+]/g,""), mob=tel&&/^(\+33|0)[67]/.test(tel)?tel.replace(/^0/,"33").replace(/^\+/,""):"";
    const envoi=(mob?`<a class="btn" target="_blank" rel="noopener" href="https://wa.me/${mob}?text=${encodeURIComponent(texteCommande(k))}">WhatsApp</a>`:"")+(f&&f.email?`<a class="btn" href="mailto:${esc(f.email)}?subject=${encodeURIComponent("Commande Liban sur Seine – "+new Date().toLocaleDateString("fr-FR"))}&body=${encodeURIComponent(texteCommande(k))}">E-mail</a>`:"");
    return `<section class="panel pad sup"><div class="row" style="margin-bottom:6px"><div style="min-width:0"><h3>${esc(k)}</h3>${f&&(f.telephone||f.jours)?`<div class="sub">${esc(f.telephone||"")}${f.telephone&&f.jours?" · ":""}${f.jours?"livre : "+esc(f.jours):""}</div>`:""}</div><span class="sp"></span><button class="btn" data-act="copy" data-sup="${esc(k)}">Copier</button></div>
      ${envoi?`<div class="row" style="margin-bottom:6px">${envoi}</div>`:(f?`<p class="sub" style="margin:0 0 6px">Ajoutez un portable ou un e-mail à ce fournisseur pour lui envoyer la commande en un geste.</p>`:"")}
      ${g[k].map(p=>`<div class="line"><span><span class="name">${esc(p.nom)}</span> ${pill(status(p))}<br><span class="sub">en stock ${nf.format(+p.stock||0)} ${esc(p.unite)}</span>${(()=>{ const mc=moinsCher(p); const ici=mc&&mc.liste.find(e=>e.nom===k); return mc&&mc.min.nom!==k&&(!ici||ici.pk>mc.min.pk*1.03)?`<br><span class="sub" style="color:var(--cedar);font-weight:600">Moins cher chez ${esc(mc.min.nom)} : ${eur.format(mc.min.pk)} /${esc(p.unite)}${ici?` (−${ecart(ici.pk,mc.min.pk)} %)`:""}</span>`:""; })()}</span><span class="qty">${nf.format(suggest(p))} <small>${esc(p.unite)}</small></span></div>`).join("")}
    </section>`;}).join("")}</div>`;
}

function vFournisseurs(){
  const q=nrm(S.qf||"");
  const L=[...S.fournisseurs].filter(f=>!q||nrm([f.nom,f.raisonSociale,f.compte,f.nature,f.telephone,f.email].join(" ")).includes(q)).sort(byName);
  return `<div class="row"><div><div class="eyebrow">${S.fournisseurs.length} fournisseurs</div><h1>Fournisseurs</h1></div><span class="sp"></span>${S.readOnly||!S.db?"":`<button class="btn" data-act="import-sup">Importer un fichier</button><button class="btn" data-act="new-sup">+ Fournisseur</button>`}</div>
  <input id="f-qf" type="search" placeholder="Rechercher un fournisseur (nom, compte, type d'achat…)" value="${esc(S.qf||"")}" aria-label="Rechercher un fournisseur">
  ${chipsFourn()}
  ${S.fp ? produitsFourn(S.fp) : `<section class="panel">${L.length?L.map(f=>{ const n=S.produits.filter(p=>fournisseursDe(p).includes(f.nom)).length;
    const info=[f.nature,f.telephone,f.email,f.jours?"livre : "+f.jours:"",f.compte?"compte "+f.compte:""].filter(Boolean).map(esc).join(" · ");
    return `<div class="mv" style="grid-template-columns:minmax(0,1fr) auto"><button class="link" data-act="edit-sup" data-id="${esc(f.id)}" style="min-width:0"><div class="name">${esc(f.nom)}</div><div class="sub">${info||"Ajouter téléphone, e-mail et jours de livraison"}</div></button><span class="sub" style="font-variant-numeric:tabular-nums">${n} produit${n>1?"s":""}</span></div>`;}).join(""):`<div class="empty">${S.fournisseurs.length?"Aucun fournisseur ne correspond à cette recherche.":"Ajoutez vos fournisseurs (primeur, boucherie halal, épicerie orientale…) ou importez votre liste."}</div>`}</section>`}`;
}
function chipsFourn(){
  const c={}; S.produits.forEach(p=>fournisseursDe(p).forEach(f=>{ c[f]=(c[f]||0)+1; }));
  const noms=Object.keys(c).sort((x,y)=>x.localeCompare(y,"fr"));
  if (S.fp && !c[S.fp]) S.fp="";
  if (!noms.length) return "";
  return `<div class="gtabs" role="tablist" aria-label="Produits par fournisseur" style="margin:12px 0">
    <button class="chip gtab" data-fp="" aria-pressed="${!S.fp}">Tous</button>${noms.map(f=>`<button class="chip gtab" data-fp="${esc(f)}" aria-pressed="${S.fp===f}">${esc(f)} <span class="n">${c[f]}</span></button>`).join("")}</div>`;
}
function produitsFourn(nom){
  const f=S.fournisseurs.find(x=>x.nom===nom);
  const L=S.produits.filter(p=>fournisseursDe(p).includes(nom)).sort(byName);
  const par={}; L.forEach(p=>(par[groupe(p)] ||= []).push(p));
  const ordre=[...GROUPES.filter(g=>par[g]), ...Object.keys(par).filter(g=>!GROUPES.includes(g)).sort()];
  const info=f?[f.nature,f.telephone,f.email,f.jours?"livre : "+f.jours:""].filter(Boolean).map(esc).join(" · "):"";
  return `<div class="row" style="margin-top:6px"><div><h2 style="margin:0">${esc(nom)} <span class="muted n">${L.length}</span></h2>${info?`<div class="sub">${info}</div>`:""}</div><span class="sp"></span>${f&&!S.readOnly&&S.db?`<button class="btn" data-act="edit-sup" data-id="${esc(f.id)}">Modifier</button>`:""}</div>
  ${ordre.map(g=>`<div class="gsec"><div class="eyebrow">${esc(g)} · ${par[g].length}</div>${listeProduits(par[g],"cat")}</div>`).join("")}`;
}

/* ---------- Fenêtres ---------- */
function modal(html, onSubmit){
  layer.innerHTML = `<div class="overlay"><form class="modal" novalidate autocomplete="off">${html}</form></div>`;
  const form=$("form",layer), ov=$(".overlay",layer);
  ov.addEventListener("click",e=>{ if(e.target===ov) close(); });
  form.addEventListener("submit",async e=>{ e.preventDefault(); const b=$("button[type=submit]",form); b.disabled=true; try{ const ok = await onSubmit(new FormData(form), form); if(ok!==false) close(); } finally { b.disabled=false; } });
  $("[data-close]",form)?.addEventListener("click",close);
  setTimeout(()=>$("input:not([type=hidden]),select",form)?.focus(),20);
  return form;
}
function close(){ layer.innerHTML=""; }
document.addEventListener("keydown",e=>{ const pk=document.getElementById("picker"); if(e.key==="Escape" && pk){ pk.remove(); return; } if(e.key==="Escape" && layer.innerHTML) close(); });

function mvModal(type="sortie", pid=""){
  const libP = p => p ? `<span><b>${esc(p.nom)}</b> <span class="muted">· ${nf.format(+p.stock||0)} ${esc(p.unite)} en stock</span></span>` : `<span class="muted">Choisir un produit</span>`;
  const form = modal(`<h2>Enregistrer un mouvement</h2>
    <div class="seg" role="group" aria-label="Type">${["entree","sortie","perte"].map(t=>`<button type="button" class="${t}" data-t="${t}" aria-pressed="${t===type}">${TYPES[t]}</button>`).join("")}</div>
    <input type="hidden" name="type" value="${type}">
    <div class="f"><span>Produit</span><input type="hidden" name="pid" id="m-pid" value="${esc(pid)}"><button type="button" class="pickbtn" id="m-pid-btn" aria-haspopup="dialog">${libP(prod(pid))}<span aria-hidden="true">▾</span></button></div>
    <div class="grid2"><label class="f">Quantité <span id="m-u" class="muted"></span><input name="quantite" id="m-q" type="number" inputmode="decimal" step="any" min="0" required autocomplete="off"></label>
    <label class="f">Date<input name="date" id="m-d" type="date" value="${today()}"></label></div>
    <label class="f" id="m-dlc-l">DLC du lot reçu (facultatif)<input name="dlc" id="m-dlc" type="date"></label>
    <label class="f">Note (facultatif)<input name="note" id="m-n" placeholder="Livraison du matin, service du soir, DLC dépassée…"></label>
    <p class="sub" id="m-err" style="color:var(--sumac);margin:0" hidden></p>
    <div class="row"><span class="sp"></span><button type="button" class="btn" data-close>Annuler</button><button type="submit" class="btn primary">Enregistrer</button></div>`,
  async fd => {
    const p=prod(fd.get("pid")), q=parseFloat(fd.get("quantite")), t=fd.get("type"), err=$("#m-err");
    if(!p){ err.textContent="Choisissez un produit."; err.hidden=false; return false; }
    if(!(q>0)){ err.textContent="Indiquez une quantité supérieure à zéro."; err.hidden=false; return false; }
    const ns = Math.max(0, Math.round(((+p.stock||0) + (t==="entree"?q:-q))*1000)/1000);
    try{
      await S.db.collection("mouvements").add({produitId:p.id, produitNom:p.nom, unite:p.unite, type:t, quantite:q, date:(fd.get("date")||today())+"T"+new Date().toTimeString().slice(0,8), note:String(fd.get("note")||"").slice(0,200), creeLe:new Date().toISOString()});
      await S.db.doc("produits/"+p.id).update({stock:ns, majLe:new Date().toISOString(), ...(t==="entree"&&fd.get("dlc")?{dlc:fd.get("dlc")}:{})});
      toast(`${TYPES[t]} enregistrée : ${p.nom}, ${nf.format(ns)} ${p.unite} en stock`);
    }catch(e){ fail(e); }
  });
  const setU=()=>{ const p=prod($("#m-pid",form).value); $("#m-u",form).textContent=p?"("+p.unite+")":""; };
  const ouvrir=()=>pickProduct($("#m-pid",form).value, id=>{ $("#m-pid",form).value=id; $("#m-pid-btn",form).innerHTML=libP(prod(id))+`<span aria-hidden="true">▾</span>`; setU(); $("#m-err",form).hidden=true; setTimeout(()=>$("#m-q",form).focus(),50); });
  $("#m-pid-btn",form).addEventListener("click",ouvrir); setU();
  if(!pid) setTimeout(ouvrir,120);
  const majDlc=()=>{ $("#m-dlc-l",form).hidden = form.type.value!=="entree"; }; majDlc();
  form.querySelectorAll(".seg button").forEach(b=>b.addEventListener("click",()=>{ form.querySelectorAll(".seg button").forEach(x=>x.setAttribute("aria-pressed",x===b)); form.type.value=b.dataset.t; majDlc(); }));
  if(pid) setTimeout(()=>$("#m-q",form).focus(),30);
}

function prodModal(p){
  const isNew=!p; p=p||{nom:"",categorie:CATS[0],unite:"kg",stock:0,seuil:0,prix:0,fournisseur:""};
  const units=UNITS.includes(p.unite)?UNITS:[p.unite,...UNITS];
  const cats=CATS.includes(p.categorie)?CATS:[p.categorie,...CATS];
  const mt=meta(p);
  const form = modal(`<h2>${isNew?"Nouveau produit":esc(p.nom)}</h2>
    <label class="f">Nom<input name="nom" id="p-nom" value="${esc(p.nom)}" required placeholder="ex. Pois chiches secs"></label>
    <div class="grid2"><label class="f">Catégorie<select name="categorie" id="p-cat">${cats.map(c=>`<option ${c===p.categorie?"selected":""}>${c}</option>`).join("")}</select></label>
    <label class="f">Unité<select name="unite" id="p-u">${units.map(u=>`<option ${u===p.unite?"selected":""}>${esc(u)}</option>`).join("")}</select></label>
    <label class="f">Stock actuel<input name="stock" id="p-s" type="number" step="any" min="0" value="${esc(p.stock)}"></label>
    <label class="f">Seuil minimum<input name="seuil" id="p-m" type="number" step="any" min="0" value="${esc(p.seuil)}"></label>
    <label class="f">DLC (date limite)<input name="dlc" id="p-dlc" type="date" value="${esc(p.dlc||"")}"></label>
    <label class="f">Prix unitaire HT (€)<input name="prix" id="p-p" type="number" step="0.001" min="0" value="${esc(p.prix)}">${p.prixLe?`<span class="sub" style="font-weight:400">Dernière facture : ${String(p.prixLe).split("-").reverse().join("/")}${p.prixSource?" · "+esc(p.prixSource):""}</span>`:""}</label>
    <div class="f"><span>Fournisseur</span><input type="hidden" name="fournisseur" id="p-f" value="${esc(p.fournisseur||"")}"><button type="button" class="pickbtn" id="p-f-btn" aria-haspopup="dialog">${p.fournisseur?esc(p.fournisseur):`<span class="muted">Sélectionner un fournisseur</span>`}<span aria-hidden="true">▾</span></button></div>
    <label class="f">Couleur (vins)<select name="couleur" id="p-col">${["","blanc","rouge","rosé"].map(c=>`<option value="${c}" ${nrm(c)===nrm(p.couleur||mt.couleur)?"selected":""}>${c?cap(c):"—"}</option>`).join("")}</select></label>
    <label class="f">Format<input name="format" id="p-fmt" list="dl-fmt" value="${esc(p.format||"")}" placeholder="bouteille, demi-bouteille…"></label></div>
    ${(p.fournisseurs||[]).length>=1&&!isNew?`<div class="f"><span>Acheté chez</span><div style="border:1px solid var(--line);border-radius:12px;padding:2px 12px">${[...p.fournisseurs].sort((a,b)=>(b.prixLe||"").localeCompare(a.prixLe||"")).map(f=>{ const mc=moinsCher(p), pk=convPrix(p,f), best=mc&&mc.min.nom===f.nom&&nrm(mc.min.produit||"")===nrm(f.produit||""); return `<div class="line"><span style="min-width:0"><b>${esc(f.nom||"—")}</b>${best?` <span class="pill p-ok">Le moins cher</span>`:mc&&pk&&pk>mc.min.pk*1.005?` <span class="sub t-sortie">+${ecart(pk,mc.min.pk)} %</span>`:""}<br><span class="sub">${esc(f.produit||"")}${f.prixLe?" · "+String(f.prixLe).split("-").reverse().join("/"):""}</span></span><span class="qty" style="white-space:nowrap;text-align:right">${f.prix?eur.format(f.prix)+"<small> /"+esc(f.unite)+"</small>":""}${f.prixConv&&nrm(f.unite)!==nrm(p.unite)?`<br><small>≈ ${eur.format(f.prixConv)} /${esc(p.unite)}</small>`:""}</span></div>`; }).join("")}</div></div>`:""}
    <datalist id="dl-fmt">${["bouteille","demi-bouteille","grande bouteille","magnum","canette","fût"].map(f=>`<option value="${f}">`).join("")}</datalist>
    <datalist id="dl-sup">${S.fournisseurs.map(f=>`<option value="${esc(f.nom)}">`).join("")}</datalist>
    ${isNew?"":`<p class="sub" style="margin:0">Modifier le stock ici remplace la valeur sans créer de mouvement. Pour une livraison ou une sortie, utilisez « + Mouvement ».</p>`}
    <div class="row">${isNew?"":`<button type="button" class="btn danger" id="p-del">Supprimer</button>`}${(p.fusionnes||[]).length?`<button type="button" class="btn" id="p-sep">Séparer (${p.fusionnes.length})</button>`:""}<span class="sp"></span><button type="button" class="btn" data-close>Annuler</button><button type="submit" class="btn primary">Enregistrer</button></div>`,
  async fd => {
    const nom=String(fd.get("nom")||"").trim(); if(!nom){ $("#p-nom").focus(); return false; }
    const d={nom, categorie:fd.get("categorie"), unite:fd.get("unite"), stock:+fd.get("stock")||0, seuil:+fd.get("seuil")||0, prix:+fd.get("prix")||0, fournisseur:String(fd.get("fournisseur")||"").trim(), couleur:String(fd.get("couleur")||""), format:String(fd.get("format")||"").trim(), dlc:String(fd.get("dlc")||""), majLe:new Date().toISOString()};
    // On garde tous les autres champs déjà enregistrés sur le produit.
    const garde = {...p}; delete garde.id;
    try{ if(isNew) await S.db.collection("produits").add(d); else await S.db.doc("produits/"+p.id).set({...garde, ...d}); toast(isNew?"Produit ajouté":"Produit enregistré"); }catch(e){ fail(e); }
  });
  $("#p-f-btn",form).addEventListener("click",()=>pickSupplier($("#p-f",form).value, nom=>{ $("#p-f",form).value=nom; $("#p-f-btn",form).innerHTML=(nom?esc(nom):`<span class="muted">Sélectionner un fournisseur</span>`)+`<span aria-hidden="true">▾</span>`; }));
  $("#p-sep",form)?.addEventListener("click",()=>separer(p));
  const del=$("#p-del",form);
  if(del) del.addEventListener("click",async()=>{ if(!del.classList.contains("armed")){ del.classList.add("armed"); del.textContent="Confirmer la suppression"; return; }
    try{ for(const id of p.fusionnes||[]) if(S.fusionnes.some(x=>x.id===id)) await S.db.doc("produits/"+id).update({fusionneDans:null}); await S.db.doc("produits/"+p.id).delete(); toast("Produit supprimé"); close(); }catch(e){ fail(e); } });
}

function supModal(f){
  const isNew=!f; f=f||{nom:"",telephone:"",email:"",adresse:"",jours:"",notes:""};
  const form = modal(`<h2>${isNew?"Nouveau fournisseur":esc(f.nom)}</h2>
    <label class="f">Nom<input name="nom" id="s-nom" value="${esc(f.nom)}" required placeholder="ex. Primeur Rungis"></label>
    <div class="grid2"><label class="f">Téléphone<input name="telephone" id="s-tel" type="tel" value="${esc(f.telephone)}"></label>
    <label class="f">E-mail<input name="email" id="s-mail" type="email" value="${esc(f.email||"")}"></label></div>
    <label class="f">Adresse<input name="adresse" id="s-adr" value="${esc(f.adresse||"")}"></label>
    <label class="f">Jours de livraison<input name="jours" id="s-j" value="${esc(f.jours)}" placeholder="lun, mer, ven"></label>
    ${f.compte||f.nature||f.raisonSociale?`<p class="sub" style="margin:0">${[f.raisonSociale,f.compte?"Compte "+f.compte:"",f.nature].filter(Boolean).map(esc).join(" · ")}</p>`:""}
    <label class="f">Notes<textarea name="notes" id="s-n" rows="2" placeholder="Commande avant 18 h, minimum 150 €…">${esc(f.notes)}</textarea></label>
    <div class="row">${isNew?"":`<button type="button" class="btn danger" id="s-del">Supprimer</button>`}<span class="sp"></span><button type="button" class="btn" data-close>Annuler</button><button type="submit" class="btn primary">Enregistrer</button></div>`,
  async fd => {
    const nom=String(fd.get("nom")||"").trim(); if(!nom){ $("#s-nom").focus(); return false; }
    const d={nom, telephone:String(fd.get("telephone")||""), email:String(fd.get("email")||"").trim(), adresse:String(fd.get("adresse")||"").trim(), jours:String(fd.get("jours")||""), notes:String(fd.get("notes")||"")};
    const garde={...f}; delete garde.id;
    try{
      if(isNew) await S.db.collection("fournisseurs").add(d);
      else { await S.db.doc("fournisseurs/"+f.id).set({...garde, ...d});
        if(nom!==f.nom) for(const p of [...S.produits,...S.fusionnes].filter(p=>fournisseursDe(p).includes(f.nom))) { const up={}; if(p.fournisseur===f.nom) up.fournisseur=nom; if((p.fournisseurs||[]).some(x=>x.nom===f.nom)) up.fournisseurs=p.fournisseurs.map(x=>x.nom===f.nom?{...x,nom}:x); await S.db.doc("produits/"+p.id).update(up); } }
      toast("Fournisseur enregistré");
    }catch(e){ fail(e); }
  });
  const del=$("#s-del",form);
  if(del) del.addEventListener("click",async()=>{ if(!del.classList.contains("armed")){ del.classList.add("armed"); del.textContent="Confirmer la suppression"; return; }
    try{ await S.db.doc("fournisseurs/"+f.id).delete(); toast("Fournisseur supprimé"); close(); }catch(e){ fail(e); } });
}

/* ---------- Sélecteur de fournisseur (avec recherche) ---------- */
const cleSup = s => nrm(s).replace(/\b(sarl|sas|sasu|sa|sci|eurl)\b/g,"").replace(/[^a-z0-9]/g,"").replace(/s$/,"");
function pickSupplier(courant, onPick){
  document.getElementById("picker")?.remove();
  const el=document.createElement("div"); el.id="picker"; el.className="overlay"; el.style.zIndex=45;
  el.innerHTML=`<div class="modal pick" role="dialog" aria-label="Sélectionner un fournisseur"><div class="row"><h2>Sélectionner un fournisseur</h2><span class="sp"></span><button type="button" class="icon" id="pk-x" aria-label="Fermer">×</button></div>
    <input id="pk-s" type="search" placeholder="Tapez le nom ou les premières lettres…" autocomplete="off" aria-label="Rechercher un fournisseur">
    <button type="button" class="btn" id="pk-new">+ Nouveau fournisseur</button>
    <div id="pk-l" class="pklist"></div></div>`;
  document.body.appendChild(el);
  const fermer=()=>el.remove(), s=el.querySelector("#pk-s"), list=el.querySelector("#pk-l");
  const choisir=nom=>{ onPick(nom); fermer(); };
  const dessiner=()=>{
    const q=nrm(s.value), qk=cleSup(s.value);
    const tous=[...S.fournisseurs].sort(byName);
    const debut=tous.filter(f=>!q||nrm(f.nom).startsWith(q)||(qk&&cleSup(f.nom).startsWith(qk)));
    const contient=q?tous.filter(f=>!debut.includes(f)&&nrm([f.nom,f.raisonSociale,f.nature,f.compte].join(" ")).includes(q)):[];
    const L=[...debut,...contient];
    list.innerHTML=(courant&&!q?`<button type="button" class="pkitem" data-nom=""><span class="muted">Aucun fournisseur</span></button>`:"")+
      (L.length?L.map(f=>`<button type="button" class="pkitem ${f.nom===courant?"on":""}" data-nom="${esc(f.nom)}"><span class="name">${esc(f.nom)}</span><span class="sub">${[f.nature,f.telephone].filter(Boolean).map(esc).join(" · ")}</span>${f.nom===courant?`<span class="ok" aria-label="sélectionné">✓</span>`:""}</button>`).join("")
      :`<div class="empty">Aucun fournisseur « ${esc(s.value)} ». Touchez « + Nouveau fournisseur » pour le créer.</div>`);
    el.querySelector("#pk-new").textContent = s.value.trim() ? `+ Nouveau fournisseur « ${s.value.trim()} »` : "+ Nouveau fournisseur";
  };
  s.addEventListener("input",dessiner);
  list.addEventListener("click",e=>{ const b=e.target.closest(".pkitem"); if(b) choisir(b.dataset.nom); });
  el.addEventListener("click",e=>{ if(e.target===el) fermer(); });
  el.querySelector("#pk-x").onclick=fermer;
  el.querySelector("#pk-new").onclick=()=>{
    const box=el.querySelector(".modal");
    box.innerHTML=`<div class="row"><h2>Nouveau fournisseur</h2><span class="sp"></span><button type="button" class="icon" id="pk-x2" aria-label="Retour">←</button></div>
      <label class="f">Nom<input id="nf-nom" value="${esc(s.value.trim())}" required></label>
      <div class="grid2"><label class="f">Téléphone<input id="nf-tel" type="tel"></label><label class="f">E-mail<input id="nf-mail" type="email"></label></div>
      <label class="f">Adresse<input id="nf-adr"></label>
      <p class="sub" id="nf-err" style="color:var(--sumac);margin:0" hidden></p>
      <div class="row"><span class="sp"></span><button type="button" class="btn primary" id="nf-ok">Créer et sélectionner</button></div>`;
    box.style.height="auto";
    box.querySelector("#nf-nom").focus();
    box.querySelector("#pk-x2").onclick=()=>{ const v=s.value; fermer(); pickSupplier(courant,onPick); const ns=document.getElementById("pk-s"); ns.value=v; ns.dispatchEvent(new Event("input")); };
    box.querySelector("#nf-ok").onclick=async()=>{
      const nom=box.querySelector("#nf-nom").value.trim(), err=box.querySelector("#nf-err");
      if(!nom){ err.textContent="Indiquez le nom du fournisseur."; err.hidden=false; return; }
      const deja=S.fournisseurs.find(f=>cleSup(f.nom)===cleSup(nom));
      if(deja){ toast(`« ${deja.nom} » existe déjà : il est sélectionné`); choisir(deja.nom); return; }
      try{ await S.db.collection("fournisseurs").add({nom,telephone:box.querySelector("#nf-tel").value.trim(),email:box.querySelector("#nf-mail").value.trim(),adresse:box.querySelector("#nf-adr").value.trim(),jours:"",notes:""}); toast(`Fournisseur « ${nom} » créé`); choisir(nom); }catch(e){ fail(e); }
    };
  };
  dessiner(); setTimeout(()=>s.focus(),60);
}

/* ---------- Sélecteur de produit (avec recherche) ---------- */
function pickProduct(courant, onPick){
  document.getElementById("picker")?.remove();
  const el=document.createElement("div"); el.id="picker"; el.className="overlay"; el.style.zIndex=45;
  el.innerHTML=`<div class="modal pick" role="dialog" aria-label="Choisir un produit"><div class="row"><h2>Choisir un produit</h2><span class="sp"></span><button type="button" class="icon" id="pk-x" aria-label="Fermer">×</button></div>
    <input id="pk-s" type="search" placeholder="Tapez le nom, la catégorie ou le fournisseur…" autocomplete="off" aria-label="Rechercher un produit">
    <div class="chips" id="pk-g" style="flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none"></div>
    <div id="pk-l" class="pklist"></div></div>`;
  document.body.appendChild(el);
  const fermer=()=>el.remove(), s=el.querySelector("#pk-s"), list=el.querySelector("#pk-l"), gbar=el.querySelector("#pk-g");
  let grp="";
  const groupes=[...new Set(S.produits.map(groupe))];
  const ordre=[...GROUPES.filter(g=>groupes.includes(g)), ...groupes.filter(g=>!GROUPES.includes(g)).sort()];
  const dessiner=()=>{
    gbar.innerHTML=`<button type="button" class="chip" data-g="" aria-pressed="${!grp}">Tout</button>`+ordre.map(g=>`<button type="button" class="chip" data-g="${esc(g)}" aria-pressed="${grp===g}">${esc(g)}</button>`).join("");
    const q=nrm(s.value);
    const tous=S.produits.filter(p=>!grp||groupe(p)===grp).sort(byName);
    const debut=tous.filter(p=>!q||nrm(p.nom).startsWith(q)||nrm(meta(p).base).startsWith(q));
    const contient=q?tous.filter(p=>!debut.includes(p)&&nrm([p.nom,p.categorie,groupe(p),p.fournisseur,p.format].join(" ")).includes(q)):[];
    const L=[...debut,...contient];
    list.innerHTML=L.length?L.map(p=>{ const m=meta(p), st=status(p);
      return `<button type="button" class="pkitem ${p.id===courant?"on":""}" data-id="${esc(p.id)}"><span class="name">${esc(p.nom)}</span><span class="sub">${nf.format(+p.stock||0)} ${esc(p.unite)}${st!=="ok"?` · <span class="t-${st==="out"?"perte":"sortie"}">${ST_LABEL[st]}</span>`:""} · ${esc(groupe(p))}${p.fournisseur?" · "+esc(p.fournisseur):""}</span>${p.id===courant?`<span class="ok" aria-label="sélectionné">✓</span>`:""}</button>`; }).join("")
      :`<div class="empty">Aucun produit « ${esc(s.value)} ». Créez-le d'abord dans Stock, « + Produit ».</div>`;
  };
  s.addEventListener("input",dessiner);
  gbar.addEventListener("click",e=>{ const b=e.target.closest("[data-g]"); if(b){ grp=b.dataset.g; dessiner(); } });
  list.addEventListener("click",e=>{ const b=e.target.closest(".pkitem"); if(b){ onPick(b.dataset.id); fermer(); } });
  el.addEventListener("click",e=>{ if(e.target===el) fermer(); });
  el.querySelector("#pk-x").onclick=fermer;
  dessiner(); setTimeout(()=>s.focus(),60);
}

/* ---------- Import d'une liste de fournisseurs (CSV) ---------- */
async function importSup(file){
  let rows; try{ rows=parseCsv(await file.text()); }catch(e){ rows=[]; }
  if(rows.length<2){ toast("Fichier vide ou illisible"); return; }
  const head=rows[0].map(nrm), col=(...n)=>head.findIndex(h=>n.some(x=>h.startsWith(x)));
  const c={nom:col("nom","fournisseur"),rs:col("raison"),compte:col("compte"),nature:col("nature","type"),tel:col("tel"),mail:col("e-mail","email","mail"),adr:col("adresse"),jours:col("jours"),notes:col("notes","remarque")};
  if(c.nom<0){ toast("Il faut au moins une colonne « Nom »"); return; }
  const g=(r,i)=>i>=0?String(r[i]||"").trim():"";
  const items=rows.slice(1).map(r=>({nom:g(r,c.nom),raisonSociale:g(r,c.rs),compte:g(r,c.compte),nature:g(r,c.nature),telephone:g(r,c.tel),email:g(r,c.mail),adresse:g(r,c.adr),jours:g(r,c.jours),notes:g(r,c.notes)})).filter(x=>x.nom);
  const exist=x=>S.fournisseurs.find(f=>cleSup(f.nom)===cleSup(x.nom)||(x.raisonSociale&&cleSup(f.nom)===cleSup(x.raisonSociale)));
  const nouveaux=items.filter(x=>!exist(x)), maj=items.filter(x=>exist(x));
  modal(`<div><div class="eyebrow">Import des fournisseurs</div><h2>${items.length} fournisseurs trouvés</h2></div>
    <p class="sub" style="margin:0">${nouveaux.length} nouveau${nouveaux.length>1?"x":""} à créer, ${maj.length} déjà présent${maj.length>1?"s":""} : pour ceux-là, les cases vides sont complétées et les notes ajoutées à la suite, rien n'est effacé.</p>
    <div style="max-height:46vh;overflow:auto;border:1px solid var(--line);border-radius:14px;padding:0 14px">${items.map(x=>{ const e=exist(x); return `<div class="line"><span><span class="name">${esc(x.nom)}</span><br><span class="sub">${[x.nature,x.compte].filter(Boolean).map(esc).join(" · ")}</span></span><span>${e?`<span class="pill p-low">déjà là : ${esc(e.nom)}</span>`:`<span class="pill p-ok">nouveau</span>`}</span></div>`; }).join("")}</div>
    <div class="row"><span class="sp"></span><button type="button" class="btn" data-close>Annuler</button><button type="submit" class="btn primary">Importer ${items.length} fournisseurs</button></div>`,
  async()=>{
    try{
      for(const x of items){ const e=exist(x);
        if(!e) await S.db.collection("fournisseurs").add({...x});
        else { const up={}; for(const k of ["raisonSociale","compte","nature","telephone","email","adresse","jours"]) if(x[k]&&!e[k]) up[k]=x[k]; if(x.notes){ const neuves=x.notes.split(" · ").map(s=>s.trim()).filter(s=>s&&!String(e.notes||"").includes(s)); if(neuves.length) up.notes=[e.notes,...neuves].filter(Boolean).join(" · "); } if(Object.keys(up).length) await S.db.doc("fournisseurs/"+e.id).update(up); }
      }
      toast(`Fournisseurs importés : ${nouveaux.length} créés, ${maj.length} complétés`); S.view="fournisseurs"; render();
    }catch(e){ fail(e); }
  });
}

/* ---------- Assistant rapide (gratuit, sans IA externe) ----------
   Comprend des phrases courtes en français :
   « France Boissons a livré 3 cartons de Mistro rouge et 2 Prosecco », « perte 2 bottes persil »,
   « à commander », « factures à encaisser », ou une simple recherche (« sodimo », « chesney »…).
   Rien n'est enregistré sans validation. */
const AS = { lignes: [], q: "" };
const sing = w => w.length > 3 ? w.replace(/(aux)$/, "al").replace(/[sx]$/, "") : w;
const mots = s => nrm(s).replace(/[’']/g, " ").replace(/[^a-z0-9,.\s-]/g, " ").split(/\s+/).filter(Boolean);
const VIDES = new Set(["de","d","du","la","le","les","des","en","au","aux","a","pour","chez","l","un","une","on","il","elle","nous","j","je","ai","avons","ont","est","sont","ce","matin","soir","aujourd","hui","svp","stp","merci","the"]);
const UNITES = { kg:"kg", kilo:"kg", kilos:"kg", kilogramme:"kg", kilogrammes:"kg", g:"g", gr:"g", gramme:"g", grammes:"g", l:"L", litre:"L", litres:"L", carton:"carton", cartons:"carton", ct:"carton", caisse:"caisse", caisses:"caisse", bouteille:"bouteille", bouteilles:"bouteille", btl:"bouteille", botte:"botte", bottes:"botte", piece:"pièce", pieces:"pièce", pc:"pièce", pcs:"pièce", paquet:"paquet", paquets:"paquet", bocal:"bocal", bocaux:"bocal", boite:"boîte", boites:"boîte", sac:"sac", sacs:"sac", plateau:"plateau", plateaux:"plateau" };
const NOMBRES = { un:1, une:1, deux:2, trois:3, quatre:4, cinq:5, six:6, sept:7, huit:8, neuf:9, dix:10, onze:11, douze:12, quinze:15, vingt:20, trente:30, demi:0.5, "demi-":0.5 };
const VERBES = [
  ["entree", /^(entree|entrees|entrer|ajout|ajoute|ajouter|ajoutez|recu|recus|recue|livre|livres|livree|livraison|livrer|arrive|arrivee|achete|achat|commande-recue|\+)$/],
  ["sortie", /^(sortie|sorties|sortir|sors|sorti|utilise|utilises|utilisee|utiliser|pris|prise|prendre|enleve|enlever|retire|retirer|consomme|vendu|vendus|-)$/],
  ["perte",  /^(perte|pertes|perdu|jete|jetes|jetee|jeter|casse|casses|cassee|abime|abimes|perime|perimes|perimee|dlc)$/],
];
const verbe = w => { for (const [t, re] of VERBES) if (re.test(w)) return t; return null; };
const nombre = w => { if (NOMBRES[w] != null) return NOMBRES[w]; const v = parseFloat(w.replace(",", ".")); return /^\d+([.,]\d+)?$/.test(w) && isFinite(v) ? v : null; };

// Score d'un produit pour une liste de mots (mots du nom trouvés au début des mots du produit)
function scoreProduit(p, ws){
  if (!ws.length) return 0;
  const m = meta(p);
  const cible = [...new Set([...mots(p.nom), ...mots(m.base), ...mots(m.couleur), ...mots(m.format)].map(sing))];
  let ok = 0;
  ws.forEach(w => { const s = sing(w); if (cible.some(c => c === s || (s.length >= 3 && c.startsWith(s)) || (c.length >= 4 && s.startsWith(c)))) ok++; });
  let sc = ok / ws.length;
  if (nrm(p.nom).startsWith(ws.join(" "))) sc += .3;
  if (ok && ok === cible.filter(c => !VIDES.has(c)).length) sc += .2;
  return sc;
}
function trouverProduit(ws){
  const L = S.produits.map(p => ({ p, s: scoreProduit(p, ws) })).filter(x => x.s >= .5).sort((a, b) => b.s - a.s);
  if (!L.length) return { p: null, choix: [] };
  if (L.length === 1 || L[0].s - L[1].s >= .25) return { p: L[0].p, choix: L.slice(0, 4).map(x => x.p) };
  return { p: null, choix: L.slice(0, 5).map(x => x.p) };
}

// Découpe une phrase en mouvements
function comprendre(texte){
  let t = " " + nrm(texte).replace(/[’']/g, " ") + " ";
  // fournisseur cité (« France Boissons a livré… ») : retiré de la phrase, noté
  let fournisseur = "";
  for (const f of [...S.fournisseurs].sort((a, b) => b.nom.length - a.nom.length)) {
    const k = " " + nrm(f.nom).replace(/[’']/g, " ") + " ";
    if (k.trim().length >= 3 && t.includes(k)) { fournisseur = f.nom; t = t.replace(k, " "); break; }
  }
  const parts = t.split(/\s(?:et|puis|plus)\s|,\s+|;|\s\+\s/).map(x => x.trim()).filter(Boolean);
  let courant = null; const out = [];
  for (const part of parts) {
    const ws = mots(part); let type = null, q = null, unite = "", reste = [];
    ws.forEach(w => {
      const v = verbe(w); if (v) { type = type || v; return; }
      const n = nombre(w); if (n != null && q == null) { q = n; return; }
      const m = w.match(/^(\d+(?:[.,]\d+)?)(kg|g|l|ct|pcs?)$/); if (m && q == null) { q = parseFloat(m[1].replace(",", ".")); unite = UNITES[m[2]]; return; }
      if (UNITES[w] && !unite && q != null && !reste.length) { unite = UNITES[w]; return; }
      if (!VIDES.has(w)) reste.push(w);
    });
    if (type) courant = type;
    if (!reste.length) continue;
    const r = trouverProduit(reste);
    out.push({ type: type || courant, q, unite, texte: reste.join(" "), produitId: r.p ? r.p.id : "", choix: r.choix.map(p => p.id) });
  }
  return { lignes: out.filter(l => l.q != null || l.type), fournisseur };
}

function assistant(){
  close(); document.getElementById("assistant")?.remove();
  const el = document.createElement("div"); el.id = "assistant"; el.className = "overlay"; el.style.zIndex = 42;
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  el.innerHTML = `<div class="modal ai" role="dialog" aria-label="Assistant rapide">
    <div class="row"><div><div class="eyebrow">Assistant rapide</div><h2>Que voulez-vous faire ?</h2></div><span class="sp"></span><button type="button" class="icon" id="as-x" aria-label="Fermer">×</button></div>
    <form id="as-f" class="ai-bar" autocomplete="off"><input id="as-q" placeholder="Ex. : France Boissons a livré 3 cartons de Mistro rouge" aria-label="Votre demande" enterkeyhint="go">
      ${SR ? `<button type="button" class="icon" id="as-mic" aria-label="Dicter">${SVG('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>')}</button>` : ""}
      <button type="submit" class="btn primary">OK</button></form>
    <div id="as-r" class="ai-r"></div></div>`;
  document.body.appendChild(el);
  const q = el.querySelector("#as-q"), r = el.querySelector("#as-r");
  const fermer = () => el.remove();
  el.addEventListener("click", e => { if (e.target === el) fermer(); });
  el.querySelector("#as-x").onclick = fermer;
  const exemples = () => {
    const ex = ["Entrée 2 cartons Mistro rouge", "Perte 2 bottes persil", "Sortie 3 kg pois chiches", "À commander", "Factures à encaisser", "Sodimo"];
    r.innerHTML = `<p class="sub" style="margin:0 0 8px">Écrivez ou dictez une phrase courte. Rien n'est enregistré sans votre validation. Exemples :</p><div class="chips">${ex.map(x => `<button type="button" class="chip" data-ex="${esc(x)}">${esc(x)}</button>`).join("")}</div>`;
  };
  r.addEventListener("click", e => { const b = e.target.closest("[data-ex]"); if (b) { q.value = b.dataset.ex; lancer(); } });
  const lancer = () => {
    const txt = q.value.trim(); if (!txt) { exemples(); return; }
    const n = nrm(txt);
    // raccourcis de navigation
    if (/(a|à)\s*commander|liste de commande|^commandes?$|quoi commander/.test(n)) { fermer(); S.view = "commandes"; render(); window.scrollTo(0, 0); return; }
    if (/factur/.test(n) && /(encaiss|impaye|pas paye|non paye|retard|attente)/.test(n)) { fermer(); window.__pieces?.setFiltre(/retard/.test(n) ? "retard" : "a_payer"); S.view = "factures"; render(); window.scrollTo(0, 0); return; }
    if (/^(nouveau |nouvelle |creer |faire )?(un |une )?devis$/.test(n)) { fermer(); document.querySelector('[data-p="new-devis"]') ? document.querySelector('[data-p="new-devis"]').click() : (S.view = "devis", render()); return; }
    if (/^(nouvelle |creer |faire )?(une )?facture$/.test(n)) { fermer(); S.view = "factures"; render(); setTimeout(() => document.querySelector('[data-p="new-facture"]')?.click(), 50); return; }
    if (/^(on a )?(vendu|ventes?|enregistrer (les |des )?ventes)\b/.test(n) && window.__pieces?.ventes) { fermer(); window.__pieces.ventes(); const m=n.match(/(\d+)\s+(.+)/); if (m) setTimeout(() => { const it = window.__pieces.carte().filter(x => (x.recette || []).length).find(x => nrm(x.designation).includes(m[2].trim())); const inp = it && document.querySelector(`#vf input[name="${it.id}"]`); if (inp) { inp.value = m[1]; inp.focus(); } }, 30); return; }
    if (/^(sauvegarde|sauvegarder|backup)$/.test(n)) { fermer(); sauvegarde(null); return; }
    if (/^(inventaire|faire l inventaire|compter)$/.test(n)) { fermer(); S.view = "inventaire"; render(); return; }
    const { lignes, fournisseur } = comprendre(txt);
    const aMouvement = lignes.some(l => l.q != null);
    if (aMouvement) { AS.lignes = lignes.filter(l => l.q != null).map(l => ({ ...l, type: l.type || "entree" })); AS.note = fournisseur ? `Livraison ${fournisseur}` : ""; apercu(); }
    else recherche(txt);
  };
  const apercu = () => {
    const L = AS.lignes;
    r.innerHTML = `<p class="sub" style="margin:0 0 8px">J'ai compris ${L.length} mouvement${L.length > 1 ? "s" : ""}. Vérifiez, corrigez si besoin, puis validez.</p>
      <div class="ai-list">${L.map((l, i) => { const p = prod(l.produitId); const warn = p && l.unite && nrm(l.unite) !== nrm(p.unite);
        return `<div class="ai-l"><select data-i="${i}" data-k="type" aria-label="Type">${["entree", "sortie", "perte"].map(t => `<option value="${t}" ${l.type === t ? "selected" : ""}>${TYPES[t]}</option>`).join("")}</select>
          <input data-i="${i}" data-k="q" type="number" step="any" min="0" inputmode="decimal" value="${esc(l.q)}" aria-label="Quantité">
          <button type="button" class="pickbtn" data-i="${i}" data-k="p">${p ? `<span><b>${esc(p.nom)}</b> <span class="muted">· ${esc(p.unite)} · ${nf.format(+p.stock || 0)} en stock</span></span>` : `<span style="color:var(--sumac)">Choisir le produit (« ${esc(l.texte)} »)</span>`}<span aria-hidden="true">▾</span></button>
          <button type="button" class="icon out" data-i="${i}" data-k="x" aria-label="Retirer">×</button>
          ${warn ? `<p class="sub ai-w">Attention : ce produit est compté en <b>${esc(p.unite)}</b>, vous avez dit « ${esc(l.unite)} ». Corrigez la quantité si besoin.</p>` : ""}
          ${!p && l.choix.length ? `<div class="chips ai-w">${l.choix.map(id => `<button type="button" class="chip" data-i="${i}" data-c="${esc(id)}">${esc(prod(id)?.nom || "")}</button>`).join("")}</div>` : ""}</div>`; }).join("")}</div>
      <label class="f" style="margin-top:8px">Note<input id="as-note" value="${esc(AS.note || "")}" placeholder="Livraison du matin…"></label>
      <div class="row" style="margin-top:10px"><span class="sp"></span><button type="button" class="btn" id="as-cancel">Annuler</button><button type="button" class="btn primary" id="as-ok">Valider ${L.length} mouvement${L.length > 1 ? "s" : ""}</button></div>`;
    r.querySelector("#as-cancel").onclick = () => { q.value = ""; exemples(); q.focus(); };
    r.querySelector("#as-note").oninput = e => AS.note = e.target.value;
    r.querySelectorAll("[data-k]").forEach(c => {
      const i = +c.dataset.i, k = c.dataset.k;
      if (k === "type") c.onchange = () => { AS.lignes[i].type = c.value; };
      if (k === "q") c.oninput = () => { AS.lignes[i].q = parseFloat(c.value); };
      if (k === "p") c.onclick = () => pickProduct(AS.lignes[i].produitId, id => { AS.lignes[i].produitId = id; apercu(); });
      if (k === "x") c.onclick = () => { AS.lignes.splice(i, 1); AS.lignes.length ? apercu() : exemples(); };
    });
    r.querySelectorAll("[data-c]").forEach(c => c.onclick = () => { AS.lignes[+c.dataset.i].produitId = c.dataset.c; apercu(); });
    r.querySelector("#as-ok").onclick = async () => {
      if (S.readOnly || !S.db) { toast("Lecture seule : impossible d'enregistrer"); return; }
      const manque = AS.lignes.findIndex(l => !prod(l.produitId) || !(l.q > 0));
      if (manque >= 0) { toast(!prod(AS.lignes[manque].produitId) ? "Choisissez le produit de chaque ligne." : "Indiquez une quantité supérieure à zéro."); return; }
      const ok = r.querySelector("#as-ok"); ok.disabled = true;
      try {
        for (const l of AS.lignes) await enregistrerMouvement(prod(l.produitId), l.type, l.q, AS.note || "Assistant rapide");
        toast(`${AS.lignes.length} mouvement${AS.lignes.length > 1 ? "s" : ""} enregistré${AS.lignes.length > 1 ? "s" : ""}`);
        buzz(15); AS.lignes = []; q.value = ""; exemples(); q.focus();
      } catch (e) { fail(e); ok.disabled = false; }
    };
  };
  const recherche = txt => {
    const n = nrm(txt), ws = mots(txt).filter(w => !VIDES.has(w));
    const P = S.produits.map(p => ({ p, s: Math.max(scoreProduit(p, ws), nrm([p.fournisseur, p.categorie].join(" ")).includes(n) ? .6 : 0) })).filter(x => x.s >= .5).sort((a, b) => b.s - a.s).slice(0, 8).map(x => x.p);
    const F = S.fournisseurs.filter(f => nrm([f.nom, f.raisonSociale, f.nature].join(" ")).includes(n)).slice(0, 5);
    const D = window.__pieces ? window.__pieces.data() : { devis: [], factures: [] };
    const docs = [...D.devis, ...D.factures].filter(x => nrm([x.numero, x.objet, x.client && x.client.nom, x.client && x.client.attention].join(" ")).includes(n)).sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 6);
    const bloc = (titre, html) => html ? `<div class="eyebrow" style="margin:10px 0 4px">${titre}</div><div class="ai-list">${html}</div>` : "";
    const html = bloc("Stock", P.map(p => `<button type="button" class="pkitem" data-op="${esc(p.id)}"><span class="name">${esc(p.nom)}</span><span class="sub">${nf.format(+p.stock || 0)} ${esc(p.unite)} · ${pill(status(p))} ${p.fournisseur ? "· " + esc(p.fournisseur) : ""}</span></button>`).join(""))
      + bloc("Fournisseurs", F.map(f => `<button type="button" class="pkitem" data-of="${esc(f.id)}"><span class="name">${esc(f.nom)}</span><span class="sub">${[f.telephone, f.email, f.nature].filter(Boolean).map(esc).join(" · ")}</span></button>`).join(""))
      + bloc("Devis et factures", docs.map(d => { const st = window.__pieces.statut(d); return `<button type="button" class="pkitem" data-od="${esc(d.id)}" data-ot="${d.type}"><span class="name">${d.type === "facture" ? "Facture" : "Devis"} ${esc(d.numero)} · ${esc(d.client && d.client.nom || "")}</span><span class="sub">${esc(d.objet || "")} · ${eur.format(window.__pieces.totaux(d).ttc)} · <span class="pill ${st.c}">${st.t}</span></span></button>`; }).join(""));
    r.innerHTML = html || `<div class="empty">Rien trouvé pour « ${esc(txt)} ». Pour un mouvement, indiquez une quantité : « entrée 3 kg pois chiches ».</div>`;
    r.querySelectorAll("[data-op]").forEach(b => b.onclick = () => { fermer(); prodModal(prod(b.dataset.op)); });
    r.querySelectorAll("[data-of]").forEach(b => b.onclick = () => { fermer(); supModal(S.fournisseurs.find(f => f.id === b.dataset.of)); });
    r.querySelectorAll("[data-od]").forEach(b => b.onclick = () => { fermer(); window.__pieces.ouvrir(b.dataset.od, b.dataset.ot); });
  };
  el.querySelector("#as-f").addEventListener("submit", e => { e.preventDefault(); lancer(); });
  const mic = el.querySelector("#as-mic");
  if (mic) mic.onclick = () => {
    try {
      const rec = new SR(); rec.lang = "fr-FR"; rec.interimResults = true; rec.maxAlternatives = 1;
      mic.classList.add("rec"); q.placeholder = "Je vous écoute…";
      rec.onresult = ev => { q.value = [...ev.results].map(x => x[0].transcript).join(" "); if (ev.results[ev.results.length - 1].isFinal) lancer(); };
      rec.onerror = ev => { toast(ev.error === "not-allowed" ? "Autorisez le micro pour dicter." : "Dictée interrompue."); };
      rec.onend = () => { mic.classList.remove("rec"); q.placeholder = "Ex. : France Boissons a livré 3 cartons de Mistro rouge"; };
      rec.start();
    } catch (e) { toast("La dictée n'est pas disponible sur cet appareil"); }
  };
  exemples(); setTimeout(() => q.focus(), 60);
}
async function enregistrerMouvement(p, t, q, note){
  const ns = Math.max(0, Math.round(((+p.stock || 0) + (t === "entree" ? q : -q)) * 1000) / 1000);
  await S.db.collection("mouvements").add({ produitId: p.id, produitNom: p.nom, unite: p.unite, type: t, quantite: q, date: today() + "T" + new Date().toTimeString().slice(0, 8), note: String(note || "").slice(0, 200), creeLe: new Date().toISOString() });
  await S.db.doc("produits/" + p.id).update({ stock: ns, majLe: new Date().toISOString() });
  p.stock = ns;
}

/* ---------- Actions ---------- */
const CATALOG = [
 ["Pois chiches secs","Épicerie","kg",10,2.2,"Épicerie orientale"],["Tahini (crème de sésame)","Épicerie","kg",5,8.5,"Épicerie orientale"],
 ["Boulgour fin","Épicerie","kg",5,2.8,"Épicerie orientale"],["Riz long","Épicerie","kg",10,1.9,"Épicerie orientale"],
 ["Fèves sèches","Épicerie","kg",4,3.2,"Épicerie orientale"],["Huile d'olive","Épicerie","L",10,9,"Épicerie orientale"],
 ["Mélasse de grenade","Épicerie","bouteille",3,6.5,"Épicerie orientale"],["Feuilles de vigne","Épicerie","bocal",4,5.8,"Épicerie orientale"],
 ["Sumac","Épices","kg",1,18,"Épicerie orientale"],["Zaatar","Épices","kg",1,16,"Épicerie orientale"],["Sept épices","Épices","kg",0.5,20,"Épicerie orientale"],
 ["Persil plat","Légumes & herbes","botte",30,0.9,"Primeur"],["Menthe fraîche","Légumes & herbes","botte",20,1,"Primeur"],
 ["Citrons","Légumes & herbes","kg",8,2.9,"Primeur"],["Tomates","Légumes & herbes","kg",10,2.5,"Primeur"],["Aubergines","Légumes & herbes","kg",10,2.8,"Primeur"],
 ["Oignons","Légumes & herbes","kg",10,1.4,"Primeur"],["Ail","Légumes & herbes","kg",2,7,"Primeur"],
 ["Épaule d'agneau","Viandes","kg",8,16.5,"Boucherie halal"],["Viande hachée bœuf-agneau","Viandes","kg",6,13,"Boucherie halal"],["Blanc de poulet","Viandes","kg",8,9.5,"Boucherie halal"],
 ["Labneh","Crèmerie","kg",3,7.5,"Crèmerie"],["Halloumi","Crèmerie","kg",3,14,"Crèmerie"],["Pain pita","Boulangerie","paquet",20,1.8,"Boulangerie"],
 ["Pâte filo","Pâtisserie","paquet",5,3.5,"Épicerie orientale"],["Pistaches décortiquées","Pâtisserie","kg",2,28,"Épicerie orientale"],["Eau de fleur d'oranger","Pâtisserie","bouteille",3,4.2,"Épicerie orientale"],
 ["Vin libanais rouge","Boissons","bouteille",24,12,"Cave"],["Arak","Boissons","bouteille",6,22,"Cave"]
];
/* ---------- Import d'un fichier de stock (CSV) ---------- */
// Accepte le format « Catégorie, Couleur, Produit, Format, Quantité, Unité, Fournisseur, Remarque »
// ou un format simple « Produit, Quantité, Unité, Catégorie, Fournisseur, Seuil, Prix ».
function parseCsv(txt){
  txt = txt.replace(/^\ufeff/, ""); const sep = (txt.split("\n")[0].match(/;/g)||[]).length > (txt.split("\n")[0].match(/,/g)||[]).length ? ";" : ",";
  const rows=[]; let row=[], cur="", q=false;
  for (let i=0;i<txt.length;i++){ const ch=txt[i];
    if (q){ if (ch==='"'){ if (txt[i+1]==='"'){ cur+='"'; i++; } else q=false; } else cur+=ch; }
    else if (ch==='"') q=true; else if (ch===sep){ row.push(cur); cur=""; } else if (ch==="\n"){ row.push(cur); rows.push(row); row=[]; cur=""; } else if (ch!=="\r") cur+=ch; }
  if (cur || row.length){ row.push(cur); rows.push(row); }
  return rows.filter(r=>r.some(c=>c.trim()));
}
const norm = s => String(s||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
function csvToProduits(rows){
  const head = rows[0].map(norm), col = n => head.findIndex(h=>h.startsWith(n));
  const c = { cat:col("categorie"), coul:col("couleur"), prod:col("produit"), fmt:col("format"), qte:col("quantite"), un:col("unite"), four:col("fournisseur"), seuil:col("seuil"), prix:col("prix") };
  if (c.prod<0 || c.qte<0) throw new Error("colonnes");
  return rows.slice(1).map(r=>{
    const g = i => i>=0 ? String(r[i]||"").trim() : "";
    const cat0=g(c.cat), coul=g(c.coul), fmt=g(c.fmt); let nom=g(c.prod), cat=cat0;
    if (!nom) return null;
    const ncat=norm(cat0), ncoul=norm(coul);
    if (ncat.startsWith("vin")) { cat = ncat.includes("liban") ? "Vins libanais" : "Vins français"; if (coul) nom += " " + coul.toLowerCase(); }
    else if (ncoul==="champagne") { cat="Champagnes et pétillants"; nom = "Champagne " + nom; }
    else if (ncoul.startsWith("petillant")) cat="Champagnes et pétillants";
    else if (ncoul.startsWith("spiritu")) cat="Spiritueux";
    else if (!CATS.includes(cat)) cat = cat || "Boissons";
    if (fmt && norm(fmt)!=="bouteille") nom += " – " + fmt.toLowerCase();
    const qte = parseFloat(g(c.qte).replace(",", ".")) || 0;
    return { nom, couleur: ncat.startsWith("vin") ? coul.toLowerCase() : "", format: fmt ? fmt.toLowerCase() : "", categorie:cat, unite:(g(c.un)||"pièce").toLowerCase(), stock:qte, fournisseur:g(c.four), seuil: c.seuil>=0 ? (parseFloat(g(c.seuil).replace(",","."))||0) : null, prix: c.prix>=0 ? (parseFloat(g(c.prix).replace(",","."))||0) : null };
  }).filter(Boolean);
}
/* ---------- Import des prix d'achat (fichier préparé à partir des factures fournisseurs) ---------- */
async function importAchats(data){
  const P=(data.produits||[]).filter(x=>x&&x.nom&&+x.prix>0);
  if(!P.length){ toast("Aucun produit dans ce fichier"); return; }
  // un seul produit par nom : on garde l'achat le plus récent, on note les autres fournisseurs
  const parNom=new Map();
  for(const x of P){ const k=nrm(x.nom); const g=parNom.get(k); if(!g) parNom.set(k,{...x,autres:[]}); else if((x.date||"")>(g.date||"")) parNom.set(k,{...x,autres:[...g.autres,g.fournisseur]}); else g.autres.push(x.fournisseur); }
  const items=[...parNom.values()];
  const compatible=(a,b)=>nrm(a)===nrm(b);
  const trouve=x=>{ const n=nrm(x.nom); const vu=p=>{ const m=nrm(p.nom); return m.length>=3 && (m===n || n.startsWith(m+" ") || m.startsWith(n+" ")); };
    const f=S.fusionnes.find(p=>nrm(p.nom)===n) || S.produits.find(p=>(p.fournisseurs||[]).some(e=>nrm(e.produit)===n));
    if(f) return f.fusionneDans ? prod(f.fusionneDans) || f : f;
    return S.produits.find(vu) || S.produits.find(p=>(p.fournisseurs||[]).length && nrm(nomCommun(p.nom))===nrm(nomCommun(x.nom))); };
  const maj=[], nouveaux=[];
  const parProd=new Map();
  items.forEach((x,i)=>{ x.i=i; const p=trouve(x); if(!p){ nouveaux.push(x); return; } x.p=p;
    const g=parProd.get(p.id), ok=compatible(x.unite,p.unite), gok=g&&compatible(g.unite,p.unite);
    if(!g || (ok&&!gok) || (ok===gok && (x.date||"")>(g.date||""))) parProd.set(p.id,x); });
  maj.push(...parProd.values());
  const ordre=[...CATS, ...[...new Set(nouveaux.map(x=>x.categorie))].filter(c=>!CATS.includes(c))];
  const parDefaut=x=>x.alimentaire!==false && (x.fournisseur!=="Metro" || (+x.achats||1)>=2);
  const ligneMaj=x=>{ const ok=compatible(x.unite,x.p.unite); return `<label class="line" style="cursor:pointer;align-items:flex-start"><span style="min-width:0"><input type="checkbox" name="maj" value="${x.i}" ${ok?"checked":""} style="width:auto;min-height:0;margin-right:8px">${esc(x.p.nom)}<br><span class="sub">${esc(x.fournisseur)} · facture du ${String(x.date||"").split("-").reverse().join("/")}${ok?"":` · <span class="t-sortie">unité différente (${esc(x.unite)} / ${esc(x.p.unite)})</span>`}</span></span><span class="qty" style="white-space:nowrap">${+x.p.prix?`<small>${eur.format(+x.p.prix)} → </small>`:""}${eur.format(+x.prix)}<small> /${esc(x.unite)}</small></span></label>`; };
  const ligneNew=x=>`<label class="line" style="cursor:pointer;align-items:flex-start"><span style="min-width:0"><input type="checkbox" name="add" value="${x.i}" data-cat="${esc(x.categorie)}" ${parDefaut(x)?"checked":""} style="width:auto;min-height:0;margin-right:8px">${esc(x.nom)}<br><span class="sub">${esc(x.fournisseur)}${x.autres.length?" (aussi : "+esc([...new Set(x.autres)].join(", "))+")":""} · ${+x.achats>1?x.achats+" achats":"1 achat"}</span></span><span class="qty" style="white-space:nowrap">${eur.format(+x.prix)}<small> /${esc(x.unite)}</small></span></label>`;
  const groupes=ordre.map(c=>{ const L=nouveaux.filter(x=>x.categorie===c); return L.length?`<div class="row" style="margin:12px 0 2px"><span class="tag">${esc(c)} (${L.length})</span><span class="sp"></span><button type="button" class="btn" data-tout="${esc(c)}" style="min-height:30px;padding:4px 10px">Tout / rien</button></div>${L.map(ligneNew).join("")}`:""; }).join("");
  const fourn=(data.fournisseurs||[]).filter(f=>f&&f.nom);
  const fournNew=fourn.filter(f=>!S.fournisseurs.some(s=>cleSup(s.nom)===cleSup(f.nom)));
  const form=modal(`<div><div class="eyebrow">Prix d'achat des factures</div><h2>${items.length} produits trouvés</h2></div>
    <p class="sub" style="margin:0">${maj.length?`${maj.length} produit${maj.length>1?"s":""} de votre stock ${maj.length>1?"reçoivent leur":"reçoit son"} prix d'achat.`:"Aucun produit de votre stock ne correspond."} ${nouveaux.length} autres peuvent être ajoutés au stock (stock 0, sans alerte de commande) : les produits alimentaires réguliers sont cochés, à vous de décocher. ${fournNew.length?fournNew.length+" fournisseur"+(fournNew.length>1?"s":"")+" ajouté"+(fournNew.length>1?"s":"")+". ":""}Aucune quantité n'est modifiée.</p>
    <div style="max-height:52vh;overflow:auto;border:1px solid var(--line);border-radius:14px;padding:4px 14px">
      ${maj.length?`<div class="row" style="margin:10px 0 2px"><span class="tag">Prix mis à jour (${maj.length})</span></div>${maj.map(ligneMaj).join("")}`:""}
      ${groupes}
    </div>
    <div class="row"><span class="sub" id="ia-n"></span><span class="sp"></span><button type="button" class="btn" data-close>Annuler</button><button type="submit" class="btn primary">Enregistrer</button></div>`,
  async fd=>{
    const iMaj=new Set(fd.getAll("maj").map(Number)), iAdd=new Set(fd.getAll("add").map(Number));
    try{
      for(const f of fourn){ const e=S.fournisseurs.find(s=>cleSup(s.nom)===cleSup(f.nom));
        if(!e) await S.db.collection("fournisseurs").add({nom:f.nom,telephone:f.telephone||"",email:f.email||"",adresse:f.adresse||"",notes:f.notes||""});
        else { const up={}; for(const k of ["telephone","email","adresse"]) if(f[k]&&!e[k]) up[k]=f[k]; if(f.notes&&!String(e.notes||"").includes(f.notes)) up.notes=[e.notes,f.notes].filter(Boolean).join(" · "); if(Object.keys(up).length) await S.db.doc("fournisseurs/"+e.id).update(up); } }
      let nm=0, na=0; const now=new Date().toISOString();
      for(const x of maj) if(iMaj.has(x.i)){ const up={...appliquerPrix(x.p,{nom:x.fournisseur,produit:x.nom,prix:Math.round(+x.prix*1000)/1000,unite:x.unite||"",prixLe:x.date||"",facture:x.facture||""}), majLe:now}; await S.db.doc("produits/"+x.p.id).update(up); nm++; }
      for(const x of nouveaux) if(iAdd.has(x.i)){ await S.db.collection("produits").add({nom:x.nom,categorie:x.categorie||"Épicerie",unite:x.unite||"pièce",stock:0,seuil:0,prix:Math.round(+x.prix*1000)/1000,fournisseur:x.fournisseur||"",tva:+x.tva||0,prixLe:x.date||"",prixSource:(x.fournisseur+" "+(x.facture||"")).trim(),origine:"factures",majLe:now}); na++; }
      toast(`${nm} prix mis à jour, ${na} produit${na>1?"s":""} ajouté${na>1?"s":""}`);
    }catch(e){ fail(e); return false; }
  });
  const compte=()=>{ const n1=form.querySelectorAll('input[name=maj]:checked').length, n2=form.querySelectorAll('input[name=add]:checked').length; $("#ia-n",form).textContent=`${n1} prix · ${n2} nouveaux`; };
  form.addEventListener("change",compte); compte();
  form.querySelectorAll("[data-tout]").forEach(b=>b.addEventListener("click",()=>{ const L=[...form.querySelectorAll(`input[name=add][data-cat="${CSS.escape(b.dataset.tout)}"]`)]; const on=!L.every(c=>c.checked); L.forEach(c=>c.checked=on); compte(); }));
}
async function importCsv(file){
  if(/\.json$/i.test(file.name)||file.type==="application/json"){
    let data; try{ data=JSON.parse(await file.text()); }catch(e){ toast("Fichier JSON illisible"); return; }
    if(data&&data.format==="achats-liban-sur-seine") return importAchats(data);
    toast("Ce fichier n'est pas un fichier de prix d'achat Liban sur Seine"); return;
  }
  let items;
  try { items = csvToProduits(parseCsv(await file.text())); } catch(e){ toast("Fichier illisible : il faut au moins les colonnes Produit et Quantité"); return; }
  if (!items.length){ toast("Aucun produit trouvé dans ce fichier"); return; }
  const exist = n => S.produits.find(p=>norm(p.nom)===norm(n));
  const nouveaux = items.filter(x=>!exist(x.nom)), maj = items.filter(x=>exist(x.nom));
  const fourn = [...new Set(items.map(x=>x.fournisseur).filter(Boolean))].filter(f=>!S.fournisseurs.some(s=>norm(s.nom)===norm(f)));
  const lignes = items.map(x=>{ const p=exist(x.nom); return `<div class="line"><span><span class="name">${esc(x.nom)}</span><br><span class="sub">${esc(x.categorie)}${x.fournisseur?" · "+esc(x.fournisseur):""}</span></span><span class="qty">${p?`<small>${nf.format(+p.stock||0)} → </small>`:""}${nf.format(x.stock)} <small>${esc(x.unite)}</small>${p?"":` <span class="pill p-ok">nouveau</span>`}</span></div>`; }).join("");
  const form = modal(`<div><div class="eyebrow">Import du stock</div><h2>${items.length} produits trouvés</h2></div>
    <p class="sub" style="margin:0">${nouveaux.length} nouveau${nouveaux.length>1?"x":""}, ${maj.length} mis à jour${fourn.length?`, ${fourn.length} fournisseur${fourn.length>1?"s":""} ajouté${fourn.length>1?"s":""}`:""}. Les quantités du fichier remplacent celles de l'application ; les écarts sont enregistrés comme ajustements d'inventaire.</p>
    <div style="max-height:46vh;overflow:auto;border:1px solid var(--line);border-radius:14px;padding:0 14px">${lignes}</div>
    <div class="row"><span class="sp"></span><button type="button" class="btn" data-close>Annuler</button><button type="submit" class="btn primary">Importer ${items.length} produits</button></div>`,
  async () => {
    try {
      const now=new Date().toISOString();
      for (const f of fourn) await S.db.collection("fournisseurs").add({nom:f,telephone:"",jours:"",notes:""});
      for (const x of items){
        const p=exist(x.nom);
        if (p){ const d=Math.round((x.stock-(+p.stock||0))*1000)/1000; const up={stock:x.stock,majLe:now,inventaireLe:now}; if(x.couleur) up.couleur=x.couleur; if(x.format) up.format=x.format; if(x.fournisseur) up.fournisseur=x.fournisseur; if(x.seuil!=null) up.seuil=x.seuil; if(x.prix!=null) up.prix=x.prix;
          if (d!==0) await S.db.collection("mouvements").add({produitId:p.id,produitNom:p.nom,unite:p.unite,type:"ajustement",quantite:d,date:now.slice(0,19),note:"Import du fichier "+file.name,creeLe:now});
          await S.db.doc("produits/"+p.id).update(up); }
        else await S.db.collection("produits").add({nom:x.nom,couleur:x.couleur,format:x.format,categorie:x.categorie,unite:x.unite,stock:x.stock,seuil:x.seuil??0,prix:x.prix??0,fournisseur:x.fournisseur,majLe:now,inventaireLe:now});
      }
      toast(`Stock importé : ${items.length} produits`); S.view="stock"; S.cat=""; S.grp = items.every(x=>groupe(x)==="Alcool") ? "Alcool" : ""; render();
    } catch(e){ fail(e); }
  });
}

function exemplesInutiles(){
  const noms=new Set(CATALOG.map(c=>nrm(c[0])));
  const bouges=new Set(S.mouvements.map(m=>m.produitId));
  return S.produits.filter(p=>noms.has(nrm(p.nom))&&!(+p.stock>0)&&!p.inventaireLe&&!bouges.has(p.id));
}
function nettoyer(){
  const L=exemplesInutiles(); if(!L.length){ toast("Rien à nettoyer"); return; }
  const form=modal(`<div><div class="eyebrow">Nettoyage</div><h2>${L.length} produits d'exemple jamais comptés</h2></div>
    <p class="sub" style="margin:0">Ces produits viennent du catalogue type : stock à 0, jamais comptés, aucun mouvement. Décochez ceux que vous suivez vraiment. Les autres seront supprimés.</p>
    <div style="max-height:46vh;overflow:auto;border:1px solid var(--line);border-radius:14px;padding:4px 14px">${L.map(p=>`<label class="line" style="cursor:pointer"><span><input type="checkbox" name="del" value="${esc(p.id)}" checked style="width:auto;min-height:0;margin-right:8px">${esc(p.nom)}</span><span class="sub">${esc(p.categorie||"")}</span></label>`).join("")}</div>
    <div class="row"><span class="sp"></span><button type="button" class="btn" data-close>Annuler</button><button type="submit" class="btn danger armed">Supprimer la sélection</button></div>`,
  async fd=>{ const ids=fd.getAll("del"); try{ for(const id of ids) await S.db.doc("produits/"+id).delete(); toast(`${ids.length} produit${ids.length>1?"s":""} d'exemple supprimé${ids.length>1?"s":""}`); }catch(e){ fail(e); } });
}
async function loadCatalog(){
  try{
    for(const [nom,categorie,unite,seuil,prix,fournisseur] of CATALOG)
      await S.db.collection("produits").add({nom,categorie,unite,stock:0,seuil,prix,fournisseur,majLe:new Date().toISOString()});
    for(const nom of [...new Set(CATALOG.map(c=>c[5]))]) if(!S.fournisseurs.some(f=>f.nom===nom)) await S.db.collection("fournisseurs").add({nom,telephone:"",jours:"",notes:""});
    toast("Catalogue chargé. Faites un inventaire pour saisir les quantités réelles."); S.view="inventaire"; render();
  }catch(e){ fail(e); }
}
async function saveCount(){
  const ids=Object.keys(S.counts).filter(k=>S.counts[k]!==""&&S.counts[k]!==undefined);
  let n=0;
  try{
    for(const id of ids){ const p=prod(id); if(!p) continue; const v=Math.max(0,+S.counts[id]); const d=Math.round((v-(+p.stock||0))*1000)/1000;
      if(d!==0) await S.db.collection("mouvements").add({produitId:p.id,produitNom:p.nom,unite:p.unite,type:"ajustement",quantite:d,date:new Date().toISOString().slice(0,19),note:"Inventaire physique",creeLe:new Date().toISOString()});
      await S.db.doc("produits/"+p.id).update({stock:v,majLe:new Date().toISOString(),inventaireLe:new Date().toISOString()}); n++; }
    S.counts={}; toast(`Inventaire validé : ${n} produit${n>1?"s":""} mis à jour`); render();
  }catch(e){ fail(e); }
}
function texteCommande(k){
  const L=toCmd().filter(p=>(p.fournisseur||"Sans fournisseur")===k);
  return `Bonjour,\n\nVoici notre commande du ${new Date().toLocaleDateString("fr-FR")} :\n${L.map(p=>`- ${p.nom} : ${nf.format(suggest(p))} ${p.unite}`).join("\n")}\n\nMerci de nous confirmer la date de livraison.\n\nCordialement,\nLiban sur Seine\n14T Prom. des Tilleuls, 78270 Bennecourt\n06 80 73 68 06`;
}
async function copySup(k){
  const L=toCmd().filter(p=>(p.fournisseur||"Sans fournisseur")===k);
  const txt=`Commande Liban sur Seine – ${new Date().toLocaleDateString("fr-FR")}\n`+L.map(p=>`- ${p.nom} : ${nf.format(suggest(p))} ${p.unite}`).join("\n");
  try{ await navigator.clipboard.writeText(txt); toast("Commande copiée, prête à coller dans un SMS ou un e-mail"); }
  catch(e){ modal(`<h2>Commande ${esc(k)}</h2><textarea id="cp" rows="${L.length+2}" readonly>${esc(txt)}</textarea><div class="row"><span class="sp"></span><button type="submit" class="btn primary">Fermer</button></div>`,()=>true); setTimeout(()=>$("#cp")?.select(),40); }
}

const JSPDF_URL = "https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js";
const AUTOTABLE_URL = "https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.8.2/jspdf.plugin.autotable.min.js";
const loadScript = src => new Promise((res, rej) => { if (document.querySelector(`script[src="${src}"]`)) return res(); const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
async function exportPdf(btn){
  if (btn) { btn.disabled = true; btn.dataset.t = btn.textContent; btn.textContent = "Préparation du PDF…"; }
  try {
    await loadScript(JSPDF_URL); await loadScript(AUTOTABLE_URL);
    const { buildReport } = await import("./report.js");
    const blob = await fetch("icons/logo-pdf.png").then(r => r.blob());
    const logo = await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
    const doc = buildReport({ jsPDF: window.jspdf.jsPDF, autoTable: (d, o) => d.autoTable(o), logo,
      produits: S.produits, mouvements: S.mouvements, fournisseurs: S.fournisseurs, auteur: S.userEmail || "" });
    doc.save(`rapport-stock-liban-sur-seine-${today()}.pdf`);
    toast("Rapport PDF téléchargé");
  } catch (e) { console.error(e); toast("Impossible de créer le PDF. Vérifiez la connexion internet et réessayez."); }
  finally { if (btn) { btn.disabled = false; btn.textContent = btn.dataset.t; } }
}
async function sauvegarde(btn){
  if(!S.db||!S.db.getAll){ toast("Sauvegarde impossible : connexion aux données indisponible"); return; }
  if(btn){ btn.disabled=true; btn.dataset.t0=btn.textContent; btn.textContent="Préparation…"; }
  try{
    const cols=["produits","mouvements","fournisseurs","devis","factures","clients","catalogue","config"], out={format:"historique-liban-sur-seine",version:1,sauvegarde:true,date:new Date().toISOString()};
    for(const c of cols) out[c]=await S.db.getAll(c);
    const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([JSON.stringify(out,null,1)],{type:"application/json"})); a.download=`sauvegarde-liban-sur-seine-${today()}.json`; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1500);
    try{ localStorage.setItem("lss-backup",new Date().toISOString()); }catch(e){}
    const n=cols.reduce((s,c)=>s+out[c].length,0); toast(`Sauvegarde téléchargée : ${n} éléments`); render();
  }catch(e){ console.error(e); toast("Sauvegarde impossible. Vérifiez la connexion internet."); }
  finally{ if(btn){ btn.disabled=false; btn.textContent=btn.dataset.t0; } }
}
async function exportCsv(){
  const q=v=>`"${String(v??"").replace(/"/g,'""')}"`;
  const rows=[["Produit","Catégorie","Unité","Stock","Seuil","Statut","Prix unitaire","Valeur","Fournisseur"]]
   .concat([...S.produits].sort(byName).map(p=>[p.nom,p.categorie,p.unite,p.stock,p.seuil,ST_LABEL[status(p)],p.prix,((+p.stock||0)*(+p.prix||0)).toFixed(2),p.fournisseur]));
  const csv="﻿"+rows.map(r=>r.map(q).join(";")).join("\n");
  const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"})); a.download=`stock-liban-sur-seine-${today()}.csv`; document.body.appendChild(a); a.click(); setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},1000);
}

document.addEventListener("click",e=>{
  if(e.target.closest(".btn.primary,.icon,.fab,.tabbar button,.tile,.action")) buzz();
  const gb = e.target.closest("[data-grp]"); if (gb && app.contains(gb)) { S.grp = gb.dataset.grp; S.four = ""; try{localStorage.setItem("lss-grp",S.grp);}catch(x){} render(); gb.scrollIntoView?.({block:"nearest",inline:"center"}); if (gb.classList.contains("btn")) window.scrollTo(0,0); return; }
  const fpb = e.target.closest("[data-fp]"); if (fpb && app.contains(fpb)) { S.fp = fpb.dataset.fp; render(); return; }
  const fb = e.target.closest("[data-four]"); if (fb && app.contains(fb)) { S.four = fb.dataset.four; render(); return; }
  const t=e.target.closest("[data-v],[data-go],[data-act]"); if(!t || (layer.contains(t) && !t.dataset.v)) return;
  if(layer.contains(t)) close();
  if(t.dataset.v||t.dataset.go){ S.view=t.dataset.v||t.dataset.go; try{localStorage.setItem("lss-view",S.view);}catch(x){} try{history.replaceState(null,"","#"+S.view);}catch(x){} render(); window.scrollTo(0,0); return; }
  const a=t.dataset.act, id=t.dataset.id;
  if(a==="mv") mvModal(t.dataset.type,id);
  else if(a==="edit-prod") prodModal(prod(id));
  else if(a==="new-prod") prodModal(null);
  else if(a==="new-sup") supModal(null);
  else if(a==="edit-sup") supModal(S.fournisseurs.find(f=>f.id===id));
  else if(a==="catalog"){ t.disabled=true; loadCatalog(); }
  else if(a==="save-count"){ t.disabled=true; saveCount(); }
  else if(a==="clear-count"){ S.counts={}; render(); }
  else if(a==="copy") copySup(t.dataset.sup);
  else if(a==="pdf") exportPdf(t);
  else if(a==="import-csv") $("#csv-file").click();
  else if(a==="import-sup") $("#sup-file").click();
  else if(a==="backup") sauvegarde(t);
  else if(a==="nettoyer") nettoyer();
  else if(a==="regrouper") regrouper();
  else if(a==="scan") $("#scan-file").click();
});
$("#btn-move").addEventListener("click",()=>mvModal("entree"));
$("#sup-file").addEventListener("change",e=>{ const f=e.target.files&&e.target.files[0]; e.target.value=""; if(f) importSup(f); });
$("#scan-file").addEventListener("change",e=>{ const f=[...(e.target.files||[])]; e.target.value=""; if(f.length) scanFacture(f); });
$("#csv-file").addEventListener("change",e=>{ const f=e.target.files&&e.target.files[0]; e.target.value=""; if(f) importCsv(f); });
const SVG = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICO = {
  ai:'<path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  mv:'<path d="M7 4v16M3 8l4-4 4 4M17 20V4M13 16l4 4 4-4"/>', inv:'<path d="M9 4h6v3H9z"/><path d="M7 5H5v16h14V5h-2M8 12l2.5 2.5L16 9"/>',
  cmd:'<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.7 12.4a1 1 0 0 0 1 .8h9.6a1 1 0 0 0 1-.8L21 7H6"/>',
  sup:'<path d="M3 7h11v10H3zM14 10h4l3 3v4h-7"/><circle cx="7" cy="18" r="1.8"/><circle cx="17" cy="18" r="1.8"/>',
  hist:'<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>', carte:'<path d="M4 4h12a3 3 0 0 1 3 3v13H7a3 3 0 0 1-3-3z"/><path d="M8 9h7M8 13h7M8 17h4"/>',
  pdf:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15l3 3 3-3"/>', csv:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M3 15h18M9 4v16"/>',
  out:'<path d="M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10"/>', inst:'<path d="M12 3v12M7 10l5 5 5-5M5 21h14"/>',
  scan:'<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M8 9h8M8 12h8M8 15h5"/>',
  devis:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>', fact:'<path d="M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
};
function sheetMore(){
  const n = toCmd().length;
  const t = (v,ico,l,extra="") => `<button class="tile" data-v="${v}">${SVG(ICO[ico])}<span>${l}</span>${extra}</button>`;
  layer.innerHTML = `<div class="overlay"><div class="modal"><div class="row"><div><h2>Toutes les rubriques</h2></div></div>
    <div class="tiles">${t("mouvements","mv","Mouvements")}${t("inventaire","inv","Inventaire")}${t("commandes","cmd","À commander", n?`<span class="count">${n}</span>`:"")}
    ${t("propositions","carte","Propositions")}${t("fournisseurs","sup","Fournisseurs")}${t("historique","hist","Historique")}${t("carte","carte","Carte")}</div>
    <div class="tiles"><button class="tile" id="m-scan">${SVG(ICO.scan)}<span>Facture fournisseur</span></button><button class="tile" id="m-bak">${SVG(ICO.inst)}<span>Sauvegarde</span></button>${S.produits.length?`<button class="tile" id="m-pdf">${SVG(ICO.pdf)}<span>Rapport PDF</span></button><button class="tile" id="m-csv">${SVG(ICO.csv)}<span>Export CSV</span></button>`:""}
    ${!$("#btn-install").hidden?`<button class="tile" id="m-inst">${SVG(ICO.inst)}<span>Installer</span></button>`:""}<button class="tile red" id="m-out">${SVG(ICO.out)}<span>Déconnexion</span></button></div>
    <p class="sub" style="margin:0;text-align:center">${esc(S.userEmail||"")}</p></div></div>`;
  layer.querySelector(".overlay").addEventListener("click",e=>{ if(e.target.classList.contains("overlay")) close(); });
  const on=(id,f)=>{ const el=layer.querySelector("#"+id); if(el) el.onclick=()=>{ close(); f(); }; };
  on("m-bak",()=>sauvegarde(null)); on("m-scan",()=>$("#scan-file").click()); on("m-pdf",()=>exportPdf(null)); on("m-csv",exportCsv); on("m-inst",()=>$("#btn-install").click()); on("m-out",()=>$("#btn-logout").click());
}
function sheetNew(){
  const act = (id,ico,l,s,attr="") => `<button class="action" id="${id}" ${attr}><i>${SVG(ICO[ico])}</i><span>${l}<small>${s}</small></span></button>`;
  layer.innerHTML = `<div class="overlay"><div class="modal"><h2>Que voulez-vous faire ?</h2>
    ${act("n-ai","ai","Assistant rapide","Écrivez ou dictez : « 3 cartons Mistro rouge livrés »")}
    ${act("n-sc","scan","Facture fournisseur","Photo ou PDF : stock et prix mis à jour")}
    ${act("n-mv","mv","Entrée ou sortie de stock","Livraison reçue, utilisation en cuisine, perte")}
    ${act("n-dv","devis","Nouveau devis","Traiteur, livraison, mariage, événement",'data-p="new-devis"')}
    ${act("n-fc","fact","Nouvelle facture","Numéro suivant attribué automatiquement",'data-p="new-facture"')}</div></div>`;
  layer.querySelector(".overlay").addEventListener("click",e=>{ if(e.target.classList.contains("overlay")) close(); });
  layer.querySelector("#n-ai").onclick=()=>{ close(); assistant(); };
  layer.querySelector("#n-sc").onclick=()=>{ close(); $("#scan-file").click(); };
  layer.querySelector("#n-mv").onclick=()=>{ if(S.readOnly||!S.produits.length){ close(); toast(S.produits.length?"Lecture seule.":"Ajoutez d'abord des produits au stock."); return; } mvModal("entree"); };
  ["#n-dv","#n-fc"].forEach(s=>layer.querySelector(s).addEventListener("click",()=>setTimeout(close,0)));
}
$("#btn-more").addEventListener("click",sheetMore);
$("#btn-ai").addEventListener("click",assistant);
document.addEventListener("keydown",e=>{ if(e.key==="/" && !/input|textarea|select/i.test(document.activeElement.tagName) && !document.getElementById("assistant") && !$("header").hidden){ e.preventDefault(); assistant(); } });
$("#fab").addEventListener("click",sheetNew);
$("#btn-export").addEventListener("click",exportCsv);
$("#btn-pdf").addEventListener("click",e=>exportPdf(e.currentTarget));
app.addEventListener("input",e=>{
  const el=e.target;
  if(el.id==="f-q"){ S.q=el.value; render(); }
  else if(el.id==="f-qf"){ S.qf=el.value; render(); }
  else if(el.dataset.count){ S.counts[el.dataset.count]=el.value; render(); }
});
app.addEventListener("change",e=>{ if(e.target.id==="f-four"){S.four=e.target.value;render();} if(e.target.id==="f-cat"){S.cat=e.target.value;render();} if(e.target.id==="f-st"){S.st=e.target.value;render();} });
window.addEventListener("hashchange",()=>{ const v=location.hash.slice(1); if(v&&v!==S.view){ S.view=v; render(); } });

/* ---------- Données ---------- */
window.__lss = { S, render, fail, toast, pickProduct:(c,f)=>pickProduct(c,f), enregistrerMouvement:(...x)=>enregistrerMouvement(...x), sauvegarde:b=>sauvegarde(b), start(db){
  S.db=db; S.ready=false; let f1=false,f2=false,f3=false,got=0;
  const done=()=>{ if(++got>=3) S.ready=true; render(); };
  const onErr = e => { if(e && e.code==="permission-denied"){ S.readOnly=true; } S.offline=true; S.ready=true; render(); };
  const subs=[
   db.collection("produits").onSnapshot(s=>{ const T=s.docs.map(d=>({id:d.id,...d.data()})); S.produits=T.filter(p=>!p.fusionneDans); S.fusionnes=T.filter(p=>p.fusionneDans); if(!f1){f1=true;done();} else render(); },onErr),
   db.collection("mouvements").orderBy("date","desc").limit(300).onSnapshot(s=>{ S.mouvements=s.docs.map(d=>({id:d.id,...d.data()})); if(!f2){f2=true;done();} else render(); },onErr),
   db.collection("fournisseurs").onSnapshot(s=>{ S.fournisseurs=s.docs.map(d=>({id:d.id,...d.data()})); if(!f3){f3=true;done();} else render(); },onErr)];
  return ()=>subs.forEach(u=>u());
}};
render();
})();

/* ---------- Firebase : connexion et base ---------- */
const login = document.getElementById("login"), appEl = document.getElementById("app"), hdr = document.querySelector("header");
const configured = firebaseConfig && firebaseConfig.apiKey && !String(firebaseConfig.apiKey).startsWith("A_REMPLIR");
if (!configured) {
  hdr.hidden = true; login.hidden = false; document.getElementById("splash")?.remove();
  login.innerHTML = `<div class="panel pad" style="display:grid;gap:10px"><h1>Configuration manquante</h1><p class="muted">Le fichier <b>config.js</b> doit contenir la configuration de votre projet Firebase. Suivez le guide LISEZ-MOI.</p></div>`;
} else {
  const fb = initializeApp(firebaseConfig);
  const fs = initializeFirestore(fb, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
  const auth = getAuth(fb);
  const quick = pr => { pr.catch(e => window.__lss.fail(e)); return Promise.race([pr, new Promise(r => setTimeout(r, 800))]); };
  const wrapSnap = s => ({ docs: s.docs.map(d => ({ id: d.id, data: () => d.data() })) });
  const coll = name => { const c = collection(fs, name);
    const q = (cons = []) => ({ orderBy: (f, d) => q([...cons, orderBy(f, d)]), limit: n => q([...cons, limit(n)]),
      onSnapshot: (n, e) => onSnapshot(cons.length ? query(c, ...cons) : c, s => n(wrapSnap(s)), e) });
    return { ...q(), add: d => quick(addDoc(c, name === "mouvements" ? { ...d, par: auth.currentUser?.email || "" } : d)) }; };
  // Hors connexion, les écritures sont gardées localement puis synchronisées (quick n'attend pas le serveur).
  const SIGNE = ["devis/", "factures/", "produits/", "fournisseurs/"]; const signe = (p, d) => SIGNE.some(x => p.startsWith(x)) ? { ...d, modifiePar: auth.currentUser?.email || "" } : d;
  const db = { getAll: async name => (await getDocs(collection(fs, name))).docs.map(d => ({ id: d.id, ...d.data() })), docSnap: (p, n, e) => onSnapshot(doc(fs, p), s => n({ exists: s.exists(), data: () => s.data() }), e), collection: coll, doc: p => { const r = doc(fs, p); return { update: d => quick(updateDoc(r, signe(p, d))), set: d => quick(setDoc(r, signe(p, d))), delete: () => quick(deleteDoc(r)) }; } };
  let stop = null;
  document.getElementById("btn-logout").addEventListener("click", () => signOut(auth));
  onAuthStateChanged(auth, u => {
    if (stop) { stop(); stop = null; }
    if (u) { hdr.hidden = false; appEl.hidden = false; login.hidden = true; document.getElementById("tabbar").hidden = false; document.getElementById("fab").hidden = false; document.getElementById("who").textContent = u.email || ""; window.__lss.S.userEmail = u.email || "";
      window.__lss.S.offline = false; const s1 = window.__lss.start(db); const s2 = window.__pieces ? window.__pieces.start(db) : null; stop = () => { s1(); s2 && s2(); }; }
    else { hdr.hidden = true; appEl.hidden = true; login.hidden = false; document.getElementById("tabbar").hidden = true; document.getElementById("fab").hidden = true; showLogin(); }
    const sp = document.getElementById("splash"); if (sp && !sp.classList.contains("done")) setTimeout(() => { sp.classList.add("done"); setTimeout(() => sp.remove(), 600); }, 650);
  });
  function showLogin(){
    login.innerHTML = `<div class="login"><div class="band"></div><img class="medal" src="icons/logo-160.png" alt="Logo Liban sur Seine"><form class="panel" id="lf">
      <div><div class="eyebrow">Espace équipe</div><h1>Liban sur Seine</h1><p class="sub" style="text-align:center;margin:6px 0 0">Stock, devis et factures du restaurant</p></div>
      <label class="f">E-mail<input id="l-e" type="email" autocomplete="username" required></label>
      <label class="f">Mot de passe<input id="l-p" type="password" autocomplete="current-password" required></label>
      <p id="l-err" class="sub" style="color:var(--sumac);margin:0" hidden></p>
      <button class="btn primary" type="submit">Se connecter</button>
      <button class="btn" type="button" id="l-reset">Mot de passe oublié</button></form></div>`;
    const err = document.getElementById("l-err");
    document.getElementById("lf").addEventListener("submit", async e => { e.preventDefault(); err.hidden = true;
      try { await signInWithEmailAndPassword(auth, document.getElementById("l-e").value.trim(), document.getElementById("l-p").value); }
      catch (x) { err.textContent = (x.code||"").includes("network") ? "Pas de connexion internet." : "E-mail ou mot de passe incorrect."; err.hidden = false; } });
    document.getElementById("l-reset").addEventListener("click", async () => { const m = document.getElementById("l-e").value.trim();
      if (!m) { err.textContent = "Saisissez d'abord votre e-mail."; err.hidden = false; return; }
      try { await sendPasswordResetEmail(auth, m); err.textContent = "E-mail de réinitialisation envoyé."; } catch (x) { err.textContent = "Envoi impossible pour cet e-mail."; } err.hidden = false; });
  }
}

/* ---------- Installation (PWA) ---------- */
let deferred = null; const ib = document.getElementById("btn-install");
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; ib.hidden = false; });
ib.addEventListener("click", async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; ib.hidden = true; });
window.addEventListener("appinstalled", () => { ib.hidden = true; });
if ("serviceWorker" in navigator) window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
