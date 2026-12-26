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
  const coverCleanups = new WeakMap();
  const coverStyles = {
    'soft-zoom': ['Soft Zoom', 'A cinematic fade with a gentle zoom.'],
    'side-reveal': ['Side Reveal', 'Unveil your cover from the left or right.'],
    'gentle-rise': ['Gentle Rise', 'A soft fade as the photograph rises.'],
    'still': ['Still Image', 'A beautiful cover without movement.']
  };
  function settings(value) {
    if (typeof value === 'string') { try { value = JSON.parse(value); } catch (_) { value = {}; } }
    value = value && typeof value === 'object' ? value : {};
    return { layout: Object.hasOwn(styles, value.layout) ? value.layout : 'magazine', motion: value.motion !== false,
      captions: Array.isArray(value.captions) ? value.captions : [],
      cover: Object.hasOwn(coverStyles, value.cover) ? value.cover : 'soft-zoom',
      coverDirection: value.coverDirection === 'right' ? 'right' : 'left' };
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
  function stopIntro(root) { coverCleanups.get(root)?.(); coverCleanups.delete(root); }
  function intro(root, value) {
    if (!root) return;
    stopIntro(root);
    const config = settings(value), reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const image = root.querySelector('.cp-cover-image');
    const portrait = root.querySelector('.cp-cover-portrait');
    const details = root.querySelector('.cp-cover-details');
    const animations = [];
    let disposed = false, started = false, fallback;
    const enabled = () => config.motion && config.cover !== 'still' && !reduced.matches;
    function cancel() { animations.forEach(a => a.cancel()); }
    function play(node, frames, duration, delay = 0) {
      if (!node?.animate) return;
      animations.push(node.animate(frames, { duration, delay, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'both' }));
    }
    function start() {
      if (disposed || started || !root.isConnected) return;
      started = true; clearTimeout(fallback);
      if (!enabled()) return;
      const hasCover = image && image.getAttribute('src') && image.naturalWidth > 0;
      if (hasCover) {
        let from = { opacity: 0, transform: 'scale(1.12)' };
        let to = { opacity: 1, transform: 'scale(1)' };
        if (config.cover === 'side-reveal') {
          const right = config.coverDirection === 'right';
          from = { opacity: .5, clipPath: right ? 'inset(0 0 0 100%)' : 'inset(0 100% 0 0)', transform: 'scale(1.045) translateX(' + (right ? '18px' : '-18px') + ')' };
          to = { opacity: 1, clipPath: 'inset(0 0 0 0)', transform: 'scale(1)' };
        } else if (config.cover === 'gentle-rise') {
          from = { opacity: 0, transform: 'translateY(26px) scale(1.05)' };
        }
        play(image, [from, to], 1150);
      }
      play(portrait, [{ opacity: 0, transform: 'translateY(16px) scale(.94)' }, { opacity: 1, transform: 'translateY(0) scale(1)' }], 700, hasCover ? 240 : 0);
      play(details, [{ opacity: 0, transform: 'translateY(20px)' }, { opacity: 1, transform: 'translateY(0)' }], 750, hasCover ? 340 : 80);
    }
    function preferenceChanged() { if (reduced.matches) { clearTimeout(fallback); cancel(); } }
    reduced.addEventListener('change', preferenceChanged);
    if (enabled() && image?.getAttribute('src') && !image.complete) {
      image.addEventListener('load', start, { once: true });
      image.addEventListener('error', start, { once: true });
      // Never leave visitors waiting for a large cover download.
      fallback = setTimeout(start, 1600);
    } else { start(); }
    coverCleanups.set(root, () => {
      disposed = true; clearTimeout(fallback); cancel();
      image?.removeEventListener('load', start); image?.removeEventListener('error', start);
      reduced.removeEventListener('change', preferenceChanged);
    });
  }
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
    const actions = el('div', 'cp-preview-actions');
    const replay = el('button', 'cp-replay', 'Replay introduction'); replay.type = 'button';
    const close = el('button', 'cp-close', 'Close preview'); close.type = 'button'; actions.append(replay, close); bar.append(actions); dialog.append(bar);
    const hero = el('div', 'cp-preview-hero cp-cover');
    if (safeSrc(chef.hero_url)) { const img = el('img', 'cp-cover-image'); img.src = safeSrc(chef.hero_url); img.alt = ''; hero.append(img); }
    const identity = el('div', 'cp-preview-identity');
    if (safeSrc(chef.photo_url)) { const portrait = el('img', 'cp-cover-portrait'); portrait.src = safeSrc(chef.photo_url); portrait.alt = chef.name || 'Chef portrait'; identity.append(portrait); }
    const details = el('div', 'cp-cover-details'); details.append(el('h2', '', chef.name || 'Your chef portfolio'));
    if (chef.title) details.append(el('p', '', chef.title));
    identity.append(details); hero.append(identity); dialog.append(hero);
    const config = settings(value);
    replay.disabled = !config.motion || config.cover === 'still' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    replay.addEventListener('click', () => { dialog.scrollTop = 0; intro(hero, config); });
    const hint = el('p', 'cp-preview-hint', styles[settings(value).layout][0] + ' · Scroll to explore your photos'); dialog.append(hint);
    const gallery = el('div'); dialog.append(gallery); document.body.append(dialog);
    let previous = document.body.style.overflow;
    dialog.addEventListener('close', () => { stop(gallery); stopIntro(hero); dialog.remove(); document.body.style.overflow = previous; returnFocus?.focus(); }, { once: true });
    close.addEventListener('click', () => dialog.close()); dialog.showModal(); document.body.style.overflow = 'hidden';
    intro(hero, config);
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
    let coverButtons = [], directionWrap, direction, motionNote;
    function sync() {
      root.dataset.motion = String(config.motion);
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.layout === config.layout)));
      coverButtons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cover === config.cover)));
      if (directionWrap) { directionWrap.hidden = config.cover !== 'side-reveal'; direction.value = config.coverDirection; }
      if (motionNote) motionNote.hidden = config.motion;
      options.onChange?.(config);
    }
    Object.entries(styles).forEach(([key, [name, description]]) => {
      const button = el('button', 'cp-choice'); button.type = 'button'; button.dataset.layout = key;
      const sample = el('span', 'cp-sample cp-sample-' + key); sample.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 4; i++) sample.append(el('i'));
      button.append(sample, el('strong', '', name), el('span', 'cp-help', description));
      button.addEventListener('click', () => { config.layout = key; sync(); }); choices.append(button); buttons.push(button);
    });
    root.append(choices);
    const coverSection = el('section', 'cp-cover-options');
    coverSection.append(el('h3', '', 'Cover image animation'), el('p', 'cp-help', 'Make a memorable first impression. Your name and portrait follow the photograph into view.'));
    const covers = el('div', 'cp-choices cp-cover-choices'); covers.setAttribute('role', 'group'); covers.setAttribute('aria-label', 'Cover image animation');
    Object.entries(coverStyles).forEach(([key, [name, description]]) => {
      const button = el('button', 'cp-choice cp-cover-choice'); button.type = 'button'; button.dataset.cover = key;
      const sample = el('span', 'cp-cover-sample cp-cover-sample-' + key); sample.setAttribute('aria-hidden', 'true'); sample.append(el('i'));
      button.append(sample, el('strong', '', name), el('span', 'cp-help', description));
      button.addEventListener('click', () => { config.cover = key; sync(); }); covers.append(button); coverButtons.push(button);
    });
    coverSection.append(covers);
    directionWrap = el('label', 'cp-cover-direction'); directionWrap.append(el('span', '', 'Reveal from'));
    direction = el('select'); direction.setAttribute('aria-label', 'Cover reveal direction');
    ['left', 'right'].forEach(value => { const option = el('option', '', value === 'left' ? 'Left' : 'Right'); option.value = value; direction.append(option); });
    direction.addEventListener('change', () => { config.coverDirection = direction.value; sync(); }); directionWrap.append(direction); coverSection.append(directionWrap);
    motionNote = el('p', 'cp-help cp-motion-note', 'Motion is off. Your choices are saved, and the cover will remain still.'); coverSection.append(motionNote);
    root.append(coverSection);
    const controls = el('div', 'cp-controls'); const label = el('label', 'cp-motion'); const toggle = el('input'); toggle.type = 'checkbox'; toggle.checked = config.motion;
    toggle.addEventListener('change', () => { config.motion = toggle.checked; sync(); }); label.append(toggle, document.createTextNode('Motion on'));
    const button = el('button', 'cp-preview-button', 'Preview my portfolio'); button.type = 'button';
    button.addEventListener('click', () => { const chef = options.getChef(); chef.presentation = { ...config, captions: chef.theme?.presentation?.captions || config.captions }; preview(chef, chef.presentation, button); });
    controls.append(label, button);
    if(options.getExample){
      const example=el('button','cp-example-button','Try with sample photos');example.type='button';
      const status=el('p','cp-example-status');status.setAttribute('role','status');
      example.addEventListener('click',async()=>{
        example.disabled=true;status.textContent='Loading sample photographs…';
        try{const sample=await options.getExample();status.textContent='Sample photos are for preview only. Your own photos and style stay unchanged.';preview(sample,{...config},example);}
        catch(e){status.textContent=e.message||'The sample could not load. Please try again.';}
        finally{example.disabled=false;}
      });controls.append(example,status);
    }
    root.append(controls, el('p', 'cp-help', 'Motion automatically respects each visitor’s reduced-motion setting.'));
    sync(); return { get: () => settings(config), set: value => { config = settings(value); toggle.checked = config.motion; sync(); } };
  }
  window.ChefPortfolio = { settings, items, render, mount, preview, stop, intro, stopIntro };
})();

