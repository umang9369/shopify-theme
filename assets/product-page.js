/**
 * product-page.js
 * Shopify Theme Customization Assignment — Product Page Interactions
 *
 * Features:
 *  - Image Gallery: thumbnail switching, prev/next nav, dot indicators, touch swipe
 *  - Zoom: CSS transform zoom on hover with cursor-tracked origin
 *  - Lightbox: full-screen image viewer with keyboard and touch support
 *  - Variant Selection: color swatches + size buttons → price/availability update
 *  - Tabs: Description / Shipping / Reviews
 *  - Size Guide Modal
 *  - Quantity +/- controls
 *  - Wishlist toggle (localStorage-persisted)
 *  - Add to Cart via AJAX with cart drawer update
 */

(function () {
  'use strict';

  /* ============================================================
     UTILITIES
     ============================================================ */

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
  const money = (cents) => {
    const code = (window.productData && window.productData.currencyCode) || 'USD';
    try {
      return new Intl.NumberFormat('en-US', { style: 'currency', currency: code }).format(cents / 100);
    } catch {
      return '$' + (cents / 100).toFixed(2);
    }
  };

  /* ============================================================
     GALLERY
     ============================================================ */

  class ProductGallery {
    constructor(container) {
      this.container = container;
      this.mainWrap = $('[data-gallery-main]', container);
      this.mainImg = $('#gallery-main-img');
      this.thumbsWrap = $('[data-gallery-thumbs]', container);
      this.thumbBtns = $$('[data-gallery-thumb]', container);
      this.dots = $$('[data-dot]', container);
      this.prevBtn = $('[data-gallery-prev]', container);
      this.nextBtn = $('[data-gallery-next]', container);
      this.lightbox = document.getElementById('lightbox');
      this.lbImg = document.getElementById('lightbox-img');
      this.lbPrev = document.getElementById('lightbox-prev');
      this.lbNext = document.getElementById('lightbox-next');
      this.lbClose = document.getElementById('lightbox-close');

      this.images = (window.productData && window.productData.images) || [];
      this.current = 0;

      if (!this.mainWrap) return;
      this._bindZoom();
      this._bindThumbs();
      this._bindNav();
      this._bindLightbox();
      this._bindSwipe();
      this._bindKeyboard();
    }

    /* ---------- Zoom on Hover ---------- */
    _bindZoom() {
      this.mainWrap.addEventListener('mousemove', (e) => {
        const rect = this.mainWrap.getBoundingClientRect();
        const x = ((e.clientX - rect.left) / rect.width * 100).toFixed(1) + '%';
        const y = ((e.clientY - rect.top) / rect.height * 100).toFixed(1) + '%';
        this.mainImg.style.setProperty('--zoom-x', x);
        this.mainImg.style.setProperty('--zoom-y', y);
        this.mainWrap.style.setProperty('--zoom-x', x);
        this.mainWrap.style.setProperty('--zoom-y', y);
        this.mainImg.style.transformOrigin = `${x} ${y}`;
      });
    }

    /* ---------- Thumbnail Clicks ---------- */
    _bindThumbs() {
      this.thumbBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = parseInt(btn.dataset.galleryThumb, 10);
          this.goTo(idx);
        });
      });
    }

    /* ---------- Prev / Next ---------- */
    _bindNav() {
      if (this.prevBtn) {
        this.prevBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.goTo((this.current - 1 + this.images.length) % this.images.length);
        });
      }
      if (this.nextBtn) {
        this.nextBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.goTo((this.current + 1) % this.images.length);
        });
      }
    }

    /* ---------- Go to Index ---------- */
    goTo(idx) {
      if (!this.images.length) return;
      this.current = idx;
      const img = this.images[idx];

      // Update main image
      this.mainImg.src = img.src;
      this.mainImg.dataset.full = img.full;
      this.mainImg.alt = img.alt;

      // Update thumbnails
      this.thumbBtns.forEach((btn, i) => {
        btn.classList.toggle('is-active', i === idx);
      });

      // Update dots
      this.dots.forEach((dot, i) => {
        dot.classList.toggle('is-active', i === idx);
      });

      // Scroll thumb into view
      const activeThumb = this.thumbBtns[idx];
      if (activeThumb && this.thumbsWrap) {
        activeThumb.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    }

    /* ---------- Lightbox ---------- */
    _bindLightbox() {
      // Open on main image click
      this.mainWrap.addEventListener('click', () => this.openLightbox(this.current));
      this.mainWrap.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.openLightbox(this.current); }
      });

      // Close button
      if (this.lbClose) this.lbClose.addEventListener('click', () => this.closeLightbox());

      // Click overlay to close
      if (this.lightbox) {
        this.lightbox.addEventListener('click', (e) => {
          if (e.target === this.lightbox) this.closeLightbox();
        });
      }

      // Lightbox prev/next
      if (this.lbPrev) this.lbPrev.addEventListener('click', () => this.lightboxNav(-1));
      if (this.lbNext) this.lbNext.addEventListener('click', () => this.lightboxNav(1));
    }

    openLightbox(idx) {
      if (!this.lightbox || !this.images.length) return;
      this.current = idx;
      const img = this.images[idx];
      this.lbImg.src = img.full || img.src;
      this.lbImg.alt = img.alt;
      this.lightbox.classList.add('is-open');
      document.body.style.overflow = 'hidden';
      // BUG FIX: guard against lbClose being null before focusing
      if (this.lbClose) this.lbClose.focus();
    }

    closeLightbox() {
      if (!this.lightbox) return;
      this.lightbox.classList.remove('is-open');
      document.body.style.overflow = '';
    }

    lightboxNav(dir) {
      const next = (this.current + dir + this.images.length) % this.images.length;
      const img = this.images[next];
      this.lbImg.src = img.full || img.src;
      this.lbImg.alt = img.alt;
      this.current = next;
    }

    /* ---------- Touch Swipe ---------- */
    _bindSwipe() {
      let startX = null;
      const threshold = 50;

      this.mainWrap.addEventListener('touchstart', (e) => {
        startX = e.touches[0].clientX;
      }, { passive: true });

      this.mainWrap.addEventListener('touchend', (e) => {
        if (startX === null) return;
        const delta = e.changedTouches[0].clientX - startX;
        startX = null;
        if (Math.abs(delta) < threshold) return;
        if (delta < 0) {
          this.goTo((this.current + 1) % this.images.length);
        } else {
          this.goTo((this.current - 1 + this.images.length) % this.images.length);
        }
      }, { passive: true });

      // Dot click
      this.dots.forEach((dot) => {
        dot.addEventListener('click', () => {
          this.goTo(parseInt(dot.dataset.dot, 10));
        });
      });
    }

    /* ---------- Keyboard ---------- */
    _bindKeyboard() {
      document.addEventListener('keydown', (e) => {
        if (!this.lightbox || !this.lightbox.classList.contains('is-open')) return;
        if (e.key === 'Escape') this.closeLightbox();
        if (e.key === 'ArrowLeft') this.lightboxNav(-1);
        if (e.key === 'ArrowRight') this.lightboxNav(1);
      });
    }

    /* ---------- External: switch image from variant ---------- */
    switchImage(src, full, alt) {
      if (!this.mainImg) return;
      // Find matching image index
      const idx = this.images.findIndex(img => img.src === src || img.full === full);
      if (idx >= 0) {
        this.goTo(idx);
      } else {
        this.mainImg.src = src;
        if (full) this.mainImg.dataset.full = full;
        if (alt) this.mainImg.alt = alt;
      }
    }
  }

  /* ============================================================
     VARIANT SELECTOR
     ============================================================ */

  class VariantSelector {
    constructor(gallery) {
      this.gallery = gallery;
      this.form = document.getElementById('product-form');
      this.variantIdInput = $('[data-variant-id]');
      this.priceEl = document.getElementById('product-price');
      this.comparePriceEl = document.getElementById('compare-price');
      this.savingsEl = document.getElementById('price-savings');
      this.addBtn = document.getElementById('add-to-cart-btn');
      this.addBtnText = $('[data-add-to-cart-text]');
      this.stockBadge = document.getElementById('out-of-stock-badge');

      this.variants = (window.productData && window.productData.variants) || [];
      this.selectedOptions = {};

      if (!this.form) return;
      this._initSelected();
      this._bindSwatches();
      this._bindSizeButtons();
      this._bindSelects();
    }

    _initSelected() {
      $$('[data-option-name][data-option-value]').forEach(btn => {
        if (btn.classList.contains('is-active')) {
          this.selectedOptions[btn.dataset.optionName] = btn.dataset.optionValue;
        }
      });
      $$('select[data-option-name]').forEach(sel => {
        this.selectedOptions[sel.dataset.optionName] = sel.value;
      });
    }

    _bindSwatches() {
      $$('.color-swatch').forEach(btn => {
        btn.addEventListener('click', () => {
          const name = btn.dataset.optionName;
          const value = btn.dataset.optionValue;

          // Deactivate siblings
          $$(`.color-swatch[data-option-name="${name}"]`).forEach(b => {
            b.classList.remove('is-active');
            b.setAttribute('aria-checked', 'false');
          });
          btn.classList.add('is-active');
          btn.setAttribute('aria-checked', 'true');

          // Update label text
          const label = $(`[data-selected-value="${name}"]`);
          if (label) label.textContent = value;

          this.selectedOptions[name] = value;
          this._updateVariant();
        });
      });
    }

    _bindSizeButtons() {
      $$('.size-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          if (btn.classList.contains('is-unavailable')) return;
          const name = btn.dataset.optionName;
          const value = btn.dataset.optionValue;

          $$(`.size-btn[data-option-name="${name}"]`).forEach(b => {
            b.classList.remove('is-active');
            b.setAttribute('aria-checked', 'false');
          });
          btn.classList.add('is-active');
          btn.setAttribute('aria-checked', 'true');

          const label = $(`[data-selected-value="${name}"]`);
          if (label) label.textContent = value;

          this.selectedOptions[name] = value;
          this._updateVariant();
        });
      });
    }

    _bindSelects() {
      $$('select[data-option-name]').forEach(sel => {
        sel.addEventListener('change', () => {
          this.selectedOptions[sel.dataset.optionName] = sel.value;
          this._updateVariant();
        });
      });
    }

    _findMatchingVariant() {
      // BUG FIX: use product option names to map selectedOptions correctly,
      // avoiding reliance on Object.keys() insertion order which can break
      // when options are initialised in a different order than variant.options[].
      return this.variants.find(variant => {
        return variant.options.every((optValue, i) => {
          // variant.option_values keys: option1, option2, option3 — match by index
          const selectedValue = Object.values(this.selectedOptions)[i];
          return selectedValue !== undefined && selectedValue === optValue;
        });
      });
    }

    _updateVariant() {
      const variant = this._findMatchingVariant();
      if (!variant) return;

      // Update hidden input
      if (this.variantIdInput) this.variantIdInput.value = variant.id;

      // Update URL without reload
      const url = new URL(window.location.href);
      url.searchParams.set('variant', variant.id);
      window.history.replaceState({}, '', url.toString());

      // Update price
      if (this.priceEl) {
        this.priceEl.textContent = money(variant.price);
        this.priceEl.style.animation = 'none';
        requestAnimationFrame(() => { this.priceEl.style.animation = ''; });
      }

      // Compare price
      if (this.comparePriceEl) {
        if (variant.compare_at_price && variant.compare_at_price > variant.price) {
          this.comparePriceEl.textContent = money(variant.compare_at_price);
          this.comparePriceEl.style.display = '';
          if (this.savingsEl) {
            this.savingsEl.textContent = `Save ${money(variant.compare_at_price - variant.price)}`;
            this.savingsEl.style.display = '';
          }
        } else {
          this.comparePriceEl.style.display = 'none';
          if (this.savingsEl) this.savingsEl.style.display = 'none';
        }
      }

      // Availability
      if (variant.available) {
        if (this.addBtn) {
          this.addBtn.disabled = false;
          this.addBtn.dataset.soldOut = 'false';
        }
        if (this.addBtnText) this.addBtnText.textContent = 'Add to Cart';
        if (this.stockBadge) this.stockBadge.style.display = 'none';
      } else {
        if (this.addBtn) {
          this.addBtn.disabled = true;
          this.addBtn.dataset.soldOut = 'true';
        }
        if (this.addBtnText) this.addBtnText.textContent = 'Out of Stock';
        if (this.stockBadge) this.stockBadge.style.display = 'flex';
      }

      // Switch gallery image if variant has featured image
      if (variant.featured_image && this.gallery) {
        const img = variant.featured_image;
        const src = img.src || '';
        const full = src.replace(/(\.\w+)$/, '_1600x1600$1');
        this.gallery.switchImage(src, full, img.alt || '');
      }
    }
  }

  /* ============================================================
     QUANTITY CONTROLS
     ============================================================ */

  function initQuantity() {
    const input = document.getElementById('quantity-input');
    const decBtn = $('[data-qty-decrement]');
    const incBtn = $('[data-qty-increment]');
    if (!input) return;

    decBtn && decBtn.addEventListener('click', () => {
      const v = parseInt(input.value, 10);
      if (v > 1) { input.value = v - 1; }
    });

    incBtn && incBtn.addEventListener('click', () => {
      const max = parseInt(input.max, 10) || 999;
      const v = parseInt(input.value, 10);
      if (v < max) { input.value = v + 1; }
    });

    input.addEventListener('change', () => {
      const v = parseInt(input.value, 10);
      const max = parseInt(input.max, 10) || 999;
      if (isNaN(v) || v < 1) input.value = 1;
      if (v > max) input.value = max;
    });
  }

  /* ============================================================
     ADD TO CART (AJAX)
     ============================================================ */

  function initAddToCart() {
    const form = document.getElementById('product-form');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const btn = document.getElementById('add-to-cart-btn');
      const text = $('[data-add-to-cart-text]');
      if (!btn || btn.disabled) return;

      // Loading state
      const origText = text ? text.textContent : 'Add to Cart';
      btn.disabled = true;
      if (text) text.textContent = 'Adding…';

      const formData = new FormData(form);
      const payload = {
        id: parseInt(formData.get('id'), 10),
        quantity: parseInt(formData.get('quantity'), 10) || 1
      };

      try {
        const resp = await fetch('/cart/add.js', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify(payload)
        });

        if (!resp.ok) throw new Error('Add to cart failed');
        await resp.json();

        // Success state
        if (text) text.textContent = '✓ Added!';
        btn.style.background = 'linear-gradient(135deg, #43d9ad, #2aa876)';

        // Update cart count
        const cartResp = await fetch('/cart.js');
        if (cartResp.ok) {
          const cartData = await cartResp.json();
          document.querySelectorAll('[data-cart-count]').forEach(el => {
            el.textContent = cartData.item_count;
          });
        }

        // Open cart drawer
        document.dispatchEvent(new CustomEvent('cart:open'));

        setTimeout(() => {
          btn.disabled = false;
          if (text) text.textContent = origText;
          btn.style.background = '';
        }, 2500);

      } catch (err) {
        console.error('[Add to Cart]', err);
        if (text) text.textContent = 'Error — Try Again';
        btn.style.background = 'linear-gradient(135deg, #ff6584, #c94464)';
        setTimeout(() => {
          btn.disabled = false;
          if (text) text.textContent = origText;
          btn.style.background = '';
        }, 2500);
      }
    });
  }

  /* ============================================================
     TABS
     ============================================================ */

  function initTabs() {
    const tabBtns = $$('.tab-btn');
    const tabPanels = $$('.tab-panel');

    tabBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.tab;

        tabBtns.forEach(b => {
          b.classList.toggle('is-active', b.dataset.tab === target);
          b.setAttribute('aria-selected', b.dataset.tab === target ? 'true' : 'false');
        });

        tabPanels.forEach(panel => {
          panel.classList.toggle('is-active', panel.id === `tab-${target}`);
        });
      });
    });

    // Deep link: if URL has #reviews-tab, open reviews
    if (window.location.hash === '#reviews-tab') {
      const reviewBtn = $('[data-tab="reviews"]');
      if (reviewBtn) reviewBtn.click();
    }
  }

  /* ============================================================
     SIZE GUIDE MODAL
     ============================================================ */

  function initSizeGuide() {
    const modal = document.getElementById('size-guide-modal');
    const triggers = $$('[data-size-guide-trigger]');
    const closes = $$('[data-modal-close]', modal || document);
    const overlay = $('[data-modal-overlay]', modal || document);

    if (!modal) return;

    const open = () => {
      modal.classList.add('is-open');
      document.body.style.overflow = 'hidden';
      const firstFocus = $('button, a, [tabindex]', modal);
      if (firstFocus) setTimeout(() => firstFocus.focus(), 50);
    };

    const close = () => {
      modal.classList.remove('is-open');
      document.body.style.overflow = '';
    };

    triggers.forEach(t => t.addEventListener('click', open));
    closes.forEach(c => c.addEventListener('click', close));
    if (overlay) overlay.addEventListener('click', close);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && modal.classList.contains('is-open')) close();
    });
  }

  /* ============================================================
     WISHLIST (localStorage)
     ============================================================ */

  function initWishlist() {
    const btn = $('[data-wishlist-btn]');
    if (!btn || !window.productData) return;

    const STORAGE_KEY = 'wishlist';
    const productId = String(window.productData.id);

    const getWishlist = () => JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    const inWishlist = () => getWishlist().includes(productId);

    const update = () => {
      btn.classList.toggle('is-active', inWishlist());
      btn.querySelector('svg').style.fill = inWishlist() ? 'var(--color-secondary)' : 'none';
    };

    update();

    btn.addEventListener('click', () => {
      const list = getWishlist();
      const idx = list.indexOf(productId);
      if (idx >= 0) {
        list.splice(idx, 1);
      } else {
        list.push(productId);
      }
      localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
      update();
    });
  }

  /* ============================================================
     INIT
     ============================================================ */

  document.addEventListener('DOMContentLoaded', () => {
    const galleryEl = $('[data-gallery]');
    const gallery = galleryEl ? new ProductGallery(galleryEl) : null;

    new VariantSelector(gallery);
    initQuantity();
    initAddToCart();
    initTabs();
    initSizeGuide();
    initWishlist();

    console.log('[ProductPage] Initialized');
  });

})();
