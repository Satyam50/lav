/* Laviraa PDP: sale state, native description, mobile sticky controls and disclaimer. */
(() => {
  if (window.LaviraaPdpUpdates) return;
  const initialized = new WeakSet();
  const mobile = () => matchMedia('(max-width: 767px)').matches;
  const headerBottom = () => {
    let bottom = 0;
    document.querySelectorAll('header,sticky-header,.s-header,.section-header,[data-sticky-header]').forEach(header => {
      const style = getComputedStyle(header), rect = header.getBoundingClientRect();
      if ((style.position === 'fixed' || style.position === 'sticky') && rect.top <= 2 && rect.bottom > 0) bottom = Math.max(bottom, rect.bottom);
    });
    return bottom;
  };
  const closeDialog = dialog => { if (dialog?.open) dialog.close(); };
  const openDialog = (dialog, trigger) => {
    if (!dialog || dialog.open) return;
    dialog._lpTrigger = trigger; dialog._lpOverflow = document.body.style.overflow;
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => dialog.querySelector('[data-lp-disclaimer-close]')?.focus({ preventScroll: true }));
  };
  const copyText = async (text, input) => {
    try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; } } catch {}
    if (input) { input.focus(); input.select(); }
    try { return document.execCommand('copy'); } catch { return false; }
  };
  const init = root => {
    if (!root || initialized.has(root)) return; initialized.add(root);
    const controller = new AbortController(), signal = controller.signal;
    const description = root.querySelector('[data-lp-description]');
    if (description) {
      let userToggled = false;
      const mark = () => { userToggled = true; };
      description.querySelector('summary')?.addEventListener('click', mark, { signal, once: true });
      description.querySelector('summary')?.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') mark(); }, { signal, once: true });
      const ensure = () => { if (!userToggled && description.isConnected) description.open = true; };
      ensure(); requestAnimationFrame(ensure); document.addEventListener('DOMContentLoaded', ensure, { once: true, signal });
    }
    const form = root.querySelector('[data-main-form]');
    const variantInput = form?.querySelector('input[name="id"]');
    const saleBadge = root.querySelector('[data-lp-sale-badge]');
    const syncSale = () => {
      if (!saleBadge || !variantInput) return;
      const variant = [...root.querySelectorAll('[data-lp-sale-variant]')].find(el => el.dataset.lpSaleVariant === String(variantInput.value));
      if (!variant) return;
      const plan = form?.querySelector('[data-selling-plan]')?.value || '';
      const allocation = plan ? variant.querySelector(`[data-lp-sale-plan="${CSS.escape(plan)}"]`) : null;
      const source = allocation || variant;
      const price = Number(source.dataset.price || 0), compare = Number(source.dataset.compare || 0);
      const sale = compare > price && price >= 0;
      saleBadge.hidden = !sale;
      const percent = sale ? Math.round((compare - price) * 100 / compare) : 0;
      const node = saleBadge.querySelector('[data-lp-sale-percent]');
      if (node) node.textContent = percent > 0 ? `${percent}% off` : '';
    };
    if (form && saleBadge) {
      form.addEventListener('change', () => setTimeout(syncSale, 0), { signal });
      root.addEventListener('variant:change', syncSale, { signal });
      const observer = new MutationObserver(syncSale);
      if (variantInput) observer.observe(variantInput, { attributes: true, attributeFilter: ['value'] });
      const price = root.querySelector('[data-main-price]'); if (price) observer.observe(price, { childList: true, subtree: true });
      root._lpSaleObserver = observer; syncSale();
    }
    const bar = root.querySelector('[data-lp-sticky]');
    const mainAdd = form?.querySelector('button[type="submit"]');
    const quantity = form?.querySelector('input[name="quantity"]');
    const stickyQuantity = bar?.querySelector('[data-lp-sticky-quantity]');
    const stickyAdd = bar?.querySelector('[data-lp-sticky-add]');
    if (bar && form && mainAdd && quantity && stickyQuantity && stickyAdd) {
      const min = () => Math.max(1, Number(quantity.min || 1));
      const step = () => Math.max(1, Number(quantity.step || 1));
      const max = () => quantity.max ? Number(quantity.max) : Infinity;
      const normalize = value => {
        const n = Number(value); if (!Number.isFinite(n)) return min();
        const aligned = min() + Math.round((n - min()) / step()) * step();
        let result = Math.max(min(), aligned);
        if (result > max()) result = min() + Math.floor((max() - min()) / step()) * step();
        return Math.max(min(), result);
      };
      const syncQuantity = () => {
        const value = quantity.value === '' ? '' : String(normalize(quantity.value));
        if (stickyQuantity.value !== value) stickyQuantity.value = value;
        stickyQuantity.min = String(min()); stickyQuantity.step = String(step());
        if (Number.isFinite(max())) stickyQuantity.max = String(max()); else stickyQuantity.removeAttribute('max');
        const current = Number(value || min());
        bar.querySelector('[data-lp-sticky-step="-1"]').disabled = current - step() < min();
        bar.querySelector('[data-lp-sticky-step="1"]').disabled = current + step() > max();
      };
      const setQuantity = value => {
        const next = String(normalize(value)); quantity.value = next; stickyQuantity.value = next;
        quantity.dispatchEvent(new Event('input', { bubbles: true })); quantity.dispatchEvent(new Event('change', { bubbles: true })); syncQuantity();
      };
      const syncAdd = () => {
        stickyAdd.disabled = mainAdd.disabled;
        const text = mainAdd.textContent.trim(); if (text && stickyAdd.textContent.trim() !== text) stickyAdd.textContent = text;
      };
      const syncSticky = () => {
        if (!bar.isConnected || !mainAdd.isConnected) return;
        const passed = mainAdd.getBoundingClientRect().bottom <= headerBottom();
        bar.hidden = !mobile() || !passed;
        root.dataset.lpStickyVisible = String(!bar.hidden);
      };
      let frame = 0;
      const schedule = () => { if (frame) return; frame = requestAnimationFrame(() => { frame = 0; syncSticky(); }); };
      quantity.addEventListener('input', syncQuantity, { signal }); quantity.addEventListener('change', syncQuantity, { signal });
      stickyQuantity.addEventListener('input', () => { if (stickyQuantity.value !== '' && Number.isFinite(Number(stickyQuantity.value))) quantity.value = stickyQuantity.value; }, { signal });
      stickyQuantity.addEventListener('change', () => setQuantity(stickyQuantity.value), { signal });
      bar.querySelectorAll('[data-lp-sticky-step]').forEach(button => button.addEventListener('click', () => setQuantity(Number(quantity.value || min()) + Number(button.dataset.lpStickyStep) * step()), { signal }));
      stickyAdd.addEventListener('click', event => {
        event.preventDefault(); if (stickyAdd.disabled || !form.reportValidity()) return;
        if (typeof form.requestSubmit === 'function') form.requestSubmit(mainAdd); else form.submit();
      }, { signal });
      window.addEventListener('scroll', schedule, { passive: true, signal }); window.addEventListener('resize', schedule, { passive: true, signal }); window.addEventListener('orientationchange', schedule, { passive: true, signal });
      const observer = new MutationObserver(() => { syncQuantity(); syncAdd(); schedule(); });
      observer.observe(mainAdd, { attributes: true, attributeFilter: ['disabled'], childList: true, subtree: true });
      observer.observe(quantity, { attributes: true, attributeFilter: ['min', 'max', 'step', 'value'] });
      root._lpStickyObserver = observer;
      syncQuantity(); syncAdd(); syncSticky(); requestAnimationFrame(syncSticky);
    }
    root.addEventListener('click', event => {
      const open = event.target.closest?.('[data-lp-disclaimer-open]');
      if (open) { const dialog = document.getElementById(open.dataset.lpDisclaimerTarget); openDialog(dialog, open); return; }
      const close = event.target.closest?.('[data-lp-disclaimer-close]');
      if (close) closeDialog(close.closest('dialog'));
    }, { signal });
    root.querySelectorAll('.lp-disclaimer-dialog').forEach(dialog => {
      dialog.addEventListener('click', event => {
        if (event.target !== dialog) return; const rect = dialog.getBoundingClientRect();
        if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closeDialog(dialog);
      }, { signal });
      dialog.addEventListener('close', () => {
        if (!document.querySelector('dialog[open]')) document.body.style.overflow = dialog._lpOverflow || '';
        if (dialog._lpTrigger?.isConnected) dialog._lpTrigger.focus({ preventScroll: true });
      }, { signal });
    });
    // Fallback only when the merchant's original laviraa-pdp.js is not installed.
    root.addEventListener('click', async event => {
      const share = event.target.closest?.('[data-share]');
      if (share && !customElements.get('laviraa-product-page')) {
        event.preventDefault(); const dialog = root.querySelector('.lp-share-dialog'), input = dialog?.querySelector('input');
        if (input) input.value = new URL(root.dataset.productUrl || location.pathname, location.origin).href;
        if (navigator.share) { try { await navigator.share({ title: document.title, url: input?.value || location.href }); return; } catch {} }
        if (dialog) { dialog._lpTrigger = share; dialog._lpOverflow = document.body.style.overflow; dialog.showModal(); document.body.style.overflow = 'hidden'; }
      }
      const copy = event.target.closest?.('[data-copy]');
      if (copy && !customElements.get('laviraa-product-page')) {
        const dialog = copy.closest('dialog'), input = dialog?.querySelector('input'), status = dialog?.querySelector('[data-copy-status]');
        if (input && status) status.textContent = await copyText(input.value, input) ? 'Link copied.' : 'Select and copy the link above.';
      }
      const close = event.target.closest?.('.lp-share-dialog [data-dialog-close]');
      if (close && !customElements.get('laviraa-product-page')) closeDialog(close.closest('dialog'));
    }, { signal });
    root.querySelectorAll('.lp-share-dialog').forEach(dialog => dialog.addEventListener('close', () => {
      if (customElements.get('laviraa-product-page')) return;
      if (!document.querySelector('dialog[open]')) document.body.style.overflow = dialog._lpOverflow || '';
      dialog._lpTrigger?.focus({ preventScroll: true });
    }, { signal }));
    root._lpUpdatesCleanup = () => { controller.abort(); root._lpSaleObserver?.disconnect(); root._lpStickyObserver?.disconnect(); };
  };
  const initAll = () => document.querySelectorAll('laviraa-product-page').forEach(init);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initAll, { once: true }); else initAll();
  document.addEventListener('shopify:section:load', initAll);
  window.LaviraaPdpUpdates = { init, initAll };
})();
