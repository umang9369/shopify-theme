/**
 * featured-collection.js
 * Shopify Theme Customization Assignment — Featured Collection
 *
 * Features:
 *  - Quick View modal: fetches product data via Shopify AJAX API (/products/{handle}.js)
 *  - Variant switching inside Quick View modal (updates price + availability)
 *  - Add to Cart from Quick View modal via AJAX (/cart/add.js)
 *  - Grid Add to Cart buttons via AJAX
 *  - Cart count update + open cart drawer event
 */

(function () {
    'use strict';

    /* ============================================================
       HELPERS
       ============================================================ */

    const $ = (sel, ctx = document) => ctx.querySelector(sel);
    const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

    const money = (cents) => {
        return '$' + (cents / 100).toFixed(2);
    };

    const setCartCount = (count) => {
        $$('[data-cart-count]').forEach(el => { el.textContent = count; });
    };

    const refreshCartCount = async () => {
        try {
            const r = await fetch('/cart.js');
            if (r.ok) {
                const d = await r.json();
                setCartCount(d.item_count);
            }
        } catch (e) { }
    };

    const openCartDrawer = () => {
        document.dispatchEvent(new CustomEvent('cart:open'));
    };

    /* ============================================================
       QUICK VIEW MODAL
       ============================================================ */

    class QuickView {
        constructor() {
            this.modal = document.getElementById('quick-view-modal');
            this.content = document.getElementById('qv-content');
            this.overlay = $('[data-qv-overlay]', this.modal || document);
            this.closeBtn = $('[data-qv-close]', this.modal || document);
            this.loading = document.getElementById('qv-loading');
            this.activeVariantId = null;

            if (!this.modal) return;
            this._bindClose();
            this._bindTriggers();
        }

        /* ---------- Open & Load ---------- */
        async open(btn) {
            const handle = btn.dataset.productHandle;
            const fallbackImg = btn.dataset.productImage || '';

            if (!handle) return;

            this.modal.classList.add('is-open');
            document.body.style.overflow = 'hidden';

            // Show loading state
            if (this.content) {
                this.content.innerHTML = `
          <div class="quick-view-modal__loading" id="qv-loading">
            <div class="skeleton" style="width:50%; aspect-ratio:1; border-radius:var(--radius-lg); min-height:300px;"></div>
            <div style="flex:1; display:flex; flex-direction:column; gap:var(--space-4); padding:var(--space-6);">
              <div class="skeleton" style="height:30px; width:75%;"></div>
              <div class="skeleton" style="height:24px; width:40%;"></div>
              <div class="skeleton" style="height:44px; width:100%; margin-top:auto;"></div>
            </div>
          </div>`;
            }

            try {
                const resp = await fetch(`/products/${handle}.js`);
                if (!resp.ok) throw new Error('Product fetch failed');
                const product = await resp.json();
                this._renderModal(product, fallbackImg);
            } catch (err) {
                console.error('[QuickView]', err);
                if (this.content) {
                    this.content.innerHTML = `
            <div style="padding: var(--space-8); color: var(--color-text-muted); text-align:center; grid-column:1/-1;">
              <p>Unable to load product. <a href="/products/${handle}" style="color:var(--color-primary-light)">View product page instead</a>.</p>
            </div>`;
                }
            }
        }

        /* ---------- Render ---------- */
        _renderModal(product, fallbackImg) {
            const firstVariant = product.variants[0];
            const image = (product.images && product.images[0]) || fallbackImg;
            const available = firstVariant.available;

            this.activeVariantId = firstVariant.id;

            // Build variant options HTML
            const variantSelect = product.variants.length > 1
                ? `<div>
             <p class="qv-variant-label">Variant</p>
             <select class="qv-variant-select" id="qv-variant-select">
               ${product.variants.map(v => `
                 <option value="${v.id}"
                   data-price="${v.price}"
                   data-compare="${v.compare_at_price || ''}"
                   data-available="${v.available}"
                   ${v.available ? '' : 'data-sold-out="1"'}
                 >${v.title} — ${money(v.price)}${v.available ? '' : ' (Sold Out)'}</option>
               `).join('')}
             </select>
           </div>`
                : '';

            const html = `
        <div class="qv-image-col">
          <img class="qv-image" src="${image}" alt="${product.title}" width="500" height="500" loading="lazy">
        </div>
        <div class="qv-info-col">
          <h2 class="qv-title">${product.title}</h2>
          <div class="qv-price-row">
            <span class="qv-price" id="qv-price">${money(firstVariant.price)}</span>
            ${firstVariant.compare_at_price && firstVariant.compare_at_price > firstVariant.price
                    ? `<span class="qv-compare-price" id="qv-compare">${money(firstVariant.compare_at_price)}</span>`
                    : '<span id="qv-compare"></span>'
                }
          </div>
          ${variantSelect}
          <div class="qv-actions">
            <button class="qv-atc-btn" id="qv-atc-btn" ${available ? '' : 'disabled'}>
              <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/><path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/></svg>
              <span id="qv-atc-text">${available ? 'Add to Cart' : 'Sold Out'}</span>
            </button>
            <a class="qv-view-full" href="/products/${product.handle}">View Full Details →</a>
          </div>
        </div>`;

            if (this.content) {
                this.content.innerHTML = html;
                this._bindModalVariantSelect(product);
                this._bindModalATC(product);
            }
        }

        /* ---------- Variant Select inside Modal ---------- */
        _bindModalVariantSelect(product) {
            const sel = document.getElementById('qv-variant-select');
            if (!sel) return;

            sel.addEventListener('change', () => {
                const opt = sel.options[sel.selectedIndex];
                const varId = parseInt(sel.value, 10);
                const price = parseInt(opt.dataset.price, 10);
                const compare = parseInt(opt.dataset.compare, 10) || 0;
                const avail = opt.dataset.available === 'true';

                this.activeVariantId = varId;

                const priceEl = document.getElementById('qv-price');
                if (priceEl) priceEl.textContent = money(price);

                const compEl = document.getElementById('qv-compare');
                if (compEl) {
                    compEl.textContent = compare > price ? money(compare) : '';
                }

                const atcBtn = document.getElementById('qv-atc-btn');
                const atcText = document.getElementById('qv-atc-text');
                if (atcBtn) atcBtn.disabled = !avail;
                if (atcText) atcText.textContent = avail ? 'Add to Cart' : 'Sold Out';
            });
        }

        /* ---------- ATC inside Modal ---------- */
        _bindModalATC(product) {
            const btn = document.getElementById('qv-atc-btn');
            const text = document.getElementById('qv-atc-text');
            if (!btn) return;

            btn.addEventListener('click', async () => {
                if (btn.disabled) return;
                const variantId = this.activeVariantId || product.variants[0].id;

                const origText = text ? text.textContent : 'Add to Cart';
                btn.disabled = true;
                if (text) text.textContent = 'Adding…';

                try {
                    const r = await fetch('/cart/add.js', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                        body: JSON.stringify({ id: variantId, quantity: 1 })
                    });

                    if (!r.ok) throw new Error();
                    await r.json();

                    if (text) text.textContent = '✓ Added!';
                    btn.style.background = 'linear-gradient(135deg, #43d9ad, #2aa876)';

                    await refreshCartCount();
                    openCartDrawer();

                    setTimeout(() => {
                        this.close();
                        btn.disabled = false;
                        if (text) text.textContent = origText;
                        btn.style.background = '';
                    }, 1500);

                } catch (e) {
                    console.error('[QuickView ATC]', e);
                    if (text) text.textContent = 'Error!';
                    setTimeout(() => {
                        btn.disabled = false;
                        if (text) text.textContent = origText;
                    }, 2000);
                }
            });
        }

        /* ---------- Close ---------- */
        close() {
            if (!this.modal) return;
            this.modal.classList.remove('is-open');
            document.body.style.overflow = '';
        }

        _bindClose() {
            if (this.closeBtn) this.closeBtn.addEventListener('click', () => this.close());
            if (this.overlay) this.overlay.addEventListener('click', () => this.close());
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && this.modal.classList.contains('is-open')) this.close();
            });
        }

        /* ---------- Trigger Buttons ---------- */
        _bindTriggers() {
            document.addEventListener('click', (e) => {
                const btn = e.target.closest('[data-quick-view]');
                if (btn) { e.preventDefault(); this.open(btn); }
            });
        }
    }

    /* ============================================================
       GRID CARD — DIRECT ADD TO CART
       ============================================================ */

    function initCardATC() {
        document.addEventListener('click', async (e) => {
            const btn = e.target.closest('[data-card-atc]');
            if (!btn || btn.disabled) return;

            const variantId = parseInt(btn.dataset.variantId, 10);
            if (!variantId) return;

            const origText = btn.textContent.trim();
            btn.disabled = true;
            btn.textContent = 'Adding…';

            try {
                const r = await fetch('/cart/add.js', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                    body: JSON.stringify({ id: variantId, quantity: 1 })
                });

                if (!r.ok) throw new Error();
                await r.json();

                btn.textContent = '✓ Added!';
                btn.style.background = 'linear-gradient(135deg, #43d9ad, #2aa876)';

                await refreshCartCount();
                openCartDrawer();

                setTimeout(() => {
                    btn.disabled = false;
                    btn.textContent = origText;
                    btn.style.background = '';
                }, 2500);

            } catch (err) {
                btn.textContent = 'Error';
                setTimeout(() => {
                    btn.disabled = false;
                    btn.textContent = origText;
                }, 2000);
            }
        });
    }

    /* ============================================================
       INIT
       ============================================================ */

    document.addEventListener('DOMContentLoaded', () => {
        new QuickView();
        initCardATC();
        console.log('[FeaturedCollection] Initialized');
    });

})();
