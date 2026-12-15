/* Shared Laviraa coupon dialogs. No global cart/checkout behavior is replaced. */
(() => {
  if (window.LaviraaOffers) return;
  const storageKey = 'laviraa:checkout-coupon:v1';
  let memory = '';
  const clean = value => String(value || '').trim().slice(0, 100);
  const selected = () => {
    try { return clean(sessionStorage.getItem(storageKey) || memory); } catch { return memory; }
  };
  const save = code => {
    memory = clean(code);
    try { if (memory) sessionStorage.setItem(storageKey, memory); else sessionStorage.removeItem(storageKey); } catch {}
  };
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const owner = dialog => dialog?.closest('laviraa-shared-cart,laviraa-pdp-offer,laviraa-product-page') || document;
  const findDialog = trigger => {
    const id = trigger.getAttribute('data-lv-offer-target');
    if (id) return document.getElementById(id);
    return trigger.closest('laviraa-shared-cart,laviraa-pdp-offer,laviraa-product-page')?.querySelector('[data-lv-offer-dialog]') || null;
  };
  const close = dialog => { if (dialog?.open) dialog.close(); };
  const open = (dialog, trigger) => {
    if (!dialog || dialog.open) return;
    dialog._lvTrigger = trigger || document.activeElement;
    dialog._lvOverflow = document.body.style.overflow;
    dialog._lvOwner = owner(dialog);
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    document.body.style.overflow = 'hidden';
    requestAnimationFrame(() => dialog.querySelector('[data-lv-offer-close]')?.focus({ preventScroll: true }));
  };
  const refresh = (cart = null) => {
    const roots = cart ? [cart] : all('laviraa-shared-cart');
    roots.forEach(root => {
      if (!root) return;
      const panel = root.querySelector('[data-lvs-cart-panel]');
      const dialog = root.querySelector('[data-lv-offer-dialog]');
      if (!panel || !dialog) return;
      const selectedCode = selected();
      const validCodes = new Set(all('[data-lv-apply-code]', dialog).map(button => clean(button.dataset.lvApplyCode).toUpperCase()));
      if (selectedCode && validCodes.size && !validCodes.has(selectedCode.toUpperCase())) save('');
      const current = selected();
      const actual = panel.dataset.lvcCouponApplied === 'true';
      const appliedCode = clean(panel.dataset.lvcAppliedCode);
      const selection = panel.querySelector('[data-lv-coupon-selection]');
      const action = panel.querySelector('[data-lv-coupon-action]');
      if (selection) {
        selection.hidden = !actual && !current;
        selection.textContent = actual ? (appliedCode ? `Applied: ${appliedCode}` : 'Coupon applied') : (current ? `Selected: ${current} (at checkout)` : '');
      }
      if (action) action.textContent = actual ? 'Details' : (current ? 'Change' : 'Apply Coupon');
      const clear = dialog.querySelector('[data-lv-clear-coupon]');
      if (clear) clear.hidden = !current || actual;
      const amount = Number(panel.dataset.lvcOfferTotal || 0);
      const saving = Number(panel.dataset.lvcOfferSaving || 0);
      const amountText = panel.dataset.lvcOfferTotalText || '';
      const savingText = panel.dataset.lvcOfferSavingText || '';
      const amountWrap = dialog.querySelector('[data-lv-offer-amount-wrap]');
      const empty = dialog.querySelector('[data-lv-offer-empty]');
      const amountNode = dialog.querySelector('[data-lv-offer-total]');
      const savingWrap = dialog.querySelector('[data-lv-offer-saving-wrap]');
      const savingNode = dialog.querySelector('[data-lv-offer-saving]');
      if (amountWrap) amountWrap.hidden = amount <= 0;
      if (empty) empty.hidden = amount > 0;
      if (amountNode) amountNode.textContent = amountText;
      if (savingWrap) savingWrap.hidden = saving <= 0;
      if (savingNode) savingNode.textContent = savingText;
      const minimum = Number(dialog.dataset.lvMinimum || 0);
      if (minimum > 0) {
        const count = Number(panel.dataset.count || 0), progress = Math.min(100, count * 100 / minimum);
        const fill = dialog.querySelector('[data-lv-offer-progress]');
        const countNode = dialog.querySelector('[data-lv-offer-item-count]');
        if (fill) fill.style.width = progress + '%';
        if (countNode) countNode.textContent = String(count);
      }
    });
  };
  const checkoutUrl = (code, root = '/') => {
    const base = String(root || '/').replace(/\/?$/, '/');
    const url = new URL(base + 'discount/' + encodeURIComponent(clean(code)), location.origin);
    url.searchParams.set('redirect', base + 'checkout');
    return url.pathname + url.search;
  };
  const copy = async (code, button) => {
    let ok = false;
    try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(code); ok = true; } } catch {}
    if (!ok) {
      const input = document.createElement('textarea'); input.value = code; input.setAttribute('readonly', ''); input.style.position = 'fixed'; input.style.opacity = '0'; document.body.append(input); input.select();
      try { ok = document.execCommand('copy'); } catch {} input.remove(); button.focus({ preventScroll: true });
    }
    const status = button.closest('.lv-offer-actions')?.querySelector('[data-lv-offer-action-note]');
    if (status) status.textContent = ok ? 'Code copied.' : `Code: ${code}`;
    if (ok) { const original = button.textContent; button.textContent = 'Copied'; setTimeout(() => { if (button.isConnected) button.textContent = original; }, 1600); }
  };
  document.addEventListener('click', event => {
    const trigger = event.target.closest?.('[data-lv-offer-open]');
    if (trigger) { event.preventDefault(); open(findDialog(trigger), trigger); return; }
    const closeButton = event.target.closest?.('[data-lv-offer-close]');
    if (closeButton) { close(closeButton.closest('[data-lv-offer-dialog]')); return; }
    const more = event.target.closest?.('[data-lv-more-toggle]');
    if (more) {
      const dialog = more.closest('[data-lv-offer-dialog]'), extra = dialog?.querySelector('[data-lv-extra-offers]');
      if (!extra) return;
      extra.hidden = !extra.hidden; more.setAttribute('aria-expanded', String(!extra.hidden));
      const label = more.querySelector('[data-lv-more-label]'); if (label) label.firstChild.textContent = extra.hidden ? 'View all ' : 'Hide ';
      return;
    }
    const apply = event.target.closest?.('[data-lv-apply-code]');
    if (apply) { const code = clean(apply.dataset.lvApplyCode); if (!code) return; save(code); refresh(); close(apply.closest('[data-lv-offer-dialog]')); return; }
    const copyButton = event.target.closest?.('[data-lv-copy-code]');
    if (copyButton) { copy(clean(copyButton.dataset.lvCopyCode), copyButton); return; }
    const clear = event.target.closest?.('[data-lv-clear-coupon]');
    if (clear) { save(''); refresh(); close(clear.closest('[data-lv-offer-dialog]')); }
  });
  document.addEventListener('click', event => {
    const dialog = event.target.closest?.('[data-lv-offer-dialog]');
    if (!dialog || event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) close(dialog);
  });
  document.addEventListener('close', event => {
    const dialog = event.target.closest?.('[data-lv-offer-dialog]');
    if (!dialog) return;
    if (!document.querySelector('dialog[open]')) document.body.style.overflow = dialog._lvOverflow || '';
    const trigger = dialog._lvTrigger;
    if (trigger?.isConnected) trigger.focus({ preventScroll: true });
    else if (dialog._lvOwner?.isConnected) dialog._lvOwner.querySelector('[data-lv-offer-open]')?.focus({ preventScroll: true });
  }, true);
  document.addEventListener('laviraa:cart-updated', () => refresh());
  document.addEventListener('DOMContentLoaded', () => refresh(), { once: true });
  window.LaviraaOffers = { open, close, refresh, selected, select: save, clear: () => save(''), checkoutUrl };
})();
