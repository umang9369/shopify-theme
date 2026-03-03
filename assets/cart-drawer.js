/**
 * cart-drawer.js
 * Shopify Theme Customization Assignment — Cart Drawer Enhancement
 *
 * Features:
 *  - Open / close slide-in cart drawer
 *  - Quantity increment / decrement with AJAX update (/cart/change.js)
 *  - Remove item with confirmation dialog + smooth animation
 *  - Subtotal live update after every change
 *  - Discount code validation UI (mock — Shopify doesn't expose discount
 *    validation via Storefront AJAX; it is handled at checkout)
 *  - Syncs cart count badge(s) across the page
 */

(function () {
    'use strict';

    /* ============================================================
       HELPERS
       ============================================================ */

    const $ = (sel, ctx = document) => ctx.querySelector(sel);
    const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];

    const money = (cents, currencyCode = 'USD') => {
        try {
            return new Intl.NumberFormat('en-US', { style: 'currency', currency: currencyCode }).format(cents / 100);
        } catch {
            return '$' + (cents / 100).toFixed(2);
        }
    };

    /* ============================================================
       CART DRAWER CLASS
       ============================================================ */

    class CartDrawer {
        constructor() {
            this.drawer = document.getElementById('cart-drawer');
            this.panel = $('.cart-drawer__panel', this.drawer);
            this.overlay = document.getElementById('cart-drawer-overlay');
            this.closeBtn = $('[data-cart-close]', this.panel);
            this.body = $('[data-cart-body]', this.panel);

            if (!this.drawer) return;

            this._bindOpen();
            this._bindClose();
            this._bindQtyControls();
            this._bindRemove();
            this._bindDiscount();
            this._listenCartEvents();
        }

        /* ---------- Open / Close ---------- */
        open() {
            this.drawer.classList.add('is-open');
            document.body.style.overflow = 'hidden';
            // Focus first focusable within panel
            const focusable = $('button, a, input', this.panel);
            if (focusable) setTimeout(() => focusable.focus(), 100);
        }

        close() {
            this.drawer.classList.remove('is-open');
            document.body.style.overflow = '';
        }

        _bindOpen() {
            // Header cart icon(s)
            $$('.cart-drawer-trigger').forEach(btn => btn.addEventListener('click', () => this.open()));

            // Custom event from product/quick-view ATC
            document.addEventListener('cart:open', () => this.open());
        }

        _bindClose() {
            if (this.closeBtn) this.closeBtn.addEventListener('click', () => this.close());
            if (this.overlay) this.overlay.addEventListener('click', () => this.close());

            // Close on Escape key
            document.addEventListener('keydown', (e) => {
                if (e.key === 'Escape' && this.drawer.classList.contains('is-open')) this.close();
            });

            // Also close when any link inside drawer that navigates is clicked
            this.drawer.addEventListener('click', (e) => {
                const target = e.target.closest('[data-cart-close]');
                if (target && target !== this.closeBtn) this.close();
            });
        }

        /* ---------- Quantity Controls ---------- */
        _bindQtyControls() {
            if (!this.drawer) return;

            // Delegate: decrement
            this.drawer.addEventListener('click', async (e) => {
                const btn = e.target.closest('[data-line-decrement]');
                if (!btn) return;
                const line = parseInt(btn.dataset.lineDecrement, 10);
                const qtyEl = $(`[data-line-qty="${line}"]`, this.drawer);
                if (!qtyEl) return;
                const current = parseInt(qtyEl.textContent, 10);
                if (current <= 1) return; // Don't go below 1, use remove instead
                await this._updateLineQty(line, current - 1, btn);
            });

            // Delegate: increment
            this.drawer.addEventListener('click', async (e) => {
                const btn = e.target.closest('[data-line-increment]');
                if (!btn) return;
                const line = parseInt(btn.dataset.lineIncrement, 10);
                const qtyEl = $(`[data-line-qty="${line}"]`, this.drawer);
                if (!qtyEl) return;
                const current = parseInt(qtyEl.textContent, 10);
                await this._updateLineQty(line, current + 1, btn);
            });
        }

        async _updateLineQty(line, quantity, triggerBtn) {
            const itemEl = $(`[data-cart-item][data-line="${line}"]`, this.drawer);
            if (!itemEl) return;

            this._showItemLoading(itemEl);
            triggerBtn.disabled = true;

            try {
                const resp = await fetch('/cart/change.js', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                    body: JSON.stringify({ line, quantity })
                });

                if (!resp.ok) throw new Error('Cart update failed');
                const cart = await resp.json();

                // Update qty display
                const qtyEl = $(`[data-line-qty="${line}"]`, this.drawer);
                if (qtyEl) qtyEl.textContent = quantity;

                // Update line price
                const lineItem = cart.items[line - 1];
                if (lineItem) {
                    const priceEl = itemEl.querySelector('.cart-item__price');
                    if (priceEl) priceEl.textContent = money(lineItem.line_price);
                }

                // Update totals
                this._updateTotals(cart);

            } catch (err) {
                console.error('[CartDrawer] Qty update error:', err);
            } finally {
                this._hideItemLoading(itemEl);
                triggerBtn.disabled = false;
            }
        }

        /* ---------- Remove Item ---------- */
        _bindRemove() {
            if (!this.drawer) return;

            this.drawer.addEventListener('click', async (e) => {
                const btn = e.target.closest('[data-line-remove]');
                if (!btn) return;

                const line = parseInt(btn.dataset.lineRemove, 10);
                const itemEl = $(`[data-cart-item][data-line="${line}"]`, this.drawer);
                const titleEl = itemEl ? itemEl.querySelector('.cart-item__title') : null;
                const itemName = titleEl ? titleEl.textContent.trim() : 'this item';

                // Confirmation dialog
                const confirmed = window.confirm(`Remove "${itemName}" from your cart?`);
                if (!confirmed) return;

                if (itemEl) {
                    itemEl.classList.add('is-removing');
                }

                try {
                    const resp = await fetch('/cart/change.js', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                        body: JSON.stringify({ line, quantity: 0 })
                    });

                    if (!resp.ok) throw new Error();
                    const cart = await resp.json();

                    // Remove DOM element after animation
                    setTimeout(() => {
                        if (itemEl) itemEl.remove();
                        this._updateTotals(cart);
                        if (cart.item_count === 0) this._showEmptyState();
                    }, 300);

                } catch (err) {
                    console.error('[CartDrawer] Remove error:', err);
                    if (itemEl) itemEl.classList.remove('is-removing');
                }
            });
        }

        /* ---------- Discount Code ---------- */
        _bindDiscount() {
            const applyBtn = document.getElementById('discount-apply-btn');
            const input = document.getElementById('discount-input');
            const feedback = document.getElementById('discount-feedback');
            const discRow = document.getElementById('cart-discount-row');
            const discAmt = document.getElementById('cart-discount-amount');

            if (!applyBtn || !input) return;

            const VALID_CODES = {
                'SAVE10': { type: 'pct', value: 10, label: '10% Off' },
                'SAVE20': { type: 'pct', value: 20, label: '20% Off' },
                'FLAT5': { type: 'fixed', value: 500, label: '$5 Off' },
            };

            const apply = () => {
                const code = input.value.trim().toUpperCase();
                if (!code) {
                    this._setFeedback(feedback, 'Please enter a discount code.', 'error');
                    return;
                }

                applyBtn.textContent = '…';
                applyBtn.disabled = true;

                setTimeout(() => {
                    applyBtn.disabled = false;
                    applyBtn.textContent = 'Apply';

                    const discount = VALID_CODES[code];
                    if (discount) {
                        this._setFeedback(feedback, `✓ "${code}" applied: ${discount.label}!`, 'success');
                        input.disabled = true;
                        applyBtn.textContent = 'Applied';
                        applyBtn.disabled = true;

                        // Show discount row
                        if (discRow) discRow.style.display = 'flex';

                        // Calculate discount amount from current subtotal
                        const subtotalEl = $('[data-cart-subtotal]', this.drawer);
                        const subtotalText = subtotalEl ? subtotalEl.textContent : '';
                        const subtotalCents = this._parseMoneyFromDisplay(subtotalText);

                        let discountCents = 0;
                        if (discount.type === 'pct') {
                            discountCents = Math.round(subtotalCents * discount.value / 100);
                        } else {
                            discountCents = discount.value;
                        }

                        if (discAmt) discAmt.textContent = '-' + money(discountCents);

                    } else {
                        this._setFeedback(feedback, `✗ "${code}" is not a valid discount code.`, 'error');
                        input.value = '';
                    }
                }, 700);
            };

            applyBtn.addEventListener('click', apply);
            input.addEventListener('keydown', (e) => { if (e.key === 'Enter') apply(); });
        }

        _parseMoneyFromDisplay(str) {
            const n = parseFloat(str.replace(/[^0-9.]/g, ''));
            return isNaN(n) ? 0 : Math.round(n * 100);
        }

        _setFeedback(el, message, type) {
            if (!el) return;
            el.textContent = message;
            el.className = `cart-discount__feedback ${type}`;
        }

        /* ---------- Update Totals ---------- */
        _updateTotals(cart) {
            // Subtotal
            const subtotalEl = $('[data-cart-subtotal]', this.drawer);
            if (subtotalEl) subtotalEl.textContent = money(cart.total_price);

            // Cart count badges
            $$('[data-cart-count]').forEach(el => { el.textContent = cart.item_count; });

            // Drawer count text
            const countEl = $('.cart-drawer__count', this.drawer);
            if (countEl) {
                countEl.textContent = `${cart.item_count} ${cart.item_count === 1 ? 'item' : 'items'}`;
            }
        }

        /* ---------- Empty State ---------- */
        _showEmptyState() {
            const footer = $('[data-cart-footer]', this.drawer);
            if (footer) footer.remove();

            if (this.body) {
                this.body.innerHTML = `
          <div class="cart-drawer__empty">
            <div class="cart-drawer__empty-icon">
              <svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" opacity="0.4">
                <circle cx="9" cy="21" r="1"/><circle cx="20" cy="21" r="1"/>
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6"/>
              </svg>
            </div>
            <h3>Your cart is empty</h3>
            <p>Looks like you haven't added anything yet.</p>
            <a class="btn btn-primary" href="/collections/all" data-cart-close>Start Shopping</a>
          </div>`;
            }
        }

        /* ---------- Loading Overlay ---------- */
        _showItemLoading(itemEl) {
            const spinner = document.createElement('div');
            spinner.className = 'cart-item__loading';
            spinner.innerHTML = '<div class="cart-spinner"></div>';
            itemEl.style.position = 'relative';
            itemEl.appendChild(spinner);
        }

        _hideItemLoading(itemEl) {
            const spinner = itemEl.querySelector('.cart-item__loading');
            if (spinner) spinner.remove();
        }

        /* ---------- Listen for external cart:open events ---------- */
        _listenCartEvents() {
            document.addEventListener('cart:refresh', async () => {
                try {
                    const r = await fetch('/cart.js');
                    if (r.ok) {
                        const cart = await r.json();
                        this._updateTotals(cart);
                    }
                } catch { }
            });
        }
    }

    /* ============================================================
       INIT
       ============================================================ */

    let drawer;

    const init = () => {
        drawer = new CartDrawer();
        console.log('[CartDrawer] Initialized');
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
