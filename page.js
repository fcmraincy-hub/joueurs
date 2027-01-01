'use strict';
// Page d'un joueur : le code est après le « # » du lien, il n'est jamais envoyé à l'hébergeur de la page.
const $ = s => document.querySelector(s);
const FORME = /^[a-z0-9]{12}$/;
const CLE = 'futsal-raincy-pages';
let memoire = [];
try { const l = JSON.parse(localStorage.getItem(CLE)); if (Array.isArray(l)) memoire = l.filter(x => x && FORME.test(x.code)); } catch (e) { /* navigation privée */ }
const garder = () => { try { localStorage.setItem(CLE, JSON.stringify(memoire)); } catch (e) { /* idem */ } };
let code = '', affiche = '', tour = 0;

const el = (nom, texte, classe) => { const e = document.createElement(nom); if (texte) e.textContent = texte; if (classe) e.className = classe; return e; };
const dateFr = s => { const [a, m, j] = s.split('-').map(Number); return new Date(a, m - 1, j).toLocaleDateString('fr-FR', {weekday:'long', day:'numeric', month:'long'}); };
const heureFr = h => h ? h.replace(':', 'h').replace(/^0/, '') : '?';
const majuscule = s => s[0].toUpperCase() + s.slice(1);
const aujourdhui = () => new Intl.DateTimeFormat('fr-CA', {timeZone:'Europe/Paris', year:'numeric', month:'2-digit', day:'2-digit'}).format(new Date());

async function appeler(f, corps) {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 15000);
  try {
    const r = await fetch(`${CONFIG.url}/rest/v1/rpc/${f}`, {method:'POST', headers:{apikey:CONFIG.cle, 'Content-Type':'application/json'}, body:JSON.stringify(corps), signal:stop.signal});
    if (!r.ok) throw Error('reponse ' + r.status);
    return await r.json();
  } finally { clearTimeout(t); }
}

function carte(e, reponse, moi) { // moi : le code avec lequel la carte a été chargée
  const d = el('section', '', 'e' + (e.convoque ? ' conv' : ''));
  d.append(el('h2', e.titre), el('p', `${majuscule(dateFr(e.date))} à ${heureFr(e.heure)}`), el('p', 'Lieu : ' + e.lieu));
  if (e.annule) { d.append(el('p', 'Annulé', 'c')); return d; }
  if (e.convoque) d.append(el('p', `Convoqué. Rendez-vous à ${heureFr(e.rdvHeure)}, ${e.rdvLieu}`, 'c'));
  const r = el('div', '', 'r'), etat = el('small', reponse ? '' : 'Pas encore de réponse');
  const boutons = [['oui', 'Présent'], ['non', 'Absent']].map(([k, t]) => {
    const b = el('button', t, reponse === k ? k : ''); b.setAttribute('aria-pressed', reponse === k);
    b.onclick = async () => {
      boutons.forEach(x => x.disabled = true); etat.textContent = 'Envoi…';
      let ok = false;
      try { ok = await appeler('futsal_repondre', {p_code:moi, p_evt:e.id, p_reponse:k}); } catch (x) { /* message ci-dessous */ }
      boutons.forEach(x => x.disabled = false);
      if (!ok) { etat.textContent = 'La réponse n’est pas partie. Vérifie ta connexion et recommence.'; return; }
      boutons.forEach((x, i) => { const oui = ['oui', 'non'][i] === k; x.className = oui ? k : ''; x.setAttribute('aria-pressed', oui); });
      etat.textContent = 'Réponse enregistrée.';
    };
    return b;
  });
  r.append(...boutons); d.append(r, etat); return d;
}

async function charger() {
  const moi = ++tour, c = code;
  let d;
  try { d = await appeler('futsal_voir', {p_code:c}); }
  catch (e) { if (moi === tour) $('#msg').textContent = 'Impossible de charger la page. Vérifie ta connexion, puis rouvre-la.'; return; }
  if (moi !== tour) return;
  $('#liste').replaceChildren(); $('#pied').hidden = true;
  if (!d) {
    memoire = memoire.filter(x => x.code !== c); garder(); onglets();
    $('#nom').textContent = 'Académie Futsal du Raincy'; $('#club').textContent = '';
    $('#msg').textContent = 'Ce lien ne marche plus. Demande le nouveau au club.'; return;
  }
  const p = d.contenu, connu = memoire.find(x => x.code === c);
  if (connu) connu.nom = p.nom; else { memoire = memoire.filter(x => x.nom !== p.nom); memoire.push({code:c, nom:p.nom}); }
  memoire.sort((a, b) => (b.code === c) - (a.code === c)); garder(); onglets();
  for (const k of ['c1', 'c2']) if (/^#[0-9a-f]{6}$/i.test(p[k])) document.documentElement.style.setProperty('--' + k, p[k]);
  const n = parseInt((/^#[0-9a-f]{6}$/i.test(p.c1) ? p.c1 : '#01360c').slice(1), 16);
  $('header').className = ((n >> 16) * 299 + (n >> 8 & 255) * 587 + (n & 255) * 114) / 1000 > 150 ? 'clair' : '';
  $('#nom').textContent = p.nom; $('#club').textContent = p.club; $('#msg').textContent = '';
  const auj = aujourdhui(), evts = p.evts.filter(e => e.date >= auj);
  for (const e of evts) {
    const web = d.reponses[e.id]; // la plus récente : celle de la page ou celle notée par le club
    $('#liste').append(carte(e, web && !(e.le && Date.parse(e.le) > Date.parse(web.le)) ? web.r : e.r, c));
  }
  if (!evts.length) $('#msg').textContent = 'Aucun rendez-vous pour le moment.';
  $('#pied').textContent = 'Mis à jour par le club le ' + new Date(d.maj).toLocaleString('fr-FR', {day:'numeric', month:'long', hour:'2-digit', minute:'2-digit'}) + '.'; $('#pied').hidden = false;
}
function onglets() { // plusieurs enfants sur le même téléphone
  const tri = memoire.slice().sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
  $('#enfants').hidden = tri.length < 2;
  $('#enfants').replaceChildren(...tri.map(x => { const b = el('button', x.nom, x.code === code ? 'on' : ''); b.onclick = () => { location.hash = x.code; }; return b; }));
}
function demarrer() {
  const h = location.hash.slice(1).toLowerCase();
  code = FORME.test(h) ? h : memoire[0]?.code || '';
  if (!CONFIG.url) { $('#msg').textContent = 'La page n’est pas encore en service.'; return; }
  if (!code) { $('#msg').textContent = 'Ouvre le lien personnel que le club t’a envoyé.'; return; }
  if (affiche !== code) { $('#liste').replaceChildren(); $('#pied').hidden = true; $('#nom').textContent = memoire.find(x => x.code === code)?.nom || 'Académie Futsal du Raincy'; affiche = code; onglets(); }
  $('#msg').textContent = 'Chargement…'; charger();
}
addEventListener('hashchange', demarrer);
document.addEventListener('visibilitychange', () => { if (!document.hidden && code && CONFIG.url) charger(); });
demarrer();
