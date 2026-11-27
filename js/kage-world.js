/**
 * Kage 3D World — Futuristic Obsidian & Crimson Architectural Sanctuary
 *
 * Preserves ThreeUI KageLandingPage's exact rendering architecture:
 * - Procedural canvas textures & Sobel normal maps
 * - Half-float multi-pass Gaussian mip bloom + ACES Filmic composite
 * - CatmullRomCurve3 scroll-driven camera rig + aspect compensation
 * - 3D world-space staggered wordmark ("SNEHASHIS")
 * - Live scissored sub-viewport camera (.peek-fr)
 * - 96x96 WebGL2 Cloth Physics simulation on project showcase plates
 * - Adaptive performance resolution scaling
 */
(function () {
  'use strict';

  const Q = new URLSearchParams(location.search);
  const qs = (k, d) => { const v = Q.get(k); return v === null ? d : v; };
  const qn = (k, d) => { const v = Q.get(k); return v === null ? d : parseFloat(v); };

  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COARSE = matchMedia('(hover: none)').matches;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const sat = (v) => clamp(v, 0, 1);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (e0, e1, x) => {
    const t = sat((x - e0) / (e1 - e0));
    return t * t * (3 - 2 * t);
  };
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);
  const TAU = Math.PI * 2;
  const damp = (cur, to, rate, dt) => lerp(cur, to, 1 - Math.exp(-rate * dt));

  function mulberry32(a) {
    return function () {
      a |= 0;
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function noise2D(seed) {
    const rnd = mulberry32(seed);
    const p = new Uint8Array(256);
    const perm = new Uint8Array(512);
    for (let i = 0; i < 256; i++) p[i] = i;
    for (let i = 255; i > 0; i--) {
      const j = (rnd() * (i + 1)) | 0;
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    const G = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    return function (x, y) {
      const xi = Math.floor(x);
      const yi = Math.floor(y);
      const X = xi & 255;
      const Y = yi & 255;
      const xf = x - xi;
      const yf = y - yi;
      const u = fade(xf);
      const v = fade(yf);
      const g = (h, dx, dy) => {
        const q = G[h & 7];
        return q[0] * dx + q[1] * dy;
      };
      const aa = perm[perm[X] + Y];
      const ab = perm[perm[X] + Y + 1];
      const ba = perm[perm[X + 1] + Y];
      const bb = perm[perm[X + 1] + Y + 1];
      return lerp(
        lerp(g(aa, xf, yf), g(ba, xf - 1, yf), u),
        lerp(g(ab, xf, yf - 1), g(bb, xf - 1, yf - 1), u),
        v
      );
    };
  }

  function fbm(n, x, y, oct, lac, gain) {
    let a = 0.5;
    let f = 1;
    let s = 0;
    let m = 0;
    for (let i = 0; i < (oct || 4); i++) {
      s += a * n(x * f, y * f);
      m += a;
      a *= gain || 0.5;
      f *= lac || 2;
    }
    return s / m;
  }

  function cvs(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  const hex = (r, g, b) => 'rgb(' + (r | 0) + ',' + (g | 0) + ',' + (b | 0) + ')';

  function fbmCanvas(W, H, seed, octaves, baseCells, contrast) {
    const out = cvs(W, H);
    const o = out.getContext('2d');
    o.fillStyle = '#808080';
    o.fillRect(0, 0, W, H);
    let cells = baseCells || 3;
    let alpha = 1;
    for (let i = 0; i < (octaves || 5); i++) {
      const n = cvs(cells, cells);
      const nx = n.getContext('2d');
      const im = nx.createImageData(cells, cells);
      const d = im.data;
      const r = mulberry32(seed + i * 977);
      for (let k = 0; k < cells * cells; k++) {
        const v = 128 + (r() - 0.5) * 255 * (contrast || 1);
        d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = clamp(v, 0, 255);
        d[k * 4 + 3] = 255;
      }
      nx.putImageData(im, 0, 0);
      o.globalAlpha = alpha;
      o.globalCompositeOperation = i === 0 ? 'source-over' : 'overlay';
      o.imageSmoothingEnabled = true;
      o.imageSmoothingQuality = 'high';
      o.drawImage(n, 0, 0, W, H);
      cells *= 2;
      alpha *= 0.62;
    }
    o.globalAlpha = 1;
    o.globalCompositeOperation = 'source-over';
    return out;
  }

  function normalFromHeight(hc, strength) {
    const W = hc.width;
    const H = hc.height;
    const b = cvs(W, H);
    const bx = b.getContext('2d');
    bx.filter = 'blur(1.1px)';
    bx.drawImage(hc, 0, 0);
    bx.filter = 'none';
    const src = bx.getImageData(0, 0, W, H).data;
    const out = cvs(W, H);
    const ox = out.getContext('2d');
    const im = ox.createImageData(W, H);
    const d = im.data;
    const at = (x, y) => src[(((y + H) % H) * W + ((x + W) % W)) * 4] / 255;
    const s = strength || 2.4;
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const gx = (at(x + 1, y) - at(x - 1, y)) * s;
        const gy = (at(x, y + 1) - at(x, y - 1)) * s;
        const nx = -gx;
        const ny = gy;
        const nz = 1;
        const il = 1 / Math.hypot(nx, ny, nz);
        const i = (y * W + x) * 4;
        d[i] = (nx * il * 0.5 + 0.5) * 255;
        d[i + 1] = (ny * il * 0.5 + 0.5) * 255;
        d[i + 2] = (nz * il * 0.5 + 0.5) * 255;
        d[i + 3] = 255;
      }
    }
    ox.putImageData(im, 0, 0);
    return out;
  }

  /* ---------------------------------------------- Procedural Surface Maps */
  /* Architectural dark titanium-concrete panels */
  function texWall() {
    const W = 512, H = 512;
    const c = cvs(W, H), x = c.getContext('2d');
    x.fillStyle = '#0e1317';
    x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'overlay';
    x.globalAlpha = 0.78;
    x.drawImage(fbmCanvas(W, H, 41, 5, 3, 1), 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';

    const rnd = mulberry32(7);
    for (let i = 1; i < 6; i++) {
      const y = (H / 6) * i;
      x.fillStyle = 'rgba(0,0,0,.52)';
      x.fillRect(0, y - 1.5, W, 3);
      x.fillStyle = 'rgba(200,215,220,.05)';
      x.fillRect(0, y + 2, W, 1.5);
    }
    for (let i = 0; i < 120; i++) {
      const sx = rnd() * W;
      const w = 0.6 + rnd() * 2.4;
      const top = rnd() * H * 0.5;
      const len = H * (0.4 + rnd() * 0.6);
      const g = x.createLinearGradient(0, top, 0, top + len);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.25, rnd() > 0.45 ? 'rgba(0,0,0,.22)' : 'rgba(170,195,205,.045)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      x.fillRect(sx, top, w, len);
    }

    const h = cvs(W, H), hx = h.getContext('2d');
    hx.fillStyle = '#808080';
    hx.fillRect(0, 0, W, H);
    hx.globalAlpha = 0.5;
    hx.drawImage(fbmCanvas(W, H, 41, 4, 6, 1), 0, 0);
    hx.globalAlpha = 1;
    for (let i = 1; i < 6; i++) {
      hx.fillStyle = '#262626';
      hx.fillRect(0, (H / 6) * i - 2, W, 4);
    }
    return { map: c, normal: normalFromHeight(h, 2.0) };
  }

  /* Wet obsidian slate courtyard slabs */
  function texFloor() {
    const W = 512, H = 512;
    const c = cvs(W, H), x = c.getContext('2d');
    const rnd = mulberry32(23);
    x.fillStyle = '#090d10';
    x.fillRect(0, 0, W, H);
    const N = 4, S = W / N;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const t = 0.84 + rnd() * 0.34;
        x.fillStyle = hex(11 * t, 15 * t, 18 * t);
        x.fillRect(i * S + 1.5, j * S + 1.5, S - 3, S - 3);
      }
    }
    x.globalCompositeOperation = 'overlay';
    x.globalAlpha = 0.52;
    x.drawImage(fbmCanvas(W, H, 63, 5, 4, 1), 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
    x.strokeStyle = 'rgba(0,0,0,.78)';
    x.lineWidth = 3;
    for (let i = 0; i <= N; i++) {
      x.beginPath(); x.moveTo(i * S, 0); x.lineTo(i * S, H); x.stroke();
      x.beginPath(); x.moveTo(0, i * S); x.lineTo(W, i * S); x.stroke();
    }

    const h = cvs(W, H), hx = h.getContext('2d');
    hx.fillStyle = '#8c8c8c';
    hx.fillRect(0, 0, W, H);
    hx.globalAlpha = 0.35;
    hx.drawImage(fbmCanvas(W, H, 63, 4, 8, 1), 0, 0);
    hx.globalAlpha = 1;
    hx.strokeStyle = '#303030';
    hx.lineWidth = 5;
    for (let i = 0; i <= N; i++) {
      hx.beginPath(); hx.moveTo(i * S, 0); hx.lineTo(i * S, H); hx.stroke();
      hx.beginPath(); hx.moveTo(0, i * S); hx.lineTo(W, i * S); hx.stroke();
    }

    const r = cvs(256, 256), rx = r.getContext('2d');
    rx.fillStyle = '#181818';
    rx.fillRect(0, 0, 256, 256);
    rx.globalAlpha = 0.92;
    rx.globalCompositeOperation = 'lighten';
    rx.drawImage(fbmCanvas(256, 256, 77, 4, 3, 1.5), 0, 0);
    rx.globalAlpha = 1;
    rx.globalCompositeOperation = 'source-over';
    return { map: c, normal: normalFromHeight(h, 1.5), rough: r };
  }

  /* Brushed dark architectural titanium / alloy */
  function texAlloy(seed, opt) {
    const o = opt || {}, W = 512, H = 512;
    const c = cvs(W, H), x = c.getContext('2d');
    const h = cvs(W, H), hx = h.getContext('2d');
    const r = cvs(W, H), rx = r.getContext('2d');
    const rnd = mulberry32(seed || 13);
    const base = o.base || [24, 28, 32];
    x.fillStyle = hex(base[0], base[1], base[2]);
    x.fillRect(0, 0, W, H);
    hx.fillStyle = '#808080';
    hx.fillRect(0, 0, W, H);
    rx.fillStyle = o.rough || '#7a7a7a';
    rx.fillRect(0, 0, W, H);

    /* vertical brushed machining striations */
    for (let i = 0; i < 420; i++) {
      const px = rnd() * W;
      const py = rnd() * H;
      const ln = 24 + rnd() * 140;
      const lt = rnd() > 0.5;
      x.fillStyle = lt ? 'rgba(210,224,232,0.04)' : 'rgba(0,0,0,0.22)';
      x.fillRect(px, py, 0.8 + rnd() * 1.1, ln);
      hx.fillStyle = lt ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.16)';
      hx.fillRect(px, py, 0.8 + rnd() * 1.1, ln);
    }

    /* precision panel seams */
    const cols = o.panels === undefined ? 4 : o.panels;
    if (cols > 0) {
      for (let i = 1; i < cols; i++) {
        const px = (W / cols) * i;
        x.fillStyle = 'rgba(0,0,0,0.75)';
        x.fillRect(px - 1, 0, 2, H);
        x.fillStyle = 'rgba(200,220,225,0.08)';
        x.fillRect(px + 1, 0, 1, H);
        hx.fillStyle = '#202020';
        hx.fillRect(px - 1.5, 0, 3, H);
      }
    }

    x.globalCompositeOperation = 'overlay';
    x.globalAlpha = 0.28;
    x.drawImage(fbmCanvas(256, 256, seed + 19, 4, 4, 1), 0, 0, W, H);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
    return { map: c, normal: normalFromHeight(h, o.relief || 2.1), rough: r };
  }

  /* Crimson anodized architectural lacquer for the entry portal */
  function texCrimsonAlloy() {
    const W = 512, H = 512;
    const base = texAlloy(131, { base: [28, 16, 16], panels: 0 });
    const c = cvs(W, H), x = c.getContext('2d');
    const h = cvs(W, H), hx = h.getContext('2d');
    const r = cvs(W, H), rx = r.getContext('2d');
    const rnd = mulberry32(5);
    x.drawImage(base.map, 0, 0);
    hx.fillStyle = '#808080';
    hx.fillRect(0, 0, W, H);
    rx.fillStyle = '#5c5c5c';
    rx.fillRect(0, 0, W, H);

    x.globalAlpha = 0.82;
    x.fillStyle = '#8e1712';
    x.fillRect(0, 0, W, H);
    x.globalAlpha = 1;

    x.globalCompositeOperation = 'multiply';
    x.globalAlpha = 0.36;
    x.drawImage(base.map, 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';

    /* fine brushed metallic highlights */
    for (let i = 0; i < 160; i++) {
      const sx = rnd() * W;
      const top = rnd() * H;
      const len = H * (0.2 + rnd() * 0.6);
      const g = x.createLinearGradient(0, top, 0, top + len);
      g.addColorStop(0, 'rgba(0,0,0,0)');
      g.addColorStop(0.3, rnd() > 0.5 ? 'rgba(12,4,4,.26)' : 'rgba(255,140,120,.08)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = g;
      x.fillRect(sx, top, 0.7 + rnd() * 2.1, len);
    }

    return { map: c, normal: normalFromHeight(h, 1.8), rough: r };
  }

  /* Precision dark basalt stone for pylons */
  function texBasalt(seed) {
    const W = 256, H = 256;
    const c = cvs(W, H), x = c.getContext('2d');
    const h = cvs(W, H), hx = h.getContext('2d');
    const r = cvs(W, H), rx = r.getContext('2d');
    const rnd = mulberry32(seed || 17);
    x.fillStyle = '#24292c';
    x.fillRect(0, 0, W, H);
    hx.fillStyle = '#808080';
    hx.fillRect(0, 0, W, H);
    rx.fillStyle = '#c8c8c8';
    rx.fillRect(0, 0, W, H);

    for (let i = 0; i < 2400; i++) {
      const s = 0.5 + rnd() * 2.0;
      const px = rnd() * W, py = rnd() * H;
      x.fillStyle = rnd() > 0.5 ? 'rgba(200,212,216,.12)' : 'rgba(6,8,10,.26)';
      x.fillRect(px, py, s, s);
      hx.fillStyle = rnd() > 0.5 ? 'rgba(255,255,255,.15)' : 'rgba(0,0,0,.20)';
      hx.fillRect(px, py, s, s);
    }
    return { map: c, normal: normalFromHeight(h, 2.6), rough: r };
  }

  /* Precision architectural micro-lattice screen */
  function texLattice() {
    const W = 512, H = 384, c = cvs(W, H), x = c.getContext('2d');
    x.clearRect(0, 0, W, H);
    x.fillStyle = 'rgba(223,231,224,0.04)';
    x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(8,10,12,0.92)';
    const cols = 16, rows = 10;
    x.lineWidth = 3;
    for (let i = 1; i < cols; i++) {
      x.beginPath(); x.moveTo((W / cols) * i, 0); x.lineTo((W / cols) * i, H); x.stroke();
    }
    for (let j = 1; j < rows; j++) {
      x.beginPath(); x.moveTo(0, (H / rows) * j); x.lineTo(W, (H / rows) * j); x.stroke();
    }
    x.lineWidth = 9;
    x.strokeStyle = 'rgba(5,7,10,0.96)';
    x.strokeRect(0, 0, W, H);
    return c;
  }

  /* Geometric diamond shard for instanced floating particles */
  function texShard() {
    const S = 64, c = cvs(S, S), x = c.getContext('2d');
    x.translate(S / 2, S / 2);
    x.beginPath();
    x.moveTo(0, -S * 0.44);
    x.lineTo(S * 0.24, 0);
    x.lineTo(0, S * 0.44);
    x.lineTo(-S * 0.24, 0);
    x.closePath();
    x.fillStyle = '#ffffff';
    x.fill();
    return c;
  }

  function texSky() {
    const W = 512, H = 512, c = cvs(W, H), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, 'rgb(5,8,12)');
    g.addColorStop(0.38, 'rgb(11,17,24)');
    g.addColorStop(0.72, 'rgb(16,24,31)');
    g.addColorStop(1, 'rgb(12,18,24)');
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    x.globalAlpha = 0.30;
    x.globalCompositeOperation = 'overlay';
    x.drawImage(fbmCanvas(W, H, 313, 5, 3, 0.9), 0, 0);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';
    const wg = x.createRadialGradient(W * 0.68, H * 0.95, 4, W * 0.68, H * 0.95, W * 0.44);
    wg.addColorStop(0, 'rgba(180,44,32,.26)');
    wg.addColorStop(0.5, 'rgba(96,26,24,.10)');
    wg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = wg;
    x.fillRect(0, 0, W, H);

    const rnd = mulberry32(881);
    for (let i = 0; i < 420; i++) {
      const sx = rnd() * W, sy = rnd() * H * 0.78, r = 0.5 + rnd() * rnd() * 1.6;
      x.fillStyle = 'rgba(218,234,242,' + (0.12 + rnd() * 0.44) * (1 - sy / H) + ')';
      x.beginPath();
      x.arc(sx, sy, r, 0, TAU);
      x.fill();
    }
    return c;
  }

  function texRidge() {
    const W = 1024, H = 256, c = cvs(W, H), x = c.getContext('2d');
    const n = noise2D(1207);
    x.beginPath();
    x.moveTo(0, H);
    for (let i = 0; i <= W; i += 4) {
      const t = i / W;
      const ridge = 0.44 + 0.30 * (fbm(n, t * 2.6, 0.5, 4, 2.1, 0.55) * 0.5 + 0.5) +
                    0.14 * (fbm(n, t * 8.2, 3.1, 3, 2.2, 0.5) * 0.5 + 0.5);
      x.lineTo(i, H - ridge * H * 0.82);
    }
    x.lineTo(W, H);
    x.closePath();
    x.fillStyle = '#050809';
    x.fill();
    return c;
  }

  /* Procedural Crimson Eclipse Moon (preserved from Kage) */
  function texMoon() {
    const S = 512, c = cvs(S, S), x = c.getContext('2d');
    const R = S / 2 - 1, rnd = mulberry32(91);
    const px = (u, v) => [S / 2 + u * R, S / 2 + v * R];
    x.beginPath();
    x.arc(S / 2, S / 2, R, 0, TAU);
    x.closePath();
    x.save();
    x.clip();

    const g = x.createRadialGradient(S * 0.46, S * 0.44, S * 0.05, S / 2, S / 2, R);
    g.addColorStop(0, 'rgb(152,152,152)');
    g.addColorStop(0.55, 'rgb(160,160,160)');
    g.addColorStop(0.86, 'rgb(180,180,180)');
    g.addColorStop(1, 'rgb(198,198,198)');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);

    x.globalCompositeOperation = 'overlay';
    x.globalAlpha = 0.48;
    x.drawImage(fbmCanvas(256, 256, 517, 5, 4, 1.1), 0, 0, S, S);
    x.globalAlpha = 1;
    x.globalCompositeOperation = 'source-over';

    const seas = [
      [-0.52, -0.06, 0.46, 0.80],
      [-0.26, -0.38, 0.31, 0.92],
      [0.13, -0.31, 0.20, 0.88],
      [0.30, -0.08, 0.23, 0.84],
      [0.45, 0.12, 0.15, 0.78],
      [0.27, 0.27, 0.12, 0.74],
      [0.57, -0.30, 0.12, 0.95],
      [-0.27, 0.30, 0.19, 0.70],
      [-0.47, 0.25, 0.13, 0.72]
    ];
    const sea = cvs(S, S), sx = sea.getContext('2d');
    seas.forEach(([u, v, rad, dk]) => {
      for (let i = 0; i < 20; i++) {
        const a = rnd() * TAU, off = rnd() * rad * 0.66;
        const [bx, by] = px(u + Math.cos(a) * off, v + Math.sin(a) * off * 0.8);
        const rr = rad * R * (0.30 + rnd() * 0.46);
        const bg = sx.createRadialGradient(bx, by, rr * 0.2, bx, by, rr);
        bg.addColorStop(0, 'rgba(0,0,0,' + (dk * 0.14).toFixed(3) + ')');
        bg.addColorStop(1, 'rgba(0,0,0,0)');
        sx.fillStyle = bg;
        sx.beginPath();
        sx.arc(bx, by, rr, 0, TAU);
        sx.fill();
      }
    });
    x.save();
    x.filter = 'blur(9px)';
    x.globalAlpha = 0.88;
    x.drawImage(sea, 0, 0);
    x.restore();

    for (let i = 0; i < 420; i++) {
      const a = rnd() * TAU, rr = Math.sqrt(rnd()) * 0.96;
      const u = Math.cos(a) * rr, v = Math.sin(a) * rr;
      const [cx2, cy] = px(u, v);
      const r = 1 + rnd() * rnd() * 14;
      const fade = 0.55 + 0.45 * Math.sqrt(Math.max(0, 1 - rr * rr));
      const lg = x.createLinearGradient(cx2 - r, cy - r, cx2 + r, cy + r);
      lg.addColorStop(0, 'rgba(255,255,255,' + (0.28 * fade).toFixed(3) + ')');
      lg.addColorStop(0.5, 'rgba(255,255,255,0)');
      lg.addColorStop(1, 'rgba(0,0,0,' + (0.34 * fade).toFixed(3) + ')');
      x.strokeStyle = lg;
      x.lineWidth = Math.max(0.8, r * 0.25);
      x.beginPath();
      x.arc(cx2, cy, r, 0, TAU);
      x.stroke();
    }
    x.restore();

    const fe = x.createRadialGradient(S / 2, S / 2, R - 2.5, S / 2, S / 2, R);
    fe.addColorStop(0, 'rgba(0,0,0,1)');
    fe.addColorStop(1, 'rgba(0,0,0,0)');
    x.globalCompositeOperation = 'destination-in';
    x.fillStyle = fe;
    x.fillRect(0, 0, S, S);
    x.globalCompositeOperation = 'source-over';
    return c;
  }

  function texGlow(inner, mid) {
    const S = 256, c = cvs(S, S), x = c.getContext('2d');
    const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, inner || 'rgba(255,255,255,1)');
    g.addColorStop(0.28, mid || 'rgba(255,255,255,.36)');
    g.addColorStop(0.62, 'rgba(255,255,255,.07)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    return c;
  }

  function texWisp() {
    const S = 128, c = cvs(S, S), x = c.getContext('2d');
    const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.08, 'rgba(236,248,255,.90)');
    g.addColorStop(0.20, 'rgba(140,192,248,.38)');
    g.addColorStop(0.45, 'rgba(91,155,246,.12)');
    g.addColorStop(1, 'rgba(91,155,246,0)');
    x.fillStyle = g;
    x.fillRect(0, 0, S, S);
    return c;
  }

  /* Procedural foreground architectural monolith silhouettes */
  function texMonolithCutout(seed, opt) {
    opt = opt || {};
    const W = 1024, H = 768;
    const c = cvs(W, H), x = c.getContext('2d');
    const rnd = mulberry32(seed);
    const side = opt.side || 'left';
    const fins = opt.fins || 6;

    for (let i = 0; i < fins; i++) {
      const t = i / fins;
      const bw = W * (0.09 + rnd() * 0.10);
      const bh = H * (0.34 + (1 - t) * 0.42 + rnd() * 0.14);
      const bx = side === 'left'
        ? t * W * 0.56 + rnd() * 20
        : W - t * W * 0.56 - bw - rnd() * 20;
      const by = H - bh;

      const g = x.createLinearGradient(bx, by, bx, H);
      g.addColorStop(0, '#101519');
      g.addColorStop(0.6, '#090c0f');
      g.addColorStop(1, '#040608');
      x.fillStyle = g;
      x.beginPath();
      x.moveTo(bx, H);
      x.lineTo(bx, by + 18);
      x.lineTo(bx + bw * 0.18, by);
      x.lineTo(bx + bw, by);
      x.lineTo(bx + bw, H);
      x.closePath();
      x.fill();

      // Subtle architectural rim light on one edge
      x.strokeStyle = 'rgba(223,231,224,0.08)';
      x.lineWidth = 1.5;
      x.beginPath();
      x.moveTo(bx + bw * 0.18, by);
      x.lineTo(bx + bw, by);
      x.stroke();

      // Occasional slim crimson telemetry slit
      if (i === 1 || i === 3) {
        x.fillStyle = 'rgba(224,35,28,0.42)';
        x.fillRect(bx + bw * 0.25, by + 26, bw * 0.45, 2);
      }
    }
    return c;
  }

  function texTerrainCutout(seed) {
    const W = 1280, H = 512, c = cvs(W, H), x = c.getContext('2d');
    const n = noise2D(seed * 7 + 11);
    x.beginPath();
    x.moveTo(0, H);
    for (let i = 0; i <= W; i += 6) {
      const t = i / W;
      const env = Math.sin(t * Math.PI);
      const h = env * (0.36 + 0.34 * (fbm(n, t * 3.8, 0.5, 4, 2.1, 0.5) * 0.5 + 0.5));
      x.lineTo(i, H - h * H);
    }
    x.lineTo(W, H);
    x.closePath();
    const g = x.createLinearGradient(0, H * 0.3, 0, H);
    g.addColorStop(0, '#0f1417');
    g.addColorStop(1, '#040608');
    x.fillStyle = g;
    x.fill();
    return c;
  }

  /* ---------------------------------------------- WebGL Setup & Scene */
  const canvas = document.getElementById('gl');
  const vpW = () => document.documentElement.clientWidth || innerWidth;
  const vpH = () => document.documentElement.clientHeight || innerHeight;

  let renderer, scene, camera, maxAniso = 1;
  const HI = qs('q', COARSE ? 'low' : 'high');
  const LOW = HI === 'low';
  const WANT_POST = qs('post', '1') !== '0';
  const WANT_SHADOW = qs('shadow', LOW ? '0' : '1') !== '0';
  const DPR_CAP = qn('dpr', LOW ? 1.4 : 1.8);
  const PERF = { scale: 1, acc: 0, n: 0, locked: qs('adapt', '1') === '0' };

  const WORLD = {};
  const LIB = {};
  const lib = (k, f) => LIB[k] || (LIB[k] = f());

  function initGL() {
    if (qs('nogl', '0') !== '0' || !window.THREE) throw new Error('webgl disabled');
    renderer = new THREE.WebGLRenderer({
      canvas: canvas,
      antialias: !WANT_POST,
      alpha: false,
      powerPreference: 'high-performance'
    });
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, DPR_CAP));
    renderer.setSize(vpW(), vpH(), true);
    renderer.outputEncoding = WANT_POST ? THREE.LinearEncoding : THREE.sRGBEncoding;
    renderer.toneMapping = WANT_POST ? THREE.NoToneMapping : THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setClearColor(0x05070a, 1);
    if (WANT_SHADOW) {
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    }
    maxAniso = renderer.capabilities.getMaxAnisotropy();
    scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(0x050a0e, 0.0168);
    scene.background = new THREE.Color(0x060a0d);
    camera = new THREE.PerspectiveCamera(36, vpW() / vpH(), 0.35, 220);
    scene.add(camera);
  }

  function tx(canvasEl, o) {
    o = o || {};
    const t = new THREE.CanvasTexture(canvasEl);
    t.wrapS = t.wrapT = o.wrap || THREE.ClampToEdgeWrapping;
    if (o.repeat) t.repeat.set(o.repeat[0], o.repeat[1]);
    t.anisotropy = Math.min(o.aniso || 8, maxAniso);
    if (o.srgb !== false) t.encoding = THREE.sRGBEncoding;
    t.needsUpdate = true;
    return t;
  }

  const hdr = (r, g, b) => new THREE.Color().setRGB(r, g, b);

  function surface(t, rep, o) {
    o = o || {};
    const wrap = THREE.RepeatWrapping;
    const aniso = o.aniso || 8;
    const m = new THREE.MeshStandardMaterial({
      map: tx(t.map, { wrap, repeat: rep, aniso }),
      normalMap: tx(t.normal, { wrap, repeat: rep, srgb: false, aniso }),
      normalScale: new THREE.Vector2(
        o.normal === undefined ? 0.8 : o.normal,
        o.normal === undefined ? 0.8 : o.normal
      ),
      color: o.color === undefined ? 0xffffff : o.color,
      roughness: o.roughness === undefined ? 1 : o.roughness,
      metalness: o.metalness === undefined ? 0.06 : o.metalness
    });
    if (t.rough) m.roughnessMap = tx(t.rough, { wrap, repeat: rep, srgb: false });
    return m;
  }

  function mergeGeos(list) {
    let vN = 0, iN = 0;
    list.forEach((g) => {
      vN += g.attributes.position.count;
      iN += g.index.count;
    });
    const pos = new Float32Array(vN * 3);
    const nor = new Float32Array(vN * 3);
    const uv = new Float32Array(vN * 2);
    const idx = vN > 65535 ? new Uint32Array(iN) : new Uint16Array(iN);
    let vo = 0, io = 0;
    list.forEach((g) => {
      pos.set(g.attributes.position.array, vo * 3);
      nor.set(g.attributes.normal.array, vo * 3);
      uv.set(g.attributes.uv.array, vo * 2);
      const gi = g.index.array;
      for (let i = 0; i < gi.length; i++) idx[io + i] = gi[i] + vo;
      io += gi.length;
      vo += g.attributes.position.count;
      g.dispose();
    });
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    out.setIndex(new THREE.BufferAttribute(idx, 1));
    return out;
  }

  /* ---------------------------------------------- Architectural Geometry */
  const PODIUM = 7.0;
  const STEPS = 40;
  const STAIR_Z0 = -11.0;
  const STAIR_RUN = 0.55;
  const STAIR_W = 8.4;
  const TEMPLE_Z = -44;

  function buildShell() {
    const wallT = texWall();
    const wallMat = new THREE.MeshStandardMaterial({
      map: tx(wallT.map, { wrap: THREE.RepeatWrapping, repeat: [4, 1.4] }),
      normalMap: tx(wallT.normal, { wrap: THREE.RepeatWrapping, repeat: [4, 1.4], srgb: false }),
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughness: 0.72,
      metalness: 0.14,
      color: 0x525c62
    });

    const sky = new THREE.Mesh(
      new THREE.PlaneGeometry(360, 190),
      new THREE.MeshBasicMaterial({
        color: hdr(0.60, 0.70, 0.80),
        map: tx(texSky()),
        depthWrite: false,
        fog: false,
        toneMapped: false
      })
    );
    sky.position.set(0, 62, -108);
    sky.renderOrder = 0;
    scene.add(sky);
    WORLD.sky = sky;

    const ridgeMap = tx(texRidge(), { wrap: THREE.RepeatWrapping, repeat: [1.7, 1] });
    [[-90, 13, 300, 26, 0], [-63, 9.5, 210, 19, 16]].forEach((r, i) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(r[2], r[3]),
        new THREE.MeshBasicMaterial({
          map: i ? tx(texRidge()) : ridgeMap,
          transparent: true,
          color: i ? 0x0a1015 : 0x06090d,
          depthWrite: false,
          fog: false
        })
      );
      m.position.set(r[4], r[1], r[0]);
      m.renderOrder = 1;
      scene.add(m);
    });

    const fT = texFloor();
    const floorMat = new THREE.MeshStandardMaterial({
      map: tx(fT.map, { wrap: THREE.RepeatWrapping, repeat: [7, 7], aniso: 16 }),
      normalMap: tx(fT.normal, { wrap: THREE.RepeatWrapping, repeat: [7, 7], srgb: false, aniso: 16 }),
      roughnessMap: tx(fT.rough, { wrap: THREE.RepeatWrapping, repeat: [3.4, 3.4], srgb: false }),
      normalScale: new THREE.Vector2(0.30, 0.30),
      roughness: 0.68,
      metalness: 0.12,
      color: 0x69757a
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(150, 150), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(0, 0, -18);
    floor.receiveShadow = true;
    scene.add(floor);
    WORLD.floor = floor;

    const platMat = new THREE.MeshStandardMaterial({
      map: tx(fT.map, { wrap: THREE.RepeatWrapping, repeat: [3, 1.2], aniso: 16 }),
      normalMap: tx(fT.normal, { wrap: THREE.RepeatWrapping, repeat: [3, 1.2], srgb: false, aniso: 16 }),
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughness: 0.88,
      metalness: 0.08,
      color: 0x58636a
    });

    const plat = new THREE.Mesh(new THREE.BoxGeometry(42, PODIUM, 24), platMat);
    plat.position.set(0, PODIUM / 2, -45);
    plat.receiveShadow = true;
    plat.castShadow = true;
    scene.add(plat);

    const cope = new THREE.Mesh(new THREE.BoxGeometry(43, 0.34, 25), wallMat);
    cope.position.set(0, PODIUM - 0.17, -45);
    cope.receiveShadow = true;
    scene.add(cope);

    const treads = [], cheeks = [];
    for (let i = 0; i < STEPS; i++) {
      const y = (i + 1) * (PODIUM / STEPS);
      const z = STAIR_Z0 - (i + 0.5) * STAIR_RUN;
      const w = STAIR_W + (STEPS - i) * 0.052;
      treads.push(new THREE.BoxGeometry(w, PODIUM / STEPS + 0.04, STAIR_RUN + 0.04).translate(0, y - PODIUM / STEPS / 2, z));
      [-1, 1].forEach((s) =>
        cheeks.push(new THREE.BoxGeometry(0.9, 1.5, STAIR_RUN + 0.06).translate(s * (w / 2 + 0.45), y - 0.3, z))
      );
    }
    const stair = new THREE.Mesh(mergeGeos(treads), platMat);
    stair.receiveShadow = true;
    stair.castShadow = true;
    scene.add(stair);
    const rail = new THREE.Mesh(mergeGeos(cheeks), wallMat);
    rail.receiveShadow = true;
    rail.castShadow = true;
    scene.add(rail);
  }

  /* Futuristic Neural Monolith Pavilion (replaces Kyoto pagoda) */
  function buildPavilion() {
    const g = new THREE.Group();
    const shell = surface(lib('alloyWall', () => texAlloy(3, { panels: 6 })), [4, 1.6], {
      color: 0x4b545c,
      normal: 1.3,
      roughness: 0.56,
      metalness: 0.38
    });
    const titan = surface(lib('alloyPost', () => texAlloy(29, { panels: 0 })), [1.1, 1.0], {
      color: 0x808c96,
      normal: 0.9,
      roughness: 0.42,
      metalness: 0.55
    });
    const slabMat = new THREE.MeshStandardMaterial({
      color: 0x161c22,
      roughness: 0.52,
      metalness: 0.48
    });
    const crimsonRim = new THREE.MeshBasicMaterial({
      color: hdr(2.2, 0.28, 0.22),
      fog: true,
      toneMapped: false
    });
    const coreLight = new THREE.MeshBasicMaterial({
      color: hdr(1.15, 0.44, 0.22),
      fog: true,
      toneMapped: false
    });
    const lattice = new THREE.MeshBasicMaterial({
      map: tx(texLattice()),
      transparent: true,
      depthWrite: false,
      fog: true
    });
    WORLD.paper = coreLight;

    function bay(w, h, x, y, z) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), coreLight);
      p.position.set(x, y, z);
      g.add(p);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w, h), lattice);
      s.position.set(x, y, z + 0.06);
      s.renderOrder = 3;
      g.add(s);
    }

    const F = PODIUM;

    /* Ground structural core */
    const core = new THREE.Mesh(new THREE.BoxGeometry(13.8, 5.2, 8.2), shell);
    core.position.set(0, F + 2.6, TEMPLE_Z);
    core.castShadow = true;
    g.add(core);
    for (let i = 0; i < 5; i++) {
      bay(1.65, 2.7, -5.6 + i * 2.8, F + 2.65, TEMPLE_Z + 4.16);
    }
    for (let i = 0; i < 6; i++) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.46, 5.2, 0.56), titan);
      col.position.set(-7.0 + i * 2.8, F + 2.6, TEMPLE_Z + 4.24);
      col.castShadow = true;
      g.add(col);
    }
    const sill = new THREE.Mesh(new THREE.BoxGeometry(15.2, 0.42, 9.2), titan);
    sill.position.set(0, F + 0.21, TEMPLE_Z);
    g.add(sill);

    /* Cantilevered mid-level architectural slab + crimson telemetry strip */
    const midSlab = new THREE.Mesh(new THREE.BoxGeometry(18.8, 0.56, 11.4), slabMat);
    midSlab.position.set(0, F + 5.5, TEMPLE_Z);
    midSlab.castShadow = true;
    g.add(midSlab);

    const midEdge = new THREE.Mesh(new THREE.BoxGeometry(18.88, 0.09, 11.46), crimsonRim);
    midEdge.position.set(0, F + 5.36, TEMPLE_Z);
    g.add(midEdge);

    /* Angled cantilevered canopy fins */
    const midWing = new THREE.Mesh(new THREE.BoxGeometry(15.6, 0.44, 9.4), slabMat);
    midWing.position.set(0, F + 6.0, TEMPLE_Z);
    g.add(midWing);

    /* Upper neural observation tier */
    const up = new THREE.Mesh(new THREE.BoxGeometry(10.2, 3.6, 6.2), shell);
    up.position.set(0, F + 8.9, TEMPLE_Z);
    up.castShadow = true;
    g.add(up);

    const deck = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.24, 8.6), titan);
    deck.position.set(0, F + 7.1, TEMPLE_Z);
    g.add(deck);

    for (let i = 0; i <= 16; i++) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), titan);
      b.position.set(-6.2 + i * 0.775, F + 7.7, TEMPLE_Z + 4.2);
      g.add(b);
    }
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(12.8, 0.10, 0.14), titan);
    railTop.position.set(0, F + 8.15, TEMPLE_Z + 4.2);
    g.add(railTop);

    for (let i = 0; i < 4; i++) {
      bay(1.05, 1.45, -4.5 + i * 3.0, F + 9.0, TEMPLE_Z + 3.16);
    }

    /* Central telemetry emblem */
    const plq = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.28, 0.18), titan);
    plq.position.set(0, F + 9.2, TEMPLE_Z + 3.18);
    g.add(plq);
    const plqCore = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.14, 0.22), crimsonRim);
    plqCore.position.set(0, F + 9.2, TEMPLE_Z + 3.20);
    g.add(plqCore);

    /* Crown monolithic cantilevered roof & twin vertical spires */
    const topSlab = new THREE.Mesh(new THREE.BoxGeometry(16.8, 0.62, 9.8), slabMat);
    topSlab.position.set(0, F + 11.1, TEMPLE_Z);
    topSlab.castShadow = true;
    g.add(topSlab);

    const topBevel = new THREE.Mesh(new THREE.BoxGeometry(12.2, 1.15, 7.2), shell);
    topBevel.position.set(0, F + 11.95, TEMPLE_Z);
    topBevel.castShadow = true;
    g.add(topBevel);

    const topCrown = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.2, 4.4), slabMat);
    topCrown.position.set(0, F + 13.6, TEMPLE_Z);
    topCrown.castShadow = true;
    g.add(topCrown);

    const crownStrip = new THREE.Mesh(new THREE.BoxGeometry(7.28, 0.10, 4.46), crimsonRim);
    crownStrip.position.set(0, F + 14.3, TEMPLE_Z);
    g.add(crownStrip);

    [-1, 1].forEach((s) => {
      const spire = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.8, 0.32), titan);
      spire.position.set(s * 2.8, F + 16.4, TEMPLE_Z);
      g.add(spire);
      const tip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 0.14), crimsonRim);
      tip.position.set(s * 2.8, F + 18.4, TEMPLE_Z);
      g.add(tip);
    });
    WORLD.templeTop = F + 18.6;

    /* Flanking asymmetric monolith wings */
    [-1, 1].forEach((s) => {
      const w = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.5, 5.2), shell);
      w.position.set(s * 10.6, F + 1.75, TEMPLE_Z + 1.4);
      w.castShadow = true;
      g.add(w);
      for (let i = 0; i < 3; i++) {
        bay(1.3, 1.6, s * 10.6 + (i - 1) * 2.4, F + 1.8, TEMPLE_Z + 4.06);
      }
      const cap = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.44, 6.2), slabMat);
      cap.position.set(s * 10.6, F + 3.7, TEMPLE_Z + 1.4);
      cap.castShadow = true;
      g.add(cap);
    });

    scene.add(g);
    WORLD.temple = g;

    /* Gyroscopic dual titanium & crimson orbital astrolabe above citadel crown */
    const orbitGroup = new THREE.Group();
    orbitGroup.position.set(0, F + 15.8, TEMPLE_Z);
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(6.8, 0.045, 8, 96),
      new THREE.MeshBasicMaterial({
        color: hdr(0.85, 0.92, 0.98),
        transparent: true,
        opacity: 0.34,
        fog: true
      })
    );
    outerRing.rotation.x = Math.PI * 0.38;
    orbitGroup.add(outerRing);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(4.9, 0.04, 8, 84),
      new THREE.MeshBasicMaterial({
        color: hdr(2.2, 0.32, 0.24),
        transparent: true,
        opacity: 0.52,
        fog: true,
        toneMapped: false
      })
    );
    innerRing.rotation.set(-Math.PI * 0.32, Math.PI * 0.16, 0);
    orbitGroup.add(innerRing);

    const outerNode = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24, 0),
      crimsonRim
    );
    outerNode.position.set(6.8, 0, 0);
    outerRing.add(outerNode);

    const innerNode = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshBasicMaterial({ color: hdr(1.6, 1.8, 2.0), toneMapped: false })
    );
    innerNode.position.set(-4.9, 0, 0);
    innerRing.add(innerNode);

    scene.add(orbitGroup);
    WORLD.orbitRings = { group: orbitGroup, outer: outerRing, inner: innerRing };

    /* Ascending telemetry scanlines across citadel facade */
    WORLD.scanPulses = [];
    [0, 1].forEach((idx) => {
      const scan = new THREE.Mesh(
        new THREE.BoxGeometry(idx === 0 ? 14.2 : 10.6, 0.06, idx === 0 ? 8.4 : 6.4),
        new THREE.MeshBasicMaterial({
          color: hdr(2.4, 0.38, 0.26),
          transparent: true,
          opacity: 0.28,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false
        })
      );
      scan.position.set(0, F + 0.5, TEMPLE_Z);
      scan.userData = {
        minY: F + 0.4,
        span: idx === 0 ? 5.0 : 10.6,
        speed: idx === 0 ? 0.22 : 0.16,
        phase: idx * 0.5
      };
      scene.add(scan);
      WORLD.scanPulses.push(scan);
    });

    const spill = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 16),
      new THREE.MeshBasicMaterial({
        map: tx(texGlow('rgba(255,112,72,.80)', 'rgba(224,44,28,.24)')),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        opacity: 0.30
      })
    );
    spill.position.set(0, F + 3.0, TEMPLE_Z + 5.6);
    spill.renderOrder = 2;
    scene.add(spill);
    WORLD.hallHalo = spill;

    const mist = new THREE.Mesh(
      new THREE.PlaneGeometry(64, 20),
      new THREE.MeshBasicMaterial({
        map: tx(texGlow('rgba(150,178,190,.62)', 'rgba(104,138,154,.20)')),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        opacity: 0.17
      })
    );
    mist.position.set(0, F - 1.4, TEMPLE_Z + 10);
    mist.renderOrder = 2;
    scene.add(mist);

    /* Orbiting obsidian/crimson geometric prisms around mid-sanctuary */
    WORLD.prisms = [];
    const prismGeo = new THREE.OctahedronGeometry(0.42, 0);
    const prismWireGeo = new THREE.OctahedronGeometry(0.56, 0);
    const prismMat = new THREE.MeshStandardMaterial({
      color: 0x161d24,
      roughness: 0.25,
      metalness: 0.85,
      emissive: 0x450b09,
      emissiveIntensity: 0.45
    });
    const prismWireMat = new THREE.MeshBasicMaterial({
      color: hdr(2.2, 0.36, 0.28),
      wireframe: true,
      transparent: true,
      opacity: 0.55,
      toneMapped: false
    });
    for (let i = 0; i < (LOW ? 4 : 6); i++) {
      const wrap = new THREE.Group();
      const coreMesh = new THREE.Mesh(prismGeo, prismMat);
      const wireMesh = new THREE.Mesh(prismWireGeo, prismWireMat);
      wrap.add(coreMesh);
      wrap.add(wireMesh);
      const ang = (i / 6) * TAU;
      const rad = 10.5 + (i % 2) * 4.5;
      wrap.userData = { ang, rad, y0: 4.5 + (i % 3) * 2.6, sp: 0.11 + i * 0.018, bob: 0.9 + i * 0.25 };
      wrap.position.set(Math.cos(ang) * rad, wrap.userData.y0, -24 + Math.sin(ang) * 8);
      scene.add(wrap);
      WORLD.prisms.push(wrap);
    }

    /* Additive twilight data filaments sweeping behind entry portal */
    WORLD.filaments = [];
    if (!LOW) {
      [-15, -28].forEach((fz, idx) => {
        const seg = 96;
        const geo = new THREE.PlaneGeometry(48, 2.2, seg, 1);
        const mat = new THREE.ShaderMaterial({
          uniforms: { uT: WORLD.uT, uIdx: { value: idx } },
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          side: THREE.DoubleSide,
          vertexShader:
            'uniform float uT; uniform float uIdx; varying vec2 vUv;\n' +
            'void main(){ vUv = uv; vec3 p = position;\n' +
            ' p.y += sin(p.x * 0.22 + uT * (0.45 + uIdx * 0.2) + uIdx * 2.0) * 1.35;\n' +
            ' p.z += cos(p.x * 0.16 - uT * 0.32) * 1.4;\n' +
            ' gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }',
          fragmentShader:
            'uniform float uT; uniform float uIdx; varying vec2 vUv;\n' +
            'void main(){ float band = smoothstep(0.0, 0.5, vUv.y) * smoothstep(1.0, 0.5, vUv.y);\n' +
            ' float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);\n' +
            ' float pulse = 0.45 + 0.55 * sin(vUv.x * 16.0 - uT * (1.2 + uIdx * 0.5));\n' +
            ' vec3 col = mix(vec3(0.88, 0.16, 0.14), vec3(0.55, 0.78, 0.96), uIdx);\n' +
            ' gl_FragColor = vec4(col * (0.65 + 0.65 * pulse), band * edge * (0.08 + 0.08 * pulse)); }'
        });
        const ribbon = new THREE.Mesh(geo, mat);
        ribbon.position.set(0, 8.2 + idx * 3.8, fz);
        ribbon.renderOrder = 3;
        scene.add(ribbon);
        WORLD.filaments.push(ribbon);
      });
    }

    /* Interactive pointer ripple pool on dark floor */
    WORLD.ptrRipples = [];
    const ptrRingTex = WORLD.ripples && WORLD.ripples[0] ? WORLD.ripples[0].material.map : null;
    if (ptrRingTex || true) {
      const rt = ptrRingTex || tx(texGlow('rgba(255,90,60,0.65)', 'rgba(223,231,224,0.22)'));
      for (let i = 0; i < 6; i++) {
        const pr = new THREE.Mesh(
          new THREE.PlaneGeometry(1, 1),
          new THREE.MeshBasicMaterial({
            map: rt,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            color: i % 2 === 0 ? 0xff7054 : 0xcbd5d0,
            opacity: 0
          })
        );
        pr.rotation.x = -Math.PI / 2;
        pr.renderOrder = 8;
        pr.userData = { active: false, t: 0 };
        scene.add(pr);
        WORLD.ptrRipples.push(pr);
      }
      WORLD.ptrRippleIdx = 0;
      WORLD.lastPtrRipple = 0;
    }
  }

  /* Crimson Eclipse Moon */
  const MOON = { x: 17.9, y: 31.9, z: -72, r: 8.6 };
  function buildMoon() {
    const disc = new THREE.Mesh(
      new THREE.PlaneGeometry(MOON.r * 2, MOON.r * 2),
      new THREE.MeshBasicMaterial({
        map: tx(texMoon()),
        color: hdr(3.6, 0.64, 0.61),
        transparent: true,
        depthWrite: false,
        fog: false,
        toneMapped: false
      })
    );
    disc.position.set(MOON.x, MOON.y, MOON.z);
    disc.renderOrder = 1;
    scene.add(disc);
    WORLD.moon = disc;

    const halo = new THREE.Mesh(
      new THREE.PlaneGeometry(MOON.r * 6.4, MOON.r * 6.4),
      new THREE.MeshBasicMaterial({
        map: tx(texGlow('rgba(255,124,112,.90)', 'rgba(206,52,48,.26)')),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        opacity: 0.44
      })
    );
    halo.position.set(MOON.x, MOON.y, MOON.z - 0.3);
    halo.renderOrder = 0;
    scene.add(halo);
    WORLD.moonHalo = halo;
  }

  function placeMoon() {
    if (!WORLD.moon) return;
    const x = MOON.x * (1 - 0.40 * aspectFix());
    WORLD.moon.position.x = x;
    WORLD.moonHalo.position.x = x;
  }

  /* Futuristic Twin-Pylon Crimson Architectural Gate (replaces Torii) */
  function buildPortal() {
    const crim = surface(lib('crimsonAlloy', () => texCrimsonAlloy()), [2, 2], {
      color: hdr(1.75, 1.0, 0.94),
      roughness: 0.48,
      metalness: 0.45,
      normal: 0.65
    });
    const darkMetal = new THREE.MeshStandardMaterial({ color: 0x181f24, roughness: 0.42, metalness: 0.72 });
    const silverTrim = new THREE.MeshStandardMaterial({ color: 0x8a959c, roughness: 0.35, metalness: 0.80 });
    const g = new THREE.Group();
    const BASE = 0.78, H = 8.4, SPAN = 3.55;

    [-1, 1].forEach((s) => {
      const pylon = new THREE.Mesh(new THREE.BoxGeometry(0.68, H, 0.78), crim);
      pylon.position.set(s * SPAN, BASE + H / 2, 0);
      pylon.castShadow = true;
      g.add(pylon);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.52, 1.06), darkMetal);
      foot.position.set(s * SPAN, BASE + 0.26, 0);
      foot.castShadow = true;
      g.add(foot);

      const collar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.24, 0.92), silverTrim);
      collar.position.set(s * SPAN, BASE + H - 1.5, 0);
      g.add(collar);
    });

    /* Precision lower structural tie-beam */
    const tie = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.42, 0.44), darkMetal);
    tie.position.set(0, BASE + H - 1.95, 0);
    tie.castShadow = true;
    g.add(tie);

    /* Heavy cantilevered upper crimson portal crown */
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.68, 0.92), crim);
    lintel.position.set(0, BASE + H + 0.34, 0);
    lintel.castShadow = true;
    g.add(lintel);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(12.2, 0.22, 1.08), darkMetal);
    cap.position.set(0, BASE + H + 0.78, 0);
    g.add(cap);

    const centerNode = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.55, 0.42), silverTrim);
    centerNode.position.set(0, BASE + H - 0.85, 0);
    g.add(centerNode);

    const GS = 0.72;
    g.position.set(0, -BASE * GS, -8.6);
    g.scale.setScalar(GS);
    scene.add(g);
    WORLD.torii = g;
  }

  /* Futuristic Monolith Light Beacons (replaces stone lanterns) */
  function buildBeacon(x, z, s, y) {
    const stone = lib('beaconStone', () =>
      surface(lib('basalt', () => texBasalt(17)), [1.5, 1.5], {
        color: 0x8d979a,
        metalness: 0.12,
        normal: 1.35
      })
    );
    const steel = new THREE.MeshStandardMaterial({ color: 0x161b20, roughness: 0.44, metalness: 0.68 });
    const g = new THREE.Group();

    const base = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.26, 0.86), stone);
    base.position.y = 0.13;
    base.castShadow = true;
    g.add(base);

    const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, 1.15, 0.32), steel);
    post.position.y = 0.82;
    post.castShadow = true;
    g.add(post);

    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.12, 0.66), stone);
    shelf.position.y = 1.42;
    shelf.castShadow = true;
    g.add(shelf);

    const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.46), steel);
    box.position.y = 1.76;
    box.castShadow = true;
    g.add(box);

    const paneMat = new THREE.MeshBasicMaterial({
      color: hdr(2.4, 0.34, 0.18),
      fog: false,
      toneMapped: false
    });
    [[0, 0, 0.236, 0], [0, 0, -0.236, Math.PI], [0.236, 0, 0, Math.PI / 2], [-0.236, 0, 0, -Math.PI / 2]].forEach((p) => {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.42), paneMat);
      pane.position.set(p[0], 1.76, p[2]);
      pane.rotation.y = p[3];
      g.add(pane);
    });

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.16, 0.76), steel);
    cap.position.y = 2.12;
    cap.castShadow = true;
    g.add(cap);

    const glow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.4, 3.4),
      new THREE.MeshBasicMaterial({
        map: tx(texGlow('rgba(255,118,74,.9)', 'rgba(224,35,28,.28)')),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
        opacity: 0.48
      })
    );
    glow.position.y = 1.76;
    glow.renderOrder = 2;
    g.add(glow);

    const lt = new THREE.PointLight(0xff4a2a, 2.6, 9.5, 2);
    lt.position.set(0, 1.76, 0);
    g.add(lt);

    WORLD.lanternLights = WORLD.lanternLights || [];
    WORLD.lanternLights.push(lt);
    WORLD.lanternGlows = WORLD.lanternGlows || [];
    WORLD.lanternGlows.push(glow);

    g.position.set(x, y || 0, z);
    g.scale.setScalar(s || 1);
    scene.add(g);
    return g;
  }

  /* Sculptural Obsidian Monolith Clusters (replacing organic maple trees) */
  function buildObeliskCluster(seed, x, z, scale) {
    const rnd = mulberry32(seed);
    const g = new THREE.Group();
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x10151a, roughness: 0.54, metalness: 0.42 });
    const count = 4;
    for (let i = 0; i < count; i++) {
      const h = 3.2 + rnd() * 4.4;
      const w = 0.24 + rnd() * 0.30;
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), darkMat);
      m.position.set((rnd() - 0.5) * 1.6, h * 0.5, (rnd() - 0.5) * 1.6);
      m.rotation.z = (rnd() - 0.5) * 0.14;
      m.rotation.x = (rnd() - 0.5) * 0.12;
      m.castShadow = true;
      g.add(m);
    }
    g.position.set(x, 0, z);
    g.scale.setScalar(scale || 1);
    scene.add(g);
    return g;
  }

  function buildRocks() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x141a1e, roughness: 0.48, metalness: 0.16 });
    const rnd = mulberry32(404), n = noise2D(88);
    const spots = [
      [-6.2, -5.4, 0.95], [-7.4, -2.1, 0.7], [6.6, -7.2, 0.8], [8.0, -4.0, 1.05],
      [-9.0, -8.4, 1.15], [9.6, -9.2, 0.9], [3.4, -7.8, 0.55], [-3.2, -8.6, 0.6]
    ];
    spots.forEach((s, i) => {
      const geo = new THREE.IcosahedronGeometry(s[2], 1);
      const p = geo.attributes.position;
      for (let v = 0; v < p.count; v++) {
        const vx = p.getX(v), vy = p.getY(v), vz = p.getZ(v);
        const d = 1 + 0.30 * fbm(n, vx * 1.6 + i * 7, vz * 1.6 + vy, 3, 2.2, 0.5);
        p.setXYZ(v, vx * d, vy * d * 0.68, vz * d);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      m.position.set(s[0], s[2] * 0.30, s[1]);
      m.rotation.set(rnd(), rnd() * TAU, rnd() * 0.4);
      m.castShadow = true;
      m.receiveShadow = true;
      scene.add(m);
    });
  }

  function cutoutMaterial(canvasEl, sway) {
    const mat = new THREE.MeshBasicMaterial({
      map: tx(canvasEl, { aniso: 16 }),
      transparent: true,
      depthWrite: true,
      alphaTest: 0.012,
      side: THREE.DoubleSide,
      fog: true,
      color: 0xffffff
    });
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uT = WORLD.uT;
      sh.uniforms.uSway = { value: sway || 0.04 };
      sh.vertexShader =
        'uniform float uT;\nuniform float uSway;\n' +
        sh.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\nfloat h = uv.y;\nfloat ph = position.x*0.30;\ntransformed.x += sin(uT*0.75 + ph)*uSway*h*h;'
        );
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <alphatest_fragment>',
        'float feX = smoothstep(0.0, 0.11, vUv.x) * (1.0 - smoothstep(0.89, 1.0, vUv.x));\n' +
        'float feY = smoothstep(0.0, 0.07, vUv.y);\n' +
        'diffuseColor.a *= feX * feY;\n' +
        '#include <alphatest_fragment>'
      );
    };
    return mat;
  }

  function buildForeground() {
    const layers = [
      ['terrainFar', texTerrainCutout(101), -3.4, 2.55, -0.4, 24, 9.5, 0.012],
      ['monoLeft', texMonolithCutout(404, { side: 'left', fins: 5 }), -7.2, 2.6, 1.8, 16, 11.2, 0.010],
      ['monoRight', texMonolithCutout(202, { side: 'right', fins: 5 }), 6.0, 2.5, 3.6, 15, 10.5, 0.012],
      ['terrainNear', texTerrainCutout(303), -1.8, 2.45, 5.6, 14, 5.5, 0.018]
    ];
    WORLD.fg = [];
    layers.forEach((L) => {
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(L[5], L[6], 8, 8),
        cutoutMaterial(L[1], L[7])
      );
      m.position.set(L[2], L[3], L[4]);
      m.renderOrder = 20 + WORLD.fg.length;
      m.name = L[0];
      m.frustumCulled = false;
      scene.add(m);
      WORLD.fg.push(m);
    });
  }

  /* Giant 3D World-Space Wordmark ("SNEHASHIS") */
  const WORD_Z = 3.0;
  const WORD = { glyphs: [], group: null, ink: null, reveal: 0 };

  function buildWordmark() {
    const SZ = 240, TRACK = 0.20, PAD = 22;
    const m = cvs(4, 4).getContext('2d');
    m.font = '600 ' + SZ + 'px Wordmark, Onest, sans-serif';
    m.textBaseline = 'alphabetic';
    m.textAlign = 'left';
    const word = 'SNEHASHIS', gl = [];
    let pen = 0, ascMax = 0, descMax = 0, xMin = 1e9, xMax = -1e9;
    for (const ch of word) {
      const t = m.measureText(ch);
      const g = {
        ch,
        adv: t.width,
        asc: t.actualBoundingBoxAscent || SZ * 0.72,
        desc: t.actualBoundingBoxDescent || SZ * 0.04,
        l: t.actualBoundingBoxLeft || 0,
        r: t.actualBoundingBoxRight || t.width,
        pen
      };
      gl.push(g);
      ascMax = Math.max(ascMax, g.asc);
      descMax = Math.max(descMax, g.desc);
      xMin = Math.min(xMin, pen - g.l);
      xMax = Math.max(xMax, pen + g.r);
      pen += t.width + TRACK * SZ;
    }
    const group = new THREE.Group();
    WORD.glyphs = [];
    gl.forEach((g) => {
      const cw = Math.ceil(g.l + g.r) + PAD * 2;
      const chh = Math.ceil(g.asc + g.desc) + PAD * 2;
      const c = cvs(cw, chh), x = c.getContext('2d');
      x.font = '600 ' + SZ + 'px Wordmark, Onest, sans-serif';
      x.textBaseline = 'alphabetic';
      x.textAlign = 'left';
      const gy0 = PAD + g.asc - ascMax;
      const gy1 = PAD + g.asc + descMax * 0.4;
      const grad = x.createLinearGradient(0, gy0, 0, gy1);
      grad.addColorStop(0, 'rgb(223,231,224)');
      grad.addColorStop(0.54, 'rgb(186,198,192)');
      grad.addColorStop(1, 'rgb(122,134,128)');
      x.fillStyle = grad;
      x.fillText(g.ch, PAD + g.l, PAD + g.asc);

      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(cw, chh),
        new THREE.MeshBasicMaterial({
          map: tx(c, { aniso: 16 }),
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: true,
          opacity: 1
        })
      );
      mesh.position.set(g.pen + (g.r - g.l) / 2, (g.asc - g.desc) / 2, 0);
      mesh.renderOrder = 12;
      mesh.frustumCulled = false;
      mesh.userData.baseY = mesh.position.y;
      group.add(mesh);
      WORD.glyphs.push(mesh);
    });
    group.position.z = WORD_Z;
    scene.add(group);
    WORD.group = group;
    WORD.ink = { xMin, xMax, cx: (xMin + xMax) / 2, w: xMax - xMin, asc: ascMax };
  }

  function buildAtmosphere() {
    const hazeTex = tx(texGlow('rgba(160,198,214,.55)', 'rgba(104,155,175,.18)'));
    WORLD.haze = [];
    const rnd = mulberry32(66);
    for (let i = 0; i < (LOW ? 4 : 6); i++) {
      const s = 12 + rnd() * 15;
      const h = new THREE.Mesh(
        new THREE.PlaneGeometry(s, s * 0.55),
        new THREE.MeshBasicMaterial({
          map: hazeTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: false,
          opacity: 0.05 + rnd() * 0.07
        })
      );
      h.position.set((rnd() - 0.5) * 44, 1.5 + rnd() * 10, -38 + rnd() * 40);
      h.renderOrder = 4;
      h.userData = { sp: 0.06 + rnd() * 0.12, ph: rnd() * TAU, x0: h.position.x };
      scene.add(h);
      WORLD.haze.push(h);
    }

    /* Rising crimson/amber data embers */
    const N = LOW ? 200 : 420;
    const pos = new Float32Array(N * 3), seed = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = (rnd() - 0.5) * 30;
      pos[i * 3 + 1] = rnd() * 11;
      pos[i * 3 + 2] = -26 + rnd() * 36;
      seed[i] = rnd();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
    const emb = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        uniforms: {
          uT: WORLD.uT,
          uTex: { value: tx(texGlow('rgba(255,180,140,1)', 'rgba(255,90,60,.35)')) },
          uSize: { value: vpH() * 0.5 }
        },
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        vertexShader:
          'attribute float aSeed; uniform float uT; uniform float uSize; varying float vA;\n' +
          'void main(){ vec3 p=position;\n' +
          ' p.y = mod(p.y + uT*(0.14+aSeed*0.28), 11.5);\n' +
          ' p.x += sin(uT*0.36 + aSeed*22.0)*0.85;\n' +
          ' p.z += cos(uT*0.29 + aSeed*17.0)*0.7;\n' +
          ' vec4 mv = modelViewMatrix * vec4(p,1.0);\n' +
          ' vA = (0.25+aSeed*0.75) * smoothstep(11.5,7.0,p.y) * smoothstep(0.0,1.4,p.y);\n' +
          ' gl_PointSize = uSize*(0.010+aSeed*0.020)/max(-mv.z,0.6);\n' +
          ' gl_Position = projectionMatrix * mv; }',
        fragmentShader:
          'uniform sampler2D uTex; varying float vA;\n' +
          'void main(){ vec4 t=texture2D(uTex, gl_PointCoord);\n' +
          ' gl_FragColor = vec4(t.rgb*vec3(1.5,0.68,0.42), t.a*vA*0.75); }'
      })
    );
    emb.frustumCulled = false;
    emb.renderOrder = 5;
    scene.add(emb);
    WORLD.embers = emb;

    if (!LOW) {
      const D = 850;
      const rp = new Float32Array(D * 2 * 3);
      const rt = new Float32Array(D * 2);
      const rs = new Float32Array(D * 2);
      const rl = new Float32Array(D * 2);
      for (let i = 0; i < D; i++) {
        const x = (rnd() - 0.5) * 40;
        const z = -30 + rnd() * 34;
        const y = rnd() * 17;
        const sp = 7 + rnd() * 9;
        const ln = 0.30 + rnd() * 0.55;
        for (let k = 0; k < 2; k++) {
          const o = (i * 2 + k) * 3;
          rp[o] = x; rp[o + 1] = y; rp[o + 2] = z;
          rt[i * 2 + k] = k; rs[i * 2 + k] = sp; rl[i * 2 + k] = ln;
        }
      }
      const rg = new THREE.BufferGeometry();
      rg.setAttribute('position', new THREE.BufferAttribute(rp, 3));
      rg.setAttribute('aTop', new THREE.BufferAttribute(rt, 1));
      rg.setAttribute('aSpeed', new THREE.BufferAttribute(rs, 1));
      rg.setAttribute('aLen', new THREE.BufferAttribute(rl, 1));
      const rain = new THREE.LineSegments(
        rg,
        new THREE.ShaderMaterial({
          uniforms: { uT: WORLD.uT },
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          vertexShader:
            'attribute float aTop; attribute float aSpeed; attribute float aLen; uniform float uT; varying float vA;\n' +
            'void main(){ vec3 p=position;\n' +
            ' float y = mod(p.y - uT*aSpeed, 17.0);\n' +
            ' p.y = y + aTop*aLen;\n' +
            ' vA = smoothstep(0.0,3.0,y)*smoothstep(17.0,11.0,y);\n' +
            ' gl_Position = projectionMatrix * modelViewMatrix * vec4(p,1.0); }',
          fragmentShader: 'varying float vA;\nvoid main(){ gl_FragColor = vec4(0.55,0.74,0.82, vA*0.024); }'
        })
      );
      rain.frustumCulled = false;
      rain.renderOrder = 6;
      scene.add(rain);
      WORLD.rain = rain;
    }

    const ringC = cvs(256, 256), rx2 = ringC.getContext('2d');
    const rg2 = rx2.createRadialGradient(128, 128, 84, 128, 128, 128);
    rg2.addColorStop(0, 'rgba(255,255,255,0)');
    rg2.addColorStop(0.62, 'rgba(255,255,255,.55)');
    rg2.addColorStop(0.86, 'rgba(255,255,255,.22)');
    rg2.addColorStop(1, 'rgba(255,255,255,0)');
    rx2.fillStyle = rg2;
    rx2.fillRect(0, 0, 256, 256);
    const ringTex = tx(ringC);
    WORLD.ripples = [];
    for (let i = 0; i < (LOW ? 6 : 13); i++) {
      const r = new THREE.Mesh(
        new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({
          map: ringTex,
          transparent: true,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          fog: true,
          opacity: 0
        })
      );
      r.rotation.x = -Math.PI / 2;
      r.renderOrder = 7;
      r.userData = { t: rnd() * 4, x: (rnd() - 0.5) * 22, z: -8 + rnd() * 22, sp: 0.5 + rnd() * 0.5 };
      scene.add(r);
      WORLD.ripples.push(r);
    }
  }

  /* Instanced floating crimson data shards (replaces falling leaves) */
  const SHARD_AHEAD = 11, SHARD_SPREAD = 12, SHARD_R = 30;
  function buildDataShards() {
    const N = LOW ? 95 : 220;
    const mat = new THREE.MeshStandardMaterial({
      map: tx(texShard()),
      alphaTest: 0.4,
      side: THREE.DoubleSide,
      color: 0x3b0b0e,
      roughness: 0.6,
      metalness: 0.4,
      emissive: 0x8c120d,
      emissiveIntensity: 0.72
    });
    const inst = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.28, 0.28), mat, N);
    inst.frustumCulled = false;
    inst.renderOrder = 5;
    const rnd = mulberry32(404), list = [];
    for (let i = 0; i < N; i++) {
      list.push({
        x: (rnd() - 0.5) * 2 * SHARD_R,
        z: (rnd() - 0.5) * 2 * SHARD_R,
        y: rnd() * 26,
        fall: 0.35 + rnd() * 0.7,
        sway: 0.45 + rnd() * 1.4,
        swayPh: rnd() * TAU,
        swayAmp: 0.30 + rnd() * 0.85,
        spin: (rnd() - 0.5) * 2.4,
        roll: rnd() * TAU,
        rollSp: 0.5 + rnd() * 1.8,
        tilt: rnd() * TAU,
        s: 0.55 + rnd() * 0.85
      });
    }
    scene.add(inst);
    WORLD.shards = { mesh: inst, list };
  }

  const SHARD_M = new THREE.Matrix4(), SHARD_Q = new THREE.Quaternion();
  const SHARD_E = new THREE.Euler(), SHARD_P = new THREE.Vector3(), SHARD_S = new THREE.Vector3();
  const SHARD_F = new THREE.Vector3();

  function updateShards(dt, clock) {
    const SH = WORLD.shards;
    if (!SH) return;
    const cy = camera.position.y, L = SH.list;
    camera.getWorldDirection(SHARD_F);
    SHARD_F.y = 0;
    if (SHARD_F.lengthSq() < 1e-6) SHARD_F.set(0, 0, -1);
    else SHARD_F.normalize();
    const fx = camera.position.x + SHARD_F.x * SHARD_AHEAD;
    const fz = camera.position.z + SHARD_F.z * SHARD_AHEAD;
    const seed = !SH.seeded;
    SH.seeded = true;
    for (let i = 0; i < L.length; i++) {
      const l = L[i];
      l.y -= l.fall * dt;
      l.roll += l.rollSp * dt;
      l.tilt += l.spin * dt;
      if (seed || l.y < cy - 10) {
        l.y = seed ? cy - 10 + Math.random() * 26 : cy + 16;
        const a = Math.random() * TAU, r = Math.sqrt(Math.random()) * SHARD_SPREAD;
        l.x = fx + Math.cos(a) * r;
        l.z = fz + Math.sin(a) * r;
      }
      const cx = camera.position.x, cz = camera.position.z;
      if (l.x - cx > SHARD_R) l.x -= 2 * SHARD_R; else if (l.x - cx < -SHARD_R) l.x += 2 * SHARD_R;
      if (l.z - cz > SHARD_R) l.z -= 2 * SHARD_R; else if (l.z - cz < -SHARD_R) l.z += 2 * SHARD_R;
      const sw = Math.sin(clock * l.sway + l.swayPh);
      SHARD_P.set(
        l.x + sw * l.swayAmp,
        l.y,
        l.z + Math.cos(clock * l.sway * 0.7 + l.swayPh) * l.swayAmp * 0.6
      );
      SHARD_E.set(l.roll, l.tilt, sw * 0.55);
      SHARD_Q.setFromEuler(SHARD_E);
      SHARD_S.setScalar(l.s);
      SHARD_M.compose(SHARD_P, SHARD_Q, SHARD_S);
      SH.mesh.setMatrixAt(i, SHARD_M);
    }
    SH.mesh.instanceMatrix.needsUpdate = true;
  }

  /* ---------------------------------------------- 96x96 WebGL2 Cloth Cards */
  const CLOTH_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aGrid;
layout(location = 1) in vec4 aData;
layout(location = 2) in vec2 aOffset;
uniform vec2 uRes; uniform vec2 uOut; uniform float uBleed; uniform float uFocal;
out vec2 vUv; out vec3 vNormal; out float vFold; out vec2 vLocal;
void main () {
  vUv = aGrid;
  float z = aData.x;
  vec2 nxy = aData.yz;
  vNormal = vec3(nxy, sqrt(max(1.0 - dot(nxy, nxy), 0.04)));
  vFold = aData.w;
  vLocal = aGrid * uRes;
  vec2 px = vLocal + aOffset + vec2(uBleed);
  vec2 ndc = (px / uOut) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  float w = (uFocal - z) / uFocal;
  gl_Position = vec4(ndc, -z / uFocal, w);
}`;

  const CLOTH_SDF = `
float fabricDist (vec2 p, vec2 size, float radius) {
  vec2 half_ = size * 0.5;
  float r = min(radius, min(half_.x, half_.y));
  vec2 q = abs(p - half_) - (half_ - vec2(r));
  return length(max(q, vec2(0.0))) + min(max(q.x, q.y), 0.0) - r;
}`;

  const CLOTH_FRAG = `#version 300 es
precision highp float;
in vec2 vUv; in vec3 vNormal; in float vFold; in vec2 vLocal;
out vec4 outColor;
uniform sampler2D uContent; uniform float uMaxX; uniform float uLight;
uniform float uSheen; uniform vec3 uBacking; uniform vec2 uRes;
uniform float uRadius; uniform float uDark; uniform float uEdge;
${CLOTH_SDF}
void main () {
  vec2 uv = clamp(vUv, vec2(0.001), vec2(uMaxX - 0.001, 0.999));
  vec4 tex = texture(uContent, uv);
  vec3 fabric = mix(uBacking, tex.rgb, tex.a);
  vec3 n = normalize(vNormal);
  vec3 lightDir = normalize(vec3(-0.3, 0.42, 0.86));
  float diffFlat = 0.58 + 0.42 * lightDir.z;
  float diff = 0.58 + 0.42 * dot(n, lightDir);
  float shade = mix(1.0, (diff / diffFlat) * vFold, uLight);
  vec3 lit = fabric * shade;
  vec3 halfway = normalize(lightDir + vec3(0.0, 0.0, 1.0));
  float specFlat = pow(halfway.z, 34.0);
  float spec = max(pow(max(dot(n, halfway), 0.0), 34.0) - specFlat, 0.0) / (1.0 - specFlat);
  lit += uSheen * spec * mix(vec3(1.0), fabric, 0.35);
  float broadFlat = pow(halfway.z, 6.0);
  float broad = max(pow(max(dot(n, halfway), 0.0), 6.0) - broadFlat, 0.0) / (1.0 - broadFlat);
  lit += uDark * uLight * 0.3 * broad * vec3(1.0);
  float d = fabricDist(vLocal, uRes, uRadius);
  float hemT = smoothstep(0.0, 6.0, -d);
  lit *= mix(1.0, mix(0.93, 1.0, hemT), uLight * (1.0 - uDark));
  lit += vec3(uDark * uLight * 0.08 * (1.0 - hemT));
  float rim = smoothstep(1.05, 0.2, abs(d + 0.7));
  lit += rim * uEdge * vec3(0.874, 0.906, 0.878);
  float alpha = clamp(0.5 - d, 0.0, 1.0);
  outColor = vec4(clamp(lit, 0.0, 1.0), 1.0) * alpha;
}`;

  const CLOTH_SHADOW_VERT = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aGrid;
layout(location = 1) in vec4 aData;
layout(location = 2) in vec2 aOffset;
uniform vec2 uRes; uniform vec2 uOut; uniform float uBleed;
out vec2 vLocal; out float vLift;
void main () {
  float z = aData.x;
  vLift = z;
  vLocal = aGrid * uRes;
  vec2 px = vLocal + aOffset + vec2(uBleed) + vec2(10.0, 14.0) + vec2(0.3, 0.42) * z;
  vec2 ndc = (px / uOut) * 2.0 - 1.0;
  ndc.y = -ndc.y;
  gl_Position = vec4(ndc, 0.0, 1.0);
}`;

  const CLOTH_SHADOW_FRAG = `#version 300 es
precision highp float;
in vec2 vLocal; in float vLift;
out vec4 outColor;
uniform float uShadow; uniform vec2 uRes; uniform float uRadius; uniform float uDark;
${CLOTH_SDF}
void main () {
  float d = fabricDist(vLocal, uRes, uRadius);
  float a = uShadow * smoothstep(0.0, 30.0, -d);
  a *= mix(1.0, 0.55, clamp(vLift / 50.0, 0.0, 1.0));
  a *= mix(1.0, 0.55, uDark);
  outColor = vec4(vec3(uDark) * a, a);
}`;

  const CL_SEG = 96, CL_NODES = CL_SEG + 1, CL_DT = 1 / 120;
  const CL_WAVE = 30, CL_STIFF = 0.55, CL_GAIN = 5.0, CL_BLEED = 48;
  const CLOTH_DEFAULTS = {
    pin: 'top', wind: 3, speed: 0.5, amplitude: 30, drape: 40, brush: 2.05,
    brushSize: 150, damping: 1, light: 0.5, sheen: 0.1, shadow: 0.25,
    cornerRadius: 20, backing: 'auto', perspective: 1200
  };

  function createCloth(output, plate, options) {
    const config = Object.assign({}, CLOTH_DEFAULTS, options || {});
    const wrapper = output.parentElement || output;
    output.style.top = output.style.left = -CL_BLEED + 'px';
    output.style.width = 'calc(100% + ' + CL_BLEED * 2 + 'px)';
    output.style.height = 'calc(100% + ' + CL_BLEED * 2 + 'px)';

    const gl = output.getContext('webgl2', {
      alpha: true, depth: false, stencil: false, antialias: true, premultipliedAlpha: true
    });
    if (!gl || gl.isContextLost()) return null;

    const compile = (type, text) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, text);
      gl.compileShader(sh);
      return sh;
    };
    const link = (v, f) => {
      const prog = gl.createProgram();
      const vs = compile(gl.VERTEX_SHADER, v), fs = compile(gl.FRAGMENT_SHADER, f);
      gl.attachShader(prog, vs);
      gl.attachShader(prog, fs);
      gl.linkProgram(prog);
      const u = {}, n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < n; i++) {
        const info = gl.getActiveUniform(prog, i);
        u[info.name] = gl.getUniformLocation(prog, info.name);
      }
      return { program: prog, uniforms: u };
    };

    const cloth = link(CLOTH_VERT, CLOTH_FRAG);
    const shadow = link(CLOTH_SHADOW_VERT, CLOTH_SHADOW_FRAG);

    const gridVerts = new Float32Array(CL_NODES * CL_NODES * 2);
    for (let y = 0; y < CL_NODES; y++) {
      for (let x = 0; x < CL_NODES; x++) {
        const i = (y * CL_NODES + x) * 2;
        gridVerts[i] = x / CL_SEG;
        gridVerts[i + 1] = y / CL_SEG;
      }
    }
    const idx = new Uint32Array(CL_SEG * CL_SEG * 6);
    let o = 0;
    for (let y = 0; y < CL_SEG; y++) {
      for (let x = 0; x < CL_SEG; x++) {
        const a = y * CL_NODES + x, b = a + 1, c = a + CL_NODES, d = c + 1;
        idx[o++] = a; idx[o++] = c; idx[o++] = b;
        idx[o++] = b; idx[o++] = c; idx[o++] = d;
      }
    }

    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const gridBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, gridBuf);
    gl.bufferData(gl.ARRAY_BUFFER, gridVerts, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const dataBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, dataBuf);
    gl.bufferData(gl.ARRAY_BUFFER, CL_NODES * CL_NODES * 16, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);

    const offBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, offBuf);
    gl.bufferData(gl.ARRAY_BUFFER, CL_NODES * CL_NODES * 8, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

    const idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    gl.bindVertexArray(null);

    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([0, 0, 0, 0]));

    function upload() {
      const c = plate();
      if (!c || !c.width) return;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    }

    function syncSize() {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(output.clientWidth * dpr));
      const h = Math.max(1, Math.round(output.clientHeight * dpr));
      if (output.width !== w || output.height !== h) {
        output.width = w;
        output.height = h;
      }
    }

    let hCur = new Float32Array(CL_NODES * CL_NODES);
    let hPrev = new Float32Array(CL_NODES * CL_NODES);
    let hNext = new Float32Array(CL_NODES * CL_NODES);
    const vData = new Float32Array(CL_NODES * CL_NODES * 4);
    const oData = new Float32Array(CL_NODES * CL_NODES * 2);
    const zF = new Float32Array(CL_NODES * CL_NODES);
    const rowF = new Float32Array(CL_NODES), colF = new Float32Array(CL_NODES);
    const hang = new Float32Array(CL_NODES);
    for (let a = 0; a < CL_NODES; a++) hang[a] = Math.pow(a / CL_SEG, 1.3);

    let simTime = Math.random() * 60, gust = 0.5, energy = 1;
    let edge = 0.06, edgeTo = 0.06;
    const ptr = { x: -1e5, y: -1e5, inside: false };
    const touch = { x: -1e5, y: -1e5, vx: 0, vy: 0, s: 0 };

    function stepSim(dt) {
      simTime += dt * Math.max(config.speed, 0);
      const t = simTime, windAmp = CL_GAIN * Math.max(config.wind, 0) * gust;
      const kb1 = TAU / (CL_SEG / 1.5), kb2 = TAU / (CL_SEG / 3.8), ka = TAU / (CL_SEG / 2.2);
      const w1 = CL_WAVE * kb1, w2 = CL_WAVE * kb2, drift = 1.8 * Math.sin(0.23 * t);
      for (let b = 0; b < CL_NODES; b++) {
        rowF[b] = Math.sin(kb1 * b - w1 * t + drift) + 0.45 * Math.sin(kb2 * b + w2 * t * 0.8 + 3);
      }
      for (let a = 0; a < CL_NODES; a++) {
        colF[a] = (0.7 + 0.3 * Math.sin(ka * a - 1.7 * t)) * hang[a];
      }
      const c2 = CL_WAVE * CL_WAVE, dt2 = dt * dt;
      const decay = Math.exp(-Math.min(Math.max(config.damping, 0.05), 8) * dt);
      for (let y = 0; y < CL_NODES; y++) {
        const up = Math.max(y - 1, 0) * CL_NODES, down = Math.min(y + 1, CL_SEG) * CL_NODES;
        const row = y * CL_NODES;
        for (let x = 0; x < CL_NODES; x++) {
          const i = row + x, h = hCur[i];
          const lap = hCur[row + Math.max(x - 1, 0)] + hCur[row + Math.min(x + 1, CL_SEG)] +
                      hCur[up + x] + hCur[down + x] - 4 * h;
          const force = windAmp * rowF[x] * colF[y];
          const next = 2 * h - hPrev[i] + dt2 * (c2 * lap - CL_STIFF * h + force);
          let v = h + (next - h) * decay;
          if (v > 3.5) v = 3.5; else if (v < -3.5) v = -3.5;
          hNext[i] = v;
        }
      }
      for (let b = 0; b < CL_NODES; b++) hNext[b] = 0;
      const spent = hPrev; hPrev = hCur; hCur = hNext; hNext = spent;
    }

    function imprint(delta, width, height) {
      if (config.brush <= 0 || touch.s < 0.01) return;
      const cw = width / CL_SEG, ch = height / CL_SEG;
      const rx = Math.max(config.brushSize, 12) / cw, ry = Math.max(config.brushSize, 12) / ch;
      const gx = touch.x / cw, gy = touch.y / ch;
      const x0 = Math.max(Math.ceil(gx - 2.5 * rx), 0), x1 = Math.min(Math.floor(gx + 2.5 * rx), CL_SEG);
      const y0 = Math.max(Math.ceil(gy - 2.5 * ry), 0), y1 = Math.min(Math.floor(gy + 2.5 * ry), CL_SEG);
      const lift = 1.1 * Math.min(config.brush, 3) * touch.s, rate = Math.min(delta * 4, 1);
      for (let y = y0; y <= y1; y++) {
        const oy = (y - gy) / ry, row = y * CL_NODES;
        for (let x = x0; x <= x1; x++) {
          const ox = (x - gx) / rx, g = Math.exp(-(ox * ox + oy * oy));
          if (g < 0.02) continue;
          const i = row + x, pull = rate * g, goal = lift * g;
          hCur[i] += (goal - hCur[i]) * pull;
          hPrev[i] += (goal - hPrev[i]) * pull;
        }
      }
    }

    function foreshorten(stride, lineStride, ds, anchor, comp) {
      const ds2 = ds * ds;
      for (let l = 0; l < CL_NODES; l++) {
        const base = l * lineStride;
        oData[(base + anchor * stride) * 2 + comp] = 0;
        let cum = 0;
        for (let k = anchor + 1; k < CL_NODES; k++) {
          const i = base + k * stride, dz = zF[i] - zF[i - stride];
          cum += ds - Math.sqrt(Math.max(ds2 - dz * dz, 0));
          oData[i * 2 + comp] = -cum;
        }
        cum = 0;
        for (let k = anchor - 1; k >= 0; k--) {
          const i = base + k * stride, dz = zF[i] - zF[i + stride];
          cum += ds - Math.sqrt(Math.max(ds2 - dz * dz, 0));
          oData[i * 2 + comp] = cum;
        }
      }
    }

    function compose(width, height) {
      const amp = Math.max(config.amplitude, 0);
      const drape = config.drape * (0.3 + 0.7 * gust);
      const cw = width / CL_SEG, ch = height / CL_SEG;
      let e = 0;
      for (let y = 0; y < CL_NODES; y++) {
        const row = y * CL_NODES;
        for (let x = 0; x < CL_NODES; x++) {
          const i = row + x, h = hCur[i];
          if (Math.abs(h) > e) e = Math.abs(h);
          zF[i] = amp * Math.tanh(h) + drape * hang[y];
        }
      }
      energy = e;
      for (let y = 0; y < CL_NODES; y++) {
        const up = Math.max(y - 1, 0) * CL_NODES, down = Math.min(y + 1, CL_SEG) * CL_NODES;
        const row = y * CL_NODES;
        for (let x = 0; x < CL_NODES; x++) {
          const i = row + x;
          const l = row + Math.max(x - 1, 0), r = row + Math.min(x + 1, CL_SEG);
          const dzdx = (zF[r] - zF[l]) / (2 * cw), dzdy = (zF[down + x] - zF[up + x]) / (2 * ch);
          const inv = 1 / Math.hypot(dzdx, dzdy, 1);
          const curve = zF[l] + zF[r] + zF[up + x] + zF[down + x] - 4 * zF[i];
          let fold = 1 - curve * 0.01;
          if (fold < 0.86) fold = 0.86; else if (fold > 1.06) fold = 1.06;
          const q = i * 4;
          vData[q] = zF[i]; vData[q + 1] = -dzdx * inv; vData[q + 2] = -dzdy * inv; vData[q + 3] = fold;
        }
      }
      foreshorten(CL_NODES, 1, ch, 0, 1);
      foreshorten(1, CL_NODES, cw, CL_SEG >> 1, 0);
    }

    const backing = [0.02, 0.026, 0.035];
    function draw() {
      const resW = Math.max(wrapper.clientWidth, 1), resH = Math.max(wrapper.clientHeight, 1);
      const outW = Math.max(output.clientWidth, 1), outH = Math.max(output.clientHeight, 1);
      const light = Math.min(Math.max(config.light, 0), 1);
      const radius = Math.max(config.cornerRadius, 0);
      const dark = 1;

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, output.width, output.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, dataBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, vData);
      gl.bindBuffer(gl.ARRAY_BUFFER, offBuf);
      gl.bufferSubData(gl.ARRAY_BUFFER, 0, oData);

      gl.useProgram(shadow.program);
      gl.uniform2f(shadow.uniforms.uRes, resW, resH);
      gl.uniform2f(shadow.uniforms.uOut, outW, outH);
      gl.uniform1f(shadow.uniforms.uBleed, CL_BLEED);
      gl.uniform1f(shadow.uniforms.uShadow, config.shadow);
      gl.uniform1f(shadow.uniforms.uRadius, radius);
      gl.uniform1f(shadow.uniforms.uDark, dark);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);

      gl.useProgram(cloth.program);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.uniform1i(cloth.uniforms.uContent, 0);
      gl.uniform2f(cloth.uniforms.uRes, resW, resH);
      gl.uniform2f(cloth.uniforms.uOut, outW, outH);
      gl.uniform1f(cloth.uniforms.uBleed, CL_BLEED);
      gl.uniform1f(cloth.uniforms.uFocal, config.perspective);
      gl.uniform1f(cloth.uniforms.uMaxX, 1);
      gl.uniform1f(cloth.uniforms.uLight, light);
      gl.uniform1f(cloth.uniforms.uSheen, config.sheen);
      gl.uniform1f(cloth.uniforms.uRadius, radius);
      gl.uniform1f(cloth.uniforms.uDark, dark);
      gl.uniform1f(cloth.uniforms.uEdge, edge);
      gl.uniform3f(cloth.uniforms.uBacking, backing[0], backing[1], backing[2]);
      gl.drawElements(gl.TRIANGLES, idx.length, gl.UNSIGNED_INT, 0);
      gl.bindVertexArray(null);
    }

    let raf = 0, last = performance.now(), debt = 0, running = false, visible = false;
    function frame(now) {
      if (!visible) { running = false; return; }
      const delta = Math.min((now - last) / 1000, 1 / 20);
      last = now;
      const width = Math.max(wrapper.clientWidth, 1), height = Math.max(wrapper.clientHeight, 1);
      if (!REDUCE) {
        const t = simTime;
        const target = Math.max(
          0.55 + 0.35 * Math.sin(t * 0.31 + 1.3) + 0.25 * Math.sin(t * 0.83) * (0.5 + 0.5 * Math.sin(t * 0.17)),
          0.15
        );
        gust += (target - gust) * Math.min(delta * 2, 1);
        const sT = ptr.inside ? 1 : 0;
        touch.s += (sT - touch.s) * Math.min(delta * (ptr.inside ? 8 : 2.5), 1);
        const om = 14;
        touch.vx += ((ptr.x - touch.x) * om * om - 2 * om * touch.vx) * delta;
        touch.vy += ((ptr.y - touch.y) * om * om - 2 * om * touch.vy) * delta;
        touch.x += touch.vx * delta;
        touch.y += touch.vy * delta;
        imprint(delta, width, height);
        edge += (edgeTo - edge) * Math.min(delta * 5, 1);
        debt = Math.min(debt + delta, CL_DT * 5);
        while (debt >= CL_DT) { stepSim(CL_DT); debt -= CL_DT; }
      }
      compose(width, height);
      draw();
      if (REDUCE || (config.wind <= 0.001 && energy < 0.004 && touch.s < 0.01)) {
        running = false;
        return;
      }
      raf = requestAnimationFrame(frame);
    }

    function start() {
      if (running || !visible) return;
      running = true;
      last = performance.now();
      raf = requestAnimationFrame(frame);
    }

    const ro = new ResizeObserver(() => { syncSize(); upload(); start(); });
    ro.observe(output);
    const io = new IntersectionObserver((es) => {
      visible = es[es.length - 1] ? es[es.length - 1].isIntersecting : false;
      if (visible) start();
    });
    io.observe(output);

    wrapper.addEventListener('pointermove', (e) => {
      const r = wrapper.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      if (touch.s < 0.01) { touch.x = x; touch.y = y; touch.vx = touch.vy = 0; }
      ptr.x = x; ptr.y = y; ptr.inside = true;
      start();
    }, { passive: true });
    wrapper.addEventListener('pointerleave', () => { ptr.inside = false; }, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { running = false; cancelAnimationFrame(raf); } else start();
    });

    syncSize();
    upload();
    compose(Math.max(wrapper.clientWidth, 1), Math.max(wrapper.clientHeight, 1));
    return {
      refresh() { syncSize(); upload(); start(); },
      wake: start,
      setEdge(v) { edgeTo = v; start(); }
    };
  }

  /* Procedural Architectural / Engineering Artwork Plates for Project Cloth Cards */
  function createProjectPlateCanvas(type, w, h) {
    const c = cvs(Math.max(256, w | 0), Math.max(320, h | 0));
    const x = c.getContext('2d');
    const W = c.width, H = c.height;

    const bg = x.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#060a0e');
    bg.addColorStop(0.52, '#0b1016');
    bg.addColorStop(1, '#15090b');
    x.fillStyle = bg;
    x.fillRect(0, 0, W, H);

    // Subtle engineering coordinate grid + corner calibration ticks
    x.strokeStyle = 'rgba(223,231,224,0.055)';
    x.lineWidth = 1;
    const step = Math.round(W / 10);
    for (let gx = step; gx < W; gx += step) {
      x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, H); x.stroke();
    }
    for (let gy = step; gy < H; gy += step) {
      x.beginPath(); x.moveTo(0, gy); x.lineTo(W, gy); x.stroke();
    }

    // Subtle silver framing crosshair marks
    x.strokeStyle = 'rgba(223,231,224,0.22)';
    x.lineWidth = 1.5;
    const m = Math.round(W * 0.08), tk = Math.round(W * 0.035);
    [[m, m, 1, 1], [W - m, m, -1, 1], [m, H * 0.58, 1, -1], [W - m, H * 0.58, -1, -1]].forEach(([cx, cy, sx, sy]) => {
      x.beginPath();
      x.moveTo(cx, cy + sy * tk); x.lineTo(cx, cy); x.lineTo(cx + sx * tk, cy);
      x.stroke();
    });

    if (type === 'gymflow') {
      const rg = x.createRadialGradient(W * 0.72, H * 0.26, 8, W * 0.72, H * 0.26, W * 0.62);
      rg.addColorStop(0, 'rgba(224,35,28,0.52)');
      rg.addColorStop(0.45, 'rgba(224,35,28,0.14)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = rg;
      x.fillRect(0, 0, W, H);

      // Zero-dependency SQLite + HTTP Server architectural card stack
      const bx = W * 0.12, by = H * 0.18, bw = W * 0.76, bh = H * 0.36;
      x.fillStyle = 'rgba(10,14,18,0.80)';
      x.fillRect(bx, by, bw, bh);
      x.strokeStyle = 'rgba(223,231,224,0.26)';
      x.strokeRect(bx, by, bw, bh);

      // Header bar + PBKDF2 indicator
      x.fillStyle = 'rgba(224,35,28,0.92)';
      x.fillRect(bx + 16, by + 18, 9, 9);
      x.fillStyle = 'rgba(223,231,224,0.7)';
      x.font = '600 ' + Math.round(W * 0.032) + 'px Onest, sans-serif';
      x.fillText('SQLITE · THREADING_HTTP · PBKDF2', bx + 34, by + 26);

      // Relational table flow nodes
      for (let i = 0; i < 4; i++) {
        const y = by + 48 + i * ((bh - 66) / 4);
        const wRatio = 0.42 + ((i * 7) % 5) * 0.10;
        x.fillStyle = 'rgba(223,231,224,0.10)';
        x.fillRect(bx + 16, y, bw - 32, 16);
        x.fillStyle = i % 2 === 0 ? 'rgba(224,35,28,0.55)' : 'rgba(223,231,224,0.28)';
        x.fillRect(bx + 16, y, (bw - 32) * wRatio, 16);
      }

      // Concentric telemetry radar ring
      x.strokeStyle = 'rgba(255,90,60,0.45)';
      x.lineWidth = 1.6;
      x.beginPath(); x.arc(W * 0.74, H * 0.27, W * 0.11, 0, TAU); x.stroke();
      x.strokeStyle = 'rgba(223,231,224,0.24)';
      x.beginPath(); x.arc(W * 0.74, H * 0.27, W * 0.16, 0.4, Math.PI * 1.45); x.stroke();
    } else if (type === 'mediqueue') {
      const rg = x.createRadialGradient(W * 0.64, H * 0.44, 8, W * 0.64, H * 0.44, W * 0.58);
      rg.addColorStop(0, 'rgba(255,90,60,0.46)');
      rg.addColorStop(0.5, 'rgba(224,35,28,0.12)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = rg;
      x.fillRect(0, 0, W, H);

      // Five interconnected hospital queue flow modules (5 JS pages)
      const pts = [
        [0.20, 0.23, '01 INTAKE'],
        [0.54, 0.19, '02 TRIAGE'],
        [0.78, 0.37, '03 QUEUE'],
        [0.48, 0.49, '04 SLOT'],
        [0.22, 0.44, '05 STORE']
      ];
      x.strokeStyle = 'rgba(223,231,224,0.32)';
      x.lineWidth = 2;
      x.beginPath();
      pts.forEach(([px, py], i) => {
        if (i === 0) x.moveTo(W * px, H * py);
        else x.lineTo(W * px, H * py);
      });
      x.closePath();
      x.stroke();

      // Inner triage cross-link
      x.strokeStyle = 'rgba(255,90,60,0.42)';
      x.setLineDash([4, 4]);
      x.beginPath();
      x.moveTo(W * pts[0][0], H * pts[0][1]);
      x.lineTo(W * pts[2][0], H * pts[2][1]);
      x.lineTo(W * pts[4][0], H * pts[4][1]);
      x.stroke();
      x.setLineDash([]);

      x.font = '600 ' + Math.round(W * 0.028) + 'px Onest, sans-serif';
      pts.forEach(([px, py, lbl], i) => {
        const active = i === 2;
        x.fillStyle = active ? '#e0231c' : '#dfe7e0';
        x.beginPath();
        x.arc(W * px, H * py, active ? 11 : 6.5, 0, TAU);
        x.fill();
        x.strokeStyle = active ? 'rgba(255,112,84,0.68)' : 'rgba(223,231,224,0.22)';
        x.lineWidth = 1.5;
        x.beginPath();
        x.arc(W * px, H * py, active ? 22 : 15, 0, TAU);
        x.stroke();
        x.fillStyle = active ? '#ffffff' : 'rgba(223,231,224,0.62)';
        x.fillText(lbl, W * px - 22, H * py + (py > 0.4 ? 32 : -20));
      });
    } else {
      const rg = x.createRadialGradient(W * 0.50, H * 0.24, 8, W * 0.50, H * 0.24, W * 0.58);
      rg.addColorStop(0, 'rgba(91,155,246,0.42)');
      rg.addColorStop(0.5, 'rgba(91,155,246,0.12)');
      rg.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = rg;
      x.fillRect(0, 0, W, H);

      // Histogram distribution + smooth Sigmoid decision curve + confusion tiles
      const baseY = H * 0.50;
      for (let i = 0; i < 10; i++) {
        const bh = H * (0.05 + 0.16 * Math.abs(Math.sin(i * 0.72 + 0.9)));
        x.fillStyle = i === 7 ? 'rgba(224,35,28,0.72)' : 'rgba(223,231,224,0.15)';
        x.fillRect(W * 0.13 + i * (W * 0.074), baseY - bh, W * 0.042, bh);
      }

      // Sigmoid area glow
      x.strokeStyle = 'rgba(91,155,246,0.92)';
      x.lineWidth = 3.2;
      x.beginPath();
      for (let i = 0; i <= 48; i++) {
        const t = i / 48;
        const sx = W * 0.13 + t * W * 0.74;
        const sig = 1 / (1 + Math.exp(-(t * 10 - 5)));
        const sy = H * 0.46 - sig * H * 0.25;
        if (i === 0) x.moveTo(sx, sy);
        else x.lineTo(sx, sy);
      }
      x.stroke();

      // Label pills on canvas
      x.fillStyle = 'rgba(223,231,224,0.72)';
      x.font = '600 ' + Math.round(W * 0.03) + 'px Onest, sans-serif';
      x.fillText('EDA · LOGISTIC REGRESSION · POWER BI', W * 0.13, H * 0.17);
    }

    const scrim = x.createLinearGradient(0, 0, 0, H);
    scrim.addColorStop(0.32, 'rgba(3,6,9,0.06)');
    scrim.addColorStop(1, 'rgba(3,6,9,0.88)');
    x.fillStyle = scrim;
    x.fillRect(0, 0, W, H);

    return c;
  }

  function buildCardCloth() {
    const frames = document.querySelectorAll('.cards .card-fr');
    frames.forEach((fr) => {
      const diagram = fr.getAttribute('data-diagram') || 'gymflow';
      const fallbackPlate = createProjectPlateCanvas(diagram, 480, 600);
      fr.style.backgroundImage = `url(${fallbackPlate.toDataURL('image/png')})`;
      fr.style.backgroundSize = 'cover';
      fr.style.backgroundPosition = 'center';

      if (COARSE || REDUCE) return;

      const dpr = Math.min(devicePixelRatio || 1, 2);
      let plate = null, pw = 0, ph = 0;
      const get = () => {
        const w = Math.max(128, Math.round(fr.clientWidth * dpr));
        const h = Math.max(128, Math.round(fr.clientHeight * dpr));
        if (!plate || w !== pw || h !== ph) {
          plate = createProjectPlateCanvas(diagram, w, h);
          pw = w;
          ph = h;
        }
        return plate;
      };
      const out = document.createElement('canvas');
      out.className = 'cloth-out';
      out.setAttribute('aria-hidden', 'true');
      fr.appendChild(out);
      const inst = createCloth(out, get, {
        wind: 3, speed: 0.5, amplitude: 28, drape: 36,
        brush: 2.05, brushSize: 150, damping: 1, light: 0.5,
        sheen: 0.12, shadow: 0.25, cornerRadius: 20, perspective: 1200, pin: 'top'
      });
      if (!inst) {
        out.remove();
        return;
      }
      fr.classList.add('on-cloth');
      const card = fr.closest('.card') || fr;
      card.addEventListener('pointerenter', () => inst.setEdge(0.22), { passive: true });
      card.addEventListener('pointerleave', () => inst.setEdge(0.06), { passive: true });
    });
  }

  /* ---------------------------------------------- Lighting & Post-Processing */
  function buildLights() {
    scene.add(new THREE.HemisphereLight(0x53838f, 0x060a08, 0.14));

    const key = new THREE.DirectionalLight(0xb6dbe4, 1.25);
    key.position.set(2.6, 21, 2.5);
    key.target.position.set(0, 2.2, -12.5);
    scene.add(key.target);
    if (WANT_SHADOW) {
      key.castShadow = true;
      const S = LOW ? 1024 : 2048;
      key.shadow.mapSize.set(S, S);
      const c = key.shadow.camera;
      c.left = -26; c.right = 26; c.top = 34; c.bottom = -16; c.near = 3; c.far = 78;
      key.shadow.bias = -0.0012;
      key.shadow.normalBias = 0.035;
      key.shadow.radius = 2.2;
    }
    scene.add(key);
    WORLD.key = key;

    const moonKey = new THREE.DirectionalLight(0xff5438, 0.56);
    moonKey.position.set(26, 30, -60);
    moonKey.target.position.set(0, 8, -40);
    scene.add(moonKey.target);
    scene.add(moonKey);

    const hallL = new THREE.PointLight(0xff5e2b, 2.4, 16, 2);
    hallL.position.set(0, PODIUM + 1.2, TEMPLE_Z + 8.6);
    scene.add(hallL);
    WORLD.hallLight = hallL;

    [-1, 1].forEach((s) => {
      const w = new THREE.PointLight(0xff5228, 2.2, 12, 2);
      w.position.set(s * 11.4, PODIUM + 1.2, TEMPLE_Z + 5.6);
      scene.add(w);
    });

    const moonL = new THREE.PointLight(0xff3a1c, 3.0, 46, 2);
    moonL.position.set(11.0, 17.0, -24.0);
    scene.add(moonL);
    WORLD.moonLight = moonL;

    const fill = new THREE.PointLight(0x86c6d2, 1.0, 30, 2);
    fill.position.set(-1, 13.5, -16.0);
    scene.add(fill);

    const stairL = new THREE.PointLight(0xff7d42, 4.0, 18, 2);
    stairL.position.set(0, 7.6, -26.0);
    scene.add(stairL);
  }

  const POST = { levels: [] };
  const QUAD_VS = 'varying vec2 vUv;\nvoid main(){ vUv = uv; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';

  function initPost() {
    POST.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    POST.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    POST.quad.frustumCulled = false;
    POST.qScene = new THREE.Scene();
    POST.qScene.add(POST.quad);
    POST.up = new THREE.ShaderMaterial({
      uniforms: { tS: { value: null }, uAmt: { value: 1 } },
      vertexShader: QUAD_VS,
      fragmentShader:
        'uniform sampler2D tS; uniform float uAmt; varying vec2 vUv;\n' +
        'void main(){ gl_FragColor = vec4(texture2D(tS,vUv).rgb*uAmt, 1.0); }',
      blending: THREE.AdditiveBlending,
      transparent: true,
      depthTest: false,
      depthWrite: false
    });
    if (!WANT_POST) return;
    const w = renderer.domElement.width, h = renderer.domElement.height;
    const O = {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false
    };
    POST.scene = new THREE.WebGLRenderTarget(w, h, Object.assign({}, O, { depthBuffer: true, samples: LOW ? 0 : 2 }));
    let lw = Math.max(2, w >> 1), lh = Math.max(2, h >> 1);
    for (let i = 0; i < 4; i++) {
      POST.levels.push({
        a: new THREE.WebGLRenderTarget(lw, lh, O),
        b: new THREE.WebGLRenderTarget(lw, lh, O),
        w: lw,
        h: lh
      });
      lw = Math.max(2, lw >> 1);
      lh = Math.max(2, lh >> 1);
    }
    POST.bright = new THREE.ShaderMaterial({
      uniforms: { tS: { value: null }, uThr: { value: 0.86 }, uKnee: { value: 0.50 } },
      vertexShader: QUAD_VS,
      fragmentShader:
        'uniform sampler2D tS; uniform float uThr; uniform float uKnee; varying vec2 vUv;\n' +
        'void main(){ vec3 c = texture2D(tS, vUv).rgb;\n' +
        ' float l = dot(c, vec3(0.2126,0.7152,0.0722));\n' +
        ' float k = smoothstep(uThr, uThr+uKnee, l);\n' +
        ' gl_FragColor = vec4(c*k, 1.0); }'
    });
    POST.blur = new THREE.ShaderMaterial({
      uniforms: { tS: { value: null }, uDir: { value: new THREE.Vector2(1, 0) } },
      vertexShader: QUAD_VS,
      fragmentShader:
        'uniform sampler2D tS; uniform vec2 uDir; varying vec2 vUv;\n' +
        'void main(){ vec3 c = texture2D(tS, vUv).rgb * 0.2270270270;\n' +
        ' c += texture2D(tS, vUv + uDir*1.3846153846).rgb * 0.3162162162;\n' +
        ' c += texture2D(tS, vUv - uDir*1.3846153846).rgb * 0.3162162162;\n' +
        ' c += texture2D(tS, vUv + uDir*3.2307692308).rgb * 0.0702702703;\n' +
        ' c += texture2D(tS, vUv - uDir*3.2307692308).rgb * 0.0702702703;\n' +
        ' gl_FragColor = vec4(c, 1.0); }'
    });
    POST.comp = new THREE.ShaderMaterial({
      uniforms: {
        tS: { value: null },
        tB: { value: null },
        uRes: { value: new THREE.Vector2(w, h) },
        uT: { value: 0 },
        uBloom: { value: 0.34 },
        uCA: { value: 1 },
        uGrain: { value: 0.018 },
        uVig: { value: 1 },
        uExp: { value: 0.64 },
        uFade: { value: 1 },
        uSat: { value: 1.05 }
      },
      vertexShader: QUAD_VS,
      fragmentShader:
        'uniform sampler2D tS; uniform sampler2D tB; uniform vec2 uRes;\n' +
        'uniform float uT, uBloom, uCA, uGrain, uVig, uExp, uFade, uSat;\n' +
        'varying vec2 vUv;\n' +
        'vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }\n' +
        'void main(){\n' +
        ' vec2 d = vUv - 0.5; float r2 = dot(d,d);\n' +
        ' float ca = uCA * (0.30 + r2*2.6) * 0.0012;\n' +
        ' vec3 c;\n' +
        ' c.r = texture2D(tS, vUv + d*ca).r;\n' +
        ' c.g = texture2D(tS, vUv).g;\n' +
        ' c.b = texture2D(tS, vUv - d*ca).b;\n' +
        ' c += texture2D(tB, vUv).rgb * uBloom;\n' +
        ' c *= uExp;\n' +
        ' c = aces(c);\n' +
        ' float l = dot(c, vec3(0.2126,0.7152,0.0722));\n' +
        ' c = mix(vec3(l), c, uSat);\n' +
        ' c = mix(c, c*vec3(0.76,1.02,1.10), smoothstep(0.55,0.0,l)*0.78);\n' +
        ' c = mix(c, c*vec3(1.035,0.995,0.968), smoothstep(0.50,1.0,l)*0.26);\n' +
        ' float v = smoothstep(1.22, 0.26, length(d*vec2(1.0,0.94))*1.42);\n' +
        ' c *= mix(1.0, v, uVig);\n' +
        ' float g = fract(sin(dot(vUv*uRes + uT*137.0, vec2(12.9898,78.233)))*43758.5453);\n' +
        ' c += (g-0.5)*uGrain;\n' +
        ' c *= uFade;\n' +
        ' vec3 e = pow(max(c,0.0), vec3(1.0/2.2));\n' +
        ' gl_FragColor = vec4( clamp(e, 0.0, 1.0), 1.0 );\n' +
        '}'
    });
  }

  function pass(mat, target, additive) {
    POST.quad.material = mat;
    renderer.setRenderTarget(target || null);
    if (!additive) renderer.clear(true, false, false);
    renderer.render(POST.qScene, POST.cam);
  }

  function renderPost() {
    const L = POST.levels;
    POST.bright.uniforms.tS.value = POST.scene.texture;
    pass(POST.bright, L[0].a);
    for (let i = 0; i < L.length; i++) {
      if (i > 0) {
        POST.up.blending = THREE.NoBlending;
        POST.up.uniforms.uAmt.value = 1;
        POST.up.uniforms.tS.value = L[i - 1].a;
        pass(POST.up, L[i].a);
      }
      POST.blur.uniforms.tS.value = L[i].a;
      POST.blur.uniforms.uDir.value.set(1 / L[i].w, 0);
      pass(POST.blur, L[i].b);
      POST.blur.uniforms.tS.value = L[i].b;
      POST.blur.uniforms.uDir.value.set(0, 1 / L[i].h);
      pass(POST.blur, L[i].a);
    }
    POST.up.blending = THREE.AdditiveBlending;
    POST.up.uniforms.uAmt.value = 0.52;
    for (let i = L.length - 1; i > 0; i--) {
      POST.up.uniforms.tS.value = L[i].a;
      pass(POST.up, L[i - 1].a, true);
    }
    POST.comp.uniforms.tS.value = POST.scene.texture;
    POST.comp.uniforms.tB.value = L[0].a;
    pass(POST.comp, null);
  }

  /* ---------------------------------------------- Camera Rig & Scroll Sync */
  const CAM = [
    { p: [0.0, 4.05, 13.6], t: [0.0, 6.60, -18.0], fov: 36 },   /* 0 hero */
    { p: [-5.6, 2.35, 11.6], t: [1.2, 5.60, -14.0], fov: 48 },  /* 1 about */
    { p: [1.2, 3.60, 2.2], t: [-0.6, 7.50, -22.0], fov: 40 },   /* 2 projects */
    { p: [5.2, 2.10, -3.4], t: [-2.6, 7.00, -20.0], fov: 46 },  /* 3 skills */
    { p: [0.0, 7.60, -16.0], t: [0.0, 13.0, -40.0], fov: 42 },  /* 4 journey */
    { p: [0.0, 10.5, -20.0], t: [0.0, 3.00, -34.0], fov: 46 }   /* 5 footer */
  ];
  const RIG = { prog: 0, smooth: 0, vel: 0, mx: 0, my: 0, tmx: 0, tmy: 0, intro: 0, focus: -1, focusAmt: 0 };
  let curveP, curveT, tmpCam;

  function buildRig() {
    curveP = new THREE.CatmullRomCurve3(
      CAM.map((c) => new THREE.Vector3(c.p[0], c.p[1], c.p[2])),
      false,
      'catmullrom',
      0.42
    );
    curveT = new THREE.CatmullRomCurve3(
      CAM.map((c) => new THREE.Vector3(c.t[0], c.t[1], c.t[2])),
      false,
      'catmullrom',
      0.42
    );
    tmpCam = new THREE.PerspectiveCamera(CAM[0].fov, vpW() / vpH(), 0.35, 220);
    camera.layers.enable(1);
    camera.layers.enable(2);
  }

  const _p = new THREE.Vector3(), _t = new THREE.Vector3(), _d = new THREE.Vector3();
  function aspectFix() { return clamp((1.62 - vpW() / vpH()) / 1.05, 0, 1); }
  function fitAspect(p, t, fov) {
    const nf = aspectFix();
    if (nf <= 0) return fov;
    _d.subVectors(p, t).normalize();
    p.addScaledVector(_d, nf * 8.2);
    p.y += nf * 1.1;
    return fov * (1 + nf * 0.40);
  }

  function applyCamera() {
    const N = CAM.length - 1;
    const u = clamp(RIG.smooth / N, 0, 1);
    curveP.getPoint(u, _p);
    curveT.getPoint(u, _t);
    const i = clamp(Math.floor(RIG.smooth), 0, N - 1);
    const f = clamp(RIG.smooth - i, 0, 1);
    let fov = lerp(CAM[i].fov, CAM[i + 1].fov, f);
    fov = fitAspect(_p, _t, fov);

    const io = 1 - RIG.intro;
    _p.z += io * 5.6;
    _p.y += io * 0.65;
    fov += io * 8;

    const par = 1 - smooth(0, 1.6, RIG.smooth) * 0.55;
    _p.x += RIG.mx * 0.62 * par;
    _p.y += RIG.my * 0.34 * par;
    _t.x -= RIG.mx * 0.20 * par;
    _t.y -= RIG.my * 0.12 * par;

    camera.position.copy(_p);
    camera.lookAt(_t);
    if (!REDUCE) {
      camera.rotation.z += clamp(RIG.vel * -0.025, -0.014, 0.014);
    }
    if (Math.abs(camera.fov - fov) > 1e-4) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  }

  let SECS = [];
  let anchors = [], maxScroll = 1;

  function measure() {
    SECS = [].slice.call(document.querySelectorAll('[data-cam]'));
    maxScroll = Math.max(1, document.documentElement.scrollHeight - vpH());
    anchors = SECS.map((el, i) => {
      if (i === 0) return 0;
      if (i === SECS.length - 1) return maxScroll;
      return clamp(el.offsetTop + el.offsetHeight * 0.5 - vpH() * 0.5, 0, maxScroll);
    });
    for (let i = 1; i < anchors.length; i++) {
      anchors[i] = Math.max(anchors[i], anchors[i - 1] + 1);
    }
  }

  function progressFor(y) {
    if (!anchors.length || y <= anchors[0]) return 0;
    for (let i = 0; i < anchors.length - 1; i++) {
      if (y <= anchors[i + 1]) return i + (y - anchors[i]) / (anchors[i + 1] - anchors[i]);
    }
    return anchors.length - 1;
  }

  function layoutWord() {
    if (!WORD.group || !WORD.ink) return;
    const c = CAM[0];
    const hp = new THREE.Vector3(c.p[0], c.p[1], c.p[2]);
    const ht = new THREE.Vector3(c.t[0], c.t[1], c.t[2]);
    tmpCam.fov = fitAspect(hp, ht, c.fov);
    tmpCam.aspect = vpW() / vpH();
    tmpCam.position.copy(hp);
    tmpCam.lookAt(ht);
    tmpCam.updateProjectionMatrix();
    tmpCam.updateMatrixWorld(true);
    const hit = (nx, ny) => {
      const v = new THREE.Vector3(nx, ny, 0.5).unproject(tmpCam).sub(tmpCam.position).normalize();
      return tmpCam.position.clone().addScaledVector(v, (WORD_Z - tmpCam.position.z) / v.z);
    };
    const L = hit(-1, 0), R = hit(1, 0);
    const narrow = vpW() / vpH() < 1.05;
    const fill = narrow ? 0.92 : 0.96;
    const s = ((R.x - L.x) * fill) / WORD.ink.w;
    const base = hit(0, narrow ? -0.14 : -0.60);
    WORD.group.scale.setScalar(s);
    WORD.group.position.set(-WORD.ink.cx * s, base.y, WORD_Z);
    WORD.rise = WORD.ink.asc * s * 1.25;
  }

  /* ---------------------------------------------- Live Scissored Peek Window */
  const CARDS = [];
  function buildPeekCameras() {
    const defs = [
      { p: [-2.0, 1.60, -2.0], t: [0, 10.0, -34.0], fov: 40 },
      { p: [4.2, 2.90, -9.5], t: [6.4, 2.90, -14.4], fov: 40 },
      { p: [3.4, 2.40, 2.0], t: [-1.0, -0.60, -6.0], fov: 40 },
      { p: [1.4, 4.20, -10.0], t: [0, 11.5, -42.0], fov: 34 }
    ];
    document.querySelectorAll('[data-view]').forEach((el) => {
      const d = defs[+el.dataset.view];
      if (!d) return;
      const c = new THREE.PerspectiveCamera(d.fov, 16 / 10, 0.3, 200);
      c.position.set(d.p[0], d.p[1], d.p[2]);
      c.lookAt(d.t[0], d.t[1], d.t[2]);
      c.layers.set(0);
      c.userData = {
        home: c.position.clone(),
        look: new THREE.Vector3(d.t[0], d.t[1], d.t[2]),
        push: 0,
        want: 0
      };
      CARDS.push({ cam: c, el: el.querySelector('[data-frame]') || el, dirty: true });
      el.addEventListener('mouseenter', () => { c.userData.want = 1; });
      el.addEventListener('mouseleave', () => { c.userData.want = 0; });
    });
  }

  const _push = new THREE.Vector3();
  function setRegion(rt, x, y, w, h) {
    if (rt) {
      const pr = renderer.getPixelRatio();
      rt.viewport.set(x * pr, y * pr, w * pr, h * pr);
      rt.scissor.set(x * pr, y * pr, w * pr, h * pr);
      rt.scissorTest = true;
      renderer.setRenderTarget(rt);
    } else {
      renderer.setViewport(x, y, w, h);
      renderer.setScissor(x, y, w, h);
      renderer.setScissorTest(true);
    }
  }

  function clearRegion(rt) {
    if (rt) {
      rt.viewport.set(0, 0, rt.width, rt.height);
      rt.scissor.set(0, 0, rt.width, rt.height);
      rt.scissorTest = false;
      renderer.setRenderTarget(rt);
    } else {
      renderer.setScissorTest(false);
      renderer.setViewport(0, 0, vpW(), vpH());
      renderer.setScissor(0, 0, vpW(), vpH());
    }
  }

  function cardBuffer(C, w, h) {
    const pr = Math.min(renderer.getPixelRatio(), 2);
    const W = Math.max(8, Math.round(w * pr)), H = Math.max(8, Math.round(h * pr));
    if (C.rt && C.rt.width === W && C.rt.height === H) return C.rt;
    if (C.rt) C.rt.dispose();
    C.rt = new THREE.WebGLRenderTarget(W, H, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      type: THREE.HalfFloatType,
      depthBuffer: true,
      stencilBuffer: false
    });
    C.dirty = true;
    return C.rt;
  }

  function aimCard(C, aspect) {
    const c = C.cam, u = c.userData;
    c.aspect = aspect;
    c.updateProjectionMatrix();
    _push.subVectors(u.look, u.home).normalize();
    c.position.copy(u.home).addScaledVector(_push, u.push * 0.55);
    c.lookAt(u.look);
  }

  function cardAlpha(el) {
    let a = 1;
    for (let n = el; n && n !== document.body; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden') return 0;
      a *= +s.opacity;
      if (a < 0.001) return 0;
    }
    return a;
  }

  let FRAME = 0;
  function renderCards(rt) {
    if (!CARDS.length) return;
    let drew = false;
    for (let i = 0; i < CARDS.length; i++) {
      const C = CARDS[i], r = C.el.getBoundingClientRect();
      if (r.bottom < -40 || r.top > vpH() + 40 || r.width < 4) continue;
      if (cardAlpha(C.el) < 0.995) continue;
      if (C.el.classList.contains('on-cloth')) continue;
      if (!WANT_POST) {
        setRegion(rt, r.left, vpH() - r.bottom, r.width, r.height);
        renderer.clear(true, true, false);
        aimCard(C, r.width / r.height);
        renderer.render(scene, C.cam);
        drew = true;
        continue;
      }
      const buf = cardBuffer(C, r.width, r.height);
      const u = C.cam.userData;
      if (C.dirty || Math.abs(u.push - u.want) > 0.002 || (FRAME + i * 7) % 24 === 0) {
        aimCard(C, r.width / r.height);
        renderer.setRenderTarget(buf);
        renderer.clear(true, true, false);
        renderer.render(scene, C.cam);
        C.dirty = false;
      }
      setRegion(rt, r.left, vpH() - r.bottom, r.width, r.height);
      POST.up.blending = THREE.NoBlending;
      POST.up.uniforms.uAmt.value = 1;
      POST.up.uniforms.tS.value = buf.texture;
      pass(POST.up, rt);
      drew = true;
    }
    if (drew) clearRegion(rt);
  }

  /* ---------------------------------------------- Main Loop */
  let running = false, tPrev = 0, clock = 0, fadeIn = 0;
  const INTRO = { t0: 0 };

  function resize() {
    if (!renderer) return;
    const w = vpW(), h = vpH();
    document.documentElement.style.setProperty('--vw', w + 'px');
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, DPR_CAP) * PERF.scale);
    renderer.setSize(w, h, true);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const pw = renderer.domElement.width, ph = renderer.domElement.height;
    if (WANT_POST && POST.scene) {
      POST.scene.setSize(pw, ph);
      POST.comp.uniforms.uRes.value.set(pw, ph);
      let lw = Math.max(2, pw >> 1), lh = Math.max(2, ph >> 1);
      POST.levels.forEach((L) => {
        L.a.setSize(lw, lh);
        L.b.setSize(lw, lh);
        L.w = lw;
        L.h = lh;
        lw = Math.max(2, lw >> 1);
        lh = Math.max(2, lh >> 1);
      });
    }
    if (POST.scene) {
      const want = !LOW && PERF.scale > 0.78 ? 2 : 0;
      if (POST.scene.samples !== want) {
        POST.scene.samples = want;
        POST.scene.dispose();
      }
    }
    CARDS.forEach((C) => { C.dirty = true; });
    if (WANT_SHADOW && WORLD.key) WORLD.key.shadow.needsUpdate = true;
    if (WORLD.embers) WORLD.embers.material.uniforms.uSize.value = h * renderer.getPixelRatio() * 0.5;
    placeMoon();
    layoutWord();
    measure();
  }

  function updateWorld(dt) {
    WORLD.uT.value = clock;
    RIG.focusAmt = damp(RIG.focusAmt, RIG.focus >= 0 ? 1 : 0, 5, dt);
    const pulse = Math.sin(clock * 1.9) * 0.5 + 0.5;
    const f = RIG.focusAmt;
    if (WORLD.hallHalo) WORLD.hallHalo.material.opacity = 0.30 + f * 0.14 + Math.sin(clock * 0.6) * 0.035;
    if (WORLD.hallLight) WORLD.hallLight.intensity = 3.4 * (1 + f * 0.30) * (1 + Math.sin(clock * 0.43) * 0.045);
    if (WORLD.moonHalo) WORLD.moonHalo.material.opacity = 0.44 + f * 0.10 + Math.sin(clock * 0.34) * 0.05;
    if (WORLD.lanternLights) {
      WORLD.lanternLights.forEach((l, i) => {
        l.intensity = 2.6 * (1 + f * 0.55) * (0.86 + 0.22 * Math.sin(clock * (2.3 + i * 0.7) + i * 2.1) + 0.1 * pulse);
      });
    }
    if (WORLD.lanternGlows) WORLD.lanternGlows.forEach((g) => { g.quaternion.copy(camera.quaternion); });

    if (WORLD.haze) {
      WORLD.haze.forEach((h) => {
        h.position.x = h.userData.x0 + Math.sin(clock * h.userData.sp + h.userData.ph) * 5.5;
        h.quaternion.copy(camera.quaternion);
      });
    }

    if (WORLD.ripples) {
      WORLD.ripples.forEach((r) => {
        const u = r.userData;
        u.t += dt * u.sp;
        if (u.t > 4) {
          u.t = 0;
          u.x = (Math.random() - 0.5) * 22;
          u.z = -8 + Math.random() * 22;
        }
        const k = u.t / 4;
        const s = 0.3 + k * 4.2;
        r.scale.set(s, s, 1);
        r.position.set(u.x, 0.02, u.z);
        r.material.opacity = Math.sin(k * Math.PI) * 0.16;
      });
    }

    if (WORD.group) {
      const near = smooth(0.02, 0.92, RIG.smooth);
      WORD.glyphs.forEach((g, i) => {
        const st = clamp((WORD.reveal - i * 0.045) / 0.62, 0, 1);
        const e = easeOut(st);
        const bob = (!REDUCE && e > 0.95) ? Math.sin(clock * 1.15 + i * 0.55) * 0.16 * WORD.group.scale.y : 0;
        const sheen = (!REDUCE && e > 0.95) ? (0.90 + 0.10 * Math.sin(clock * 1.4 + i * 0.48)) : 1;
        g.position.y = g.userData.baseY - (1 - e) * (WORD.ink.asc * 1.15) + bob;
        g.material.opacity = e * sheen * (1 - near * 0.96);
        g.visible = g.material.opacity > 0.004;
      });
    }

    if (WORLD.prisms && !REDUCE) {
      WORLD.prisms.forEach((p, idx) => {
        const u = p.userData;
        const a = u.ang + clock * u.sp;
        p.position.x = Math.cos(a) * u.rad;
        p.position.z = -24 + Math.sin(a) * (u.rad * 0.52);
        p.position.y = u.y0 + Math.sin(clock * u.bob + idx) * 0.65;
        p.rotation.y += dt * (0.5 + idx * 0.08);
        p.rotation.x += dt * 0.22;
      });
    }

    if (WORLD.ptrRipples && !REDUCE) {
      WORLD.ptrRipples.forEach((r) => {
        const u = r.userData;
        if (!u.active) return;
        u.t += dt * 1.1;
        if (u.t >= 1) {
          u.active = false;
          r.material.opacity = 0;
          return;
        }
        const s = 0.6 + u.t * 5.4;
        r.scale.set(s, s, 1);
        r.material.opacity = Math.sin(u.t * Math.PI) * 0.34;
      });
    }

    if (WORLD.orbitRings && !REDUCE) {
      const boost = 1 + f * 0.85;
      WORLD.orbitRings.outer.rotation.z += dt * 0.14 * boost;
      WORLD.orbitRings.inner.rotation.z -= dt * 0.22 * boost;
      WORLD.orbitRings.group.position.y = PODIUM + 15.8 + Math.sin(clock * 0.55) * 0.35;
    }

    if (WORLD.scanPulses && !REDUCE) {
      WORLD.scanPulses.forEach((scan) => {
        const u = scan.userData;
        const p = (clock * u.speed + u.phase) % 1;
        scan.position.y = u.minY + p * u.span;
        scan.material.opacity = Math.sin(p * Math.PI) * (0.22 + f * 0.16);
      });
    }

    if (WORLD.fg) {
      WORLD.fg.forEach((m) => {
        const a = smooth(0.9, 4.6, camera.position.z - m.position.z);
        m.material.opacity = a;
        m.visible = a > 0.006;
      });
    }

    updateShards(dt, clock);
    if (CARDS.length) {
      CARDS.forEach((C) => {
        const u = C.cam.userData;
        u.push = damp(u.push, u.want, 3.4, dt);
      });
    }
  }

  function render() {
    FRAME++;
    renderer.setRenderTarget(WANT_POST ? POST.scene : null);
    renderer.clear(true, true, false);
    renderer.render(scene, camera);
    renderCards(WANT_POST ? POST.scene : null);
    renderer.setRenderTarget(null);
    if (WANT_POST) {
      POST.comp.uniforms.uT.value = clock;
      POST.comp.uniforms.uFade.value = fadeIn;
      renderPost();
    }
  }

  function frame(now) {
    if (!running) return;
    const raw = (now - tPrev) / 1000 || 0;
    const dt = Math.min(raw, 0.05);
    tPrev = now;
    clock += dt;
    fadeIn = INTRO.t0 ? sat((now - INTRO.t0) / 700) : 1;

    if (!PERF.locked && clock > 2.2) {
      PERF.acc += raw;
      PERF.n++;
      if (PERF.n >= 40 || PERF.acc > 0.9) {
        const avg = PERF.acc / PERF.n;
        PERF.acc = 0;
        PERF.n = 0;
        if (avg > 0.0230 && PERF.scale > 0.55) {
          PERF.scale = Math.max(0.55, PERF.scale * (avg > 0.05 ? 0.64 : 0.85));
          resize();
        } else if (avg < 0.0138 && PERF.scale < 1) {
          PERF.scale = Math.min(1, PERF.scale + 0.08);
          resize();
        }
      }
    }

    const prevSmooth = RIG.smooth;
    RIG.prog = progressFor(window.scrollY);
    RIG.smooth = REDUCE ? RIG.prog : damp(RIG.smooth, RIG.prog, 5.2, dt);
    RIG.vel = clamp((RIG.smooth - prevSmooth) / Math.max(dt, 0.008), -1.5, 1.5);
    RIG.mx = damp(RIG.mx, RIG.tmx, 2.6, dt);
    RIG.my = damp(RIG.my, RIG.tmy, 2.6, dt);

    if (INTRO.t0) {
      const el = (now - INTRO.t0) / 1000;
      RIG.intro = sat(el / 2.4);
      WORD.reveal = Math.min(1.2, el / 1.5);
    }

    applyCamera();
    updateWorld(dt);
    render();
    requestAnimationFrame(frame);
  }

  function buildWorld(onProgress, onDone) {
    const JOBS = [
      () => document.fonts && document.fonts.load('600 240px Wordmark'),
      () => { initGL(); WORLD.uT = { value: 0 }; buildRig(); buildLights(); },
      () => buildShell(),
      () => buildPavilion(),
      () => buildMoon(),
      () => buildPortal(),
      () => {
        buildRocks();
        buildBeacon(7.4, -7.0, 1.15);
        buildBeacon(-7.6, -5.2, 1.0);
        const stepAt = (z) => Math.max(0, (STAIR_Z0 - z) / STAIR_RUN - 0.5);
        const cheekTop = (z) => (stepAt(z) + 1) * (PODIUM / STEPS) + 0.45;
        const cheekX = (z) => (STAIR_W + (STEPS - stepAt(z)) * 0.052) / 2 + 0.45;
        [-14.4, -23.5].forEach((z, i) => {
          const sc = i ? 0.95 : 0.90;
          buildBeacon(cheekX(z), z, sc, cheekTop(z));
          buildBeacon(-cheekX(z), z, sc, cheekTop(z));
        });
      },
      () => {
        buildObeliskCluster(71, 12.6, -13.0, 1.05);
        buildObeliskCluster(72, -11.8, -9.4, 0.95);
        buildObeliskCluster(73, 9.2, -19.0, 0.82);
        buildObeliskCluster(74, -14.5, -17.5, 1.0);
        buildObeliskCluster(75, 16.5, -6.0, 0.88);
      },
      () => buildForeground(),
      () => buildWordmark(),
      () => { buildAtmosphere(); buildDataShards(); },
      () => {
        initPost();
        buildPeekCameras();
        buildCardCloth();
        if (WORLD.fg) WORLD.fg.forEach((m) => m.layers.set(1));
        if (WORD.glyphs) WORD.glyphs.forEach((m) => m.layers.set(2));
        if (WORLD.rain) WORLD.rain.layers.set(1);
        if (WORLD.shards) WORLD.shards.mesh.layers.set(1);
        if (WORLD.ripples) WORLD.ripples.forEach((r) => r.layers.set(1));
        layoutWord();
        measure();
        if (WANT_SHADOW && WORLD.key) {
          WORLD.key.shadow.autoUpdate = false;
          WORLD.key.shadow.needsUpdate = true;
        }
      }
    ];

    let i = 0;
    const step = () => {
      const fn = JOBS[i];
      const done = () => {
        i++;
        if (onProgress) onProgress(i / JOBS.length);
        if (i < JOBS.length) setTimeout(step, 12);
        else if (onDone) onDone(true);
      };
      let res;
      try {
        res = fn();
      } catch (err) {
        console.warn('[Kage3D] Falling back to CSS scene:', err);
        document.documentElement.classList.add('no-webgl');
        document.body.classList.add('no-webgl');
        buildCardCloth();
        if (onProgress) onProgress(1);
        if (onDone) onDone(false);
        return;
      }
      if (res && typeof res.then === 'function') res.then(done, done);
      else done();
    };
    step();
  }

  function startExperience() {
    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('orientationchange', () => setTimeout(resize, 250));
    window.addEventListener('pointermove', (e) => {
      RIG.tmx = (e.clientX / vpW()) * 2 - 1;
      RIG.tmy = -((e.clientY / vpH()) * 2 - 1);
      if (!REDUCE && !COARSE && WORLD.ptrRipples && clock - WORLD.lastPtrRipple > 0.22 && window.scrollY < vpH() * 0.9) {
        WORLD.lastPtrRipple = clock;
        const r = WORLD.ptrRipples[WORLD.ptrRippleIdx % WORLD.ptrRipples.length];
        WORLD.ptrRippleIdx++;
        r.position.set(RIG.tmx * 10.5, 0.04, -5.0 + RIG.tmy * 6.5);
        r.scale.setScalar(0.5);
        r.userData.t = 0;
        r.userData.active = true;
      }
    }, { passive: true });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) running = false;
      else if (!running && renderer) {
        running = true;
        tPrev = performance.now();
        requestAnimationFrame(frame);
      }
    });

    if (renderer) {
      resize();
      running = true;
      tPrev = performance.now();
      INTRO.t0 = REDUCE ? performance.now() - 4000 : performance.now();
      requestAnimationFrame(frame);
    }
  }

  window.__kageWorld = {
    boot: buildWorld,
    start: startExperience,
    resize,
    measure,
    getAnchors: () => anchors,
    getProgress: () => progressFor(window.scrollY),
    setFocus: (i) => { RIG.focus = i; },
    RIG,
    WORLD,
    WORD
  };
})();
