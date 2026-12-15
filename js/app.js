/* blkstudio — perchero de webs, ficha, brief e historias */
{
  const D = window.BLK;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RM = matchMedia('(prefers-reduced-motion: reduce)');
  const WORK = D.work;
  const N = WORK.length;
  const byId = Object.fromEntries(WORK.map((w) => [w.id, w]));
  const needOf = Object.fromEntries(D.needs.map((n) => [n.k, n]));
  const SECS = D.config.seconds || 3;
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* sin storage */ } },
  };
  const mod = (a, b) => ((a % b) + b) % b;
  const play = (v) => { if (v) { v.preload = 'auto'; const p = v.play(); if (p) p.catch(() => {}); } };
  const host = (w) => { try { return w.url ? new URL(w.url).host.replace(/^www\./, '') : 'proyecto de ejemplo'; } catch (e) { return w.name; } };

  const G = 2600, K = 0.3; // gravedad (px/s²) y empuje del perchero sobre las piezas
  const HANGER = '<svg class="hook" aria-hidden="true"><use href="#i-hook"/></svg><span class="bar"></span>' +
    '<svg class="clip l" aria-hidden="true"><use href="#i-clip"/></svg><svg class="clip r" aria-hidden="true"><use href="#i-clip"/></svg>';

  function phoneMedia(w, preload = 'none') {
    if (w.video) return `<video muted playsinline loop preload="${preload}" poster="${esc(w.poster)}" src="${esc(w.video)}"></video>`;
    if (w.image) return `<span class="tall"><img src="${esc(w.image)}" alt=""></span>`;
    return `<img src="${esc(w.poster)}" alt="">`;
  }
  const posterMedia = (w) => `<img src="${esc(w.poster || w.image)}" alt="">`;
  const deskMedia = (w, preload = 'auto') =>
    `<span class="bw"><span class="chrome"><i></i><i></i><i></i><span>${esc(host(w))}</span></span>` +
    (w.deskVideo
      ? `<span class="dv"><video muted playsinline loop preload="${preload}" poster="${esc(w.desk)}" src="${esc(w.deskVideo)}"></video></span>`
      : `<span class="tall"><img src="${esc(w.desk || w.image || w.poster)}" alt=""></span>`) + '</span>';
  function fitTall(root) {
    $$('.tall', root).forEach((t) => {
      const img = $('img', t);
      t.style.setProperty('--vh', t.clientHeight + 'px');
      const go = () => {
        const ratio = img.naturalHeight / Math.max(1, img.naturalWidth);
        const over = t.clientWidth * ratio - t.clientHeight;
        img.style.setProperty('--dur', Math.max(6, Math.min(22, over / 60)) + 's');
        img.style.animationName = over > 4 ? '' : 'none';
      };
      img.complete ? go() : img.addEventListener('load', go, { once: true });
    });
  }

  /* ================= PERCHERO ================= */
  const rail = $('#rail'), track = $('#track'), pipe = $('.pipe', rail);
  let W = 0, cw = 0, u = 0, ph = 0, sp = 0, total = 0, count = 0, top0 = 0, py = 24;
  let CAP = 56; // alto del texto debajo de cada pieza (40 en modo compacto: solo el nombre)
  let items = [];
  let x = 0, v = 0, target = 0, drag = null, suppress = false;
  let last = performance.now(), px = 0, pv = 0, acc = 0, dirty = true;
  let railOn = true, railVis = true, page = null, frozen = false, curSlot = -1;
  let auto = !RM.matches, elapsed = 0;

  function build(n) {
    const old = items;
    track.innerHTML = Array.from({ length: n }, (_, k) => {
      const w = WORK[k % N], copy = k >= N;
      return `<div class="it" data-k="${k}"${copy ? ' aria-hidden="true"' : ''}>` +
        `<button class="pc" data-id="${esc(w.id)}"${copy ? ' tabindex="-1"' : ''} aria-label="${esc(w.name)}, ${esc(w.kind)}. Ver la web">` +
        `${HANGER}<span class="scr">${phoneMedia(w)}</span></button>` +
        `<p class="cap"><b>${esc(w.name)}</b><span>${esc(w.kind)}</span><i></i></p></div>`;
    }).join('');
    items = $$('.it', track).map((el, k) => ({
      el, pc: $('.pc', el), cap: $('.cap', el), vid: $('video', el), k, w: WORK[k % N], cx: 0,
      th: old[k] ? old[k].th : (Math.random() - 0.5) * 0.4, om: 0,
      L: 0.9 + Math.random() * 0.25, c: 0.9 + Math.random() * 0.5,
    }));
    curSlot = -1;
  }

  function layout() {
    const oldSp = sp, oldW = W;
    W = rail.clientWidth;
    const H = rail.clientHeight;
    if (!W || !H) return;
    const small = W < 640;
    // la pieza más grande que entra a lo ancho y a lo alto de la pantalla
    const byH = (cap) => (H - 36 - cap) / 2.028;
    // cuántas piezas se ven a lo ancho (menos y más grandes en pantallas verticales, como una tablet parada)
    const vis = Math.max(2.05, Math.min(7, W / (innerHeight > innerWidth ? 280 : 220)));
    const byW = W / (vis * (small ? 1.12 : 1.18));
    // poco alto (teléfono acostado, ventana baja): debajo de la pieza va solo el nombre
    const tight = byH(56) < Math.min(byW, 100);
    CAP = tight ? 40 : 56;
    rail.classList.toggle('tight', tight);
    cw = Math.round(Math.max(56, Math.min(W > 2000 ? 300 : 236, byW, byH(CAP))));
    u = cw / 200;
    ph = Math.round(u * 60 + (cw * 16) / 9);
    sp = Math.round(cw * (small ? 1.12 : 1.18));
    py = Math.round(24 + Math.max(0, H - (36 + 2.028 * cw + CAP)) * 0.45);
    top0 = Math.round(py - 10 * u);
    const s = rail.style;
    s.setProperty('--cw', cw + 'px');
    s.setProperty('--u', u + 'px');
    s.setProperty('--sp', sp + 'px');
    s.setProperty('--ph', ph + 'px');
    pipe.style.top = py - 4.5 + 'px';
    const n = N * Math.ceil((W + sp * 3) / sp / N);
    if (n !== count) { count = n; build(n); }
    total = count * sp;
    for (const it of items) it.el.style.top = top0 + 'px';
    // conservar la pieza centrada al cambiar el tamaño
    if (oldSp && (W !== oldW || sp !== oldSp)) {
      const slot = Math.round((oldW / 2 - target) / oldSp), off = (x - target) / oldSp;
      target = W / 2 - slot * sp;
      x = target + off * sp; px = x; v = 0;
    }
    fitTall(track);
    dirty = true;
  }

  function place(it) {
    let cx = mod(it.k * sp + x, total);
    if (cx > total - sp) cx -= total;
    it.cx = cx;
    it.el.style.transform = `translate3d(${(cx - cw / 2).toFixed(2)}px,0,0)`;
    it.pc.style.transform = `rotate(${it.th.toFixed(4)}rad)`;
  }

  function stepRail(dt) {
    let energy = 0;
    const steps = 3, h = dt / steps;
    for (const it of items) {
      if (RM.matches) { it.th = 0; it.om = 0; continue; }
      const L = ph * 0.5 * it.L;
      for (let s = 0; s < steps; s++) {
        const a = (-G * Math.sin(it.th) + K * acc * Math.cos(it.th)) / L - it.c * it.om;
        it.om += a * h;
        it.th += it.om * h;
      }
      if (it.th > 0.55) { it.th = 0.55; if (it.om > 0) it.om *= -0.3; }
      if (it.th < -0.55) { it.th = -0.55; if (it.om < 0) it.om *= -0.3; }
      energy += Math.abs(it.th) + Math.abs(it.om);
    }
    if (drag || v !== 0 || Math.abs(acc) > 1 || energy > 0.002 || dirty) {
      dirty = false;
      for (const it of items) place(it);
    }
  }

  function setCurrent() {
    const slot = mod(Math.round((W / 2 - target) / sp), count);
    if (slot === curSlot) return;
    const prev = items[curSlot];
    if (prev) { prev.el.classList.remove('cur'); prev.cap.style.setProperty('--p', 0); if (prev.vid) prev.vid.pause(); }
    curSlot = slot;
    const it = items[slot];
    it.el.classList.add('cur');
    if (railOn && !frozen) play(it.vid);
    elapsed = 0;
    $('#nowIdx').textContent = `${String((slot % N) + 1).padStart(2, '0')} / ${String(N).padStart(2, '0')}`;
    $('#nowName').textContent = it.w.name;
  }

  const go = (d) => { target -= d * sp; elapsed = 0; };
  const snap = (pos) => W / 2 - Math.round((W / 2 - pos) / sp) * sp;

  /* ---- arrastre: con el mouse, sobre el perchero; con el dedo, desde cualquier parte de la home ---- */
  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || frozen || drag || !homeActive() || !e.target.closest) return;
    const el = e.target;
    const onRail = rail.contains(el);
    if (!onRail && (e.pointerType === 'mouse' || !el.closest('#home, #top') || el.closest('.stories'))) return;
    drag = { id: e.pointerId, rail: onRail, x0: e.clientX, y0: e.clientY, lx: e.clientX, moved: false, axis: '', t0: snap(target), samples: [[performance.now(), x]] };
    // sobre el perchero se lo agarra al vuelo; fuera de él (frase, header, botones) recién cuando el dedo va de costado
    if (onRail) { v = 0; rail.classList.add('grab'); }
  });
  addEventListener('pointermove', (e) => {
    if (drag && e.pointerId === drag.id) {
      if (!drag.axis) {
        const ax = e.clientX - drag.x0, ay = e.clientY - drag.y0;
        if (Math.hypot(ax, ay) < 7) return;
        drag.moved = true;
        drag.axis = e.pointerType === 'mouse' || Math.abs(ax) >= Math.abs(ay) ? 'x' : 'y';
        if (drag.axis === 'x') { drag.t0 = snap(target); drag.samples = [[performance.now(), x]]; v = 0; rail.classList.add('grab'); }
      }
      if (drag.axis === 'y') return; // gesto vertical: lo resuelve el swipe de la home
      const dx = e.clientX - drag.lx;
      drag.lx = e.clientX;
      x += dx;
      const t = performance.now();
      drag.samples.push([t, x]);
      while (drag.samples.length > 2 && t - drag.samples[0][0] > 90) drag.samples.shift();
    } else if (!drag && e.pointerType === 'mouse' && railOn && !frozen && e.target.closest && e.target.closest('#rail')) {
      brush(e);
    }
  });
  const release = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (!drag.rail && drag.axis !== 'x') { drag = null; return; } // toque o gesto vertical fuera del perchero: no lo toca
    const s = drag.samples, now = performance.now();
    let vel = 0;
    if (s.length > 1) {
      const [t0, x0] = s[0], [t1, x1] = s[s.length - 1];
      vel = now - t1 < 80 && t1 > t0 ? (x1 - x0) / ((t1 - t0) / 1000) : 0;
    }
    vel = Math.max(-3500, Math.min(3500, vel));
    // un deslizamiento corto y rápido siempre pasa a la siguiente
    let t = snap(x + vel * 0.16);
    if (t === snap(x) && Math.abs(vel) > 350) t = snap(x) + Math.sign(vel) * sp;
    // un arrastre de costado siempre cambia de web, aunque sea corto y lento
    const moved = e.clientX - drag.x0;
    if (drag.axis === 'x' && t === drag.t0 && Math.abs(moved) > 30) t = drag.t0 + Math.sign(moved) * sp;
    target = t;
    v = vel;
    if (drag.moved) { suppress = true; setTimeout(() => (suppress = false), 60); swallow = performance.now() + 350; }
    drag = null;
    elapsed = 0;
    rail.classList.remove('grab');
  };
  addEventListener('pointerup', release);
  addEventListener('pointercancel', release);
  rail.addEventListener('dragstart', (e) => e.preventDefault());

  /* La home es un solo cuadro: bajar o ir al costado (rueda, trackpad, dedo o teclado) solo cambia la web del perchero */
  const homeActive = () => !page && !cur && !st && drawer.hidden && menu.hidden;
  let wAcc = 0, wLast = 0, wLock = 0, wStep = 0, wMax = 0, wLow = 0, wBuf = [];
  const avg = (arr) => arr.reduce((t, n) => t + n, 0) / Math.max(1, arr.length);
  addEventListener('wheel', (e) => {
    if (e.ctrlKey || !homeActive()) return; // ctrl+rueda es el zoom del navegador
    const k = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight : 1;
    let dx = e.deltaX * k, dy = e.deltaY * k;
    if (e.shiftKey && !dx) { dx = dy; dy = 0; } // shift+rueda = de costado
    const side = Math.abs(dx) > Math.abs(dy), d = side ? dx : dy, a = Math.abs(d);
    if (!a) return;
    // de costado sobre las historias, mientras les quede para correr: se corren las historias
    const sto = side && e.target.closest && e.target.closest('.stories');
    if (sto && (dx > 0 ? sto.scrollLeft + sto.clientWidth < sto.scrollWidth - 1 : sto.scrollLeft > 0)) return;
    e.preventDefault();
    const now = performance.now();
    if (now - wLast > 240) { wAcc = 0; wBuf = []; }
    wLast = now;
    wBuf.push(a);
    if (wBuf.length > 8) wBuf.shift();
    if (now < wLock) {
      // un gesto = una web: la inercia del trackpad no cuenta. Sí cuenta un gesto nuevo (los deltas
      // vuelven a crecer) o una rueda que sigue girando parejo.
      const steady = now - wStep > 450 && a >= wMax * 0.8;
      if (a > wMax) wMax = wLow = a;
      wLow = Math.min(wLow, a);
      const [p3, p2, p1] = wBuf.slice(-3);
      const rising = now - wStep > 250 && wLow <= wMax * 0.6 && wBuf.length >= 3 &&
        p1 >= p2 && p2 >= p3 && avg(wBuf.slice(-3)) > wLow * 1.8 + 6;
      if (!rising && !steady) { wLock = now + 190; return; }
      wLock = 0; wAcc = 0;
    }
    wAcc += d;
    if (Math.abs(wAcc) >= 28) {
      target = snap(target);
      go(Math.sign(wAcc));
      wAcc = 0; wStep = now; wLock = now + 190; wMax = wLow = a;
    }
  }, { passive: false });

  let sw = null, swallow = 0;
  document.addEventListener('pointerdown', (e) => {
    sw = e.pointerType !== 'mouse' && e.isPrimary && homeActive() && e.target.closest('#home, #top')
      ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null;
  }, true);
  addEventListener('pointercancel', (e) => { if (sw && e.pointerId === sw.id) sw = null; });
  addEventListener('pointerup', (e) => {
    if (!sw || e.pointerId !== sw.id) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y, dt = performance.now() - sw.t;
    sw = null;
    if (Math.abs(dy) < 40 || Math.abs(dy) < Math.abs(dx) * 1.4 || dt > 900 || !homeActive()) return;
    swallow = performance.now() + 400; // que el gesto no abra la pieza ni una historia
    target = snap(x);
    go(dy < 0 ? 1 : -1);
  });
  document.addEventListener('click', (e) => {
    if (performance.now() < swallow && e.target.closest('#home, #top')) { e.preventDefault(); e.stopPropagation(); }
  }, true);
  // en iOS viejos el documento igual puede rebotar: se frena el arrastre vertical en la home
  document.addEventListener('touchmove', (e) => {
    if (homeActive() && e.cancelable && e.touches.length === 1 && !e.target.closest('.stories')) e.preventDefault(); // dos dedos: zoom libre
  }, { passive: false });

  let lastMx = null;
  function brush(e) {
    const r = rail.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const dx = lastMx == null ? 0 : e.clientX - lastMx;
    lastMx = e.clientX;
    if (!dx || RM.matches) return;
    const yRel = (my - top0) / ph;
    if (yRel < 0.25 || yRel > 1) return;
    for (const it of items) {
      if (Math.abs(mx - it.cx) < cw * 0.45) it.om = Math.max(-3, Math.min(3, it.om - dx * 0.012 * yRel));
    }
  }
  rail.addEventListener('pointerleave', () => (lastMx = null));

  $('#prev').addEventListener('click', () => go(-1));
  $('#next').addEventListener('click', () => go(1));
  rail.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target === rail && items[curSlot]) { e.preventDefault(); openWork(items[curSlot].w.id, items[curSlot]); }
  });
  const autoBtn = $('#auto');
  function setAuto(on) {
    auto = on;
    elapsed = 0;
    autoBtn.setAttribute('aria-pressed', String(!on));
    autoBtn.setAttribute('aria-label', on ? 'Pausar el avance automático' : 'Reanudar el avance automático');
    $('use', autoBtn).setAttribute('href', on ? '#i-pause' : '#i-play');
  }
  autoBtn.addEventListener('click', () => setAuto(!auto));

  track.addEventListener('click', (e) => {
    const b = e.target.closest('.pc');
    if (!b || suppress) return;
    const it = items.find((i) => i.pc === b);
    openWork(it.w.id, it);
  });

  new ResizeObserver(() => layout()).observe(rail);
  function syncRail() {
    railOn = railVis && !page;
    const it = items[curSlot];
    if (it && it.vid) (railOn && !frozen && !st ? play(it.vid) : it.vid.pause());
  }
  new IntersectionObserver((en) => { railVis = en[0].isIntersecting; syncRail(); }).observe(rail);
  document.addEventListener('visibilitychange', () => {
    const it = items[curSlot];
    if (it && it.vid) (document.hidden || frozen ? it.vid.pause() : play(it.vid));
  });

  /* ================= FICHA ================= */
  const sheet = $('#sheet'), pvBox = $('#pv'), pvSw = $('#pvSw'), info = $('#info');
  const addBtn = $('#pAdd'), viewBtn = $('#pView');
  let cur = null, lastFocus = null;
  let pth = 0, pom = 0, pdrag = null, flying = false;

  function nearest(id) {
    let best = null, bd = Infinity;
    for (const it of items) {
      if (it.w.id !== id || it.cx < -cw / 2 || it.cx > W + cw / 2) continue;
      const d = Math.abs(it.cx - W / 2);
      if (d < bd) { bd = d; best = it; }
    }
    return best;
  }

  // Tamaño de la pieza dentro de la ficha
  function sheetGeom(view) {
    const pw = pvBox.clientWidth, h = pvBox.clientHeight;
    let lh = Math.round(Math.max(24, h * 0.06));
    const avail = h - lh - 72;
    const cwP = Math.round(Math.min(pw * 0.64, 300, avail / (60 / 200 + 16 / 9)));
    const us = cwP / 200;
    let cwS = cwP;
    if (view === 'desk') {
      cwS = Math.round(Math.min(pw - (pw < 700 ? 40 : 150), 860, (avail - 60 * us) / 0.625));
      lh = Math.round(Math.max(lh, (h - (60 * us + cwS * 0.625)) * 0.42));
    }
    return { lh, us, cwS };
  }

  function paintPiece(instant) {
    const g = sheetGeom(cur.view);
    pvBox.style.setProperty('--lh', g.lh + 'px');
    pvSw.style.setProperty('--u', g.us + 'px');
    pvSw.style.setProperty('--cw', g.cwS + 'px');
    const media = cur.view === 'desk' ? deskMedia(cur.w) : phoneMedia(cur.w, 'auto');
    pvSw.innerHTML = `<div class="pc">${HANGER}<span class="scr"${cur.view === 'desk' ? ' style="aspect-ratio:16/10"' : ''}>${media}</span></div>`;
    play($('video', pvSw));
    requestAnimationFrame(() => fitTall(pvSw));
    void instant;
  }

  function fillInfo() {
    const w = cur.w;
    $('#pCat').textContent = `${w.cat} · ${w.kind}`;
    $('#pName').textContent = w.name;
    $('#pDesc').textContent = w.desc;
    $('#pTags').textContent = (w.services || []).join(' · ');
    $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === cur.view)));
    $('#chips').innerHTML = D.needs.map((n) => `<button role="radio" aria-checked="${n.k === cur.need}" data-k="${n.k}">${esc(n.n)}</button>`).join('');
    const live = $('#pLive');
    live.hidden = !w.url;
    if (w.url) live.href = w.url;
    $('#pSample').hidden = !w.sample;
    resetAdd();
  }

  function resetAdd() {
    addBtn.classList.remove('busy', 'done');
    $('.t', addBtn).textContent = 'Quiero una así';
    viewBtn.hidden = true;
  }

  function openWork(id, src) {
    const w = byId[id];
    if (!w || flying) return;
    closeMenu();
    lastFocus = document.activeElement;
    src = src && railOn && src.cx > -cw / 2 && src.cx < W + cw / 2 ? src : railOn ? nearest(id) : null;
    cur = { w, view: 'phone', need: w.need || D.needs[0].k };
    $$('#pages video').forEach((vd) => vd.pause());
    frozen = true; v = 0; drag = null;
    const c = items[curSlot];
    if (c && c.vid) c.vid.pause();
    if (src) target = snap(x + W / 2 - src.cx);
    sheet.hidden = false;
    sheet.scrollTop = 0;
    lock(true);
    fillInfo();
    paintPiece(true);
    pth = 0; pom = 0;
    pvSw.style.transform = 'none';
    pvSw.classList.remove('on');
    sheet.classList.remove('ready');
    void sheet.offsetWidth;
    sheet.classList.add('in');
    $('#sClose').focus({ preventScroll: true });

    if (!src || RM.matches) {
      pvSw.classList.add('on');
      sheet.classList.add('ready');
      pom = RM.matches ? 0 : 1.1;
      return;
    }
    flying = true;
    const r = rail.getBoundingClientRect();
    const sx = r.left + src.cx - cw / 2, sy = r.top + top0;
    const t = pvSw.getBoundingClientRect();
    const fly = flyEl(`<div class="pc">${HANGER}<span class="scr">${posterMedia(w)}</span></div>`, sx, sy, cw, ph, u);
    src.el.classList.add('away');
    cur.away = src;
    const sc = t.width / cw;
    const dx = t.left + t.width / 2 - (sx + cw / 2), dy = t.top + 3.5 * u * sc - (sy + 3.5 * u);
    fly.animate([
      { transform: `translate(0px,0px) scale(1) rotate(${src.th}rad)` },
      { transform: `translate(${dx}px,${dy}px) scale(${sc}) rotate(0rad)` },
    ], { duration: 640, easing: 'cubic-bezier(.3,.7,.12,1)', fill: 'forwards' }).onfinish = () => {
      pvSw.classList.add('on');
      fly.remove();
      flying = false;
      pom = dx > 0 ? -1.1 : 1.1;
    };
    setTimeout(() => sheet.classList.add('ready'), 260);
  }

  function closeWork() {
    if (!cur || flying) return;
    sheet.classList.remove('ready');
    const src = cur.view === 'phone' && railOn && !RM.matches ? nearest(cur.w.id) : null;
    const done = () => {
      sheet.hidden = true;
      sheet.classList.remove('in');
      pvSw.innerHTML = '';
      frozen = false;
      $$('.it.away').forEach((e) => e.classList.remove('away'));
      if (src) src.om += 1.2;
      cur = null;
      flying = false;
      lock(false);
      const it = items[curSlot];
      if (it && railOn) play(it.vid);
      elapsed = 0;
      if (lastFocus && document.contains(lastFocus)) lastFocus.focus({ preventScroll: true });
      if (page === 'trabajos') $$('#rows .row').forEach((r) => { rowIO.unobserve(r); rowIO.observe(r); });
    };
    if (!src) {
      sheet.classList.remove('in');
      setTimeout(done, RM.matches ? 0 : 320);
      return;
    }
    flying = true;
    const r = rail.getBoundingClientRect();
    const tx = r.left + src.cx - cw / 2, ty = r.top + top0;
    const pc = $('.pc', pvSw);
    const w0 = pc.offsetWidth, h0 = pc.offsetHeight;
    const box = pvBox.getBoundingClientRect();
    const fx = box.left + box.width / 2 - w0 / 2, fy = box.top + pvSw.offsetTop;
    const us = parseFloat(pvSw.style.getPropertyValue('--u'));
    const fly = flyEl(`<div class="pc">${HANGER}<span class="scr">${posterMedia(cur.w)}</span></div>`, fx, fy, w0, h0, us);
    pvSw.classList.remove('on');
    const sc = cw / w0;
    const dx = tx + cw / 2 - (fx + w0 / 2), dy = ty + 3.5 * u - (fy + 3.5 * us);
    sheet.classList.remove('in');
    fly.animate([
      { transform: `translate(0px,0px) scale(1) rotate(${pth}rad)` },
      { transform: `translate(${dx}px,${dy}px) scale(${sc}) rotate(${src.th}rad)` },
    ], { duration: 560, easing: 'cubic-bezier(.3,.7,.12,1)', fill: 'forwards' }).onfinish = () => { fly.remove(); done(); };
  }

  function flyEl(html, x0, y0, w, h, uu) {
    const f = document.createElement('div');
    f.className = 'fly';
    f.innerHTML = html;
    Object.assign(f.style, { left: x0 + 'px', top: y0 + 'px', width: w + 'px', height: h + 'px', transformOrigin: `50% ${3.5 * uu}px` });
    f.style.setProperty('--cw', w + 'px');
    f.style.setProperty('--u', uu + 'px');
    document.body.append(f);
    return f;
  }

  // Cambiar de web dentro de la ficha
  function step(d) {
    if (!cur || flying) return;
    const i = mod(WORK.indexOf(cur.w) + d, N);
    target -= d * sp; x = target; px = x; v = 0; dirty = true;
    info.classList.add('swap');
    pom += d > 0 ? -1.6 : 1.6;
    setTimeout(() => {
      cur.w = WORK[i];
      cur.need = cur.w.need || cur.need;
      fillInfo();
      paintPiece();
      info.classList.remove('swap');
    }, 160);
  }
  $('#pPrev').addEventListener('click', () => step(-1));
  $('#pNext').addEventListener('click', () => step(1));

  function setView(view) {
    if (!cur || cur.view === view) return;
    cur.view = view;
    $$('.tabs button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.view === view)));
    const scr = $('.scr', pvSw);
    if (RM.matches || !scr) { paintPiece(); return; }
    scr.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: 140, easing: 'ease-in' }).onfinish = () => {
      paintPiece();
      $('.scr', pvSw).animate([{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: 220, easing: 'cubic-bezier(.2,.75,.15,1)' });
      pom += view === 'desk' ? 0.3 : -0.6;
    };
  }
  $$('.tabs button').forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

  function stepSheet(dt) {
    if (!cur || flying || sheet.hidden) return;
    if (RM.matches) { pth = 0; pom = 0; }
    const L = Math.max(140, pvSw.offsetHeight * 0.5);
    const steps = 3, h = dt / steps;
    for (let s = 0; s < steps; s++) {
      pom += ((-G * 1.4 * Math.sin(pth)) / L - (cur.view === 'desk' ? 2.2 : 1.1) * pom) * h;
      pth += pom * h;
    }
    pth = Math.max(-0.45, Math.min(0.45, pth));
    pvSw.style.transform = `rotate(${pth.toFixed(4)}rad)`;
  }

  pvBox.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    pdrag = { id: e.pointerId, lx: e.clientX, x0: e.clientX, t0: performance.now() };
  });
  addEventListener('pointermove', (e) => {
    if (!pdrag || e.pointerId !== pdrag.id) return;
    const dx = e.clientX - pdrag.lx;
    pdrag.lx = e.clientX;
    pom = Math.max(-4, Math.min(4, pom - dx * 0.018));
  });
  addEventListener('pointerup', (e) => {
    if (!pdrag || e.pointerId !== pdrag.id) return;
    const dx = e.clientX - pdrag.x0, dt = performance.now() - pdrag.t0;
    pdrag = null;
    if (Math.abs(dx) > 70 && dt < 600) step(dx < 0 ? 1 : -1);
  });
  addEventListener('pointercancel', () => (pdrag = null));
  addEventListener('resize', () => { if (cur && !flying) paintPiece(); });

  $('#chips').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    cur.need = b.dataset.k;
    $$('#chips button').forEach((c) => c.setAttribute('aria-checked', String(c === b)));
    resetAdd();
  });
  $('#chips').addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const bs = $$('#chips button');
    const i = mod(bs.findIndex((b) => b.dataset.k === cur.need) + d, bs.length);
    bs[i].click();
    bs[i].focus();
  });
  $('#sClose').addEventListener('click', closeWork);
  $('#sBag').addEventListener('click', openCart);
  viewBtn.addEventListener('click', openCart);

  addBtn.addEventListener('click', () => {
    if (!cur || addBtn.classList.contains('busy')) return;
    if (addBtn.classList.contains('done')) { openCart(); return; }
    addBtn.classList.add('busy');
    const w = cur.w, need = cur.need;
    setTimeout(() => {
      if (!cur || cur.w !== w) return;
      addBtn.classList.remove('busy');
      addBtn.classList.add('done');
      $('.t', addBtn).textContent = 'Sumada a tu brief';
      viewBtn.hidden = false;
      flyToBag(w, () => addLine(w.id, need));
    }, RM.matches ? 0 : 750);
  });

  function flyToBag(w, then) {
    const bag = $('#sBag'), scr = $('.scr', pvSw);
    if (RM.matches || !scr) { then(); return; }
    const a = scr.getBoundingClientRect(), b = bag.getBoundingClientRect();
    const fw = Math.min(a.width, 160) * 0.6, fh = cur.view === 'desk' ? fw * 0.625 : (fw * 16) / 9;
    const x0 = a.left + a.width / 2 - fw / 2, y0 = a.top + a.height * 0.2;
    const f = document.createElement('div');
    f.className = 'fly';
    f.innerHTML = `<span class="scr" style="margin:0;border-radius:8px;aspect-ratio:auto;height:100%">${posterMedia(w)}</span>`;
    Object.assign(f.style, { left: x0 + 'px', top: y0 + 'px', width: fw + 'px', height: fh + 'px', transformOrigin: '50% 50%' });
    f.style.setProperty('--u', '1px');
    document.body.append(f);
    const dx = b.left + b.width / 2 - (x0 + fw / 2), dy = b.top + b.height / 2 - (y0 + fh / 2);
    f.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 0 },
      { transform: `translate(${dx * 0.5}px,${dy * 0.3 - 30}px) scale(.6) rotate(-8deg)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${dx}px,${dy}px) scale(.1) rotate(12deg)`, opacity: 0.5 },
    ], { duration: 820, easing: 'cubic-bezier(.45,.05,.3,1)' }).onfinish = () => { f.remove(); then(); };
  }

  /* ================= BRIEF ================= */
  let cart = store.get('blk.brief2', []);
  const drawer = $('#cart'), scrim = $('#scrim');
  let cartFocus = null;

  function addLine(id, need) {
    if (!cart.some((l) => l.id === id && l.need === need)) cart.push({ id, need });
    store.set('blk.brief2', cart);
    renderCart();
    $$('.badge').forEach((b) => { b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); });
  }

  function renderCart() {
    cart = cart.filter((l) => byId[l.id] && needOf[l.need]);
    const n = cart.length;
    $$('.badge').forEach((b) => { b.hidden = !n; b.textContent = n; });
    $('#cCount').textContent = n ? `(${n})` : '';
    $('#cList').innerHTML = cart.map((l, i) => {
      const w = byId[l.id];
      return `<li><span class="th">${posterMedia(w)}</span>` +
        `<span><b>${esc(needOf[l.need].n)}</b><span>Referencia: ${esc(w.name)}</span></span>` +
        `<button class="del" data-i="${i}" aria-label="Quitar ${esc(needOf[l.need].n)} con referencia ${esc(w.name)}"><svg aria-hidden="true"><use href="#i-trash"/></svg></button></li>`;
    }).join('');
    const kinds = [...new Set(cart.map((l) => needOf[l.need].n))];
    $('#cSum').textContent = n ? `${kinds.join(', ')} · ${n} ${n === 1 ? 'referencia' : 'referencias'}` : '';
    $('#cEmpty').hidden = !!n;
    $('#cFoot').hidden = !n;
    $('#cList').hidden = !n;
    updateLinks();
  }

  $('#cList').addEventListener('click', (e) => {
    const b = e.target.closest('.del');
    if (!b) return;
    cart.splice(+b.dataset.i, 1);
    store.set('blk.brief2', cart);
    renderCart();
    if (!cart.length) $('#cBrowse').focus();
  });

  function openCart() {
    closeMenu();
    cartFocus = document.activeElement;
    showStep(1);
    drawer.hidden = false;
    scrim.hidden = false;
    void drawer.offsetWidth;
    drawer.classList.add('open');
    scrim.classList.add('open');
    lock(true);
    $('#cClose').focus({ preventScroll: true });
  }
  function closeCart() {
    if (drawer.hidden) return;
    drawer.classList.remove('open');
    scrim.classList.remove('open');
    setTimeout(() => { drawer.hidden = true; scrim.hidden = true; }, RM.matches ? 0 : 420);
    lock(false);
    if (cartFocus && document.contains(cartFocus)) cartFocus.focus({ preventScroll: true });
  }
  function showStep(n) {
    $('#step1').hidden = n !== 1;
    $('#step2').hidden = n !== 2;
    $('#fErr').hidden = true;
    $('#fCopied').textContent = '';
  }
  $('#bagBtn').addEventListener('click', openCart);
  $('#ctaBrief').addEventListener('click', openCart);
  $('#menuBrief').addEventListener('click', openCart);
  $('#cClose').addEventListener('click', closeCart);
  scrim.addEventListener('click', closeCart);
  $('#cNext').addEventListener('click', () => { showStep(2); updateLinks(); $('#fName').focus(); });
  $('#cBack').addEventListener('click', () => showStep(1));
  $('#cBrowse').addEventListener('click', () => {
    closeCart();
    if (cur) closeWork();
    goHome();
  });

  function briefText() {
    const f = (id) => $(id).value.trim();
    const out = ['Hola blkstudio, armé este brief:'];
    cart.forEach((l) => out.push(`• ${needOf[l.need].n} — referencia: ${byId[l.id].name}`));
    const data = [
      f('#fName') && `Nombre: ${f('#fName')}`,
      f('#fBrand') && `Marca / proyecto: ${f('#fBrand')}`,
      f('#fContact') && `Contacto: ${f('#fContact')}`,
      f('#fMsg') && `Mensaje: ${f('#fMsg')}`,
    ].filter(Boolean);
    if (data.length) out.push('', ...data);
    return out.join('\n');
  }

  function updateLinks() {
    const text = briefText();
    const num = String(D.config.whatsapp || '').replace(/\D/g, '');
    $('#fWa').href = `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
    const mail = $('#fMail');
    mail.hidden = !D.config.email;
    if (D.config.email) mail.href = `mailto:${D.config.email}?subject=${encodeURIComponent('Brief para blkstudio')}&body=${encodeURIComponent(text)}`;
  }
  $('#step2').addEventListener('input', () => { updateLinks(); $('#fErr').hidden = true; });
  $('#step2').addEventListener('submit', (e) => e.preventDefault());
  const needName = (e) => {
    if ($('#fName').value.trim()) return;
    e.preventDefault();
    $('#fErr').hidden = false;
    $('#fName').focus();
  };
  $('#fWa').addEventListener('click', needName);
  $('#fMail').addEventListener('click', needName);
  $('#fCopy').addEventListener('click', async () => {
    const text = briefText();
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      const ta = document.createElement('textarea');
      ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.append(ta); ta.select();
      try { ok = document.execCommand('copy'); } catch (e2) { ok = false; }
      ta.remove();
    }
    $('#fCopied').textContent = ok ? 'Brief copiado. Pegalo donde quieras mandarlo.' : 'No se pudo copiar automáticamente.';
  });

  /* ================= HISTORIAS ================= */
  const story = $('#story'), card = $('#stCard');
  let seen = store.get('blk.seen', []);
  let st = null, holdT = 0;
  const slidesOf = (s) => (s.work ? s.work.filter((id) => byId[id]).map((id) => ({ w: byId[id] })) : (s.text || []).map((t) => ({ t })));

  function renderStories() {
    $('#stories').innerHTML = D.stories.map((s, i) => {
      const first = s.work && byId[s.work[0]];
      const av = first ? `<img src="${esc(first.poster)}" alt="" loading="lazy">` : '<b>blk</b>';
      return `<button class="sto${seen.includes(s.id) ? ' seen' : ''}" data-i="${i}" aria-label="Historia: ${esc(s.name)}">` +
        `<span class="av">${av}</span><span class="nm">${esc(s.name)}</span></button>`;
    }).join('');
  }
  $('#stories').addEventListener('click', (e) => {
    const b = e.target.closest('.sto');
    if (b) openStory(+b.dataset.i, b);
  });

  function openStory(i, from) {
    closeMenu();
    st = { i, j: 0, from };
    story.hidden = false;
    lock(true);
    const it = items[curSlot];
    if (it && it.vid) it.vid.pause();
    paintStory();
    $('#stClose').focus({ preventScroll: true });
  }
  function closeStory() {
    if (!st) return;
    const f = st.from;
    st = null;
    story.hidden = true;
    $('#stMedia').innerHTML = '';
    lock(false);
    renderStories();
    const it = items[curSlot];
    if (it && railOn && !cur) play(it.vid);
    elapsed = 0;
    if (f && document.contains(f)) f.focus({ preventScroll: true });
  }
  function paintStory() {
    const s = D.stories[st.i], slides = slidesOf(s), sl = slides[st.j];
    if (!seen.includes(s.id)) { seen.push(s.id); store.set('blk.seen', seen); }
    card.classList.remove('paused');
    card.classList.toggle('text', !sl.w);
    card.style.setProperty('--dur', SECS + (sl.w ? 0 : 1.5) + 's');
    $('#stName').textContent = s.name;
    $('#stBars').innerHTML = slides.map((_, j) => `<span><i class="${j < st.j ? 'done' : j === st.j ? 'run' : ''}"></i></span>`).join('');
    if (sl.w) {
      $('#stMedia').innerHTML = sl.w.video
        ? `<video muted playsinline autoplay preload="auto" poster="${esc(sl.w.poster)}" src="${esc(sl.w.video)}"></video>`
        : posterMedia(sl.w);
      play($('#stMedia video'));
      $('#stBody').innerHTML = `<small>${esc(sl.w.cat)} · ${esc(sl.w.kind)}</small><h3>${esc(sl.w.name)}</h3><p>${esc(sl.w.desc)}</p>`;
    } else {
      $('#stMedia').innerHTML = '';
      $('#stBody').innerHTML = `<small>blkstudio</small><h3>${esc(sl.t.t)}</h3><p>${esc(sl.t.d)}</p>`;
    }
    const cta = $('#stCta');
    const lastText = !sl.w && st.j === slides.length - 1;
    cta.hidden = !sl.w && !lastText;
    cta.textContent = sl.w ? 'Ver la web' : 'Armar mi brief';
    const run = $('#stBars i.run');
    if (run) run.addEventListener('animationend', stNext, { once: true });
  }
  function stNext() {
    if (!st) return;
    const s = D.stories[st.i];
    if (st.j < slidesOf(s).length - 1) st.j++;
    else if (st.i < D.stories.length - 1) { st.i++; st.j = 0; }
    else { closeStory(); return; }
    paintStory();
  }
  function stPrev() {
    if (!st) return;
    if (st.j > 0) st.j--;
    else if (st.i > 0) { st.i--; st.j = 0; }
    paintStory();
  }
  card.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.st-x, .st-cta')) return;
    holdT = performance.now();
    card.classList.add('paused');
    const vd = $('#stMedia video');
    if (vd) vd.pause();
  });
  const unhold = () => { card.classList.remove('paused'); const vd = $('#stMedia video'); if (vd && st) play(vd); };
  card.addEventListener('pointerup', unhold);
  card.addEventListener('pointercancel', unhold);
  const tapOk = () => performance.now() - holdT < 260;
  $('#stNext').addEventListener('click', (e) => { if (e.detail === 0 || tapOk()) stNext(); });
  $('#stPrev').addEventListener('click', (e) => { if (e.detail === 0 || tapOk()) stPrev(); });
  $('#stClose').addEventListener('click', closeStory);
  story.addEventListener('click', (e) => { if (e.target === story) closeStory(); });
  $('#stCta').addEventListener('click', () => {
    const sl = slidesOf(D.stories[st.i])[st.j];
    closeStory();
    if (sl.w) openWork(sl.w.id, null);
    else openCart();
  });

  /* ================= SECCIONES, MENÚ Y PIE ================= */
  $('#rows').innerHTML = WORK.map((w, i) =>
    `<li class="row"><div class="r-txt">` +
    `<span class="r-n">${String(i + 1).padStart(2, '0')}</span>` +
    `<p class="r-cat">${esc(w.cat)} · ${esc(w.kind)}</p><h3>${esc(w.name)}</h3>` +
    `<p class="r-desc">${esc(w.desc)}</p><p class="r-tags">${esc((w.services || []).join(' · '))}</p>` +
    `<div class="r-act"><button class="btn light" data-open="${esc(w.id)}">Ver ficha</button>` +
    (w.url ? `<a class="btn line" href="${esc(w.url)}" target="_blank" rel="noopener">${esc(host(w))} <span aria-hidden="true">↗</span></a>` : '') +
    `</div>${w.sample ? '<p class="sample">Proyecto de ejemplo</p>' : ''}</div>` +
    `<button class="r-media" data-open="${esc(w.id)}" aria-label="Ver la ficha de ${esc(w.name)}">` +
    `<span class="r-desk">${deskMedia(w, 'none')}</span><span class="scr r-phone">${phoneMedia(w)}</span></button></li>`).join('');
  $('#rows').addEventListener('click', (e) => {
    const b = e.target.closest('[data-open]');
    if (b) openWork(b.dataset.open, null);
  });
  // en Trabajos solo se reproducen los videos de la fila que está a la vista
  const rowIO = new IntersectionObserver((en) => en.forEach((x) => {
    $$('video', x.target).forEach((vd) => (x.isIntersecting && page === 'trabajos' && !cur ? play(vd) : vd.pause()));
  }), { threshold: 0.35 });
  $$('#rows .row').forEach((r) => rowIO.observe(r));
  $('#needs').innerHTML = D.needs.map((n) => `<li><b>${esc(n.n)}</b><span>${esc(n.d)}</span></li>`).join('');

  const menu = $('#menu'), menuBtn = $('#menuBtn');
  function closeMenu() { if (menu.hidden) return; menu.hidden = true; menuBtn.setAttribute('aria-expanded', 'false'); }
  menuBtn.addEventListener('click', () => {
    const open = menu.hidden;
    menu.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
  });
  menu.addEventListener('click', (e) => { if (e.target.closest('a')) closeMenu(); });

  /* Páginas del menú: #trabajos, #servicios, #contacto. Sin hash: la home. */
  const pagesEl = $('#pages'), PAGES = ['trabajos', 'servicios', 'contacto'];
  function route() {
    let h = decodeURIComponent(location.hash.slice(1));
    if (h === 'proceso') { h = 'contacto'; try { history.replaceState(null, '', '#contacto'); } catch (e) { /* file:// */ } } // enlaces viejos
    const p = PAGES.includes(h) ? h : null;
    if (p === page) return;
    closeMenu();
    if (st) closeStory();
    if (!drawer.hidden) closeCart();
    if (cur) closeWork();
    page = p;
    pagesEl.hidden = !p;
    document.body.classList.toggle('paged', !!p);
    $$('.pg', pagesEl).forEach((sec) => (sec.hidden = sec.dataset.page !== p));
    $$('.nav a, .menu a').forEach((a) => (a.getAttribute('href') === '#' + p ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    pagesEl.scrollTop = 0;
    // en el contacto no se ofrece elegir trabajos: sin la banda del brief ni el "Armar un brief" del pie
    $('#ctaBand').hidden = p === 'contacto';
    $('#footBrief').closest('li').hidden = p === 'contacto';
    if (p === 'contacto') { kForm.hidden = false; kDone.hidden = true; }
    if (p) {
      pagesEl.style.animation = 'none'; void pagesEl.offsetWidth; pagesEl.style.animation = '';
      const t = $(`.pg[data-page="${p}"] h2`, pagesEl);
      if (t) t.focus({ preventScroll: true });
      requestAnimationFrame(() => fitTall(pagesEl));
    } else $$('video', pagesEl).forEach((vd) => vd.pause());
    elapsed = 0;
    syncRail();
  }
  function goHome() {
    if (!page) return;
    try { history.pushState(null, '', location.pathname + location.search); route(); } catch (e) { location.hash = ''; }
  }
  addEventListener('hashchange', route);
  $$('a[href="#"]').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); closeMenu(); goHome(); }));

  const c = D.config, contact = [];
  if (c.whatsapp) contact.push(`<li><a href="https://wa.me/${esc(String(c.whatsapp).replace(/\D/g, ''))}" target="_blank" rel="noopener">WhatsApp</a></li>`);
  if (c.instagram) contact.push(`<li><a href="https://instagram.com/${esc(c.instagram)}" target="_blank" rel="noopener">Instagram</a></li>`);
  if (c.email) contact.push(`<li><a href="mailto:${esc(c.email)}">${esc(c.email)}</a></li>`);
  contact.push('<li><button id="footBrief">Armar un brief</button></li>');
  $('#contactLinks').innerHTML = contact.join('');
  $('#footBrief').addEventListener('click', openCart);
  $('#year').textContent = new Date().getFullYear();

  /* ================= CONTACTO =================
     Formulario común: el mensaje llega por mail (formsubmit.co) con el asunto de config.formSubject ("[blkstudio] …"). */
  const kForm = $('#cForm'), kDone = $('#kDone'), kErr = $('#kErr'), kSend = $('#kSend');
  const MAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
  const flag = (el, bad) => { el.setAttribute('aria-invalid', String(bad)); return bad; };
  const andList = (a) => (a.length > 1 ? `${a.slice(0, -1).join(', ')} y ${a[a.length - 1]}` : a[0]);
  function kFail(msg) { kErr.textContent = msg; kErr.hidden = false; }
  kForm.addEventListener('input', (e) => { if (e.target.getAttribute('aria-invalid') === 'true') flag(e.target, false); kErr.hidden = true; });
  kForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (kSend.classList.contains('busy')) return;
    const f = kForm.elements;
    const name = f.name.value.trim(), mail = f.email.value.trim(), brand = f.brand.value.trim(), msg = f.message.value.trim();
    const missing = [
      flag(f.name, !name) && 'tu nombre',
      flag(f.email, !MAIL.test(mail)) && (mail ? 'un mail válido' : 'tu mail'),
      flag(f.message, !msg) && 'qué querés hacer',
    ].filter(Boolean);
    if (missing.length) { kFail(`Falta ${andList(missing)}.`); $('[aria-invalid=true]', kForm).focus(); return; }
    const sent = () => { $('#kDoneMail').textContent = mail; kForm.reset(); kForm.hidden = true; kDone.hidden = false; kDone.focus(); };
    if (f._honey.value) { sent(); return; } // robot: se hace como que salió
    const to = String(c.form || '').replace(/[^\w@.+-]/g, '');
    if (!to) { kFail('El formulario todavía no tiene un mail de destino configurado.'); return; }
    kSend.classList.add('busy');
    $('.t', kSend).textContent = 'Enviando…';
    try {
      const r = await fetch(`https://formsubmit.co/ajax/${to}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({
          Nombre: name, email: mail, 'Marca o proyecto': brand || '—', Mensaje: msg,
          _subject: `${c.formSubject || '[blkstudio]'} Nuevo contacto: ${name}`, _replyto: mail, _template: 'table', _captcha: 'false',
        }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok || String(j.success) !== 'true') throw new Error(j.message || 'HTTP ' + r.status);
      sent();
    } catch (err) {
      kFail(/activ/i.test(err.message)
        ? 'Falta activar el formulario: en el mail de destino llegó un correo de FormSubmit, tocá "Activate Form".'
        : 'No se pudo enviar. Revisá tu conexión y probá de nuevo.');
    } finally {
      kSend.classList.remove('busy');
      $('.t', kSend).textContent = 'Enviar';
    }
  });

  /* ================= GENERAL ================= */
  let locks = 0;
  function lock(on) {
    locks = Math.max(0, locks + (on ? 1 : -1));
    document.body.classList.toggle('lock', locks > 0);
  }

  addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (st) closeStory();
      else if (!drawer.hidden) closeCart();
      else if (cur) closeWork();
      else if (!menu.hidden) closeMenu();
      else if (e.target.closest && e.target.closest('#cForm')) e.target.blur(); // escribiendo: no perder lo escrito
      else goHome();
    }
    if (homeActive() && !e.altKey && !e.ctrlKey && !e.metaKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) {
      const d = { ArrowDown: 1, PageDown: 1, ArrowUp: -1, PageUp: -1 }[e.key] ||
        (e.target !== rail && { ArrowRight: 1, ArrowLeft: -1 }[e.key]);
      if (d) { e.preventDefault(); target = snap(target); go(d); }
    }
    if (st && e.key === 'ArrowRight') stNext();
    if (st && e.key === 'ArrowLeft') stPrev();
    if (cur && !st && drawer.hidden && !e.target.closest('#chips, .tabs')) {
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    }
  });
  addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const box = st ? story : !drawer.hidden ? drawer : cur ? sheet : null;
    if (!box) return;
    const f = $$('button:not([hidden]), a[href]:not([hidden]), input, textarea', box).filter((el) => el.offsetParent !== null);
    if (!f.length) return;
    const first = f[0], lastEl = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); lastEl.focus(); }
    else if (!e.shiftKey && document.activeElement === lastEl) { e.preventDefault(); first.focus(); }
    else if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
  });

  function frame(t) {
    const dt = Math.min(0.05, Math.max(0.001, (t - last) / 1000));
    last = t;
    if ((!drag || (!drag.rail && drag.axis !== 'x')) && !frozen) {
      // resorte hacia la pieza objetivo
      const steps = 4, h = dt / steps;
      for (let s = 0; s < steps; s++) {
        const a = 70 * (target - x) - 14 * v;
        v += a * h;
        x += v * h;
      }
      if (Math.abs(target - x) < 0.3 && Math.abs(v) < 3) { x = target; v = 0; }
    }
    const fv = (x - px) / dt;
    px = x;
    const fa = Math.max(-12000, Math.min(12000, (fv - pv) / dt));
    pv = fv;
    acc += (fa - acc) * Math.min(1, dt * 16);
    if (count) {
      setCurrent();
      const settled = !drag && Math.abs(target - x) < 1;
      if (auto && settled && railOn && !frozen && !st && drawer.hidden && !document.hidden) {
        elapsed += dt;
        if (elapsed >= SECS) go(1);
      }
      const it = items[curSlot];
      if (it) it.cap.style.setProperty('--p', Math.min(1, elapsed / SECS).toFixed(3));
      if (railOn) stepRail(dt);
    }
    stepSheet(dt);
    requestAnimationFrame(frame);
  }

  renderStories();
  renderCart();
  route();
  layout();
  setAuto(!RM.matches);
  // Entrada: el perchero llega deslizándose y las piezas se balancean
  target = W / 2;
  x = RM.matches ? target : target + sp * 1.6;
  px = x;
  requestAnimationFrame((t) => { last = t; requestAnimationFrame(frame); });
}
