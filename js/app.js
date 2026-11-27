/**
 * Portfolio Orchestrator — Snehashis Aich
 * Integrates Kage 3D scroll choreography, Lumora spring/Lenis motion,
 * dynamic verified GitHub profile hydration, and interactive modals.
 */
(function () {
  'use strict';

  const DATA = window.SNEHASHIS_DATA;
  const REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const COARSE = matchMedia('(hover: none)').matches;

  const $ = (s, root = document) => root.querySelector(s);
  const $$ = (s, root = document) => Array.prototype.slice.call(root.querySelectorAll(s));
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const smooth = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };
  const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  /* ---------------------------------------------- 1. Lenis + Scroll Lock */
  let lenis = null;
  let scrollLocked = false;

  async function initLenis() {
    window.scrollTo(0, 0);
    if (REDUCE) return;
    try {
      const mod = await import('https://unpkg.com/lenis@1.3.23/dist/lenis.mjs');
      const Lenis = mod.default || mod;
      lenis = new Lenis({ smoothWheel: true, lerp: 0.1 });
      if (scrollLocked) lenis.stop();
      function raf(t) {
        if (lenis) lenis.raf(t);
        requestAnimationFrame(raf);
      }
      requestAnimationFrame(raf);
    } catch {
      // Offline / CDN unreachable fallback — native scroll remains active
    }
  }

  function stopScroll() {
    scrollLocked = true;
    document.documentElement.classList.add('scroll-locked');
    document.body.classList.add('is-locked');
    if (lenis) lenis.stop();
  }

  function startScroll() {
    scrollLocked = false;
    document.documentElement.classList.remove('scroll-locked');
    document.body.classList.remove('is-locked');
    if (lenis) lenis.start();
  }

  function scrollToTarget(selector) {
    if (!selector || selector === '#top') {
      if (lenis) lenis.scrollTo(0, { duration: REDUCE ? 0 : 1.1 });
      else window.scrollTo({ top: 0, behavior: REDUCE ? 'auto' : 'smooth' });
      return;
    }
    const el = document.querySelector(selector);
    if (!el) return;
    const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 36);
    if (lenis) lenis.scrollTo(top, { duration: REDUCE ? 0 : 1.15 });
    else window.scrollTo({ top, behavior: REDUCE ? 'auto' : 'smooth' });
  }

  /* ---------------------------------------------- 2. Spring Stepper */
  function animateSpring(from, to, config, onUpdate, onComplete) {
    if (REDUCE) {
      onUpdate(to);
      if (onComplete) onComplete();
      return () => {};
    }
    const tension = config.tension || 220;
    const friction = config.friction || 26;
    let x = from;
    let v = 0;
    let raf = 0;
    let last = performance.now();

    function step(now) {
      const dt = Math.min((now - last) / 1000, 0.032);
      last = now;
      const accel = tension * (to - x) - friction * v;
      v += accel * dt;
      x += v * dt;
      onUpdate(x);
      if (Math.abs(to - x) < 0.001 && Math.abs(v) < 0.001) {
        onUpdate(to);
        if (onComplete) onComplete();
        return;
      }
      raf = requestAnimationFrame(step);
    }
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }

  /* ---------------------------------------------- 3. Live Clock */
  function formatClock() {
    const now = new Date();
    const h24 = now.getHours();
    const mer = h24 >= 12 ? 'pm' : 'am';
    const h12 = h24 % 12 || 12;
    const mins = String(now.getMinutes()).padStart(2, '0');
    const months = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    return {
      time: `${h12}:${mins}${mer}`,
      date: `${now.getDate()} ${months[now.getMonth()]}, ${now.getFullYear()}`
    };
  }

  function initClock() {
    const timeEls = $$('[data-clock-time]');
    const dateEls = $$('[data-clock-date]');
    const update = () => {
      const { time, date } = formatClock();
      timeEls.forEach((el) => { el.textContent = time; });
      dateEls.forEach((el) => { el.textContent = date; });
    };
    update();
    setInterval(update, 1000);
  }

  /* ---------------------------------------------- 4. Hydrate Dynamic Content */
  function hydrateDOM() {
    if (!DATA) return;

    // Hero & About portrait
    $$('[data-portrait]').forEach((img) => {
      img.src = DATA.personal.portrait;
      img.onerror = () => {
        if (img.src !== DATA.personal.portraitFallback) {
          img.src = DATA.personal.portraitFallback;
        }
      };
    });

    // Stats grid
    const statsGrid = $('#stats-grid');
    if (statsGrid) {
      statsGrid.innerHTML = DATA.stats
        .map((st, idx) => {
          const initial = st.pad ? '00' : '0';
          return `
            <li class="stat-item" data-rv="up" style="--rv-delay:${idx * 90}ms">
              <div class="stat-val">
                <span class="stat-num" data-count-target="${st.value}" data-count-pad="${st.pad ? '1' : '0'}">${initial}</span><span class="stat-suffix">${st.suffix}</span>
              </div>
              <p class="stat-label">${st.label}</p>
            </li>
          `;
        })
        .join('');
    }

    // Projects staggered 3D Cloth Mosaic
    const cardsWrap = $('#projects-cards');
    if (cardsWrap) {
      cardsWrap.innerHTML = DATA.projects
        .map(
          (p, i) => `
          <article class="card" data-rv="up" data-project-id="${p.id}" data-filter="${p.filterGroup}" tabindex="0" role="button" aria-label="Inspect ${p.title} engineering details">
            <div class="card-fr" data-frame data-diagram="${p.diagramType}">
              <span class="card-ar" aria-hidden="true">
                <svg viewBox="0 0 14 14" fill="none"><path d="M3 11 11 3M5 3h6v6" stroke="#dfe7e0" stroke-width="1.3"/></svg>
              </span>
              <i class="glow ${i === 1 ? 'glow--flame' : ''}" style="--gx:${p.glow.gx};--gy:${p.glow.gy};--gr:20%;--gt:${6 + i}s;--gt2:${9 + i}s;--gc1:${p.glow.gc1};--gc2:${p.glow.gc2};"></i>
              <div class="card-top-badge">
                <span>${p.badge}</span>
              </div>
              <div class="card-lab">
                <div>
                  <span class="card-sub">${p.category} · ${p.year}</span>
                  <b>${p.title}</b>
                  <p class="card-desc">${p.shortDesc}</p>
                  <div class="card-tags">
                    ${p.tags.slice(0, 4).map((t) => `<span>${t}</span>`).join('')}
                  </div>
                </div>
              </div>
            </div>
            <div class="card-meta">
              <span>${p.repoStatus}</span>
              <span>${p.index}</span>
            </div>
          </article>
        `
        )
        .join('');
    }

    // GitHub Repositories Index Strip
    const repoList = $('#github-repos-list');
    if (repoList) {
      repoList.innerHTML = DATA.githubRepos
        .map(
          (r) => `
          <a class="repo-pill" href="${r.url}" target="_blank" rel="noopener noreferrer">
            <div class="repo-pill-head">
              <strong>${r.name}</strong>
              <span>${r.language}</span>
            </div>
            <p>${r.desc}</p>
          </a>
        `
        )
        .join('');
    }

    // Skills Atlas (6 verified categories — zero invented percentages)
    const SKILL_ICONS = [
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><polyline points="16 18 22 12 16 6"/><polyline points="8 6 2 12 8 18"/></svg>',
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="3" y1="9" x2="21" y2="9"/></svg>',
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="8" rx="2"/><rect x="2" y="13" width="20" height="8" rx="2"/><line x1="6" y1="7" x2="6.01" y2="7"/><line x1="6" y1="17" x2="6.01" y2="17"/></svg>',
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4 3 9 3s9-1.34 9-3"/></svg>',
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M12 2v4m0 12v4M4.93 4.93l2.83 2.83m8.48 8.48 2.83 2.83M2 12h4m12 0h4M4.93 19.07l2.83-2.83m8.48-8.48 2.83-2.83"/></svg>',
      '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>'
    ];
    const skillsGrid = $('#skills-grid');
    if (skillsGrid) {
      skillsGrid.innerHTML = DATA.skills
        .map(
          (cat, i) => `
          <div class="les" data-les="${i}" data-rv="up">
            <div class="les-top">
              <span class="les-id">
                <span class="les-icon" aria-hidden="true">${SKILL_ICONS[i] || SKILL_ICONS[0]}</span>
                <span class="k">${cat.num}</span>
              </span>
              <span class="les-count">${cat.items.length} Tools</span>
            </div>
            <h3>${cat.category}</h3>
            <p>${cat.tagline}</p>
            <div class="skill-chips">
              ${cat.items.map((tech) => `<span class="skill-chip">${tech}</span>`).join('')}
            </div>
            <i class="bar"></i>
          </div>
        `
        )
        .join('');
    }

    // Education & Achievements Timeline
    const timelineList = $('#timeline-list');
    if (timelineList) {
      timelineList.innerHTML = DATA.timeline
        .map(
          (item, i) => `
          <li class="tl-item ${i === 0 ? 'tl-item--active' : ''}" data-rv="up" style="--rv-delay:${i * 90}ms">
            <div class="tl-node ${i === 0 ? 'tl-node--active' : ''}" aria-hidden="true"></div>
            <div class="tl-meta">
              <span class="tl-period">${item.period}</span>
              <span class="tl-badge">${item.badge}</span>
            </div>
            <h3 class="tl-role">${item.role}</h3>
            <div class="tl-org">${item.institution}</div>
            <p class="tl-desc">${item.details}</p>
          </li>
        `
        )
        .join('');
    }

    // Social Profiles
    const socialGrid = $('#contact-socials');
    if (socialGrid) {
      socialGrid.innerHTML = DATA.socials
        .map(
          (s) => `
          <a class="social-row ${s.primary ? 'social-row--primary' : ''}" href="${s.url}" ${s.url.startsWith('http') ? 'target="_blank" rel="noopener noreferrer"' : ''}>
            <span class="social-label">${s.label}</span>
            <span class="social-handle">${s.handle}</span>
            <span class="social-arrow" aria-hidden="true">↗</span>
          </a>
        `
        )
        .join('');
    }
  }

  /* ---------------------------------------------- 5. Text & Scroll Reveals */
  function splitNameChars() {
    const heroName = $('.hero-name');
    if (!heroName) return;
    $$('[data-char-reveal]', heroName).forEach((line, lineIdx) => {
      if (line.dataset.charReady === 'true') return;
      const text = line.textContent.trim();
      if (!text) return;
      line.dataset.charReady = 'true';
      line.setAttribute('aria-hidden', 'true');
      line.textContent = '';
      const baseDelay = lineIdx * 220;
      Array.from(text).forEach((ch, idx) => {
        const mask = document.createElement('span');
        mask.className = 'char-mask';
        const span = document.createElement('span');
        span.className = 'hero-char';
        span.textContent = ch === ' ' ? '\u00A0' : ch;
        span.style.setProperty('--char-delay', (baseDelay + idx * 36) + 'ms');
        mask.appendChild(span);
        line.appendChild(mask);
      });
    });
  }

  function splitHeadingWords() {
    if (REDUCE) return;
    $$('h1.display, h2.display').forEach((heading) => {
      if (heading.classList.contains('hero-name')) return;
      const lines = heading.querySelectorAll('.mask-line');
      const targets = lines.length ? [].slice.call(lines) : [heading];
      targets.forEach((target) => {
        if (target.dataset.wordReady === 'true') return;
        const phrase = target.textContent.replace(/\s+/g, ' ').trim();
        if (!phrase) return;
        target.dataset.wordReady = 'true';
        target.classList.add('word-reveal');
        target.setAttribute('aria-label', phrase);
        target.textContent = '';
        phrase.split(' ').forEach((word, i) => {
          if (i) target.appendChild(document.createTextNode(' '));
          const mask = document.createElement('span');
          const inner = document.createElement('span');
          mask.className = 'word-mask';
          mask.setAttribute('aria-hidden', 'true');
          inner.className = 'word';
          inner.textContent = word;
          inner.style.setProperty('--word-delay', i * 68 + 'ms');
          mask.appendChild(inner);
          target.appendChild(mask);
        });
      });
    });
  }

  function wireReveals() {
    splitNameChars();
    splitHeadingWords();
    const groups = new Map();
    const items = $$('[data-rv], .mask-line');
    items.forEach((el) => {
      const key = el.parentElement;
      const arr = groups.get(key) || [];
      arr.push(el);
      groups.set(key, arr);
    });
    groups.forEach((arr) => arr.forEach((el, i) => {
      if (!el.dataset.rvd) el.dataset.rvd = i * 50;
    }));

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          io.unobserve(e.target);
          const d = parseFloat(e.target.dataset.rvd || 0);
          setTimeout(() => e.target.classList.add('rv-in'), REDUCE ? 0 : d);
        });
      },
      { rootMargin: '0px 0px 8% 0px', threshold: 0.01 }
    );
    items.forEach((el) => {
      if (!el.closest('#top')) io.observe(el);
    });
  }

  /* Scroll-driven stats count-up (Lumora: start "top bottom" -> end "center center") */
  function wireStatsCountUp() {
    const statEls = $$('[data-count-target]');
    if (!statEls.length) return;

    let lastTick = 0;
    const updateStats = () => {
      const now = performance.now();
      if (now - lastTick < 24) return;
      lastTick = now;

      const vh = window.innerHeight || document.documentElement.clientHeight;
      statEls.forEach((el) => {
        const target = parseInt(el.dataset.countTarget, 10) || 0;
        const pad = el.dataset.countPad === '1';
        const rect = el.getBoundingClientRect();
        const elemCenter = rect.top + rect.height * 0.5;
        // progress = 0 when top hits bottom of viewport, 1 when center reaches viewport center
        const startY = vh;
        const endY = vh * 0.55;
        const currentY = rect.top < vh ? rect.top + (elemCenter - rect.top) * 0.5 : rect.top;
        const progress = REDUCE ? 1 : clamp((startY - currentY) / Math.max(1, startY - endY), 0, 1);
        const val = Math.round(progress * target);
        el.textContent = pad ? String(val).padStart(2, '0') : String(val);
      });
    };

    window.addEventListener('scroll', updateStats, { passive: true });
    window.addEventListener('resize', updateStats, { passive: true });
    updateStats();
  }

  /* ---------------------------------------------- 6. Hero Exit & Interactions */
  function wireHeroExit() {
    const hero = $('#top');
    if (!hero || REDUCE) return;
    const seq = [
      { el: $('.peek'), at: 0.0, span: 0.28, blur: 10 },
      { el: $('.hero-cue'), at: 0.1, span: 0.30, shift: true },
      ...$$('.chip').map((el, i) => ({ el, at: 0.18 + i * 0.09, span: 0.30, shift: true })),
      { el: $('.chapters'), at: 0.58, span: 0.30 },
      { el: $('.hero-side'), at: 0.68, span: 0.30 }
    ].filter((o) => o.el);

    let on = false;
    const apply = () => {
      const vh = window.innerHeight || document.documentElement.clientHeight;
      const t = clamp(window.scrollY / Math.max(1, vh * 0.58), 0, 1);
      if (t <= 0) {
        if (!on) return;
        seq.forEach((o) => {
          o.el.style.opacity = '';
          o.el.style.transform = '';
          o.el.style.filter = '';
          o.el.style.pointerEvents = '';
          o.el.style.transition = '';
        });
        on = false;
        return;
      }
      on = true;
      seq.forEach((o) => {
        o.el.style.transition = 'none';
        const a = 1 - smooth(o.at, o.at + o.span, t);
        o.el.style.opacity = a.toFixed(3);
        if (o.shift) o.el.style.transform = 'translate3d(0,' + ((1 - a) * 15).toFixed(1) + 'px,0)';
        if (o.blur) o.el.style.filter = a > 0.999 ? '' : 'blur(' + ((1 - a) * o.blur).toFixed(1) + 'px)';
        o.el.style.pointerEvents = a < 0.05 ? 'none' : '';
      });
    };
    window.addEventListener('scroll', apply, { passive: true });
    window.addEventListener('resize', apply, { passive: true });
    apply();
  }

  function wireHeroCardCarousel() {
    const card = $('#hero-focus-card');
    if (!card || !DATA.heroCards.length) return;
    const capEl = $('#hc-caption');
    const titleEl = $('#hc-title');
    const bodyEl = $('#hc-slot');
    const dotsWrap = $('#hc-dots');
    const prevBtn = $('#hc-prev');
    const nextBtn = $('#hc-next');
    let idx = 0;

    function renderDots() {
      if (!dotsWrap) return;
      dotsWrap.innerHTML = DATA.heroCards
        .map((_, i) => `<span class="hc-dot ${i === idx ? 'is-active' : ''}"></span>`)
        .join('');
    }

    function swap(step) {
      const n = DATA.heroCards.length;
      idx = (idx + step + n) % n;
      const item = DATA.heroCards[idx];
      if (!REDUCE && bodyEl) {
        animateSpring(0, 1, { tension: 300, friction: 28 }, (p) => {
          bodyEl.style.opacity = String(p);
          bodyEl.style.transform = `translate3d(0, ${(1 - p) * (step >= 0 ? 12 : -12)}px, 0)`;
        });
      }
      if (capEl) capEl.textContent = item.caption;
      if (titleEl) titleEl.textContent = item.title;
      renderDots();
    }

    let hovered = false;
    let timer = null;
    const schedule = () => {
      if (REDUCE) return;
      clearInterval(timer);
      timer = setInterval(() => {
        if (!hovered && document.visibilityState === 'visible') swap(1);
      }, 4800);
    };

    renderDots();
    schedule();
    card.addEventListener('pointerenter', () => { hovered = true; });
    card.addEventListener('pointerleave', () => { hovered = false; });
    if (prevBtn) prevBtn.addEventListener('click', (e) => { e.stopPropagation(); swap(-1); schedule(); });
    if (nextBtn) nextBtn.addEventListener('click', (e) => { e.stopPropagation(); swap(1); schedule(); });
    card.addEventListener('click', () => { swap(1); schedule(); });
  }

  function wireHeroRoleRotator() {
    const wrap = $('#hero-role-rotator');
    if (!wrap || REDUCE) return;
    const roles = [
      'Python & SQLite Systems',
      'B.Tech CSE (AI) Student',
      'Scikit-Learn & Power BI',
      'Full-Stack Web Apps'
    ];
    let idx = 0;
    setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      idx = (idx + 1) % roles.length;
      const cur = wrap.querySelector('.role-slot');
      if (!cur) return;
      cur.classList.add('is-leaving');
      setTimeout(() => {
        cur.textContent = roles[idx];
        cur.classList.remove('is-leaving');
        cur.classList.add('is-entering');
        void cur.offsetWidth;
        cur.classList.remove('is-entering');
      }, 240);
    }, 3400);
  }

  function wireMagneticAndSpotlights() {
    if (COARSE || REDUCE) return;

    // Subtle cursor spotlight gradient inside skill cards, timeline cards, stats, repos & portraits
    $$('.les, .tl-item, .stats-panel, .repo-pill, .social-row, #hero-portrait-frame, .about-portrait-card').forEach((card) => {
      card.addEventListener('pointermove', (e) => {
        const r = card.getBoundingClientRect();
        const px = ((e.clientX - r.left) / Math.max(1, r.width)) * 100;
        const py = ((e.clientY - r.top) / Math.max(1, r.height)) * 100;
        card.style.setProperty('--mx', px.toFixed(1) + '%');
        card.style.setProperty('--my', py.toFixed(1) + '%');
        if (card.classList.contains('repo-pill')) {
          const nx = (e.clientX - r.left) / Math.max(1, r.width) - 0.5;
          const ny = (e.clientY - r.top) / Math.max(1, r.height) - 0.5;
          card.style.transform = `perspective(700px) rotateY(${(nx * 5).toFixed(2)}deg) rotateX(${(-ny * 5).toFixed(2)}deg) translateY(-3px)`;
        }
      }, { passive: true });
      if (card.classList.contains('repo-pill')) {
        card.addEventListener('pointerleave', () => { card.style.transform = ''; });
      }
    });

    // Gentle magnetic pull + tactile click ripple on pill CTAs
    $$('.pill-btn').forEach((btn) => {
      btn.addEventListener('pointermove', (e) => {
        const r = btn.getBoundingClientRect();
        const dx = clamp((e.clientX - (r.left + r.width * 0.5)) * 0.14, -7, 7);
        const dy = clamp((e.clientY - (r.top + r.height * 0.5)) * 0.14, -5, 5);
        btn.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0) scale(1.03)`;
      });
      btn.addEventListener('pointerleave', () => {
        btn.style.transform = '';
      });
      btn.addEventListener('click', (e) => {
        const r = btn.getBoundingClientRect();
        const rip = document.createElement('span');
        rip.className = 'btn-ripple';
        rip.style.left = ((e.clientX || (r.left + r.width * 0.5)) - r.left) + 'px';
        rip.style.top = ((e.clientY || (r.top + r.height * 0.5)) - r.top) + 'px';
        btn.appendChild(rip);
        setTimeout(() => rip.remove(), 650);
      });
    });
  }

  function wireScrollProgressAndParallax() {
    const bar = $('#scroll-progress');
    const pills = $$('#create-list .create-pill');
    const aboutImg = $('.about-portrait-card img');
    if (!bar && !pills.length) return;

    const update = () => {
      const maxS = Math.max(1, document.documentElement.scrollHeight - (window.innerHeight || document.documentElement.clientHeight));
      const ratio = clamp(window.scrollY / maxS, 0, 1);
      if (bar) bar.style.transform = `scaleX(${ratio.toFixed(4)})`;

      if (!REDUCE && pills.length) {
        const band = $('#create-list');
        if (band) {
          const r = band.getBoundingClientRect();
          const vh = window.innerHeight || 900;
          if (r.top < vh + 100 && r.bottom > -100) {
            const centerOffset = clamp((r.top + r.height * 0.5 - vh * 0.5) / vh, -1, 1);
            pills.forEach((pill, i) => {
              const dir = i % 2 === 0 ? -1 : 1;
              pill.style.setProperty('--p-shift', `${(centerOffset * dir * 10).toFixed(1)}px`);
            });
          }
        }
      }

      if (!REDUCE && aboutImg && !COARSE) {
        const card = aboutImg.closest('.about-portrait-card');
        if (card) {
          const r = card.getBoundingClientRect();
          const vh = window.innerHeight || 900;
          if (r.top < vh && r.bottom > 0) {
            const p = clamp((r.top + r.height * 0.5 - vh * 0.5) / vh, -0.5, 0.5);
            aboutImg.style.transform = `scale(1.06) translate3d(0, ${(p * -16).toFixed(1)}px, 0)`;
          }
        }
      }
    };

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  }

  function wirePortraitTilt() {
    if (COARSE || REDUCE) return;
    const frame = $('#hero-portrait-frame');
    if (!frame) return;
    frame.addEventListener('pointermove', (e) => {
      const r = frame.getBoundingClientRect();
      const nx = (e.clientX - r.left) / r.width - 0.5;
      const ny = (e.clientY - r.top) / r.height - 0.5;
      frame.style.transform = `perspective(900px) rotateY(${(nx * 6).toFixed(2)}deg) rotateX(${(-ny * 6).toFixed(2)}deg)`;
    });
    frame.addEventListener('pointerleave', () => {
      frame.style.transform = 'perspective(900px) rotateY(0deg) rotateX(0deg)';
    });
  }

  /* ---------------------------------------------- 7. Navigation, Rail & Overlays */
  function wireNavAndRail() {
    const nav = $('#nav');
    const rail = $('#rail');
    const secs = $$('[data-cam]');
    const navLinks = $$('.nav-link');
    const names = ['Identity', 'About', 'Projects', 'Skills', 'Journey', 'Contact'];

    if (rail && secs.length) {
      rail.innerHTML = '';
      secs.forEach((_, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.innerHTML = '<i></i>';
        b.title = names[i] || `Chapter ${i}`;
        b.setAttribute('aria-label', `Jump to ${names[i] || 'section'}`);
        b.addEventListener('click', () => {
          const anchors = window.__kageWorld ? window.__kageWorld.getAnchors() : [];
          const top = anchors[i] !== undefined ? anchors[i] : secs[i].offsetTop;
          if (lenis) lenis.scrollTo(top, { duration: REDUCE ? 0 : 1.15 });
          else window.scrollTo({ top, behavior: REDUCE ? 'auto' : 'smooth' });
        });
        rail.appendChild(b);
      });
    }

    const dots = $$('#rail button');
    const linkSec = navLinks.map((l) => secs.indexOf($(l.getAttribute('href'))));
    let lastY = 0;
    let activeSec = -1;

    window.addEventListener('scroll', () => {
      const y = window.scrollY;
      if (nav) {
        nav.classList.toggle('stuck', y > 40);
        const menuOpen = $('#nav-menu')?.classList.contains('is-open');
        const vh = window.innerHeight || document.documentElement.clientHeight;
        nav.classList.toggle('hide', !menuOpen && y > lastY + 4 && y > vh * 0.8);
      }
      lastY = y;

      const prog = window.__kageWorld ? window.__kageWorld.getProgress() : 0;
      const a = Math.round(prog);
      if (a !== activeSec) {
        activeSec = a;
        dots.forEach((d, i) => d.classList.toggle('on', i === a));
        navLinks.forEach((l, i) => l.classList.toggle('on', linkSec[i] === a));
      }
    }, { passive: true });

    // Smooth anchor routing
    $$('a[href^="#"]').forEach((a) => {
      a.addEventListener('click', (e) => {
        const href = a.getAttribute('href');
        if (href === '#request-modal') {
          e.preventDefault();
          openRequestModal();
          return;
        }
        const target = href === '#top' ? document.body : $(href);
        if (!target) return;
        e.preventDefault();
        scrollToTarget(href);
      });
    });

    // Hero chapter chips
    $$('.chip').forEach((el) => {
      el.addEventListener('mouseenter', () => {
        if (window.__kageWorld) window.__kageWorld.setFocus(+el.dataset.chip);
        $$('.chip').forEach((o) => o.classList.toggle('on', o === el));
      });
      el.addEventListener('mouseleave', () => {
        if (window.__kageWorld) window.__kageWorld.setFocus(-1);
        el.classList.remove('on');
      });
      el.addEventListener('click', () => {
        const target = el.dataset.target;
        if (target) scrollToTarget(target);
      });
    });

    $$('[data-les]').forEach((el) => {
      el.addEventListener('mouseenter', () => {
        if (window.__kageWorld) window.__kageWorld.setFocus(+el.dataset.les % 4);
      });
      el.addEventListener('mouseleave', () => {
        if (window.__kageWorld) window.__kageWorld.setFocus(-1);
      });
    });
  }

  /* Full-Screen NavMenu Overlay (Lumora pattern) */
  function wireNavMenu() {
    const overlay = $('#nav-menu');
    const openBtn = $('#nav-menu-btn');
    const closeBtn = $('#nav-menu-close');
    if (!overlay || !openBtn) return;

    function openMenu() {
      overlay.classList.add('is-open');
      overlay.setAttribute('aria-hidden', 'false');
      openBtn.setAttribute('aria-expanded', 'true');
      stopScroll();
      if (closeBtn) closeBtn.focus();
    }

    function closeMenu() {
      overlay.classList.remove('is-open');
      overlay.setAttribute('aria-hidden', 'true');
      openBtn.setAttribute('aria-expanded', 'false');
      startScroll();
    }

    openBtn.addEventListener('click', openMenu);
    if (closeBtn) closeBtn.addEventListener('click', closeMenu);

    $$('.nav-overlay-link', overlay).forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.navTarget;
        closeMenu();
        if (target === 'contact-modal') {
          setTimeout(openRequestModal, 160);
        } else if (target) {
          setTimeout(() => scrollToTarget(target), 160);
        }
      });
    });

    const overlayCta = $('#nav-overlay-cta');
    if (overlayCta) {
      overlayCta.addEventListener('click', () => {
        closeMenu();
        setTimeout(openRequestModal, 160);
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && overlay.classList.contains('is-open')) {
        closeMenu();
      }
    });
  }

  /* ---------------------------------------------- 8. Modals & Filters */
  function wireProjectInteractions() {
    // Filter buttons
    $$('.filter-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        const filter = btn.dataset.filter || 'all';
        $$('.filter-pill').forEach((b) => b.classList.toggle('is-active', b === btn));
        $('#projects-cards')?.classList.toggle('is-filtered', filter !== 'all');
        $$('#projects-cards .card').forEach((card) => {
          const match = filter === 'all' || card.dataset.filter === filter;
          card.classList.toggle('is-hidden', !match);
        });
        if (window.__kageWorld) window.__kageWorld.measure();
      });
    });

    // Click card -> open specs modal
    $$('#projects-cards .card').forEach((card) => {
      const open = () => openProjectModal(card.dataset.projectId);
      card.addEventListener('click', open);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          open();
        }
      });
    });

    const pModal = $('#project-modal');
    const pClose = $('#project-modal-close');
    if (pModal && pClose) {
      pClose.addEventListener('click', closeProjectModal);
      pModal.addEventListener('click', (e) => {
        if (e.target === pModal) closeProjectModal();
      });
    }

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if (pModal?.classList.contains('is-open')) closeProjectModal();
        if ($('#request-modal')?.classList.contains('is-open')) closeRequestModal();
      }
    });
  }

  function openProjectModal(projectId) {
    const p = DATA.projects.find((item) => item.id === projectId);
    const modal = $('#project-modal');
    const body = $('#project-modal-body');
    if (!p || !modal || !body) return;

    body.innerHTML = `
      <div class="pm-meta">
        <span class="eyebrow"><span class="dot"></span>${p.category} · ${p.year}</span>
        <span class="pm-status">${p.repoStatus}</span>
      </div>
      <h2 class="display pm-title">${p.title}</h2>
      <p class="pm-subtitle">${p.subtitle}</p>
      <p class="body-lg pm-desc">${p.description}</p>
      <div class="pm-section">
        <h4>Verified Engineering Highlights</h4>
        <ul class="pm-highlights">
          ${p.highlights.map((h) => `<li>${h}</li>`).join('')}
        </ul>
      </div>
      <div class="pm-section">
        <h4>Technologies Used</h4>
        <div class="pm-tags">
          ${p.tags.map((t) => `<span class="tag-chip">${t}</span>`).join('')}
        </div>
      </div>
      <div class="pm-actions">
        <a class="pill-btn pill-btn--light" href="${p.repoUrl}" target="_blank" rel="noopener noreferrer">
          <span>${p.repoLabel}</span>
          <span class="pill-badge" aria-hidden="true">↗</span>
        </a>
        ${p.liveUrl ? `
        <a class="pill-btn pill-btn--outline" href="${p.liveUrl}" target="_blank" rel="noopener noreferrer">
          <span>Live Demo</span>
          <span class="pill-badge" aria-hidden="true">↗</span>
        </a>` : ''}
      </div>
    `;

    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    stopScroll();
    $('#project-modal-close')?.focus();
  }

  function closeProjectModal() {
    const modal = $('#project-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    startScroll();
  }

  function openRequestModal() {
    const modal = $('#request-modal');
    if (!modal) return;
    modal.classList.add('is-open');
    modal.setAttribute('aria-hidden', 'false');
    stopScroll();
    $('#req-name')?.focus();
  }

  function closeRequestModal() {
    const modal = $('#request-modal');
    if (!modal) return;
    modal.classList.remove('is-open');
    modal.setAttribute('aria-hidden', 'true');
    startScroll();
    setTimeout(() => {
      $('#req-form-view')?.removeAttribute('hidden');
      $('#req-success-view')?.setAttribute('hidden', '');
      $('#request-form')?.reset();
    }, 300);
  }

  function wireContactAndModal() {
    $$('[data-open-contact]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        openRequestModal();
      });
    });

    const modal = $('#request-modal');
    const closeBtn = $('#request-modal-close');
    const successClose = $('#req-success-close');
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) closeRequestModal();
      });
    }
    if (closeBtn) closeBtn.addEventListener('click', closeRequestModal);
    if (successClose) successClose.addEventListener('click', closeRequestModal);

    const form = $('#request-form');
    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = $('#req-name')?.value.trim();
        const email = $('#req-email')?.value.trim();
        const message = $('#req-message')?.value.trim();
        if (!name || !email || !message) return;

        const submitBtn = $('#req-submit');
        const submitLbl = submitBtn?.querySelector('span');
        if (submitLbl) submitLbl.textContent = 'Opening mail…';

        const subject = encodeURIComponent(`Portfolio Inquiry from ${name}`);
        const body = encodeURIComponent(`Name: ${name}\nEmail: ${email}\n\nMessage:\n${message}`);
        const mailtoLink = `mailto:${DATA.personal.email}?subject=${subject}&body=${body}`;
        window.open(mailtoLink, '_blank');

        setTimeout(() => {
          $('#req-form-view')?.setAttribute('hidden', '');
          $('#req-success-view')?.removeAttribute('hidden');
          if (submitLbl) submitLbl.textContent = 'Send Message';
        }, 280);
      });
    }

    // Copy email buttons
    $$('[data-copy-email]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const text = DATA.personal.email;
        const original = btn.querySelector('.copy-label')?.textContent || 'Copy Email';
        const setFeedback = () => {
          const lbl = btn.querySelector('.copy-label');
          if (lbl) {
            lbl.textContent = 'Copied!';
            setTimeout(() => { lbl.textContent = original; }, 2200);
          }
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(setFeedback).catch(setFeedback);
        } else {
          setFeedback();
        }
      });
    });
  }

  /* ---------------------------------------------- 9. Intro Loader & Boot */
  function makeGrain() {
    const S = 180;
    const c = document.createElement('canvas');
    c.width = S;
    c.height = S;
    const x = c.getContext('2d');
    const im = x.createImageData(S, S);
    const d = im.data;
    for (let i = 0; i < S * S; i++) {
      const v = 110 + ((i * 2654435761) % 90);
      d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
      d[i * 4 + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    const grainEl = $('#grain');
    if (grainEl) grainEl.style.backgroundImage = 'url(' + c.toDataURL('image/png') + ')';
  }

  function boot() {
    makeGrain();
    hydrateDOM();
    initClock();
    initLenis();
    wireReveals();
    wireStatsCountUp();
    wireHeroExit();
    wireHeroCardCarousel();
    wireHeroRoleRotator();
    wirePortraitTilt();
    wireMagneticAndSpotlights();
    wireScrollProgressAndParallax();
    wireNavAndRail();
    wireNavMenu();
    wireProjectInteractions();
    wireContactAndModal();

    const preEl = $('#pre');
    const preFill = $('#pre-fill');
    const prePct = $('#pre-pct');
    const nav = $('#nav');

    stopScroll();

    let worldReady = false;
    let countDone = false;

    if (window.__kageWorld) {
      window.__kageWorld.boot(null, () => {
        worldReady = true;
        tryFinishLoader();
      });
    } else {
      worldReady = true;
    }

    const FILL_MS = REDUCE ? 0 : 1250;
    const tStart = performance.now();

    function tickCounter(now) {
      const t = FILL_MS === 0 ? 1 : clamp((now - tStart) / FILL_MS, 0, 1);
      const pct = Math.round(easeInOutCubic(t) * 100);
      if (prePct) prePct.textContent = String(pct).padStart(3, '0');
      if (preFill) preFill.style.width = pct + '%';

      if (t < 1) {
        requestAnimationFrame(tickCounter);
      } else {
        countDone = true;
        tryFinishLoader();
      }
    }

    function tryFinishLoader() {
      if (!worldReady || !countDone) return;
      if (window.__kageWorld) window.__kageWorld.start();

      if (preEl) {
        preEl.classList.add('is-exiting');
      }

      setTimeout(() => {
        if (nav) nav.classList.add('is-ready');
        $('.hero-name')?.classList.add('rv-in');
        $$('#top [data-rv], #top .mask-line').forEach((el, i) => {
          setTimeout(() => el.classList.add('rv-in'), REDUCE ? 0 : 70 + i * 75);
        });
      }, REDUCE ? 0 : 180);

      setTimeout(() => {
        if (preEl) preEl.classList.add('done');
        startScroll();
        if (window.__kageWorld) window.__kageWorld.measure();
      }, REDUCE ? 0 : 520);
    }

    requestAnimationFrame(tickCounter);
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    setTimeout(boot, 0);
  } else {
    document.addEventListener('DOMContentLoaded', boot);
  }
})();
