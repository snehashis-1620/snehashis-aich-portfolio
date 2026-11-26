/**
 * Fluid Smoke — Trail-Class Custom Cursor Overlay (Vanilla JS, Zero Libraries)
 *
 * Exact specification compliance:
 * - Density: 6 puffs per spawn burst
 * - Puff size: 30px
 * - Drag: 0.9
 * - Buoyancy: -0.02
 * - Colour: vertical linear gradient #FFFFFF -> #5B9BF6 @ 90deg, drawn with additive blending
 * - Curl turbulence + inherited pointer velocity
 *
 * Accessibility:
 * - Never hides native cursor (no cursor:none / cursor:url anywhere)
 * - Fixed non-intercepting overlay (pointer-events: none, aria-hidden="true")
 * - Disabled on prefers-reduced-motion: reduce and non-(hover:hover and pointer:fine)
 * - Reacts subtly when elementFromPoint matches a, button, input via closest()
 */
(function () {
  'use strict';

  const CONFIG = {
    density: 6,
    puffSize: 30,
    drag: 0.9,
    buoyancy: -0.02,
    curlStrength: 0.14,
    maxParticles: 240,
    dprCap: 2
  };

  function createFluidSmokeCursor() {
    const motionMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
    const pointerMQ = window.matchMedia('(hover: hover) and (pointer: fine)');

    let canvas = null;
    let ctx = null;
    let puffSprite = null;
    let rafId = 0;
    let mounted = false;
    let width = 0;
    let height = 0;
    let dpr = 1;
    let time = 0;
    let interactiveHover = false;

    const pointer = {
      x: 0,
      y: 0,
      lx: 0,
      ly: 0,
      vx: 0,
      vy: 0,
      active: false,
      moved: false
    };

    const particles = [];

    function buildPuffSprite() {
      const S = 128;
      const c = document.createElement('canvas');
      c.width = S;
      c.height = S;
      const g = c.getContext('2d');

      // 90-degree vertical gradient: #FFFFFF -> #5B9BF6
      const lin = g.createLinearGradient(0, 0, 0, S);
      lin.addColorStop(0, '#FFFFFF');
      lin.addColorStop(1, '#5B9BF6');
      g.fillStyle = lin;
      g.fillRect(0, 0, S, S);

      // Soft radial smoke envelope masked via destination-in
      g.globalCompositeOperation = 'destination-in';
      const rad = g.createRadialGradient(S * 0.5, S * 0.5, 0, S * 0.5, S * 0.5, S * 0.5);
      rad.addColorStop(0, 'rgba(255,255,255,0.92)');
      rad.addColorStop(0.28, 'rgba(255,255,255,0.52)');
      rad.addColorStop(0.65, 'rgba(255,255,255,0.14)');
      rad.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = rad;
      g.fillRect(0, 0, S, S);
      g.globalCompositeOperation = 'source-over';

      return c;
    }

    function resize() {
      if (!canvas || !ctx) return;
      dpr = Math.min(window.devicePixelRatio || 1, CONFIG.dprCap);
      width = document.documentElement.clientWidth || window.innerWidth;
      height = document.documentElement.clientHeight || window.innerHeight;
      canvas.width = Math.max(1, Math.round(width * dpr));
      canvas.height = Math.max(1, Math.round(height * dpr));
      canvas.style.width = width + 'px';
      canvas.style.height = height + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function spawnPuffs(x, y, vx, vy, count) {
      const scaleFactor = interactiveHover ? 1.18 : 1.0;
      for (let i = 0; i < count; i++) {
        if (particles.length >= CONFIG.maxParticles) {
          particles.shift();
        }
        const angle = Math.random() * Math.PI * 2;
        const spread = 0.28 + Math.random() * 0.65;
        particles.push({
          x: x + (Math.random() - 0.5) * 8,
          y: y + (Math.random() - 0.5) * 8,
          vx: vx * 0.24 + Math.cos(angle) * spread,
          vy: vy * 0.24 + Math.sin(angle) * spread,
          size: CONFIG.puffSize * scaleFactor * (0.72 + Math.random() * 0.56),
          life: 0,
          maxLife: 28 + Math.random() * 22,
          alpha: (interactiveHover ? 0.24 : 0.16) + Math.random() * 0.08,
          phase: Math.random() * Math.PI * 2
        });
      }
    }

    function checkInteractive(x, y) {
      const el = document.elementFromPoint(x, y);
      interactiveHover = Boolean(el && el.closest('a, button, input'));
    }

    function onPointerMove(e) {
      const x = e.clientX;
      const y = e.clientY;
      if (!pointer.active) {
        pointer.active = true;
        pointer.x = pointer.lx = x;
        pointer.y = pointer.ly = y;
      } else {
        pointer.vx = x - pointer.lx;
        pointer.vy = y - pointer.ly;
        pointer.lx = pointer.x;
        pointer.ly = pointer.y;
        pointer.x = x;
        pointer.y = y;
      }
      pointer.moved = true;
      checkInteractive(x, y);
      spawnPuffs(x, y, pointer.vx, pointer.vy, CONFIG.density);
    }

    function onPointerLeave() {
      pointer.active = false;
      interactiveHover = false;
    }

    function tick() {
      if (!mounted || !ctx) return;
      time += 0.016;

      ctx.clearRect(0, 0, width, height);
      ctx.globalCompositeOperation = 'lighter';

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.life += 1;
        if (p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }

        // Little curl + drag + buoyancy (-0.02 rises upward)
        const curlX = Math.sin(p.y * 0.025 + time * 1.9 + p.phase) * CONFIG.curlStrength;
        const curlY = Math.cos(p.x * 0.025 + time * 1.6 + p.phase) * CONFIG.curlStrength;

        p.vx = p.vx * CONFIG.drag + curlX;
        p.vy = p.vy * CONFIG.drag + CONFIG.buoyancy + curlY * 0.5;

        p.x += p.vx;
        p.y += p.vy;

        const t = p.life / p.maxLife;
        const fade = Math.sin(Math.min(1, t * 4) * (Math.PI / 2)) * (1 - t) * (1 - t);
        const radius = p.size * (0.8 + t * 0.85);

        ctx.globalAlpha = p.alpha * fade;
        ctx.drawImage(puffSprite, p.x - radius * 0.5, p.y - radius * 0.5, radius, radius);
      }

      // Subtle anchor halo around fine pointer (native cursor remains fully visible)
      if (pointer.active) {
        ctx.globalAlpha = interactiveHover ? 0.34 : 0.16;
        const haloR = interactiveHover ? 34 : 24;
        ctx.drawImage(puffSprite, pointer.x - haloR * 0.5, pointer.y - haloR * 0.5, haloR, haloR);
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      pointer.moved = false;

      rafId = window.requestAnimationFrame(tick);
    }

    function mount() {
      if (mounted) return;
      if (motionMQ.matches || !pointerMQ.matches) return;

      canvas = document.createElement('canvas');
      canvas.id = 'fluid-smoke-cursor';
      canvas.setAttribute('aria-hidden', 'true');
      canvas.style.cssText =
        'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:85;display:block;';
      document.body.appendChild(canvas);

      ctx = canvas.getContext('2d', { alpha: true });
      if (!ctx) {
        canvas.remove();
        canvas = null;
        return;
      }

      puffSprite = buildPuffSprite();
      resize();

      window.addEventListener('resize', resize, { passive: true });
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerleave', onPointerLeave, { passive: true });
      document.addEventListener('mouseleave', onPointerLeave, { passive: true });

      mounted = true;
      rafId = window.requestAnimationFrame(tick);
    }

    function teardown() {
      if (!mounted) return;
      mounted = false;
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
      document.removeEventListener('mouseleave', onPointerLeave);
      particles.length = 0;
      if (canvas) {
        canvas.remove();
        canvas = null;
      }
      ctx = null;
      puffSprite = null;
    }

    function sync() {
      if (motionMQ.matches || !pointerMQ.matches) {
        teardown();
      } else {
        mount();
      }
    }

    if (motionMQ.addEventListener) {
      motionMQ.addEventListener('change', sync);
      pointerMQ.addEventListener('change', sync);
    } else if (motionMQ.addListener) {
      motionMQ.addListener(sync);
      pointerMQ.addListener(sync);
    }

    sync();

    return { teardown, sync };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', createFluidSmokeCursor);
  } else {
    createFluidSmokeCursor();
  }
})();
