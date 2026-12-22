// Everything here is an extra: without it the page still reads and Play still goes to the game.
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const saveData = !!navigator.connection?.saveData;
  const touchOnly = matchMedia('(hover: none) and (pointer: coarse)').matches;
  const playable = document.documentElement.dataset.status === 'playable';

  // ---- header ------------------------------------------------------------------------------------------------
  const top = $('.top');
  const solid = () => top.classList.toggle('solid', scrollY > 24);
  addEventListener('scroll', solid, { passive: true });
  solid();

  // ---- the film behind the title, with the game's own numbers over it ----------------------------------------
  const hero = $('.hero'), film = $('.film'), toggle = $('.film-toggle');
  if (hero && film && toggle) {
    const portrait = matchMedia('(orientation: portrait)');
    let wanted = !reducedMotion && !saveData, visible = true, shape = '', telemetry = null, frame = -1;

    const load = () => {
      const next = portrait.matches ? 'tall' : 'wide';
      if (next === shape) return;
      shape = next;
      hero.classList.remove('filming');
      film.textContent = '';
      for (const [key, codec] of [['Av1', 'av01.0.08M.08'], ['H264', 'avc1.64001f']]) {
        const source = document.createElement('source');
        source.src = film.dataset[shape + key];
        source.type = `video/mp4; codecs="${codec}"`;
        film.append(source);
      }
      film.load();
    };
    const sync = () => {
      const play = wanted && visible && !document.hidden;
      if (play) { load(); film.play().catch(() => {}); } else film.pause();
      toggle.setAttribute('aria-pressed', String(!wanted));
      $('.visually-hidden', toggle).textContent = wanted ? 'Pause the background film' : 'Play the background film';
    };

    const hudSpeed = $('[data-speed]'), hudAlt = $('[data-alt]'), hudLabel = $('[data-alt-label]'), prox = $('.hud-prox');
    const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };
    const readout = () => {
      if (!telemetry || film.paused) return;
      const i = Math.floor(film.currentTime * telemetry.fps) % telemetry.frames.length;
      if (i !== frame) {
        frame = i;
        const [kmh, alt, mult, chain, near, canopy] = telemetry.frames[i];
        set(hudSpeed, String(kmh));
        set(hudAlt, String(alt > 100 ? Math.round(alt / 5) * 5 : alt));
        set(hudLabel, canopy ? 'm to ground' : 'm to landing');
        prox.classList.toggle('on', mult > 0);
        if (mult > 0) {
          prox.children[0].textContent = `×${mult}`;
          prox.children[1].textContent = chain.toLocaleString('en-GB').replace(/,/g, ' ');
          prox.children[2].textContent = near ? `${near} m from the rock` : 'Close flying';
        }
      }
      requestAnimationFrame(readout);
    };

    film.addEventListener('playing', () => {
      hero.classList.add('filming');
      frame = -1;
      if (telemetry) requestAnimationFrame(readout);
      else fetch(film.dataset.telemetry).then((r) => (r.ok ? r.json() : null)).then((data) => { telemetry = data; requestAnimationFrame(readout); }).catch(() => {});
    });
    toggle.addEventListener('click', () => { wanted = !wanted; sync(); });
    toggle.hidden = false;
    portrait.addEventListener('change', () => { if (shape) { load(); sync(); } });
    document.addEventListener('visibilitychange', sync);
    new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (document.readyState === 'complete') sync(); }, { threshold: 0.05 }).observe(hero);
    // the still picture comes first; the film follows once the page has settled
    if (document.readyState === 'complete') sync(); else addEventListener('load', sync, { once: true });
  }

  // ---- choosing a line: the list and the map move together ---------------------------------------------------
  const items = $$('.lines .line'), svg = $('.map-lines');
  if (items.length && svg) {
    const routes = $$('.route', svg), places = $$('.place', svg);
    let chosen = items[0].dataset.line;
    const light = (id) => {
      const land = items.find((li) => li.dataset.line === id)?.dataset.land;
      for (const g of routes) g.classList.toggle('on', g.dataset.line === id);
      const on = routes.find((g) => g.dataset.line === id);
      if (on) svg.insertBefore(on, places[0]); // drawn over the others
      for (const p of places) p.classList.toggle('on', !land || p.dataset.place === land);
    };
    const choose = (id) => {
      chosen = id;
      for (const li of items) {
        const on = li.dataset.line === id;
        li.classList.toggle('on', on);
        $('.line-head', li).setAttribute('aria-expanded', String(on));
        $('.line-body', li).hidden = !on;
      }
      light(id);
    };
    for (const li of items) {
      $('.line-head', li).addEventListener('click', () => choose(li.dataset.line));
      li.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') light(li.dataset.line); });
      li.addEventListener('pointerleave', () => light(chosen));
    }
    for (const g of routes) g.addEventListener('click', () => choose(g.dataset.line));
    choose(chosen);
  }

  if (!playable) return;

  // ---- Play: phones and tablets are told what they need before they download the game ------------------------
  const note = $('.note');
  const gamepad = () => [...(navigator.getGamepads?.() || [])].some(Boolean);
  let fetched = false;
  const prefetch = () => {
    if (fetched || saveData || touchOnly) return;
    fetched = true;
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.href = 'play/';
    document.head.append(link);
  };
  for (const a of $$('[data-play]')) {
    a.addEventListener('pointerenter', prefetch, { once: true });
    a.addEventListener('focus', prefetch, { once: true });
    a.addEventListener('click', (e) => {
      if (!touchOnly || gamepad() || !note?.showModal || e.metaKey || e.ctrlKey) return;
      e.preventDefault();
      note.showModal();
    });
  }
  if (note) {
    const url = location.origin + location.pathname, status = $('.note-status', note), share = $('[data-share]', note);
    if (navigator.share) share.addEventListener('click', () => navigator.share({ title: 'Base Jumper', url }).catch(() => {}));
    else {
      share.hidden = true;
      $('[data-copy]', note).className = 'go'; // copying is then the main thing to do
    }
    $('[data-copy]', note).addEventListener('click', () => {
      const show = () => { status.textContent = url; };
      if (navigator.clipboard?.writeText) navigator.clipboard.writeText(url).then(() => { status.textContent = 'Link copied.'; }, show);
      else show();
    });
    note.addEventListener('click', (e) => { if (e.target === note) note.close(); });
  }

  // ---- a browser with neither WebGPU nor WebGL 2 cannot draw it ----------------------------------------------
  const check = () => {
    if (navigator.gpu) return;
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) $('.cannot').hidden = false;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  };
  (window.requestIdleCallback || setTimeout)(check);
})();
