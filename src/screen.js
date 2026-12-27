// Dessine le texte de l'écran sur un canvas, que la télé affiche ensuite dans le tube.
const WHITE = '#f2f2f2', GREY = '#b4b4b4', BLACK = '#0a0a0a';
const MONO = "'Departure Mono', monospace";
const TITLE = "600 SIZEpx Montserrat, Helvetica, Arial, sans-serif";
const TIGHT = -0.055; // resserrement des capitales, en proportion du corps

// Apparition des textes, en secondes.
const FADE = 1.1;      // durée du fondu du titre
const RISE = 0.9;      // durée de la montée d'une ligne
const STAGGER = 0.13;  // décalage entre deux lignes
const AFTER = 0.7;     // attente entre le titre et la première ligne

const ease = (v) => 1 - (1 - Math.min(1, Math.max(0, v))) ** 4;

export class Screen {
  // Temps total avant que tout soit en place.
  static length = FADE + AFTER + STAGGER * 8 + RISE;

  canvas = document.createElement('canvas');
  g = this.canvas.getContext('2d');

  #mono(size) { this.g.font = `400 ${size}px ${MONO}`; }

  // Capitales resserrées, lettre par lettre : letterSpacing n'existe pas partout sur canvas.
  #caps(text, size) {
    const g = this.g, t = text.toLocaleUpperCase('fr');
    g.font = TITLE.replace('SIZE', size);
    let at = 0;
    const glyphs = [...t].map((c, i) => {
      const x = at, next = t[i + 1];
      at += next ? g.measureText(c + next).width - g.measureText(next).width + size * TIGHT : g.measureText(c).width;
      return [c, x];
    });
    return { width: at, draw: (x, y) => glyphs.forEach(([c, dx]) => g.fillText(c, x + dx, y)) };
  }

  #lines(text, fits) {
    const out = [''];
    for (const word of text.split(' ')) {
      const next = out.at(-1) ? `${out.at(-1)} ${word}` : word;
      if (out.at(-1) && !fits(next)) out.push(word); else out[out.length - 1] = next;
    }
    return out;
  }

  // Une ligne qui monte derrière un cache. n : son rang dans la cascade.
  #rise(n, top, height, draw) {
    const e = ease((this.age - n * STAGGER) / RISE), g = this.g;
    if (e <= 0) return;
    if (e >= 1) return draw();
    g.save();
    g.beginPath(); g.rect(0, top, this.canvas.width, height); g.clip();
    g.globalAlpha = e;
    if (!this.calm) g.translate(0, (1 - e) * height);
    draw();
    g.restore();
  }

  // view : { hero, credit, many, title, text, note, rows, corner, now, ask, sides, big, sub }
  // Renvoie les zones cliquables : boutons, puis flèches, puis coin.
  // age : secondes depuis l'arrivée de l'écran, pour animer l'apparition.
  draw(tv, view, active = -1, age = Infinity) {
    this.age = age - (view.hero ? AFTER : 0);
    let n = 0;
    const g = this.g, W = tv.width, H = tv.height, tall = H > W;
    this.canvas.width = tv.mapW; this.canvas.height = tv.mapH;
    g.setTransform(tv.mapW / W, 0, 0, tv.mapH / H, 0, 0);
    g.textBaseline = 'alphabetic'; g.textAlign = 'left';

    const px = tv.mapW / W, rows = view.rows || [], boxes = [];
    const body = tall ? 12 : W > 1500 ? 14 : 12, lh = body * 1.3;
    const x = Math.max(30, W * 0.06), y = Math.max(34, H * (tall ? 0.06 : 0.09));
    const wide = (s) => { this.#mono(body); return g.measureText(s).width; };

    // Boutons sur une ligne, en bas : à gauche sur téléphone, à droite sinon.
    const pad = 14, rowH = body * 2.6, total = rows.reduce((n, r) => n + wide(r.label) + pad * 2, 0);
    let bx = tall ? x : W - x - total;
    const by = H - y - rowH;

    let bottom = rows.length ? by : H - y, heroY = H / 2;
    if (view.text || view.title) {
      const room = Math.min(W - x * 2 - (tall ? 0 : total + 40), body * 22);
      const fits = (s) => wide(s) <= room;
      const main = view.text ? this.#lines(view.text, fits) : [], note = view.note ? this.#lines(view.note, fits) : [];
      let ty = (tall && rows.length ? by - 20 : H - y - (rows.length ? rowH / 2 - body * 0.36 : 0)) - (main.length + note.length - 1) * lh;
      bottom = Math.min(bottom, ty - lh);
      g.fillStyle = WHITE;
      if (view.title) {
        const at = ty - lh * 1.4, word = this.#caps(view.title, body * 1.7);
        this.#rise(n++, at - body * 1.8, body * 2.3, () => word.draw(x, at));
      }
      this.#mono(body);
      for (const l of [...main, ...note]) {
        g.fillStyle = n - (view.title ? 1 : 0) < main.length ? WHITE : GREY;
        const at = ty;
        this.#rise(n++, at - lh * 0.8, lh * 1.1, () => g.fillText(l, x, at));
        ty += lh;
      }
    }

    if (view.hero) {
      const free = bottom - y;
      let size = Math.min(W * (tall ? 0.2 : 0.1), 150, free * 0.42);
      const room = W - x * 2 - (view.many ? 60 : 0), w = this.#caps(view.hero, size).width;
      if (w > room) size *= room / w;
      const word = this.#caps(view.hero, size);
      heroY = Math.min(H * (tall ? 0.46 : 0.49), y + free * 0.5);
      const fade = (d) => { const v = Math.min(1, Math.max(0, (age - d) / FADE)); return v * v * (3 - 2 * v); };
      g.fillStyle = WHITE; g.globalAlpha = fade(0);
      word.draw((W - word.width) / 2, heroY + size * 0.35);
      const under = heroY + size * 0.35 + body * 1.8;
      if (under < bottom) { g.globalAlpha = fade(0.35); g.fillStyle = GREY; g.fillText(view.credit, (W - wide(view.credit)) / 2, under); }
      g.globalAlpha = 1;
    }

    rows.forEach((r, i) => {
      const w = wide(r.label) + pad * 2, on = active < 0 || active >= rows.length ? i === 0 : i === active;
      const left = bx;
      this.#rise(n++, by, rowH, () => {
        g.fillStyle = WHITE;
        if (on) g.fillRect(left, by, w, rowH);
        g.fillStyle = on ? BLACK : WHITE;
        g.fillText(r.label, left + pad, by + rowH / 2 + body * 0.36);
      });
      boxes.push({ x: bx, y: by + rowH / 2 - 23, w, h: 46 });
      bx += w;
    });

    if (view.many) for (const s of [-1, 1]) {
      const cx = s < 0 ? x + 6 : W - x - 6, k = boxes.length === active ? 8 : 6;
      g.globalAlpha = ease((this.age - n * STAGGER) / RISE);
      g.strokeStyle = WHITE; g.lineWidth = 1.5; g.beginPath();
      g.moveTo(cx - s * k * 0.5, heroY - k); g.lineTo(cx + s * k * 0.5, heroY); g.lineTo(cx - s * k * 0.5, heroY + k); g.stroke();
      g.globalAlpha = 1;
      boxes.push({ x: cx - 24, y: heroY - 30, w: 48, h: 60 });
    }

    if (view.corner) {
      const w = wide(view.corner), on = boxes.length === active;
      g.fillStyle = WHITE;
      if (on) g.fillRect(x - 8, y - 6, w + 16, body * 2);
      g.fillStyle = on ? BLACK : WHITE;
      if (!on) { g.shadowColor = '#000'; g.shadowBlur = 6 * px; }
      for (let i = 0; i < (on ? 1 : 3); i++) g.fillText(view.corner, x, y + body); // ombre renforcée
      g.shadowBlur = 0;
      boxes.push({ x: x - 14, y: y - 16, w: w + 28, h: 48 });
    }

    // Ce qu'on entend, en face du menu.
    if (view.now) { g.fillStyle = GREY; g.fillText(view.now, W - x - wide(view.now), y + body); }

    // Consigne en bas, puis qui on entend de chaque côté.
    if (view.sides) {
      const col = tall ? (W - x * 2 - 24) / 2 : body * 24;
      const blocks = view.sides.map((s) => s.map((t) => this.#lines(t, (l) => wide(l) <= col)));
      const count = Math.max(...blocks.map((b) => b.flat().length));
      const top = H - y - (count - 1) * lh - lh * 1.5;
      g.shadowColor = '#000'; g.shadowBlur = 8 * px;
      this.#rise(0, top - lh * 0.8, lh * 1.1, () => { g.fillStyle = WHITE; g.fillText(view.ask, (W - wide(view.ask)) / 2, top); });
      blocks.forEach(([ask, who], side) => [...ask, ...who].forEach((l, i) => {
        const at = H - y - (count - 1 - i) * lh, left = side ? W - x - wide(l) : x;
        this.#rise(1 + i + side, at - lh * 0.8, lh * 1.1, () => { g.fillStyle = i < ask.length ? GREY : WHITE; g.fillText(l, left, at); });
      }));
      g.shadowBlur = 0;
    }

    if (view.big) {
      const size = tall ? 24 : Math.max(24, Math.min(38, W / 38));
      const names = this.#lines(view.big, (s) => this.#caps(s, size).width <= W - x * 2);
      const base = H - y - (view.sub ? body * 1.35 : 0);
      g.fillStyle = WHITE; g.shadowColor = '#000'; g.shadowBlur = 10 * px;
      names.forEach((l, i) => this.#caps(l, size).draw(x, base - (names.length - 1 - i) * size * 0.94));
      if (view.sub) { this.#mono(body); g.fillText(view.sub, x, H - y); }
      g.shadowBlur = 0;
    }
    tv.setText(this.canvas);
    return boxes;
  }
}
