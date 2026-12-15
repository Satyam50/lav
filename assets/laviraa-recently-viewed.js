/* Laviraa recently viewed: per-browser history, no catalogue fallback. */
(() => {
  if (window.LaviraaRecentlyViewed) return;
  const key = 'laviraa:recently-viewed:v1';
  let memory = [];
  const instances = new Set();
  const safeHandle = value => {
    const handle = String(value || '').trim();
    return handle && handle.length <= 200 && !/[\/?#:\s]/.test(handle) ? handle : '';
  };
  const read = () => {
    try {
      const raw = localStorage.getItem(key) || sessionStorage.getItem(key);
      if (raw) { const parsed = JSON.parse(raw); if (Array.isArray(parsed)) memory = parsed; }
    } catch {}
    const seen = new Set();
    return memory.filter(item => item && safeHandle(item.handle) && !seen.has(item.handle) && (seen.add(item.handle), true)).slice(0, 24);
  };
  const write = items => {
    memory = items.slice(0, 24);
    try { localStorage.setItem(key, JSON.stringify(memory)); } catch { try { sessionStorage.setItem(key, JSON.stringify(memory)); } catch {} }
    document.dispatchEvent(new CustomEvent('laviraa:recently-viewed-updated'));
  };
  const add = (handle, id = '') => {
    handle = safeHandle(handle); if (!handle) return;
    const items = read().filter(item => item.handle !== handle);
    items.unshift({ handle, id: String(id || ''), at: Date.now() }); write(items);
  };
  const track = () => {
    const roots = [...document.querySelectorAll('laviraa-product-page[data-product-handle]')];
    roots.forEach(root => add(root.dataset.productHandle, root.dataset.productId));
    if (roots.length) return;
    const match = location.pathname.match(/(?:^|\/)products\/([^/]+)\/?$/i);
    if (match) { let handle = ''; try { handle = decodeURIComponent(match[1]); } catch {} if (handle) add(handle, document.querySelector('[data-product-id]')?.dataset.productId || ''); }
  };
  const rootPath = root => String(root || '/').replace(/\/?$/, '/');
  const fetchCard = async (root, handle, signal) => {
    const url = new URL(rootPath(root.dataset.root) + 'products/' + encodeURIComponent(handle), location.origin);
    url.searchParams.set('section_id', root.dataset.feedSection || 'laviraa-product-video-feed');
    const response = await fetch(url.pathname + url.search, { credentials: 'same-origin', signal });
    if (!response.ok) return null;
    const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
    const card = doc.querySelector('[data-lp-video-feed] [data-reel-key]');
    if (!card) return null;
    card.querySelectorAll('script,noscript').forEach(node => node.remove());
    return card;
  };
  const playIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m9 5 10 7-10 7V5Z"/></svg>';
  const pauseIcon = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M9 5v14M15 5v14"/></svg>';
  const post = (frame, command) => {
    if (!frame?.contentWindow) return;
    const kind = frame.closest('[data-lv-video-kind]')?.dataset.lvVideoKind;
    try { frame.contentWindow.postMessage(kind === 'youtube' ? JSON.stringify({ event: 'command', func: command === 'play' ? 'playVideo' : 'pauseVideo', args: [] }) : JSON.stringify({ method: command }), '*'); } catch {}
  };
  class Slider {
    constructor(root) {
      this.root = root; this.reels = root.querySelector('[data-reels]'); this.motion = root.querySelector('[data-motion]'); this.note = root.querySelector('[data-design-note]');
      this.events = new AbortController(); this.requests = new Set(); this.cache = new Map(); this.busy = false; this.renderToken = 0;
      if (!this.reels || !this.motion) return;
      this.videoObserver = 'IntersectionObserver' in window ? new IntersectionObserver(entries => entries.forEach(entry => {
        const media = entry.target; media.dataset.visible = entry.isIntersecting ? '1' : '0';
        if (entry.isIntersecting && !document.hidden && media.dataset.userPaused !== '1' && !matchMedia('(prefers-reduced-motion: reduce)').matches) this.play(media); else this.pause(media);
      }), { root: this.reels, threshold: .45 }) : null;
      this.resize = 'ResizeObserver' in window ? new ResizeObserver(() => this.sync()) : null; this.resize?.observe(this.reels);
      this.reels.addEventListener('scroll', () => { cancelAnimationFrame(this.frame); this.frame = requestAnimationFrame(() => this.sync()); }, { signal: this.events.signal, passive: true });
      root.addEventListener('click', event => {
        const step = event.target.closest?.('[data-reel-step]'); if (step) { this.move(Number(step.dataset.reelStep)); return; }
        const toggle = event.target.closest?.('[data-video-toggle]'); if (toggle) {
          const surface = toggle.closest('.lp-reel-surface'), media = surface?.querySelector('video,iframe'); if (!media) return;
          const playing = media.tagName === 'VIDEO' ? !media.paused : media.dataset.playing === '1';
          if (playing) { media.dataset.userPaused = '1'; this.pause(media); } else { media.dataset.userPaused = '0'; this.play(media); }
        }
      }, { signal: this.events.signal });
      root.addEventListener('keydown', event => { if (event.target === this.reels && ['ArrowLeft', 'ArrowRight'].includes(event.key)) { event.preventDefault(); this.move(event.key === 'ArrowRight' ? 1 : -1); } }, { signal: this.events.signal });
      root.addEventListener('submit', async event => {
        const form = event.target.closest?.('[data-lvs-add]'); if (!form) return;
        const api = window.LaviraaCart || window.LaviraaPremiumCart; if (!api) return;
        event.preventDefault(); const button = event.submitter || form.querySelector('button[type="submit"]');
        if (this.busy || !button || button.disabled || !form.reportValidity()) return;
        this.busy = true; try { await api.add(form, button, { silentSuccess: true }); } catch { const status = form.querySelector('[data-lvs-add-status]'); if (status) status.textContent = 'Could not add this item. Please try again.'; } finally { this.busy = false; }
      }, { signal: this.events.signal });
      document.addEventListener('visibilitychange', () => this.reels.querySelectorAll('video,iframe').forEach(media => { if (document.hidden) this.pause(media); else if (media.dataset.visible === '1' && media.dataset.userPaused !== '1') this.play(media); }), { signal: this.events.signal });
      document.addEventListener('laviraa:recently-viewed-updated', () => this.render(), { signal: this.events.signal });
      window.addEventListener('storage', event => { if (event.key === key) this.render(); }, { signal: this.events.signal });
      this.render();
    }
    controller() { const controller = new AbortController(); this.requests.add(controller); return controller; }
    async render() {
      const token = ++this.renderToken, max = Math.max(1, Number(this.root.dataset.max || 8));
      const currentHandle = safeHandle(this.root.dataset.productHandle), currentId = String(this.root.dataset.productId || '');
      const exclude = this.root.dataset.excludeCurrent !== 'false';
      const history = read().filter(item => !exclude || (item.handle !== currentHandle && (!currentId || item.id !== currentId))).slice(0, max);
      if (!history.length) { this.reels.replaceChildren(); this.motion.hidden = true; this.root.dataset.hasProducts = 'false'; if (this.note) this.note.hidden = false; this.sync(); return; }
      const controller = this.controller();
      try {
        const cards = await Promise.all(history.map(async item => {
          if (this.cache.has(item.handle)) return this.cache.get(item.handle).cloneNode(true);
          try { const card = await fetchCard(this.root, item.handle, controller.signal); if (card) this.cache.set(item.handle, card.cloneNode(true)); return card; } catch (error) { if (error.name === 'AbortError') throw error; return null; }
        }));
        if (token !== this.renderToken || !this.root.isConnected) return;
        const fragment = document.createDocumentFragment(); const seen = new Set();
        cards.forEach(card => {
          if (!card) return; const id = String(card.dataset.videoProduct || ''); if (id && seen.has(id)) return; if (id) seen.add(id);
          if (this.root.dataset.showImageFallback === 'false' && card.dataset.hasVideo !== 'true') return;
          if (exclude && ((currentId && id === currentId) || (currentHandle && card.dataset.productHandle === currentHandle))) return;
          fragment.append(card);
        });
        this.reels.replaceChildren(fragment); this.motion.hidden = !this.reels.children.length; this.root.dataset.hasProducts = String(!!this.reels.children.length);
        if (this.note) this.note.hidden = !!this.reels.children.length;
        this.prepare(); this.sync();
      } catch (error) { if (error.name !== 'AbortError') { this.motion.hidden = !this.reels.children.length; this.root.dataset.hasProducts = String(!!this.reels.children.length); if (this.note) this.note.hidden = !!this.reels.children.length; } }
      finally { this.requests.delete(controller); }
    }
    prepare() {
      this.reels.querySelectorAll('video:not([data-prepared]),iframe:not([data-prepared])').forEach(media => {
        media.dataset.prepared = '1'; if (media.tagName === 'VIDEO') { media.muted = true; media.addEventListener('play', () => this.state(media, true), { signal: this.events.signal }); media.addEventListener('pause', () => this.state(media, false), { signal: this.events.signal }); }
        if (this.videoObserver) this.videoObserver.observe(media); else if (media.dataset.visible === undefined) media.dataset.visible = '1';
      });
    }
    state(media, playing) {
      const button = media.closest('.lp-reel-surface')?.querySelector('[data-video-toggle]'); if (!button) return;
      button.setAttribute('aria-pressed', String(playing)); button.setAttribute('aria-label', (playing ? 'Pause ' : 'Play ') + (media.getAttribute('aria-label') || media.getAttribute('title') || 'product video')); button.innerHTML = playing ? pauseIcon : playIcon;
    }
    play(media) {
      if (media.tagName === 'VIDEO') {
        if (!media.dataset.loaded) { media.querySelectorAll('source[data-src]').forEach(source => { source.src = source.dataset.src; }); media.load(); media.dataset.loaded = '1'; }
        media.muted = true; media.play()?.catch(() => {});
      } else if (media.tagName === 'IFRAME') {
        if (!media.dataset.loaded && media.dataset.src) { media.src = media.dataset.src; media.dataset.loaded = '1'; }
        media.dataset.playing = '1'; post(media, 'play'); this.state(media, true);
      }
    }
    pause(media) { if (media.tagName === 'VIDEO') media.pause(); else if (media.tagName === 'IFRAME' && media.dataset.loaded) { media.dataset.playing = '0'; post(media, 'pause'); this.state(media, false); } }
    sync() {
      if (!this.reels) return; const cards = [...this.reels.children], first = cards[0]; const gap = parseFloat(getComputedStyle(this.reels).gap) || 12; const step = first ? first.getBoundingClientRect().width + gap : 1; const index = Math.round(this.reels.scrollLeft / step);
      const count = this.root.querySelector('[data-reel-count]'); if (count) count.textContent = cards.length ? `${Math.min(index + 1, cards.length)} / ${cards.length}` : '';
      const overflow = this.reels.scrollWidth > this.reels.clientWidth + 3;
      this.root.querySelectorAll('[data-reel-step]').forEach(button => { button.disabled = cards.length < 2 || !overflow; });
    }
    move(direction) {
      const first = this.reels?.firstElementChild; if (!first) return; const gap = parseFloat(getComputedStyle(this.reels).gap) || 12, step = first.getBoundingClientRect().width + gap, max = this.reels.scrollWidth - this.reels.clientWidth;
      const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
      if (direction > 0 && this.reels.scrollLeft >= max - 3) this.reels.scrollTo({ left: 0, behavior });
      else if (direction < 0 && this.reels.scrollLeft <= 3) this.reels.scrollTo({ left: max, behavior });
      else this.reels.scrollBy({ left: step * direction, behavior });
    }
    destroy() { this.events.abort(); this.requests.forEach(controller => controller.abort()); this.videoObserver?.disconnect(); this.resize?.disconnect(); cancelAnimationFrame(this.frame); this.reels?.querySelectorAll('video').forEach(video => video.pause()); instances.delete(this); }
  }
  const init = root => { if (!root || root._lvRecentSlider) return; const slider = new Slider(root); root._lvRecentSlider = slider; instances.add(slider); };
  const initAll = () => document.querySelectorAll('[data-lv-recently-viewed]').forEach(init);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { track(); initAll(); }, { once: true }); else { track(); initAll(); }
  document.addEventListener('shopify:section:load', () => { track(); initAll(); });
  document.addEventListener('shopify:section:unload', () => { [...instances].forEach(instance => { if (!instance.root.isConnected) instance.destroy(); }); });
  window.LaviraaRecentlyViewed = { add, get: read, track, init, initAll };
})();
