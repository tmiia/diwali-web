// Suivi de la tête avec MediaPipe. Tout se passe dans le navigateur, aucune image n'est envoyée.
import loader from '@mediapipe/tasks-vision/wasm/vision_wasm_internal.js?url';
import binary from '@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm?url';

const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

export class Head {
  yaw = 0;      // degrés par rapport au centre, positif = tête tournée vers sa gauche
  x = 0;        // position du visage, de -1 à 1, en miroir
  seen = 0;     // dernier instant où un visage a été vu
  ready = false;
  #base = null;
  #samples = [];

  async open(timeout = 0) {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('Caméra indisponible');
    const ask = navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } });
    // Dans certaines applis, la demande reste sans réponse.
    const late = timeout && new Promise((_, no) => setTimeout(() => no(new Error('timeout')), timeout));
    try {
      this.stream = await (late ? Promise.race([ask, late]) : ask);
    } catch (e) {
      ask.then((s) => s.getTracks().forEach((t) => t.stop()), () => {});
      throw e;
    }
    this.video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, srcObject: this.stream });
    await this.video.play();
  }

  async load() {
    if (this.model) return;
    const { FaceLandmarker } = await import('@mediapipe/tasks-vision');
    const make = (delegate) => FaceLandmarker.createFromOptions(
      { wasmLoaderPath: loader, wasmBinaryPath: binary },
      { baseOptions: { modelAssetPath: MODEL, delegate }, runningMode: 'VIDEO', numFaces: 1 },
    );
    this.model = await make('GPU').catch(() => make('CPU'));
  }

  // La position de départ devient le centre, même si le téléphone est posé de côté.
  calibrate() {
    this.#base = null; this.#samples = [];
    this.ready = false; this.yaw = 0; this.seen = performance.now();
  }

  update(now) {
    const v = this.video;
    if (!this.model || !v || v.readyState < 2 || v.currentTime === this.last) return;
    this.last = v.currentTime;
    const p = this.model.detectForVideo(v, now).faceLandmarks[0];
    if (!p) return;
    this.seen = now;
    // 234 et 454 : les deux bords du visage. Leur écart de profondeur donne la rotation.
    const a = p[234], b = p[454];
    const flat = Math.hypot(b.x - a.x, ((b.y - a.y) * v.videoHeight) / v.videoWidth);
    const raw = (Math.atan2(b.z - a.z, flat) * 180) / Math.PI;
    this.x += (1 - (a.x + b.x) - this.x) * 0.2;
    if (this.#base === null) {
      this.#samples.push(raw);
      if (this.#samples.length < 14) return;
      this.#base = Math.max(-25, Math.min(25, this.#samples.sort((m, n) => m - n)[7]));
      this.ready = true;
    }
    this.yaw += (raw - this.#base - this.yaw) * 0.5;
  }

  close() {
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = this.video = null;
    this.x = this.yaw = 0;
    this.ready = false;
  }
}
