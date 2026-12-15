/* blkstudio — humo rojo que sigue al mouse.
   Simulación de fluidos en WebGL (advección, vorticidad y presión) dibujada detrás del contenido.
   Solo en compu (mouse) y si no está activado "reducir movimiento". */
(() => {
  if (!matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Colores del humo (RGB 0–1): rojo sangre, bordó, brasa y vino
  const PALETTE = [[0.84, 0.04, 0.09], [0.46, 0.01, 0.05], [0.78, 0.1, 0.05], [0.56, 0.02, 0.17]];
  const CFG = {
    simRes: 128, dyeRes: 720, pressureIters: 20, curl: 8,
    velDiss: 0.6, dyeDiss: 1.4, pressure: 0.8,
    radius: 0.3, force: 3800, intensity: 0.075, idle: 6, // segundos sin mover el mouse hasta frenar
  };

  const canvas = document.createElement('canvas');
  canvas.className = 'smoke';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.prepend(canvas);

  const opts = { alpha: false, depth: false, stencil: false, antialias: false, preserveDrawingBuffer: false, powerPreference: 'low-power' };
  let gl = canvas.getContext('webgl2', opts);
  const gl2 = !!gl;
  if (!gl) gl = canvas.getContext('webgl', opts);
  if (!gl) { canvas.remove(); return; }

  let HALF, linear = true;
  if (gl2) { gl.getExtension('EXT_color_buffer_float'); HALF = gl.HALF_FLOAT; }
  else {
    const hf = gl.getExtension('OES_texture_half_float');
    HALF = hf && hf.HALF_FLOAT_OES;
    linear = !!gl.getExtension('OES_texture_half_float_linear');
  }
  if (!HALF) { canvas.remove(); return; }
  const FILTER = linear ? gl.LINEAR : gl.NEAREST;

  function renderable(internal, format) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, 4, 4, 0, format, HALF, null);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.deleteFramebuffer(f);
    gl.deleteTexture(t);
    return ok;
  }
  const RGBA = gl2 ? [gl.RGBA16F, gl.RGBA] : [gl.RGBA, gl.RGBA];
  if (!renderable(...RGBA)) { canvas.remove(); return; }
  const RG = gl2 && renderable(gl.RG16F, gl.RG) ? [gl.RG16F, gl.RG] : RGBA;
  const R = gl2 && renderable(gl.R16F, gl.RED) ? [gl.R16F, gl.RED] : RGBA;

  /* ---------- shaders ---------- */
  const VERT = `precision highp float;
attribute vec2 aPosition;
varying vec2 vUv, vL, vR, vT, vB;
uniform vec2 texelSize;
void main () {
  vUv = aPosition * 0.5 + 0.5;
  vL = vUv - vec2(texelSize.x, 0.0); vR = vUv + vec2(texelSize.x, 0.0);
  vT = vUv + vec2(0.0, texelSize.y); vB = vUv - vec2(0.0, texelSize.y);
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;
  const HEAD = 'precision highp float; precision highp sampler2D; varying vec2 vUv, vL, vR, vT, vB;\n';
  const FRAG = {
    clear: `uniform sampler2D uTexture; uniform float value;
void main () { gl_FragColor = value * texture2D(uTexture, vUv); }`,
    splat: `uniform sampler2D uTarget; uniform float aspectRatio, radius; uniform vec3 color; uniform vec2 point;
void main () {
  vec2 p = vUv - point; p.x *= aspectRatio;
  gl_FragColor = vec4(texture2D(uTarget, vUv).xyz + exp(-dot(p, p) / radius) * color, 1.0);
}`,
    advect: `uniform sampler2D uVelocity, uSource; uniform vec2 texelSize; uniform float dt, dissipation;
void main () {
  vec2 coord = vUv - dt * texture2D(uVelocity, vUv).xy * texelSize;
  gl_FragColor = texture2D(uSource, coord) / (1.0 + dissipation * dt);
}`,
    divergence: `uniform sampler2D uVelocity;
void main () {
  float L = texture2D(uVelocity, vL).x, R = texture2D(uVelocity, vR).x;
  float T = texture2D(uVelocity, vT).y, B = texture2D(uVelocity, vB).y;
  vec2 C = texture2D(uVelocity, vUv).xy;
  if (vL.x < 0.0) L = -C.x; if (vR.x > 1.0) R = -C.x;
  if (vT.y > 1.0) T = -C.y; if (vB.y < 0.0) B = -C.y;
  gl_FragColor = vec4(0.5 * (R - L + T - B), 0.0, 0.0, 1.0);
}`,
    curl: `uniform sampler2D uVelocity;
void main () {
  float L = texture2D(uVelocity, vL).y, R = texture2D(uVelocity, vR).y;
  float T = texture2D(uVelocity, vT).x, B = texture2D(uVelocity, vB).x;
  gl_FragColor = vec4(0.5 * (R - L - T + B), 0.0, 0.0, 1.0);
}`,
    vorticity: `uniform sampler2D uVelocity, uCurl; uniform float curl, dt;
void main () {
  float L = texture2D(uCurl, vL).x, R = texture2D(uCurl, vR).x;
  float T = texture2D(uCurl, vT).x, B = texture2D(uCurl, vB).x, C = texture2D(uCurl, vUv).x;
  vec2 force = 0.5 * vec2(abs(T) - abs(B), abs(R) - abs(L));
  force /= length(force) + 0.0001;
  force *= curl * C; force.y *= -1.0;
  vec2 v = texture2D(uVelocity, vUv).xy + force * dt;
  gl_FragColor = vec4(clamp(v, -1000.0, 1000.0), 0.0, 1.0);
}`,
    pressure: `uniform sampler2D uPressure, uDivergence;
void main () {
  float L = texture2D(uPressure, vL).x, R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x, B = texture2D(uPressure, vB).x;
  gl_FragColor = vec4((L + R + B + T - texture2D(uDivergence, vUv).x) * 0.25, 0.0, 0.0, 1.0);
}`,
    gradient: `uniform sampler2D uPressure, uVelocity;
void main () {
  float L = texture2D(uPressure, vL).x, R = texture2D(uPressure, vR).x;
  float T = texture2D(uPressure, vT).x, B = texture2D(uPressure, vB).x;
  gl_FragColor = vec4(texture2D(uVelocity, vUv).xy - vec2(R - L, T - B), 0.0, 1.0);
}`,
    display: `uniform sampler2D uTexture; uniform vec3 bg;
void main () {
  vec3 c = texture2D(uTexture, vUv).rgb;
  c = 1.0 - exp(-max(c, 0.0) * 1.3);
  gl_FragColor = vec4(bg + c * (1.0 - bg), 1.0);
}`,
  };

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  const vs = compile(gl.VERTEX_SHADER, VERT);
  function program(frag) {
    const p = gl.createProgram();
    gl.attachShader(p, vs);
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, HEAD + frag));
    gl.bindAttribLocation(p, 0, 'aPosition');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const name = gl.getActiveUniform(p, i).name; u[name] = gl.getUniformLocation(p, name); }
    return { p, u, use() { gl.useProgram(p); return u; } };
  }
  let P;
  try { P = Object.fromEntries(Object.entries(FRAG).map(([k, f]) => [k, program(f)])); }
  catch (e) { canvas.remove(); return; }

  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, -1, 1, 1, 1, 1, -1]), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array([0, 1, 2, 0, 2, 3]), gl.STATIC_DRAW);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(0);

  function blit(t) {
    if (t) { gl.viewport(0, 0, t.w, t.h); gl.bindFramebuffer(gl.FRAMEBUFFER, t.fbo); }
    else { gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.bindFramebuffer(gl.FRAMEBUFFER, null); }
    gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0);
  }
  function fbo(w, h, [internal, format]) {
    const tex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, FILTER);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, FILTER);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, HALF, null);
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    return { tex, fbo: f, w, h, tx: 1 / w, ty: 1 / h, bind(i) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex); return i; } };
  }
  function double(w, h, fmt) {
    let a = fbo(w, h, fmt), b = fbo(w, h, fmt);
    return { w, h, tx: 1 / w, ty: 1 / h, get read() { return a; }, get write() { return b; }, swap() { [a, b] = [b, a]; } };
  }
  function res(r) {
    let ar = gl.drawingBufferWidth / gl.drawingBufferHeight;
    if (ar < 1) ar = 1 / ar;
    const lo = Math.round(r), hi = Math.round(r * ar);
    return gl.drawingBufferWidth > gl.drawingBufferHeight ? [hi, lo] : [lo, hi];
  }

  let vel, dye, div, curlT, pres;
  function size() {
    const w = Math.max(1, canvas.clientWidth), h = Math.max(1, canvas.clientHeight);
    if (canvas.width === w && canvas.height === h && vel) return;
    canvas.width = w; canvas.height = h;
    const [sw, sh] = res(CFG.simRes), [dw, dh] = res(CFG.dyeRes);
    vel = double(sw, sh, RG);
    dye = double(dw, dh, RGBA);
    div = fbo(sw, sh, R);
    curlT = fbo(sw, sh, R);
    pres = double(sw, sh, R);
  }

  function splat(x, y, dx, dy, c) {
    const ar = canvas.width / canvas.height;
    let r = CFG.radius / 100;
    if (ar > 1) r *= ar;
    let u = P.splat.use();
    gl.uniform1i(u.uTarget, vel.read.bind(0));
    gl.uniform1f(u.aspectRatio, ar);
    gl.uniform2f(u.point, x, y);
    gl.uniform3f(u.color, dx, dy, 0);
    gl.uniform1f(u.radius, r);
    blit(vel.write); vel.swap();
    gl.uniform1i(u.uTarget, dye.read.bind(0));
    gl.uniform3f(u.color, c[0], c[1], c[2]);
    blit(dye.write); dye.swap();
  }

  function step(dt) {
    let u = P.curl.use();
    gl.uniform2f(u.texelSize, vel.tx, vel.ty);
    gl.uniform1i(u.uVelocity, vel.read.bind(0));
    blit(curlT);

    u = P.vorticity.use();
    gl.uniform2f(u.texelSize, vel.tx, vel.ty);
    gl.uniform1i(u.uVelocity, vel.read.bind(0));
    gl.uniform1i(u.uCurl, curlT.bind(1));
    gl.uniform1f(u.curl, CFG.curl);
    gl.uniform1f(u.dt, dt);
    blit(vel.write); vel.swap();

    u = P.divergence.use();
    gl.uniform2f(u.texelSize, vel.tx, vel.ty);
    gl.uniform1i(u.uVelocity, vel.read.bind(0));
    blit(div);

    u = P.clear.use();
    gl.uniform1i(u.uTexture, pres.read.bind(0));
    gl.uniform1f(u.value, CFG.pressure);
    blit(pres.write); pres.swap();

    u = P.pressure.use();
    gl.uniform2f(u.texelSize, vel.tx, vel.ty);
    gl.uniform1i(u.uDivergence, div.bind(0));
    for (let i = 0; i < CFG.pressureIters; i++) {
      gl.uniform1i(u.uPressure, pres.read.bind(1));
      blit(pres.write); pres.swap();
    }

    u = P.gradient.use();
    gl.uniform2f(u.texelSize, vel.tx, vel.ty);
    gl.uniform1i(u.uPressure, pres.read.bind(0));
    gl.uniform1i(u.uVelocity, vel.read.bind(1));
    blit(vel.write); vel.swap();

    u = P.advect.use();
    gl.uniform2f(u.texelSize, vel.tx, vel.ty);
    const v0 = vel.read.bind(0);
    gl.uniform1i(u.uVelocity, v0);
    gl.uniform1i(u.uSource, v0);
    gl.uniform1f(u.dt, dt);
    gl.uniform1f(u.dissipation, CFG.velDiss);
    blit(vel.write); vel.swap();

    gl.uniform1i(u.uVelocity, vel.read.bind(0));
    gl.uniform1i(u.uSource, dye.read.bind(1));
    gl.uniform1f(u.dissipation, CFG.dyeDiss);
    blit(dye.write); dye.swap();
  }

  function draw() {
    const u = P.display.use();
    gl.uniform1i(u.uTexture, dye.read.bind(0));
    gl.uniform3f(u.bg, 10 / 255, 10 / 255, 10 / 255);
    blit(null);
  }

  /* ---------- color que va cambiando de a poco ---------- */
  let hue = Math.random() * PALETTE.length;
  function color(dt) {
    hue = (hue + dt * 0.35) % PALETTE.length;
    const i = Math.floor(hue), f = hue - i, a = PALETTE[i], b = PALETTE[(i + 1) % PALETTE.length];
    const k = CFG.intensity * Math.min(2, dt * 60); // misma cantidad de humo por segundo a 30 o 120 fps
    return [0, 1, 2].map((j) => (a[j] + (b[j] - a[j]) * f) * k);
  }

  /* ---------- mouse ---------- */
  // un empujón por cuadro con todo lo que se movió el mouse, así la estela es pareja a cualquier velocidad
  const queue = [];
  let mx = null, my = 0, lx = null, ly = 0, lastMove = -1e9, running = false, last = 0;
  addEventListener('pointermove', (e) => {
    if (e.pointerType && e.pointerType !== 'mouse') return;
    mx = e.clientX / canvas.clientWidth; my = 1 - e.clientY / canvas.clientHeight;
    if (lx === null) { lx = mx; ly = my; }
    lastMove = performance.now();
    wake();
  }, { passive: true });
  const lose = () => { mx = null; lx = null; };
  document.documentElement.addEventListener('pointerleave', lose);
  addEventListener('blur', lose);
  function collect() {
    if (mx === null || lx === null) return;
    const dx = mx - lx, dy = my - ly, d = Math.hypot(dx, dy);
    if (d < 1e-4) return;
    const n = Math.min(4, Math.ceil(d / 0.025));
    for (let i = 1; i <= n; i++) queue.push([lx + (dx * i) / n, ly + (dy * i) / n, dx / n, dy / n]);
    lx = mx; ly = my;
  }

  const covered = () => document.body.classList.contains('lock');

  function frame(t) {
    const dt = Math.min(0.033, Math.max(0.001, (t - last) / 1000));
    last = t;
    collect();
    if (covered()) { queue.length = 0; } else {
      size();
      const ar = canvas.width / canvas.height;
      while (queue.length) {
        let [x, y, dx, dy] = queue.shift();
        if (ar < 1) dx *= ar;
        if (ar > 1) dy /= ar;
        if (Math.abs(dx) + Math.abs(dy) < 1e-5) continue;
        splat(x, y, dx * CFG.force, dy * CFG.force, color(dt));
      }
      step(dt);
      draw();
    }
    if (t - lastMove > CFG.idle * 1000) { running = false; return; }
    requestAnimationFrame(frame);
  }
  function wake() {
    if (running) return;
    running = true;
    requestAnimationFrame((t) => { last = t; frame(t); });
  }

  size();
  draw();
  // una bocanada de entrada, para que se note que el humo está
  setTimeout(() => {
    const pts = 14;
    for (let i = 0; i < pts; i++) {
      setTimeout(() => {
        const a = i / pts, x = 0.3 + a * 0.4, y = 0.42 + Math.sin(a * Math.PI) * 0.12;
        if (mx === null) queue.push([x, y, 0.0045, Math.cos(a * Math.PI) * 0.004]);
        lastMove = performance.now();
        wake();
      }, i * 24);
    }
  }, 700);
  new ResizeObserver(() => { if (!running) { size(); draw(); } }).observe(canvas);
})();
