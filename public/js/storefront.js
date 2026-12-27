// Fluffoo Storefront Interactive Client (Cart, Checkout, Manual Online Payment Proof, WhatsApp)

let cart = JSON.parse(localStorage.getItem('fluffoo_cart') || '[]');
let wishlist = JSON.parse(localStorage.getItem('fluffoo_wishlist') || '[]');
let catalogProducts = [];
let deliveryZones = [];
let storeSettings = {};
let appliedCoupon = null;

function initGlobalSparkleTrail() {
  if (typeof window === 'undefined' || !window.matchMedia('(pointer: fine)').matches) return;
  let lastT = 0;
  const sparks = ['✨', '💛', '💖', '🌟'];
  document.addEventListener('pointermove', e => {
    const now = Date.now();
    if (now - lastT < 90) return;
    lastT = now;
    const el = document.createElement('span');
    el.className = 'hero-sparkle';
    el.textContent = sparks[Math.floor(Math.random() * sparks.length)];
    el.style.left = `${e.clientX}px`;
    el.style.top = `${e.clientY}px`;
    el.style.setProperty('--tx', `${Math.round((Math.random() - 0.5) * 32)}px`);
    el.style.setProperty('--ty', `${-22 - Math.round(Math.random() * 24)}px`);
    el.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 40)}deg`);
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 700);
  }, { passive: true });
}

// Initialize on page load
document.addEventListener('DOMContentLoaded', async () => {
  initGlobalSparkleTrail();
  await fetchInitialData();
  updateHeaderCart();
  updateHeaderWishlist();
  setupProductCardListeners();
});

async function fetchInitialData() {
  try {
    const [prodRes, zonesRes, setRes] = await Promise.all([
      fetch('/api/v1/products'),
      fetch('/api/v1/shipping/zones'),
      fetch('/api/v1/settings')
    ]);

    const prodData = await prodRes.json();
    if (prodData.success) {
      catalogProducts = prodData.products;
      renderCatalogGrid();
    }

    const zonesData = await zonesRes.json();
    if (zonesData.success) {
      deliveryZones = zonesData.zones;
      populateCitySelect();
    }

    const setData = await setRes.json();
    if (setData.success) {
      storeSettings = setData.settings;
      populateBankInstructions();
    }
  } catch (err) {
    console.error('Error loading initial storefront data:', err);
  }
}

function triggerBadgePop(el) {
  if (!el) return;
  el.classList.remove('badge-pop');
  void el.offsetWidth;
  el.classList.add('badge-pop');
}
window.triggerBadgePop = triggerBadgePop;

function updateHeaderCart(animateBadge = false) {
  const countEl = document.getElementById('headerCartCount');
  const totalEl = document.getElementById('headerCartTotal');
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);
  const total = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

  if (countEl) {
    countEl.textContent = `${count} items`;
    if (animateBadge) triggerBadgePop(countEl);
  }
  if (totalEl) totalEl.textContent = `Rs. ${total.toLocaleString()}`;

  localStorage.setItem('fluffoo_cart', JSON.stringify(cart));
}

function addToBag(productName, customPrice, customImg) {
  // Find in catalog or build default
  const catalogItem = catalogProducts.find(p => p.name.toLowerCase().includes(productName.toLowerCase()) || productName.toLowerCase().includes(p.name.toLowerCase()));

  const id = catalogItem ? catalogItem.id : 1;
  const name = catalogItem ? catalogItem.name : productName;
  const price = customPrice || (catalogItem ? (catalogItem.sale_price || catalogItem.regular_price) : 2850);
  const img = customImg || (catalogItem ? catalogItem.featured_image : '');
  const sku = catalogItem ? catalogItem.sku : 'FLF-GEN-01';

  const existingIndex = cart.findIndex(item => item.product_id === id && (!item.variation_id));

  if (existingIndex > -1) {
    cart[existingIndex].quantity += 1;
  } else {
    cart.push({
      product_id: id,
      name,
      price,
      image_url: img,
      sku,
      quantity: 1
    });
  }

  updateHeaderCart(true);
  showToast(`${name} added to your cuddle bag!`);
}

function spawnCuddleBurst(targetEl, emojis = ['💛', '✨', '💖', '🧸']) {
  if (typeof window === 'undefined' || !targetEl || !targetEl.getBoundingClientRect) return;
  const rect = targetEl.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  for (let i = 0; i < 8; i++) {
    const span = document.createElement('span');
    span.className = 'cuddle-burst-particle';
    span.textContent = emojis[i % emojis.length];
    const angle = (-Math.PI * 0.85) + (i / 7) * (Math.PI * 0.7);
    const dist = 42 + Math.random() * 34;
    span.style.left = `${cx}px`;
    span.style.top = `${cy}px`;
    span.style.setProperty('--tx', `${Math.cos(angle) * dist}px`);
    span.style.setProperty('--ty', `${Math.sin(angle) * dist - 14}px`);
    span.style.setProperty('--rot', `${Math.round((Math.random() - 0.5) * 50)}deg`);
    document.body.appendChild(span);
    setTimeout(() => span.remove(), 750);
  }
}

function addToBagById(productId) {
  const item = catalogProducts.find(p => p.id === productId);
  if (!item) return;
  if (window.event && window.event.currentTarget) {
    spawnCuddleBurst(window.event.currentTarget, ['💛', '✨', '🛍️', '🧸']);
  }
  const price = item.sale_price || item.regular_price;
  const existingIndex = cart.findIndex(c => c.product_id === item.id && (!c.variation_id));
  if (existingIndex > -1) {
    cart[existingIndex].quantity += 1;
  } else {
    cart.push({
      product_id: item.id,
      name: item.name,
      price: price,
      image_url: item.featured_image || '',
      sku: item.sku,
      quantity: 1
    });
  }
  updateHeaderCart(true);
  showToast(`${item.name} added to your cuddle bag!`);
}

let showAllMobileProducts = false;

function toggleShowAllMobileProducts() {
  showAllMobileProducts = !showAllMobileProducts;
  renderCatalogGrid();
  if (!showAllMobileProducts) {
    const grid = document.getElementById('productGrid');
    if (grid) grid.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function renderCatalogGrid(productsToRender, filterLabel) {
  const grid = document.getElementById('productGrid');
  if (!grid || !catalogProducts.length) return;

  const existingNotice = document.getElementById('searchResultsNotice');
  if (existingNotice) existingNotice.remove();
  const existingShowAll = document.getElementById('mobileShowAllWrap');
  if (existingShowAll) existingShowAll.remove();

  let displayProducts = Array.isArray(productsToRender) ? productsToRender : catalogProducts;
  let activeLabel = filterLabel || '';

  if (!Array.isArray(productsToRender)) {
    const urlParams = new URLSearchParams(window.location.search);
    const searchQuery = (urlParams.get('search') || '').trim();
    if (searchQuery) {
      displayProducts = filterProductsByQuery(searchQuery);
      activeLabel = `Search: "${searchQuery}"`;
      const desktopInput = document.getElementById('headerSearchInput');
      const mobileInput = document.getElementById('mobileSearchInput');
      if (desktopInput) desktopInput.value = searchQuery;
      if (mobileInput) mobileInput.value = searchQuery;
      setTimeout(() => grid.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    }
  }

  if (activeLabel) {
    const notice = document.createElement('div');
    notice.id = 'searchResultsNotice';
    notice.className = 'col-span-full flex items-center justify-between bg-butter-light/80 border border-butter rounded-2xl px-4 py-3 mb-2 text-sm text-cocoa';
    const safeLabel = activeLabel.replace(/[<>&"]/g, '');
    notice.innerHTML = `<span>Showing <strong>${displayProducts.length}</strong> cuddle buddy item(s) — <strong>${safeLabel}</strong></span><button type="button" onclick="resetCatalogFilter()" class="text-xs font-bold text-pink-accent hover:underline">Show all</button>`;
    grid.parentNode.insertBefore(notice, grid);
  }

  if (!displayProducts.length) {
    grid.innerHTML = `<div class="col-span-full text-center py-12 text-charcoal text-sm">No cuddle buddies matched your filter. <button type="button" onclick="resetCatalogFilter()" class="text-pink-accent font-bold hover:underline">View all products</button></div>`;
    return;
  }

  const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
  const isShopPage = typeof window !== 'undefined' && window.location.pathname.startsWith('/shop');
  const homeLimit = isMobile ? 4 : 8;
  const shouldCapHome = !isShopPage && !activeLabel && displayProducts.length > homeLimit;
  const productsToShow = shouldCapHome ? displayProducts.slice(0, homeLimit) : displayProducts;

  grid.innerHTML = productsToShow.map((p, idx) => {
    let cat = 'fluffoo';
    const nameLower = p.name.toLowerCase();
    const slugLower = p.slug.toLowerCase();
    if (nameLower.includes('bunny') || slugLower.includes('bunny')) cat = 'bunny';
    else if (nameLower.includes('giant') || nameLower.includes('long') || nameLower.includes('50cm') || nameLower.includes('55cm') || nameLower.includes('pillow')) cat = 'giant';
    else if (nameLower.includes('sleep') || nameLower.includes('warm') || nameLower.includes('pouch')) cat = 'sleepies';

    const topBadge = p.discount_percentage > 0
      ? `<span class="absolute top-2 left-2 md:top-3 md:left-3 bg-pink-accent/95 text-white text-[10px] md:text-xs px-2 md:px-2.5 py-0.5 rounded-full font-bold shadow-xs">Save ${p.discount_percentage}%</span>`
      : (p.is_featured
        ? `<span class="absolute top-2 left-2 md:top-3 md:left-3 bg-sunshine/95 text-cocoa text-[10px] md:text-xs px-2 md:px-2.5 py-0.5 rounded-full font-bold shadow-xs">Featured</span>`
        : '');

    const activePrice = (p.sale_price || p.regular_price).toLocaleString();
    const regularPriceHtml = p.sale_price && p.sale_price < p.regular_price
      ? `<span class="text-xs md:text-sm text-charcoal/55 line-through tabular-nums whitespace-nowrap">Rs. ${p.regular_price.toLocaleString()}</span>`
      : '';

    return `
      <div class="product-card card-pop-in group relative hover:z-20 bg-white rounded-2xl md:rounded-3xl p-2.5 md:p-4 shadow-xs hover:-translate-y-2.5 border border-butter/50 hover:border-sunshine hover:shadow-[0_20px_44px_rgba(255,213,42,0.28)] transition-[transform,box-shadow,border-color] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] flex flex-col justify-between min-w-0" style="animation-delay: ${Math.min(idx, 8) * 65}ms" data-category="${cat}">
        <div class="min-w-0">
          <a href="/product/${p.slug}" class="block relative w-full aspect-square md:aspect-[4/5] rounded-xl md:rounded-2xl bg-butter-light/50 overflow-visible mb-2.5 md:mb-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sunshine">
            <img class="w-full h-full object-cover rounded-xl md:rounded-2xl group-hover:scale-110 group-hover:-translate-y-3 group-hover:shadow-[0_20px_38px_rgba(81,53,38,0.22)] transition-[transform,box-shadow] duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)]" src="${p.featured_image || ''}" alt="${p.name}" width="400" height="500">
            ${topBadge}
            <button type="button" data-wishlist-id="${p.id}" aria-label="Save to wishlist" class="absolute top-2 right-2 md:top-3 md:right-3 z-10 w-9 h-9 min-w-[36px] min-h-[36px] rounded-full ${isWishlisted(p.id) ? 'bg-pink-accent text-white shadow-sm' : 'bg-white/90 hover:bg-white text-pink-accent'} hover:scale-110 active:scale-[0.98] flex items-center justify-center transition-[transform,background-color,color] duration-200 shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sunshine" onclick="event.preventDefault(); event.stopPropagation(); toggleWishlist(this, ${p.id})">
              <span class="material-symbols-outlined text-base md:text-lg" style="font-variation-settings: 'FILL' ${isWishlisted(p.id) ? 1 : 0};">favorite</span>
            </button>
          </a>
          <span class="block text-[11px] md:text-xs font-semibold text-charcoal/70 mb-0.5 md:mb-1 truncate">${p.category_name || 'Plush Cuddle'}</span>
          <a href="/product/${p.slug}" class="block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sunshine rounded">
            <h3 class="text-sm md:text-base lg:text-[17px] font-display font-bold leading-snug text-cocoa group-hover:text-pink-accent transition-colors line-clamp-2 min-h-[2.5rem]">${p.name}</h3>
          </a>
        </div>
        <div class="mt-2.5 md:mt-4 pt-2.5 md:pt-3.5 border-t border-butter/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0">
          <div class="flex items-baseline sm:flex-col gap-1.5 sm:gap-0 min-w-0">
            <span class="text-base md:text-lg lg:text-xl font-bold text-cocoa leading-tight tabular-nums whitespace-nowrap">Rs. ${activePrice}</span>
            ${regularPriceHtml}
          </div>
          <button type="button" class="w-full sm:w-auto justify-center min-h-[44px] py-2.5 px-3 md:py-3 md:px-4 rounded-full bg-sunshine hover:bg-sunshine-hover text-cocoa font-bold text-xs md:text-sm flex items-center gap-1.5 shadow-xs transition-[transform,background-color] duration-200 active:scale-[0.98] border border-sunshine-hover/70 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sunshine" onclick="addToBagById(${p.id})">
            <span class="material-symbols-outlined text-sm md:text-base">add_shopping_cart</span>
            <span>Add to Bag</span>
          </button>
        </div>
      </div>
    `;
  }).join('');

  if (shouldCapHome) {
    const wrap = document.createElement('div');
    wrap.id = 'mobileShowAllWrap';
    wrap.className = 'mt-8 text-center';
    wrap.innerHTML = `<a href="/shop" class="inline-flex items-center gap-2 px-7 py-3.5 rounded-full bg-sunshine hover:bg-sunshine-hover text-cocoa font-bold text-sm shadow-sm border border-sunshine-hover active:scale-[0.98] transition-[transform,background-color] duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sunshine"><span>Explore All Plushies</span><span class="material-symbols-outlined text-base">arrow_forward</span></a>`;
    grid.parentNode.insertBefore(wrap, grid.nextSibling);
  }
}

function filterProductsByQuery(query) {
  const q = (query || '').trim().toLowerCase();
  if (!q) return catalogProducts;
  return catalogProducts.filter(p =>
    (p.name && p.name.toLowerCase().includes(q)) ||
    (p.short_description && p.short_description.toLowerCase().includes(q)) ||
    (p.category_name && p.category_name.toLowerCase().includes(q)) ||
    (p.slug && p.slug.toLowerCase().includes(q)) ||
    (p.sku && p.sku.toLowerCase().includes(q))
  );
}

function resetCatalogFilter() {
  const desktopInput = document.getElementById('headerSearchInput');
  const mobileInput = document.getElementById('mobileSearchInput');
  if (desktopInput) desktopInput.value = '';
  if (mobileInput) mobileInput.value = '';
  const allTab = document.querySelector('.product-tab');
  if (allTab && typeof filterProducts === 'function') {
    filterProducts('all', allTab);
  }
  renderCatalogGrid(catalogProducts, '');
}

function handleSearchInput(value) {
  const desktopInput = document.getElementById('headerSearchInput');
  const mobileInput = document.getElementById('mobileSearchInput');
  if (desktopInput && desktopInput.value !== value) desktopInput.value = value;
  if (mobileInput && mobileInput.value !== value) mobileInput.value = value;

  const trimmed = (value || '').trim();
  if (!trimmed) {
    renderCatalogGrid(catalogProducts, '');
    return;
  }
  const matches = filterProductsByQuery(trimmed);
  renderCatalogGrid(matches, `Search: "${trimmed}"`);
}

function handleSearchSubmit(isMobile) {
  const input = document.getElementById(isMobile ? 'mobileSearchInput' : 'headerSearchInput');
  const val = input ? input.value : '';
  handleSearchInput(val);
  const shopSection = document.getElementById('shop-section');
  if (shopSection) {
    shopSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function setActiveTopNav(dataPath) {
  const nav = document.getElementById('topMainNav');
  if (!nav) return;
  nav.querySelectorAll('a[data-path]').forEach(link => {
    const isActive = link.dataset.path === dataPath;
    const dot = link.querySelector('.nav-active-dot');
    if (isActive) {
      link.setAttribute('aria-current', 'page');
      link.className = 'px-space-md py-1.5 whitespace-nowrap transition-colors bg-sunshine text-cocoa font-bold rounded-full shadow-sm flex items-center gap-1.5';
      if (!dot) {
        const dotEl = document.createElement('span');
        dotEl.className = 'nav-active-dot w-1.5 h-1.5 rounded-full bg-pink-accent inline-block';
        link.appendChild(dotEl);
      }
    } else {
      link.removeAttribute('aria-current');
      link.className = 'px-space-md py-1.5 text-charcoal hover:text-cocoa hover:bg-butter-light font-label-lg text-label-lg whitespace-nowrap rounded-full transition-colors';
      if (dot) dot.remove();
    }
  });
}

function scrollToSectionId(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function matchesPlacementTag(p, tag) {
  const q = (tag || '').toLowerCase();
  if (!q) return false;
  const placement = (p.specifications && p.specifications.placement) || {};
  const secs = Array.isArray(placement.sections) ? placement.sections.map(s => String(s).toLowerCase()) : [];
  const cats = Array.isArray(placement.categories) ? placement.categories.map(c => String(c).toLowerCase()) : [];
  const sizes = Array.isArray(placement.sizes) ? placement.sizes.map(sz => String(sz).toLowerCase()) : [];
  const catSlug = (p.category_slug || '').toLowerCase();

  if (placement.character && placement.character.toLowerCase() === q) return true;
  if (secs.includes(q) || cats.includes(q) || sizes.includes(q) || catSlug === q) return true;
  if (placement.size_tier && placement.size_tier.toLowerCase() === q) return true;
  if (q === 'for-her-him' && (secs.includes('for-her') || secs.includes('for-him') || cats.includes('for-her') || cats.includes('for-him'))) return true;
  if (q === 'bestsellers' && Boolean(p.is_featured)) return true;
  if (q === 'sale' && (Number(p.discount_percentage) > 0 || (p.sale_price && p.sale_price < p.regular_price))) return true;
  return false;
}

function filterCatalogByKeyword(keyword) {
  const q = (keyword || '').trim().toLowerCase();
  if (!q) {
    resetCatalogFilter();
    return;
  }
  const matches = catalogProducts.filter(p => {
    if (matchesPlacementTag(p, q)) return true;
    const haystack = `${p.name || ''} ${p.short_description || ''} ${p.category_name || ''} ${p.slug || ''}`.toLowerCase();
    return haystack.includes(q);
  });
  renderCatalogGrid(matches.length ? matches : catalogProducts, matches.length ? keyword : '');
  scrollToSectionId('shop-section');
  if (typeof showToast === 'function') showToast(`Showing ${keyword} Collection`);
}

function handleNavAction(event, action) {
  if (event) event.preventDefault();
  setActiveTopNav(action);

  if (action === 'home') {
    resetCatalogFilter();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    return;
  }
  if (action === 'shop-all') {
    if (!window.location.pathname.startsWith('/shop')) {
      window.location.href = '/shop';
      return;
    }
    resetCatalogFilter();
    scrollToSectionId('shop-section');
    return;
  }
  if (action === 'shop-by-size') {
    scrollToSectionId('size-guide-section');
    return;
  }
  if (action === 'collections') {
    scrollToSectionId('character-section');
    return;
  }
  if (action === 'soft-plush-gifts') {
    const matches = catalogProducts.filter(p => {
      if (matchesPlacementTag(p, 'soft-plush-gifts')) return true;
      const text = `${p.name || ''} ${p.short_description || ''} ${p.category_name || ''}`.toLowerCase();
      return text.includes('plush') || text.includes('gift') || text.includes('hoodie') || text.includes('bunny');
    });
    renderCatalogGrid(matches.length ? matches : catalogProducts, 'Soft Plush & Gifts');
    scrollToSectionId('shop-section');
    return;
  }
  if (action === 'for-kids') {
    const matches = catalogProducts.filter(p => {
      if (matchesPlacementTag(p, 'for-kids')) return true;
      const text = `${p.name || ''} ${p.short_description || ''} ${p.category_name || ''}`.toLowerCase();
      return text.includes('bunny') || text.includes('panda') || text.includes('cow') || text.includes('dino') || text.includes('pikachu') || text.includes('stitch') || text.includes('bear');
    });
    renderCatalogGrid(matches.length ? matches : catalogProducts, 'For Kids');
    scrollToSectionId('shop-section');
    return;
  }
  if (action === 'for-her-him') {
    const matches = catalogProducts.filter(p => {
      if (matchesPlacementTag(p, 'for-her-him')) return true;
      const text = `${p.name || ''} ${p.short_description || ''} ${p.category_name || ''}`.toLowerCase();
      return text.includes('giant') || text.includes('hoodie') || text.includes('custom') || text.includes('bear') || text.includes('lotso') || text.includes('capybara') || text.includes('warm');
    });
    renderCatalogGrid(matches.length ? matches : catalogProducts, 'For Her & Him');
    scrollToSectionId('shop-section');
    return;
  }
  if (action === 'new-arrivals') {
    const tagged = catalogProducts.filter(p => matchesPlacementTag(p, 'new-arrivals'));
    const newest = tagged.length ? tagged : [...catalogProducts].sort((a, b) => (b.id || 0) - (a.id || 0)).slice(0, 8);
    renderCatalogGrid(newest, 'New Arrivals');
    scrollToSectionId('shop-section');
    return;
  }
  if (action === 'contact-us') {
    scrollToSectionId('contact-footer');
  }
}

window.handleSearchInput = handleSearchInput;
window.handleSearchSubmit = handleSearchSubmit;
window.handleNavAction = handleNavAction;
window.resetCatalogFilter = resetCatalogFilter;
window.filterCatalogByKeyword = filterCatalogByKeyword;

function setupProductCardListeners() {
  // Setup dynamic listeners
  console.log('Fluffoo Storefront dynamic cart ready.');
}

function openCartDrawer(e) {
  if (e) e.preventDefault();
  renderCartDrawer();
  document.getElementById('cartDrawer').classList.remove('translate-x-full');
  document.getElementById('cartDrawerBackdrop').classList.remove('hidden');
}

function closeCartDrawer() {
  document.getElementById('cartDrawer').classList.add('translate-x-full');
  document.getElementById('cartDrawerBackdrop').classList.add('hidden');
}

function renderCartDrawer() {
  const container = document.getElementById('cartDrawerItems');
  const subtotalEl = document.getElementById('drawerSubtotal');
  const freeThresholdEl = document.getElementById('drawerFreeShippingPrompt');

  if (!cart.length) {
    container.innerHTML = `
      <div class="py-16 text-center">
        <div class="w-16 h-16 mx-auto rounded-full bg-butter flex items-center justify-center text-cocoa mb-3">
          <span class="material-symbols-outlined text-3xl">shopping_bag</span>
        </div>
        <p class="font-bold text-cocoa">Your cuddle bag is empty</p>
        <p class="text-xs text-charcoal mt-1">Explore our cuddle buddies and pick a soft companion!</p>
      </div>
    `;
    subtotalEl.textContent = 'Rs. 0';
    freeThresholdEl.textContent = 'Free nationwide delivery on orders over Rs. 3,500';
    return;
  }

  const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  subtotalEl.textContent = `Rs. ${subtotal.toLocaleString()}`;

  const freeThreshold = storeSettings.free_shipping_threshold ? Number(storeSettings.free_shipping_threshold) : 3500;
  if (subtotal >= freeThreshold) {
    freeThresholdEl.innerHTML = `<span class="text-emerald-700 font-bold flex items-center justify-center gap-1"><span class="material-symbols-outlined text-sm">verified</span> You unlocked Free Nationwide Delivery!</span>`;
  } else {
    const diff = freeThreshold - subtotal;
    freeThresholdEl.textContent = `Add Rs. ${diff.toLocaleString()} more to unlock FREE Delivery!`;
  }

  container.innerHTML = cart.map((item, index) => `
    <div class="flex items-center gap-3 p-3 bg-white rounded-2xl border border-butter/60 shadow-xs">
      ${item.image_url ? `<img src="${item.image_url}" class="w-14 h-14 object-cover rounded-xl border border-butter">` : ''}
      <div class="flex-1 min-w-0">
        <h4 class="font-bold text-cocoa text-sm truncate">${item.name}</h4>
        <span class="text-xs font-bold text-pink-accent">Rs. ${item.price.toLocaleString()}</span>
        <div class="flex items-center gap-2 mt-1">
          <button onclick="updateQty(${index}, -1)" class="w-6 h-6 rounded-full bg-butter text-cocoa font-bold text-xs flex items-center justify-center">-</button>
          <span class="text-xs font-bold text-cocoa w-4 text-center">${item.quantity}</span>
          <button onclick="updateQty(${index}, 1)" class="w-6 h-6 rounded-full bg-butter text-cocoa font-bold text-xs flex items-center justify-center">+</button>
        </div>
      </div>
      <button onclick="removeItem(${index})" class="text-charcoal/50 hover:text-rose-600 p-1">
        <span class="material-symbols-outlined text-lg">delete</span>
      </button>
    </div>
  `).join('');
}

function updateQty(index, delta) {
  if (!cart[index]) return;
  cart[index].quantity += delta;
  if (cart[index].quantity <= 0) {
    cart.splice(index, 1);
  }
  updateHeaderCart();
  renderCartDrawer();
}

function removeItem(index) {
  cart.splice(index, 1);
  updateHeaderCart();
  renderCartDrawer();
}

// --- Checkout Modal Flow ---
function openCheckoutModal() {
  if (!cart.length) {
    showToast('Please add items to your cart first.');
    return;
  }
  closeCartDrawer();
  updateCheckoutSummary();
  document.getElementById('checkoutModal').classList.remove('hidden');
}

function closeCheckoutModal() {
  document.getElementById('checkoutModal').classList.add('hidden');
}

function populateCitySelect() {
  const select = document.getElementById('checkoutCity');
  if (!select) return;
  select.innerHTML = '<option value="">Select your city...</option>' +
    deliveryZones.map(z => `<option value="${z.city_name}">${z.city_name} (Delivery: Rs. ${z.delivery_fee})</option>`).join('');
}

function populateBankInstructions() {
  const bankBox = document.getElementById('bankDetailsBox');
  if (!bankBox) return;

  bankBox.innerHTML = `
    <div class="p-4 rounded-2xl bg-butter/40 border border-butter text-xs space-y-2">
      <div class="font-bold text-cocoa border-b border-butter/60 pb-1 flex items-center justify-between">
        <span>${storeSettings.bank_name || 'Meezan Bank Limited'}</span>
        <span class="text-[10px] bg-white px-2 py-0.5 rounded-full border border-butter font-semibold">Official Bank Account</span>
      </div>
      <div class="grid grid-cols-2 gap-2 text-cocoa">
        <div><span class="text-charcoal block text-[10px]">Title:</span><strong>${storeSettings.bank_account_title || 'Fluffoo Cuddles (Pvt) Ltd'}</strong></div>
        <div><span class="text-charcoal block text-[10px]">Account #:</span><strong>${storeSettings.bank_account_number || '02010108992341'}</strong></div>
        <div class="col-span-2"><span class="text-charcoal block text-[10px]">IBAN:</span><strong class="font-mono">${storeSettings.bank_iban || 'PK85JCMA3004923136854006'}</strong></div>
      </div>
      <div class="border-t border-butter/60 pt-2 flex justify-between items-center text-cocoa font-semibold">
        <span>EasyPaisa / JazzCash:</span>
        <strong class="text-pink-accent font-bold">${storeSettings.easypaisa_number || '+923402273956'}</strong>
      </div>
    </div>
  `;
}

function updateCheckoutSummary() {
  const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const citySelect = document.getElementById('checkoutCity');
  const selectedCity = citySelect ? citySelect.value : '';

  const zone = deliveryZones.find(z => z.city_name.toLowerCase() === selectedCity.toLowerCase());
  let deliveryFee = zone ? zone.delivery_fee : 250;

  const freeThreshold = storeSettings.free_shipping_threshold ? Number(storeSettings.free_shipping_threshold) : 3500;
  if (subtotal >= freeThreshold) {
    deliveryFee = 0;
  }

  let discount = 0;
  if (appliedCoupon) {
    discount = appliedCoupon.calculated_discount || 0;
  }

  const total = Math.max(0, subtotal - discount + deliveryFee);

  document.getElementById('checkoutSubtotal').textContent = `Rs. ${subtotal.toLocaleString()}`;
  document.getElementById('checkoutDelivery').textContent = deliveryFee === 0 ? 'FREE' : `Rs. ${deliveryFee.toLocaleString()}`;
  document.getElementById('checkoutDiscount').textContent = discount > 0 ? `- Rs. ${discount.toLocaleString()}` : 'Rs. 0';
  document.getElementById('checkoutTotal').textContent = `Rs. ${total.toLocaleString()}`;
}

async function applyCoupon() {
  const code = document.getElementById('checkoutCouponInput').value.trim();
  const subtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
  const statusEl = document.getElementById('couponStatus');

  if (!code) return;

  try {
    const res = await fetch('/api/v1/coupons/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, subtotal })
    });
    const data = await res.json();
    if (data.success) {
      appliedCoupon = data.coupon;
      statusEl.textContent = `Coupon applied! Rs. ${data.coupon.calculated_discount.toLocaleString()} saved.`;
      statusEl.className = 'text-xs text-emerald-700 font-bold mt-1';
      updateCheckoutSummary();
    } else {
      appliedCoupon = null;
      statusEl.textContent = data.error || 'Invalid coupon code';
      statusEl.className = 'text-xs text-rose-600 font-bold mt-1';
      updateCheckoutSummary();
    }
  } catch (e) {
    statusEl.textContent = 'Error verifying coupon';
  }
}

function handlePaymentMethodChange() {
  const method = document.querySelector('input[name="payment_method"]:checked').value;
  const manualBox = document.getElementById('manualPaymentFields');
  if (method === 'manual_online') {
    manualBox.classList.remove('hidden');
  } else {
    manualBox.classList.add('hidden');
  }
}

async function submitOrder(e) {
  e.preventDefault();
  const btn = document.getElementById('placeOrderBtn');
  const errEl = document.getElementById('checkoutError');
  errEl.classList.add('hidden');

  const customer_name = document.getElementById('custName').value.trim();
  const customer_phone = document.getElementById('custPhone').value.trim();
  const customer_email = document.getElementById('custEmail').value.trim();
  const delivery_address = document.getElementById('custAddress').value.trim();
  const city = document.getElementById('checkoutCity').value;
  const area = document.getElementById('custArea').value.trim();
  const order_notes = document.getElementById('custNotes').value.trim();
  const payment_method = document.querySelector('input[name="payment_method"]:checked').value;

  if (!city) {
    errEl.textContent = 'Please select your delivery city.';
    errEl.classList.remove('hidden');
    return;
  }

  const items = cart.map(i => ({
    product_id: i.product_id,
    variation_id: i.variation_id || null,
    quantity: i.quantity
  }));

  btn.disabled = true;
  btn.innerHTML = `<span class="material-symbols-outlined animate-spin text-lg">progress_activity</span> Placing Your Order...`;

  try {
    // 1. Create Order
    const res = await fetch('/api/v1/orders', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        customer_name,
        customer_phone,
        customer_email,
        delivery_address,
        city,
        area,
        order_notes,
        items,
        coupon_code: appliedCoupon ? appliedCoupon.code : null,
        payment_method
      })
    });

    const data = await res.json();
    if (!data.success) {
      errEl.textContent = data.error || 'Failed to place order.';
      errEl.classList.remove('hidden');
      btn.disabled = false;
      btn.innerHTML = `Complete Cuddle Order`;
      return;
    }

    const orderNumber = data.order.order_number;

    // 2. If Manual Payment & Proof file was attached, upload proof
    const proofFile = document.getElementById('proofFileInput')?.files[0];
    const txRef = document.getElementById('txRefInput')?.value.trim();

    if (payment_method === 'manual_online' && proofFile) {
      const formData = new FormData();
      formData.append('order_number', orderNumber);
      formData.append('payment_service', 'Bank / Mobile Wallet Transfer');
      formData.append('transaction_ref', txRef);
      formData.append('proof_file', proofFile);

      await fetch('/api/v1/payments/proof', {
        method: 'POST',
        body: formData
      });
    }

    // Clear cart
    cart = [];
    appliedCoupon = null;
    updateHeaderCart();
    closeCheckoutModal();

    // Show Confirmation Dialog
    showOrderConfirmation(data.order, data.whatsapp_notification_link);
  } catch (err) {
    errEl.textContent = 'Network or server error while placing order.';
    errEl.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.innerHTML = `Complete Cuddle Order`;
  }
}

function showOrderConfirmation(order, whatsappLink) {
  document.getElementById('confirmOrderNumber').textContent = order.order_number;
  document.getElementById('confirmRecipient').textContent = `${order.customer_name} • ${order.customer_phone}`;
  document.getElementById('confirmTotal').textContent = `Rs. ${order.total_payable.toLocaleString()}`;
  document.getElementById('confirmMethod').textContent = order.payment_method === 'cod' ? 'Cash on Delivery (Pay at Doorstep)' : 'Manual Online Payment (Pending Verification)';

  const waBtn = document.getElementById('confirmWhatsAppBtn');
  if (waBtn) {
    waBtn.href = whatsappLink;
  }

  const trackBtn = document.getElementById('confirmTrackBtn');
  if (trackBtn) {
    trackBtn.href = `/track?order_number=${order.order_number}&phone=${order.customer_phone}`;
  }

  document.getElementById('orderConfirmationModal').classList.remove('hidden');
}

function closeConfirmationModal() {
  document.getElementById('orderConfirmationModal').classList.add('hidden');
}

function isWishlisted(productId) {
  return wishlist.some(item => String(item.id) === String(productId));
}

function saveWishlist() {
  localStorage.setItem('fluffoo_wishlist', JSON.stringify(wishlist));
}

function updateHeaderWishlist(animate = false) {
  const countEl = document.getElementById('headerWishlistCount');
  if (countEl) {
    countEl.textContent = String(wishlist.length);
    if (animate && typeof triggerBadgePop === 'function') triggerBadgePop(countEl);
  }
  document.querySelectorAll('button[data-wishlist-id]').forEach(btn => {
    const id = btn.getAttribute('data-wishlist-id');
    const saved = isWishlisted(id);
    const icon = btn.querySelector('.material-symbols-outlined');
    if (icon) {
      icon.textContent = 'favorite';
      icon.style.fontVariationSettings = `'FILL' ${saved ? 1 : 0}`;
    }
    btn.classList.toggle('bg-pink-accent', saved);
    btn.classList.toggle('text-white', saved);
    btn.classList.toggle('bg-white/90', !saved);
    btn.classList.toggle('hover:bg-white', !saved);
    btn.classList.toggle('text-pink-accent', !saved);
  });
}

function toggleWishlist(btn, productId) {
  if (window.event) {
    window.event.preventDefault();
    window.event.stopPropagation();
  }
  let item = null;
  if (productId !== undefined && productId !== null) {
    const found = catalogProducts.find(p => String(p.id) === String(productId));
    if (found) {
      item = {
        id: found.id,
        name: found.name,
        slug: found.slug,
        price: found.sale_price || found.regular_price,
        regular_price: found.regular_price,
        image: found.featured_image || '',
        category_name: found.category_name || 'Plush Cuddle'
      };
    } else {
      const existing = wishlist.find(w => String(w.id) === String(productId));
      if (existing) item = existing;
    }
  }
  if (!item && btn) {
    const card = btn.closest('.product-card') || btn.closest('.group') || document;
    const titleEl = card.querySelector('h3, h1');
    const imgEl = card.querySelector('img');
    const linkEl = card.querySelector('a[href*="/product/"]');
    const name = titleEl ? titleEl.textContent.trim() : 'Fluffoo Plushie';
    const slug = linkEl ? (linkEl.getAttribute('href') || '').split('/product/')[1] : name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    item = {
      id: productId || slug || name,
      name,
      slug: slug || '',
      price: 0,
      regular_price: 0,
      image: imgEl ? imgEl.src : '',
      category_name: 'Plush Cuddle'
    };
  }
  if (!item) return;
  if (btn && !btn.getAttribute('data-wishlist-id')) {
    btn.setAttribute('data-wishlist-id', String(item.id));
  }

  const idx = wishlist.findIndex(w => String(w.id) === String(item.id));
  if (idx >= 0) {
    wishlist.splice(idx, 1);
    saveWishlist();
    updateHeaderWishlist(true);
    renderWishlistDrawer();
    if (typeof showToast === 'function') showToast(`Removed ${item.name} from Wishlist`);
  } else {
    wishlist.unshift(item);
    saveWishlist();
    updateHeaderWishlist(true);
    renderWishlistDrawer();
    if (btn) spawnCuddleBurst(btn, ['💖', '💗', '✨', '💛']);
    if (typeof showToast === 'function') showToast(`Saved ${item.name} to Wishlist!`);
  }
}

function ensureWishlistDrawer() {
  if (document.getElementById('wishlistDrawer')) return;
  const backdrop = document.createElement('div');
  backdrop.id = 'wishlistDrawerBackdrop';
  backdrop.className = 'hidden fixed inset-0 bg-cocoa/40 backdrop-blur-xs z-50 transition-opacity';
  backdrop.onclick = closeWishlistDrawer;

  const drawer = document.createElement('aside');
  drawer.id = 'wishlistDrawer';
  drawer.className = 'fixed top-0 right-0 h-full w-full max-w-md bg-ivory shadow-2xl z-50 transform translate-x-full transition-transform duration-300 flex flex-col border-l border-butter';
  drawer.innerHTML = `
    <div class="p-5 bg-white border-b border-butter flex items-center justify-between">
      <div class="flex items-center gap-2">
        <span class="material-symbols-outlined text-pink-accent">favorite</span>
        <h3 class="font-display font-bold text-lg text-cocoa">Your Cuddle Wishlist</h3>
      </div>
      <button type="button" onclick="closeWishlistDrawer()" aria-label="Close wishlist" class="w-8 h-8 rounded-full bg-butter-light hover:bg-butter flex items-center justify-center text-cocoa transition-colors">✕</button>
    </div>
    <div id="wishlistDrawerItems" class="flex-1 p-5 overflow-y-auto space-y-3"></div>
    <div class="p-5 bg-white border-t border-butter">
      <a href="/shop" onclick="closeWishlistDrawer()" class="w-full bg-sunshine hover:bg-sunshine-hover text-cocoa font-bold py-3.5 rounded-full shadow-sm border border-sunshine-hover transition-[transform,background-color] flex items-center justify-center gap-2 text-sm">
        <span>Browse All Plushies</span>
        <span class="material-symbols-outlined text-base">arrow_forward</span>
      </a>
    </div>
  `;
  document.body.appendChild(backdrop);
  document.body.appendChild(drawer);
}

function renderWishlistDrawer() {
  const container = document.getElementById('wishlistDrawerItems');
  if (!container) return;
  if (!wishlist.length) {
    container.innerHTML = `
      <div class="text-center py-12 space-y-3">
        <div class="w-14 h-14 mx-auto rounded-full bg-pink-light text-pink-accent flex items-center justify-center">
          <span class="material-symbols-outlined text-2xl">favorite_border</span>
        </div>
        <h4 class="font-display font-bold text-cocoa text-base">Your wishlist is empty</h4>
        <p class="text-xs text-charcoal max-w-xs mx-auto">Tap the heart icon on any plushie to save your favorite cuddle buddies here.</p>
      </div>
    `;
    return;
  }
  container.innerHTML = wishlist.map(item => `
    <div class="flex items-center gap-3 bg-white p-3 rounded-2xl border border-butter/70 shadow-2xs">
      <a href="${item.slug ? `/product/${item.slug}` : '/shop'}" class="w-16 h-16 rounded-xl bg-butter-light overflow-hidden shrink-0">
        <img src="${item.image || ''}" alt="${item.name || 'Plushie'}" class="w-full h-full object-cover">
      </a>
      <div class="flex-1 min-w-0">
        <a href="${item.slug ? `/product/${item.slug}` : '/shop'}" class="font-display font-bold text-sm text-cocoa hover:text-pink-accent transition-colors line-clamp-1">${item.name}</a>
        <div class="text-xs font-bold text-pink-accent mt-0.5">${item.price ? `Rs. ${Number(item.price).toLocaleString()}` : 'View Price'}</div>
        <div class="flex items-center gap-2 mt-2">
          ${typeof item.id === 'number' ? `<button type="button" onclick="addToBagById(${item.id})" class="px-3 py-1 rounded-full bg-sunshine hover:bg-sunshine-hover text-cocoa font-bold text-[11px] transition-colors">Add to Bag</button>` : ''}
          <button type="button" onclick="toggleWishlist(null, '${String(item.id).replace(/'/g, "\\'")}')" class="text-[11px] font-semibold text-charcoal hover:text-rose-600">Remove</button>
        </div>
      </div>
    </div>
  `).join('');
}

function openWishlistDrawer(e) {
  if (e) e.preventDefault();
  ensureWishlistDrawer();
  renderWishlistDrawer();
  const backdrop = document.getElementById('wishlistDrawerBackdrop');
  const drawer = document.getElementById('wishlistDrawer');
  if (backdrop) backdrop.classList.remove('hidden');
  if (drawer) requestAnimationFrame(() => drawer.classList.remove('translate-x-full'));
}

function closeWishlistDrawer() {
  const backdrop = document.getElementById('wishlistDrawerBackdrop');
  const drawer = document.getElementById('wishlistDrawer');
  if (drawer) drawer.classList.add('translate-x-full');
  if (backdrop) backdrop.classList.add('hidden');
}

function showWishlistToast(e) {
  openWishlistDrawer(e);
}

window.toggleWishlist = toggleWishlist;
window.openWishlistDrawer = openWishlistDrawer;
window.closeWishlistDrawer = closeWishlistDrawer;
window.showWishlistToast = showWishlistToast;
