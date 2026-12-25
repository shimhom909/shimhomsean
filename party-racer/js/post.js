// 後製光影（WebGL）：把 2D 畫布當成一張貼圖，再疊上
//   色彩分級（更鮮豔、亮部偏暖、暗部偏冷）、泛光（亮的彩漆會發光）、
//   陽光方向光、慢慢飄過的雲影、暗角。
// 用法：const post = attachPost(canvas, { look: 'sunny' }); 每一幀畫完 2D 後呼叫 post.render(now)
// 不支援 WebGL、太慢（自動關）或網址有 ?fx=0 時，回傳 null 或自己關掉，畫面退回原本的 2D 畫布。
// 網址 ?fx=1 會強制開著（不會因為太慢自動關）。

const LOOKS = {
  // vib 鮮豔度 con 對比 sun 陽光強度 bloom 泛光 cloud 雲影 vig 暗角
  sunny: { sat: 1.18, vib: 0.35, con: 0.28, sun: 0.1, bloom: 0.75, cloud: 0.1, vig: 0.26, warm: [1.04, 1.01, 0.95], cool: [0.82, 0.9, 1.12], sunDir: [0.7, 0.42] },
  dusk: { sat: 1.15, vib: 0.32, con: 0.28, sun: 0.14, bloom: 0.85, cloud: 0.06, vig: 0.34, warm: [1.1, 0.99, 0.86], cool: [0.8, 0.85, 1.15], sunDir: [0.8, 0.3] },
  jungle: { sat: 1.16, vib: 0.35, con: 0.3, sun: 0.12, bloom: 0.6, cloud: 0.18, vig: 0.34, warm: [1.05, 1.03, 0.9], cool: [0.8, 0.95, 1.06], sunDir: [0.6, 0.5] },
  gym: { sat: 1.14, vib: 0.3, con: 0.24, sun: 0.06, bloom: 0.7, cloud: 0.0, vig: 0.3, warm: [1.06, 1.01, 0.92], cool: [0.84, 0.9, 1.1], sunDir: [0.5, 0.2] },
  arena: { sat: 1.16, vib: 0.32, con: 0.3, sun: 0.0, bloom: 1.05, cloud: 0.0, vig: 0.46, warm: [1.06, 0.99, 0.94], cool: [0.78, 0.84, 1.2], sunDir: [0.5, 0.1] },
  night: { sat: 1.12, vib: 0.3, con: 0.22, sun: 0.04, bloom: 1.0, cloud: 0.0, vig: 0.42, warm: [1.04, 1.0, 0.96], cool: [0.78, 0.86, 1.18], sunDir: [0.5, 0.5] },
};

const VERT = `
attribute vec2 p;
varying vec2 uv;
void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

// 取出亮的地方（越鮮豔、越亮越多；白色只算一點，免得地板整片發白）
const BRIGHT = `
precision mediump float;
varying vec2 uv;
uniform sampler2D src;
void main() {
  vec3 c = texture2D(src, uv).rgb;
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float sat = mx > 0.0 ? (mx - mn) / mx : 0.0;
  float w = smoothstep(0.55, 1.0, mx) * (0.12 + 0.88 * smoothstep(0.25, 0.8, sat));
  gl_FragColor = vec4(c * w, 1.0);
}`;

const BLUR = `
precision mediump float;
varying vec2 uv;
uniform sampler2D src;
uniform vec2 dir;
void main() {
  vec3 s = texture2D(src, uv).rgb * 0.2270;
  s += (texture2D(src, uv + dir * 1.3846).rgb + texture2D(src, uv - dir * 1.3846).rgb) * 0.3162;
  s += (texture2D(src, uv + dir * 3.2308).rgb + texture2D(src, uv - dir * 3.2308).rgb) * 0.0703;
  gl_FragColor = vec4(s, 1.0);
}`;

const FINAL = `
precision mediump float;
varying vec2 uv;
uniform sampler2D src, glow;
uniform float sat, vib, con, sun, bloom, cloud, vig, time, aspect;
uniform vec3 warm, cool;
uniform vec2 sunDir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec3 c = texture2D(src, uv).rgb;
  vec2 p = vec2(uv.x, 1.0 - uv.y);                       // 左上角是原點
  // 鮮豔度：本來就很鮮豔的少加一點，灰灰的多加一點
  float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b));
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, sat + vib * (1.0 - (mx - mn)) * step(0.06, mx - mn));
  c = clamp(c, 0.0, 1.0);
  // 對比（S 曲線）
  c = mix(c, c * c * (3.0 - 2.0 * c), con);
  // 亮部暖、暗部冷
  float L = dot(c, vec3(0.299, 0.587, 0.114));
  c *= mix(cool, warm, smoothstep(0.08, 0.85, L));
  // 陽光：從左上照過來，越靠近越亮越暖
  float s = 1.0 - clamp(dot(p, normalize(sunDir)) * 0.95, 0.0, 1.0);
  c *= 1.0 + sun * (s - 0.45) * 2.0 * vec3(1.03, 1.0, 0.92);
  // 雲影：很大、很淡、慢慢飄
  if (cloud > 0.0) {
    vec2 q = vec2(p.x * aspect, p.y) * 1.6 + vec2(time * 0.018, time * 0.007);
    float n = noise(q) * 0.65 + noise(q * 2.3 + 7.0) * 0.35;
    float sh = smoothstep(0.52, 0.72, n);
    c *= 1.0 - cloud * sh * vec3(1.15, 1.0, 0.8);
  }
  // 泛光（螢幕混合，不會過曝）
  vec3 g = texture2D(glow, uv).rgb * bloom;
  c = 1.0 - (1.0 - c) * (1.0 - g);
  // 暗角（偏冷）
  vec2 d = (p - 0.5) * vec2(1.0, 0.85);
  float v = smoothstep(0.32, 0.82, length(d));
  c *= 1.0 - vig * v * vec3(1.0, 0.95, 0.82);
  gl_FragColor = vec4(c, 1.0);
}`;

function qs() {
  try { return new URLSearchParams(location.search).get('fx'); } catch { return null; }
}

export function attachPost(src, { look = 'sunny' } = {}) {
  const force = qs();
  if (force === '0') return null;
  const glc = document.createElement('canvas');
  glc.className = 'post-fx';
  glc.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';
  const gl = glc.getContext('webgl', { alpha: false, antialias: false, premultipliedAlpha: false, powerPreference: 'high-performance' });
  if (!gl) return null;

  const sh = (type, code) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, code); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const prog = (frag) => {
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, frag));
    gl.bindAttribLocation(pr, 0, 'p');
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    const u = {};
    const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const a = gl.getActiveUniform(pr, i); u[a.name] = gl.getUniformLocation(pr, a.name); }
    return { pr, u };
  };
  let P;
  try { P = { bright: prog(BRIGHT), blur: prog(BLUR), final: prog(FINAL) }; } catch (e) { console.warn('post fx off:', e.message); return null; }

  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const tex = () => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  const srcTex = tex();
  const lo = [0, 1].map(() => { const t = tex(); const fb = gl.createFramebuffer(); return { t, fb }; });
  let W = 0, H = 0, w = 0, h = 0;
  function size() {
    if (src.width === W && src.height === H) return;
    W = glc.width = src.width; H = glc.height = src.height;
    w = Math.max(1, Math.round(W / 4)); h = Math.max(1, Math.round(H / 4));
    for (const L of lo) {
      gl.bindTexture(gl.TEXTURE_2D, L.t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, L.fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, L.t, 0);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  let cfg = LOOKS[look] || LOOKS.sunny;
  let on = true;
  src.after(glc);
  src.style.visibility = 'hidden';
  function off(why) {
    if (!on) return;
    on = false;
    glc.remove();
    src.style.visibility = '';
    if (why) console.info('post fx off:', why);
  }
  glc.addEventListener('webglcontextlost', () => off('context lost'));

  // 太慢就自動關（只算正常的幀間隔，切到背景那種大停頓不算）
  let lastT = 0, sum = 0, cnt = 0, slowFor = 0;
  function guard(now) {
    if (force === '1' || !lastT) { lastT = now; return; }
    const d = now - lastT; lastT = now;
    if (d > 250) return;
    sum += d; cnt++;
    if (cnt < 60) return;
    const avg = sum / cnt; sum = 0; cnt = 0;
    slowFor = avg > 40 ? slowFor + 1 : 0;              // 連續幾秒低於 25fps
    if (slowFor >= 3) off(`too slow (${avg.toFixed(0)}ms/frame)`);
  }

  const use = (p) => { gl.useProgram(p.pr); return p.u; };
  const draw = () => gl.drawArrays(gl.TRIANGLES, 0, 3);

  return {
    get on() { return on; },
    setLook(name) { cfg = LOOKS[name] || cfg; },
    off,
    render(now = performance.now()) {
      if (!on) return;
      guard(now);
      if (!on || !src.width || !src.height) return;
      size();
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
      // 1) 亮部 → 縮小 1/4
      gl.bindFramebuffer(gl.FRAMEBUFFER, lo[0].fb);
      gl.viewport(0, 0, w, h);
      let u = use(P.bright);
      gl.uniform1i(u.src, 0);
      draw();
      // 2) 模糊兩次（橫、直）×2，泛光比較寬
      u = use(P.blur);
      gl.uniform1i(u.src, 0);
      for (let k = 0; k < 2; k++) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, lo[1].fb);
        gl.bindTexture(gl.TEXTURE_2D, lo[0].t);
        gl.uniform2f(u.dir, (1 + k) / w, 0);
        draw();
        gl.bindFramebuffer(gl.FRAMEBUFFER, lo[0].fb);
        gl.bindTexture(gl.TEXTURE_2D, lo[1].t);
        gl.uniform2f(u.dir, 0, (1 + k) / h);
        draw();
      }
      // 3) 合成
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, W, H);
      u = use(P.final);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, srcTex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, lo[0].t);
      gl.uniform1i(u.src, 0); gl.uniform1i(u.glow, 1);
      for (const k of ['sat', 'vib', 'con', 'sun', 'bloom', 'cloud', 'vig']) gl.uniform1f(u[k], cfg[k]);
      gl.uniform3fv(u.warm, cfg.warm); gl.uniform3fv(u.cool, cfg.cool);
      gl.uniform2fv(u.sunDir, cfg.sunDir);
      gl.uniform1f(u.time, now / 1000);
      gl.uniform1f(u.aspect, W / H);
      draw();
      gl.activeTexture(gl.TEXTURE0);
    },
  };
}
