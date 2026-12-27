import { vertex, signal, tube } from './shaders.js';

const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export class TV {
  zap = 0; dir = 0; lean = 0; bass = 0; headX = 0; power = 0;
  light = 0.4; lightTo = 0.4; textAlpha = 1; clip = null; color = 0;

  constructor(canvas, calm) {
    this.canvas = canvas; this.calm = calm;
    const gl = (this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' }));
    if (!gl) throw new Error('WebGL2 indisponible');
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.signal = this.#program(signal);
    this.tube = this.#program(tube);
    this.text = this.#texture(); this.film = this.#texture(); this.map = this.#texture(true);
    this.fbo = gl.createFramebuffer();
    canvas.addEventListener('webglcontextlost', () => location.reload());
    this.resize();
  }

  #program(fragment) {
    const gl = this.gl, id = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
      gl.attachShader(id, s);
    }
    gl.bindAttribLocation(id, 0, 'p');
    gl.linkProgram(id);
    const u = {};
    for (let i = 0; i < gl.getProgramParameter(id, gl.ACTIVE_UNIFORMS); i++) {
      const { name, type } = gl.getActiveUniform(id, i), at = gl.getUniformLocation(id, name);
      u[name] = type === gl.FLOAT_VEC2 ? (v) => gl.uniform2f(at, ...v) : type === gl.SAMPLER_2D ? (v) => gl.uniform1i(at, v) : (v) => gl.uniform1f(at, v);
    }
    return { id, set: (values) => { for (const k in values) u[k]?.(values[k]); } };
  }

  #texture(mips) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    return t;
  }

  resize() {
    const gl = this.gl, w = innerWidth, h = innerHeight, short = Math.min(w, h);
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(w * this.dpr); this.canvas.height = Math.round(h * this.dpr);
    // Épaisseur du cadre autour du tube, en px.
    const edge = Math.max(4, Math.min(12, short * 0.012));
    this.width = w - edge * 2; this.height = h - edge * 2;
    const bow = Math.min(this.width, this.height) * 0.024;
    this.bow = [(bow * 2) / this.width, (bow * 2) / this.height];
    this.round = Math.min(this.width, this.height) * 0.065;
    this.mapW = Math.round(this.width * this.dpr); this.mapH = Math.round(this.height * this.dpr);
    gl.bindTexture(gl.TEXTURE_2D, this.map);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, this.mapW, this.mapH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.map, 0);
  }

  // Point du tube (px CSS) vers point de la page : l'inverse du bombé, pour placer les boutons.
  project(x, y) {
    const dx = (x / this.width) * 2 - 1, dy = (y / this.height) * 2 - 1;
    let cx = dx, cy = dy;
    for (let i = 0; i < 8; i++) [cx, cy] = [dx / (1 + this.bow[0] * cy * cy), dy / (1 + this.bow[1] * cx * cx)];
    return [innerWidth / 2 + (cx * this.width) / 2, innerHeight / 2 + (cy * this.height) / 2];
  }

  setText(canvas) {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.text);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  }

  render(dt, time, bins) {
    const gl = this.gl;
    const hit = bins ? Math.max(0, (bins[1] + bins[2]) / 510 - 0.45) / 0.55 : 0;
    this.bass = hit > this.bass ? damp(this.bass, hit, 40, dt) : damp(this.bass, hit, 9, dt);
    this.zap = Math.max(0, this.zap - dt / 0.45);
    this.power = Math.min(1, this.power + dt / 0.8);
    this.light = damp(this.light, this.lightTo, 5, dt);

    const film = this.clip?.readyState >= 2;
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.film);
    if (film) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, this.clip);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.text);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.mapW, this.mapH);
    gl.useProgram(this.signal.id);
    this.signal.set({
      tText: 0, tClip: 1, uSize: [this.width, this.height], uTime: time % 600,
      uZap: this.calm ? Math.min(this.zap, 0.5) : this.zap, uDir: this.dir, uLean: this.lean,
      uBass: this.calm ? 0 : this.bass, uLight: this.light, uText: this.textAlpha,
      uClip: film ? 1 : 0, uClipAspect: film ? this.clip.videoWidth / this.clip.videoHeight : 1,
      uColor: this.color, uCalm: this.calm ? 1 : 0,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindTexture(gl.TEXTURE_2D, this.map);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(this.tube.id);
    this.tube.set({
      tMap: 0, uRes: [this.canvas.width, this.canvas.height], uHalf: [(this.width * this.dpr) / 2, (this.height * this.dpr) / 2],
      uBow: this.bow, uDpr: this.dpr, uPower: this.power, uHeadX: this.headX, uRound: this.round * this.dpr, uTime: this.calm ? 0 : time % 600,
    });
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
