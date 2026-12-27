import '@fontsource/departure-mono/latin-400.css';
import '@fontsource/montserrat/latin-600.css';
import './style.css';
import { RIDDIMS, HEAD, CLIP_COLOR } from './riddims.js';
import { TV } from './tv.js';
import { Screen } from './screen.js';
import { Sound } from './audio.js';
import { Head } from './face.js';

const $ = (id) => document.getElementById(id);
const ui = $('ui'), live = $('live');
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const inApp = /Instagram|FBAN|FBAV|TikTok|musical_ly|Bytedance/i.test(navigator.userAgent);

const screen = new Screen(), sound = new Sound(), head = new Head();
let tv, view, boxes = [], buttons = [], active = -1;
let playing = false, camera = false, modelError = false;
let index = 0, riddim = RIDDIMS[0], tracks = [], channel = 0, picks = {}, fadeAt = Infinity;
let age = 0; // secondes depuis l'arrivée de l'écran en cours

/* ---------- Affichage ---------- */

const paint = () => { boxes = screen.draw(tv, view, active, age); place(); };

function place() {
  boxes.forEach((b, i) => {
    if (!buttons[i]) return;
    const [x0, y0] = tv.project(b.x, b.y), [x1, y1] = tv.project(b.x + b.w, b.y + b.h);
    Object.assign(buttons[i].style, { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` });
  });
}

// wait : secondes de vide avant que les textes apparaissent. -Infinity : tout est déjà en place.
function show(next, wait = 0.15) {
  age = -wait;
  view = next; active = -1; fadeAt = Infinity; tv.textAlpha = 1;
  ui.replaceChildren();
  const add = (tag, text) => ui.appendChild(Object.assign(document.createElement(tag), { textContent: text }));
  if (next.hero || next.title) add('h1', next.title || `Riddim ${next.hero}`);
  for (const t of [next.credit, next.text, next.note]) if (t) add('p', t);
  // Même ordre que dans screen.js : boutons, flèches, coin.
  const list = [
    ...(next.rows || []),
    ...(next.many ? [{ label: 'Riddim précédent', action: () => choose(-1) }, { label: 'Riddim suivant', action: () => choose(1) }] : []),
    ...(next.corner ? [{ label: next.corner, action: next.leave }] : []),
  ];
  buttons = list.map((r, i) => {
    const b = add('button', r.label);
    b.onclick = r.action;
    b.onfocus = () => { if (b.matches(':focus-visible')) { active = i; paint(); } };
    b.onpointerenter = (e) => { if (e.pointerType === 'mouse') { active = i; paint(); } };
    b.onblur = b.onpointerleave = () => { if (active === i) { active = -1; paint(); } };
    return b;
  });
  paint();
}

const flick = (dir = 1) => { tv.zap = 1; tv.dir = dir; };

/* ---------- Menu ---------- */

function home(wait = 0.4) {
  playing = false; tv.clip = null; tv.lean = 0; tv.lightTo = 0.42;
  show({
    hero: riddim.name, credit: riddim.credit, many: RIDDIMS.length > 1,
    text: 'Une instru, plusieurs artistes. Tourne la tête pour zapper.',
    note: "Aucune image n'est envoyée.",
    rows: [{ label: 'Avec caméra', action: askCamera }, { label: 'Sans caméra', action: () => { camera = false; play(); } }],
  }, wait);
}

function choose(d) {
  index = (index + d + RIDDIMS.length) % RIDDIMS.length;
  riddim = RIDDIMS[index];
  flick(d); home(-Infinity);
  live.textContent = `Riddim ${riddim.name}`;
}

async function askCamera() {
  sound.unlock();
  if (head.stream) return play();
  const mine = { title: 'Autorise la caméra', text: 'Elle sert seulement à voir de quel côté tu regardes.' };
  show(mine);
  try {
    await head.open(inApp ? 9000 : 0);
    camera = true; modelError = false;
    head.load().catch((e) => { console.error(e); modelError = true; });
    play();
  } catch (e) {
    console.warn(e);
    head.close();
    blocked();
  }
}

function blocked() {
  const without = { label: 'Sans caméra', action: () => { camera = false; play(); } };
  show(inApp
    ? { title: 'Caméra bloquée', text: "L'appli où tu es bloque la caméra. Ouvre cette page dans Safari ou Chrome.", rows: [{ label: 'Copier le lien', action: copy }, without] }
    : { title: 'Caméra bloquée', text: 'Autorise la caméra pour ce site dans les réglages de ton navigateur, puis réessaie.', rows: [{ label: 'Réessayer', action: askCamera }, without] });
}

async function copy() {
  try { await navigator.clipboard.writeText(location.href); view.rows[0].label = live.textContent = 'Lien copié'; }
  catch { view.rows[0].label = location.host; }
  paint();
}

/* ---------- Lecture ---------- */

async function play() {
  sound.unlock();
  const loading = { text: 'Chargement' };
  show(loading);
  // Piste 0 : l'instru, puis les versions de gauche, puis celles de droite.
  tracks = [{ audio: riddim.audio }, ...riddim.left, ...riddim.right];
  try {
    riddim.buffers ??= await sound.load(tracks.map((t) => t.audio || `${t.src}.mp3`));
  } catch (e) {
    console.error(e);
    return show({ title: 'Le son ne se charge pas', text: 'Vérifie ta connexion, puis réessaie.', rows: [{ label: 'Réessayer', action: play }, { label: 'Retour', action: () => home() }] });
  }
  for (const t of tracks) {
    if (!t.src || t.video) continue;
    t.video = Object.assign(document.createElement('video'), { muted: true, loop: true, playsInline: true, preload: 'auto', src: `${t.src}.mp4` });
    t.video.load();
  }
  sound.start(riddim.buffers, riddim.loop);
  playing = true; channel = 0; picks = { [-1]: -1, 1: -1 };
  tv.lightTo = 1; tv.clip = null;
  flick();
  if (camera) { head.calibrate(); say('Regarde la télé'); }
  else invite();
}

function say(big, sub, ms = Infinity) {
  // La vue ne change que de texte : on garde le bouton Menu en place.
  const next = { corner: 'Menu', leave, big, sub };
  if (view.corner) { view = next; tv.textAlpha = 1; paint(); } else show(next);
  fadeAt = performance.now() + ms;
  live.textContent = [big, sub].filter(Boolean).join(', ');
}

// Tête au centre : on indique quoi faire et qui on va entendre de chaque côté.
function invite() {
  const next = (side, list) => list[(picks[side] + 1) % list.length].artist;
  view = {
    corner: 'Menu', leave,
    now: `${riddim.name}, l'instru`,
    ask: `${camera ? 'Tourne la tête' : 'Touche un côté'} pour entendre`,
    sides: [['À gauche', next(-1, riddim.left)], ['À droite', next(1, riddim.right)]],
  };
  show(view, 0.35);
  live.textContent = [view.now, view.ask, ...view.sides.map((s) => s.join(' '))].join('. ');
}

const current = () => (!channel ? 0 : channel < 0 ? 1 + picks[-1] : 1 + riddim.left.length + picks[1]);

function go(to) {
  if (!playing || to === channel) return;
  const dir = Math.sign(to - channel);
  channel = to;
  if (to) picks[to] = (picks[to] + 1) % (to < 0 ? riddim.left : riddim.right).length;
  flick(dir);
  const t = tracks[current()];
  sound.zap(current());
  tracks.forEach((o) => { if (o !== t) o.video?.pause(); });
  if (t.video) {
    // Le clip reprend là où en est le son.
    t.video.currentTime = Math.min(sound.position + 0.06, (t.video.duration || 99) - 0.1);
    t.video.play().catch(() => {});
  }
  tv.clip = t.video || null;
  if (to) say(t.artist, t.title); else invite();
}
const step = (d) => go(Math.max(-1, Math.min(1, channel + d)));

function leave() {
  sound.stop();
  tracks.forEach((t) => t.video?.pause());
  flick(-1); home();
}

/* ---------- Tête ---------- */

function follow(now) {
  if (modelError) {
    camera = false; head.close();
    return say('Touche un côté', 'Le suivi de la tête ne marche pas ici');
  }
  if (!head.model) return;
  const was = head.ready;
  head.update(now);
  if (!head.ready) {
    const lost = view.big === 'Montre ton visage';
    if (now - head.seen > 3500 && !lost) say('Montre ton visage', 'La caméra ne te voit pas');
    else if (now - head.seen < 200 && lost) say('Regarde la télé');
    return;
  }
  if (!was) invite();
  if (now - head.seen > 5000) { go(0); return head.calibrate(); }

  const side = head.yaw > 0 ? -1 : 1, angle = Math.abs(head.yaw);
  if (!channel && angle > HEAD.enter) go(side);
  else if (channel && (angle < HEAD.exit || side !== channel)) go(0);

  // Plus on approche du point de zap, plus l'image se brouille.
  const near = channel ? (HEAD.enter - angle) / (HEAD.enter - HEAD.exit) : angle / HEAD.enter;
  tv.lean = Math.max(0, Math.min(1, (near - 0.35) / 0.65)) * (channel || side);
  tv.headX = head.x;
  sound.setLean(Math.abs(tv.lean));
}

/* ---------- Boucle ---------- */

let last = 0;
function tick(now) {
  requestAnimationFrame(tick);
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  if (age < Screen.length) { age += dt; paint(); }
  if (playing && camera) follow(now);
  if (view.big && now > fadeAt) { view = { corner: 'Menu', leave }; fadeAt = Infinity; paint(); }
  tv.render(dt, now / 1000, playing ? sound.levels() : null);
}

/* ---------- Doigt, souris, clavier ---------- */

let down = null;
$('tv').addEventListener('pointerdown', (e) => { down = e.clientX; });
$('tv').addEventListener('pointerup', (e) => {
  if (down === null || !playing) return;
  const dx = e.clientX - down;
  down = null;
  step(Math.abs(dx) > 40 ? Math.sign(dx) : e.clientX < innerWidth / 2 ? -1 : 1);
});
addEventListener('keydown', (e) => {
  const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
  if (playing) { if (d) step(d); else if (e.key === 'Escape') leave(); }
  else if (d && view.many) choose(d);
});
addEventListener('resize', () => { tv.resize(); paint(); });

/* ---------- Démarrage ---------- */

async function boot() {
  try {
    await Promise.all([document.fonts.load("400 12px 'Departure Mono'"), document.fonts.load('600 40px Montserrat')]);
    tv = new TV($('tv'), calm);
    tv.color = CLIP_COLOR;
    screen.calm = calm;
    home(1.3); // la télé s'allume d'abord, vide
    requestAnimationFrame(tick);
  } catch (e) {
    console.error(e);
    document.body.append(Object.assign(document.createElement('p'), { className: 'fail', textContent: "La télé ne peut pas s'allumer ici. Mets ton navigateur à jour ou essaie sur un autre appareil." }));
  }
}
boot();
