/* Shared portfolio renderer and chooser. No account or storage writes. */
(function () {
  'use strict';
  const styles = {
    classic: ['Classic', 'An even grid with a gentle fade and rise.'],
    magazine: ['Magazine', 'A staggered photo story with soft reveals.'],
    cinematic: ['Cinematic', 'Large photographs with subtle scroll parallax.'],
    story: ["Chef’s Story", 'Alternating photographs and dish captions.']
  };
  const cleanups = new WeakMap();
  function settings(value) {
    if (typeof value === 'string') { try { value = JSON.parse(value); } catch (_) { value = {}; } }
    value = value && typeof value === 'object' ? value : {};
    return { layout: Object.hasOwn(styles, value.layout) ? value.layout : 'magazine', motion: value.motion !== false,
      captions: Array.isArray(value.captions) ? value.captions : [] };
  }
  function safeSrc(src) {
    return typeof src === 'string' && (/^https?:\/\//i.test(src) || /^data:image\/(jpeg|png|webp|gif|svg\+xml);/i.test(src) || /^blob:/i.test(src)) ? src : '';
  }
  function el(tag, cls, text) {
    const node = document.createElement(tag); if (cls) node.className = cls;
    if (text) node.textContent = text; return node;
  }
  function items(chef) {
    const config = settings(chef.presentation || chef.theme?.presentation);
    const shots = [], seen = new Set();
    const dishes = Array.isArray(chef.dishes) ? chef.dishes : [];
    const gallery = Array.isArray(chef.gallery_urls) ? chef.gallery_urls : [];
    gallery.forEach((src, i) => {
      if (!safeSrc(src) || seen.has(src)) return;
      const dish = dishes.find(d => d.img === src) || {};
      const caption = config.captions.find(c => c && (c.index === i || c.src === src));
      shots.push({ src, name: caption ? caption.caption : (dish.name || ''), desc: dish.desc, note: dish.chefNote, category: dish.category }); seen.add(src);
    });
    dishes.forEach(d => {
      if (d.img && seen.has(d.img)) return;
      if (safeSrc(d.img) || d.name || d.desc || d.chefNote) shots.push({ src: safeSrc(d.img), name: d.name, desc: d.desc, note: d.chefNote, category: d.category });
      if (d.img) seen.add(d.img);
    });
    return shots;
  }
  function stop(root) { cleanups.get(root)?.(); cleanups.delete(root); }
  function animate(root, config) {
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    let observer, frame = 0;
    const cards = [...root.querySelectorAll('.cp-shot')];
    function update() {
      frame = 0;
      const active = config.motion && !reduced.matches && root.getClientRects().length;
      root.querySelectorAll('.cp-media img').forEach(img => {
        if (!active || config.layout !== 'cinematic') { img.style.removeProperty('transform'); return; }
        const rect = img.parentElement.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > innerHeight) return;
        const offset = Math.max(-20, Math.min(20, (innerHeight / 2 - rect.top - rect.height / 2) * .045));
        img.style.transform = 'translateY(' + offset + 'px) scale(1.12)';
      });
    }
    function queue() { if (!frame) frame = requestAnimationFrame(update); }
    function configure() {
      observer?.disconnect(); cards.forEach(c => c.classList.remove('cp-wait'));
      if (config.motion && !reduced.matches && 'IntersectionObserver' in window) {
        observer = new IntersectionObserver(entries => entries.forEach(entry => {
          if (entry.isIntersecting) { entry.target.classList.remove('cp-wait'); observer.unobserve(entry.target); }
        }), { threshold: .04 });
        cards.forEach((card, i) => { card.style.setProperty('--cp-delay', Math.min(i % 3 * 70, 140) + 'ms'); card.classList.add('cp-wait'); observer.observe(card); });
      }
      queue();
    }
    const scrollRoot = root.closest('dialog') || window;
    scrollRoot.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue, { passive: true }); reduced.addEventListener('change', configure);
    configure();
    cleanups.set(root, () => { observer?.disconnect(); cancelAnimationFrame(frame); scrollRoot.removeEventListener('scroll', queue); window.removeEventListener('resize', queue); reduced.removeEventListener('change', configure); });
  }
  function render(root, shots, value, onOpen) {
    stop(root); const config = settings(value); root.replaceChildren();
    root.className = 'cp-gallery cp-' + config.layout; root.dataset.motion = String(config.motion);
    shots.forEach((shot, i) => {
      const card = el('figure', 'cp-shot');
      if (safeSrc(shot.src)) {
        const media = el('button', 'cp-media'); media.type = 'button';
        media.setAttribute('aria-label', 'Enlarge ' + (shot.name || 'photo ' + (i + 1)));
        const img = el('img'); img.src = safeSrc(shot.src); img.alt = shot.name || 'Chef portfolio photo ' + (i + 1);
        img.loading = 'lazy'; img.decoding = 'async'; media.append(img);
        media.addEventListener('click', () => onOpen?.(i)); card.append(media);
      }
      const text = el('figcaption', 'cp-caption');
      text.append(el('span', 'cp-photo-number', String(i + 1).padStart(2, '0')));
      if (shot.category) text.append(el('p', 'cp-category', shot.category));
      text.append(el('h3', '', shot.name || 'From the kitchen'));
      if (shot.desc) text.append(el('p', '', shot.desc));
      if (shot.note) text.append(el('blockquote', '', shot.note));
      card.append(text); root.append(card);
    });
    if (!shots.length) root.append(el('p', 'cp-empty', 'Add your photos to see your portfolio here.'));
    animate(root, config);
  }
  function preview(chef, value, returnFocus) {
    const dialog = el('dialog', 'cp-preview'); dialog.setAttribute('aria-label', 'Your portfolio preview');
    const bar = el('div', 'cp-preview-bar'); bar.append(el('strong', '', 'Portfolio preview'));
    const close = el('button', 'cp-close', 'Close preview'); close.type = 'button'; bar.append(close); dialog.append(bar);
    const hero = el('div', 'cp-preview-hero');
    if (safeSrc(chef.hero_url)) { const img = el('img'); img.src = safeSrc(chef.hero_url); img.alt = ''; hero.append(img); }
    hero.append(el('h2', '', chef.name || 'Your chef portfolio')); dialog.append(hero);
    const hint = el('p', 'cp-preview-hint', styles[settings(value).layout][0] + ' · Scroll to explore your photos'); dialog.append(hint);
    const gallery = el('div'); dialog.append(gallery); document.body.append(dialog);
    let previous = document.body.style.overflow;
    dialog.addEventListener('close', () => { stop(gallery); dialog.remove(); document.body.style.overflow = previous; returnFocus?.focus(); }, { once: true });
    close.addEventListener('click', () => dialog.close()); dialog.showModal(); document.body.style.overflow = 'hidden';
    render(gallery, items(chef), value, i => {
      const shot = items(chef)[i]; if (!shot?.src) return;
      const full = el('dialog', 'cp-full'); full.setAttribute('aria-label', shot.name || 'Portfolio photograph');
      const back = el('button', 'cp-close', 'Close photo'); const img = el('img'); img.src = safeSrc(shot.src); img.alt = shot.name || 'Portfolio photograph';
      back.addEventListener('click', () => full.close()); full.append(back, img); document.body.append(full); full.addEventListener('close', () => full.remove(), { once: true }); full.showModal();
    });
  }
  function mount(root, options) {
    let config = settings(options.value); root.replaceChildren(); root.className = 'cp-chooser';
    root.append(el('h3', '', 'Choose your portfolio style'));
    root.append(el('p', 'cp-help', 'Same photos, your own presentation. Tap a style, then preview your portfolio.'));
    const choices = el('div', 'cp-choices'); choices.setAttribute('role', 'group'); choices.setAttribute('aria-label', 'Portfolio style');
    const buttons = [];
    function sync() { buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.layout === config.layout))); options.onChange?.(config); }
    Object.entries(styles).forEach(([key, [name, description]]) => {
      const button = el('button', 'cp-choice'); button.type = 'button'; button.dataset.layout = key;
      const sample = el('span', 'cp-sample cp-sample-' + key); sample.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 4; i++) sample.append(el('i'));
      button.append(sample, el('strong', '', name), el('span', 'cp-help', description));
      button.addEventListener('click', () => { config.layout = key; sync(); }); choices.append(button); buttons.push(button);
    });
    root.append(choices);
    const controls = el('div', 'cp-controls'); const label = el('label', 'cp-motion'); const toggle = el('input'); toggle.type = 'checkbox'; toggle.checked = config.motion;
    toggle.addEventListener('change', () => { config.motion = toggle.checked; sync(); }); label.append(toggle, document.createTextNode('Motion on'));
    const button = el('button', 'cp-preview-button', 'Preview my portfolio'); button.type = 'button';
    button.addEventListener('click', () => { const chef = options.getChef(); chef.presentation = { ...config, captions: chef.theme?.presentation?.captions || config.captions }; preview(chef, chef.presentation, button); });
    controls.append(label, button); root.append(controls, el('p', 'cp-help', 'Motion automatically respects each visitor’s reduced-motion setting.'));
    sync(); return { get: () => settings(config), set: value => { config = settings(value); toggle.checked = config.motion; sync(); } };
  }
  window.ChefPortfolio = { settings, items, render, mount, stop };
})();
