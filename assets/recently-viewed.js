/**
 * recently-viewed.js
 * Shopify Theme Customization Assignment — Mini Challenge: API Integration
 *
 * Strategy: "Recently Viewed Products" using localStorage
 *
 * How it works:
 *  1. On every product page load, the current product's data is saved into
 *     localStorage (key: "rv_products"), as a JSON array of up to 6 entries.
 *  2. The current product is excluded from the "recently viewed" strip.
 *  3. The strip is rendered on the product page in the #recently-viewed-grid
 *     element injected by main-product-custom.liquid.
 *  4. If the window.productData object isn't available (e.g., not a product
 *     page), the script only renders the strip if past entries exist.
 *  5. Optional: each entry also stores the URL, so clicking takes the user
 *     directly to that product.
 *
 * No Shopify API key required — product data is passed inline via
 * window.productData (set in main-product-custom.liquid).
 */

(function () {
    'use strict';

    const STORAGE_KEY = 'rv_products';
    const MAX_ITEMS = 6;
    const SECTION_ID = 'recently-viewed-section';
    const GRID_ID = 'recently-viewed-grid';

    /* ============================================================
       SAVE CURRENT PRODUCT TO localStorage
       ============================================================ */

    // BUG FIX: format money using Intl.NumberFormat + stored currencyCode
    function formatMoney(priceStr, currencyCode) {
        const n = parseFloat(priceStr);
        if (isNaN(n)) return priceStr;
        try {
            return new Intl.NumberFormat('en-US', { style: 'currency', currency: currencyCode || 'USD' }).format(n);
        } catch {
            return '$' + n.toFixed(2);
        }
    }

    function saveCurrentProduct() {
        const pd = window.productData;
        if (!pd || !pd.id) return;

        const entry = {
            id: pd.id,
            title: pd.title,
            handle: pd.handle,
            image: pd.featuredImage || '',
            price: pd.price || '0.00',
            // BUG FIX: store ISO currency code alongside price so display stays correct
            currencyCode: pd.currencyCode || 'USD',
            url: `/products/${pd.handle}`
        };

        let list = getStoredList();

        // Remove existing entry for this product (dedup)
        list = list.filter(item => item.id !== entry.id);

        // Prepend current product
        list.unshift(entry);

        // Trim to max
        if (list.length > MAX_ITEMS) list = list.slice(0, MAX_ITEMS);

        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
        } catch (e) {
            console.warn('[RecentlyViewed] localStorage write failed:', e);
        }
    }

    /* ============================================================
       GET STORED LIST
       ============================================================ */

    function getStoredList() {
        try {
            return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
        } catch {
            return [];
        }
    }

    /* ============================================================
       RENDER STRIP
       ============================================================ */

    function renderStrip() {
        const section = document.getElementById(SECTION_ID);
        const grid = document.getElementById(GRID_ID);
        if (!section || !grid) return;

        let list = getStoredList();

        // Exclude current product from the strip
        const currentId = window.productData && window.productData.id;
        if (currentId) {
            list = list.filter(item => item.id !== currentId);
        }

        if (list.length === 0) return;

        // Show section
        section.style.display = 'block';

        // Render cards
        grid.innerHTML = list.map(item => `
      <a class="rv-card" href="${escapeHtml(item.url)}" title="${escapeHtml(item.title)}">
        ${item.image
                ? `<img class="rv-card__img" src="${escapeHtml(item.image)}" alt="${escapeHtml(item.title)}" loading="lazy" width="300" height="300">`
                : `<div class="rv-card__img" style="background:var(--color-surface-2); display:flex; align-items:center; justify-content:center; aspect-ratio:1;">
               <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1" opacity="0.3">
                 <rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/>
               </svg>
             </div>`
            }
        <div class="rv-card__info">
          <div class="rv-card__title">${escapeHtml(item.title)}</div>
          <div class="rv-card__price">${escapeHtml(formatMoney(item.price, item.currencyCode))}</div>
        </div>
      </a>
    `).join('');

        // Animate cards in
        const cards = grid.querySelectorAll('.rv-card');
        cards.forEach((card, i) => {
            card.style.opacity = '0';
            card.style.transform = 'translateY(12px)';
            card.style.transition = `opacity 0.4s ease ${i * 60}ms, transform 0.4s ease ${i * 60}ms`;
            requestAnimationFrame(() => requestAnimationFrame(() => {
                card.style.opacity = '1';
                card.style.transform = 'translateY(0)';
            }));
        });
    }

    /* ============================================================
       HELPERS
       ============================================================ */

    function escapeHtml(str) {
        if (!str) return '';
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    /* ============================================================
       INIT
       ============================================================ */

    document.addEventListener('DOMContentLoaded', () => {
        // 1. Always save the current product first (so future pages see it)
        saveCurrentProduct();

        // 2. Render the strip (excluding the current product)
        renderStrip();

        console.log('[RecentlyViewed] Initialized. Items in storage:', getStoredList().length);
    });

})();
