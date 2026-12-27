export const vertex = `#version 300 es
in vec2 p; out vec2 vUv;
void main(){ vUv = p * .5 + .5; gl_Position = vec4(p, 0., 1.); }`;

const head = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float soft(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
`;

// 1. Le signal : ce qui passe à l'antenne, avec ses défauts de réception.
export const signal = head + `
uniform sampler2D tText, tClip;
uniform vec2 uSize;        // taille du tube en px CSS
uniform float uTime, uZap, uDir, uLean, uBass, uLevel, uLight, uClip, uClipAspect, uColor, uCalm, uText;

float snow(vec2 p){
  float f = floor(uTime * mix(25., 5., uCalm));
  vec2 g = p * uSize;
  float a = hash(floor(g / vec2(9., 2.)) + f * vec2(17., 9.));
  float b = hash(floor(g / vec2(34., 2.)) + f * vec2(5., 31.));
  return a * .55 + b * .45;
}
vec3 neutral(vec2 p){
  vec2 c = (p - .5) * uSize / min(uSize.x, uSize.y);
  float r = length(c * vec2(.8, 1.));
  // Le tube gonfle avec la basse, comme une membrane.
  float swell = uBass * .20 * exp(-r * r * 7.);
  vec2 q = .5 + (p - .5) * (1. - swell);
  vec2 g = q * uSize;
  float weave = (.76 + .24 * cos(g.y * 6.2832 / 11.)) * (.86 + .14 * cos(g.x * 6.2832 / 11.));
  float band = smoothstep(.13, 0., abs(fract(p.y * .8 + uTime * .06) - .5));
  float l = (.40 + (snow(q) - .5) * .62) * weave * (1. - band * .28);
  float light = .16 + (1.25 + uBass * .75) * exp(-r * r * (5.2 - uBass * 1.6)) + .22 * exp(-r * 1.6);
  // Plus sombre en haut et en bas, là où se trouve le texte.
  float calm = 1. - .74 * smoothstep(.36, .10, p.y) - .55 * smoothstep(.78, .92, p.y);
  return vec3(l * light * uLight * calm);
}
vec3 clip(vec2 p){
  float k = uClipAspect / (uSize.x / uSize.y);
  vec2 q = p - .5;
  if (k > 1.) q.x /= k; else q.y *= k;
  vec3 c = texture(tClip, vec2(q.x, -q.y) + .5).rgb;
  float g = dot(c, vec3(.3, .59, .11));
  g = smoothstep(-.02, .96, g);
  c = mix(vec3(g), c, uColor) * .84;
  // Bas et coin du menu assombris, pour que le texte reste lisible sur les plans clairs.
  c *= 1. - .72 * smoothstep(.34, .06, p.y) - .62 * smoothstep(.42, .0, length((p - vec2(0., 1.)) * vec2(1., .9) * uSize / min(uSize.x, uSize.y)));
  return c + (snow(p) - .5) * .07;
}
vec3 air(vec2 p){ return uClip > .5 ? clip(p) : neutral(p); }

void main(){
  vec2 p = vUv;
  float z = uZap, L = abs(uLean);
  float row = floor(p.y * uSize.y / 3.);
  float t = floor(uTime * 30.);
  // Zapping : l'image s'écrase, déchire et défile, puis se recale.
  p.y = .5 + (p.y - .5) * (1. + pow(z, 6.) * 14.);
  float gone = step(.5, abs(p.y - .5));
  p.x += (hash(vec2(floor(row / 4.), t)) - .5) * z * z * .45 + uDir * z * z * .2;
  p.x += (soft(vec2(row * .07, uTime * 9.)) - .5) * (L * L * .10 + z * .16);
  float roll = z < .8 ? z * z * .8 : 0.;
  p.y = fract(p.y + roll);
  vec2 still = p;
  p.x += (hash(vec2(row, t)) - .5) * .0014;
  vec3 col = air(p);
  // Image fantôme, comme une antenne mal réglée.
  col = mix(col, air(p + vec2(.03 + z * .05, 0.)), .35 * max(z, L * L));
  float n = snow(vUv + .37);
  float dirt = clamp(z * 1.5 - .3, 0., 1.) + L * L * .4 * step(.45, soft(vec2(uTime * 6., row * .04)));
  col = mix(col, vec3(n * n * .8), clamp(dirt, 0., 1.));
  col *= 1. - gone;
  col += pow(z, 6.) * exp(-abs(vUv.y - .5) * 60.) * .8;
  vec4 w = texture(tText, still) * uText * (1. - clamp(z * 1.5 - .3, 0., 1.));
  col = col * (1. - w.a) + w.rgb;
  o = vec4(clamp(col, 0., 1.), 1.);
}`;

// 2. La télé : verre bombé, lignes, halo, cadre.
export const tube = head + `
uniform sampler2D tMap;
uniform vec2 uRes, uHalf, uBow;   // en px réels
uniform float uDpr, uPower, uHeadX, uRound, uTime;

void main(){
  vec2 px = vUv * uRes - uRes * .5;
  vec2 c = px / uHalf;
  vec2 d = c * (1. + uBow * c.yx * c.yx);
  vec2 e = abs(d) * uHalf - uHalf + uRound;
  float sd = length(max(e, 0.)) + min(max(e.x, e.y), 0.) - uRound;
  vec2 uv = d * .5 + .5;
  float M = min(uHalf.x, uHalf.y);
  vec3 col;

  // Allumage : une ligne qui s'ouvre.
  float open = smoothstep(.2, 1., uPower);
  vec2 u = vec2(uv.x, .5 + (uv.y - .5) / max(open, .004));
  float on = step(abs(u.y - .5), .5) * step(abs(uv.x - .5), .5 * smoothstep(0., .2, uPower) + .001);

  if (sd < 1.) {
    col = texture(tMap, u).rgb;
    float lum = dot(col, vec3(.333));
    vec3 halo = textureLod(tMap, u, 3.6).rgb * .55 + textureLod(tMap, u, 5.6).rgb * .45;
    vec2 g = uv * uHalf * 2. / uDpr;
    float line = .5 + .5 * cos(g.y * 6.2832 / 3.);
    float slot = .5 + .5 * cos(g.x * 6.2832 / 3.);
    col *= mix(.62 + .52 * line, 1.04, lum * .5) * mix(.90 + .16 * slot, 1., lum * .6);
    col = (col * 1.06 + halo * .24) * on * (1. + (1. - open) * 1.4);
    col *= 1. + .014 * sin(uTime * 50.);
    // Le verre s'assombrit en tournant vers les bords.
    vec2 k = c * c;
    col *= 1. - .30 * dot(k, k);
    col *= mix(.4, 1., smoothstep(0., -M * .06, sd));
    // Reflets de la pièce : ils glissent quand la tête bouge.
    vec2 w = px / M - vec2(uHeadX * .10, 0.);
    float win = smoothstep(.30, .0, abs(w.x + w.y * .22 - .52 * uHalf.x / M) - .10) * smoothstep(-.25, .75, w.y * M / uHalf.y);
    float top = exp(-pow((c.y - .90 + c.x * c.x * .05) * 16., 2.)) * smoothstep(1., .2, abs(c.x));
    col += win * .032 + top * .045 + .016;
    col *= smoothstep(1., -1., sd);
  } else {
    float s = clamp(sd / (M * .016 + 2. * uDpr), 0., 1.);
    // Pente intérieure : plastique brillant qui renvoie l'image.
    vec2 m = 1. - abs(1. - abs(uv));
    vec3 r = textureLod(tMap, clamp(m, .02, .98), 4.).rgb * on;
    vec2 n = normalize(c * vec2(1., 1.) + 1e-4);
    col = r * .26 * pow(1. - s, 2.4) + .014 + .05 * s * s * (.55 - .45 * n.y);
    // Façade : plastique mat, à peine éclairé.
    float face = smoothstep(.93, 1., s);
    float grain = hash(floor(px / uDpr)) - .5;
    vec3 shell = vec3(.062 + .040 * vUv.y + grain * .014) + textureLod(tMap, vec2(.5), 9.).rgb * .05;
    col = mix(col, shell, face);
    col += exp(-pow((s - .955) * 26., 2.)) * (.16 + .12 * n.y) * step(s, .9999);
  }
  o = vec4(col + (hash(gl_FragCoord.xy + uTime) - .5) / 200., 1.);
}`;
