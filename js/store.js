// =====================================================================
//  TRIP PAD · Tienda pública  (una extensión de MITTO)
// =====================================================================
import {
  configured, loadCatalog, currentUser, onAuthChange, signIn, signUp, signOut,
  sendPasswordReset, updatePassword, getProfile, saveProfile, placeOrder, myOrders,
  STATUS, money, esc, imgUrl, waLink, errorText,
} from './data.js';

const S = {
  settings: { brand: {}, bank: {} },
  categories: [],
  products: [],
  demo: !configured,
  user: null,
  profile: null,
  filter: 'all',
  cart: [],
};

const ARROW = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="square"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
const BAG = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="square"><path d="M5 8h14l-1 12H6L5 8z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>';

const $ = (sel) => document.querySelector(sel);
const brand = () => S.settings.brand || {};
const bank = () => S.settings.bank || {};
const catOf = (id) => S.categories.find((c) => c.id === id) || { id: '', name: 'OTROS' };
const prod = (id) => S.products.find((p) => p.id === id);
const placeholder = (p) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#E9E8E4"/><rect x="70" y="70" width="260" height="260" rx="14" fill="#0A0A0A"/><text x="200" y="208" fill="#fff" font-family="Arial Black,Arial" font-weight="900" font-size="22" text-anchor="middle">' + String(p?.name || 'TRIP PAD').replace(/[<&>]/g, '') + '</text></svg>');
const mainImg = (p) => (p.images && p.images.length ? imgUrl(p.images[0]) : placeholder(p));
const isQuote = (p) => !(Number(p.price) > 0);
const onSale = (p) => !isQuote(p) && Number(p.compare_price) > Number(p.price);
const priceHtml = (p) => isQuote(p) ? 'CONSULTAR' : (onSale(p) ? '<s>' + money(p.compare_price) + '</s> ' : '') + '<span class="' + (onSale(p) ? 'sale' : '') + '">' + money(p.price) + '</span>';
const wa = (text) => waLink(brand().whatsapp, text);
const pad = (n) => String(n).padStart(2, '0');
const DEFAULT_SPECS = 'Medidas: 25 × 21 cm (estándar)\nGrosor: 3 mm\nImpresión: Sublimada a todo color\nSuperficie: Tela de deslizamiento suave\nBase: Caucho antideslizante';
const DEFAULT_DELIVERY = 'Entrega gratis en el sector La Pradera (Quito), cerca de la parada del Metro La Carolina, frente al Mall El Jardín. No hacemos entregas a domicilio. Después de tu compra escríbenos por WhatsApp para coordinar el día y la hora.';
const specs = () => String(brand().specs || DEFAULT_SPECS).split('\n').map((l) => l.trim()).filter(Boolean).map((l) => { const i = l.indexOf(':'); return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : ['', l]; });
const delivery = () => brand().delivery || DEFAULT_DELIVERY;
const deliveryBox = () => '<div class="deliv"><p class="eyebrow">Entrega</p><p>' + esc(delivery()) + '</p>' +
  (brand().whatsapp ? '<a class="link" href="' + wa('Hola ' + (brand().name || 'TRIP PAD') + ', quiero coordinar la entrega de mi pedido en La Pradera.') + '" target="_blank" rel="noopener">WhatsApp ' + esc(prettyPhone(brand().whatsapp)) + '</a>' : '') + '</div>';
const bigType = (txt) => '<svg viewBox="0 0 1000 190" preserveAspectRatio="xMidYMid meet"><text x="500" y="160" text-anchor="middle" font-size="200" textLength="980" lengthAdjust="spacingAndGlyphs">' + esc(String(txt).toUpperCase()) + '</text></svg>';
const wordmark = (cls = '') => '<span class="wm ' + cls + '">' + esc(brand().name || 'TRIP PAD') + '</span>';

// ---------------------------------------------------------------------
// Carrito
// ---------------------------------------------------------------------
function loadCart() {
  try { S.cart = JSON.parse(localStorage.getItem('tp_cart') || '[]') || []; } catch { S.cart = []; }
}
function saveCart() {
  try { localStorage.setItem('tp_cart', JSON.stringify(S.cart)); } catch { /* sin almacenamiento */ }
}
function cleanCart() {
  S.cart = S.cart.filter((l) => { const p = prod(l.id); return p && !isQuote(p) && l.q > 0; });
  saveCart();
}
const cartCount = () => S.cart.reduce((n, l) => n + l.q, 0);
const cartTotal = () => S.cart.reduce((t, l) => { const p = prod(l.id); return t + (p ? Number(p.price) * l.q : 0); }, 0);

// ---------------------------------------------------------------------
// Render principal
// ---------------------------------------------------------------------
function ticker(text, cls) {
  const unit = '<span>' + esc(text) + '</span><i>✦</i>';
  return '<div class="ticker ' + (cls || '') + '"><div class="ticker-track">' + unit.repeat(10) + '</div><div class="ticker-track" aria-hidden="true">' + unit.repeat(10) + '</div></div>';
}

function productCard(p, i) {
  const c = catOf(p.category_id);
  return '<article class="pcard">' +
    '<button class="pimg" data-view="' + esc(p.id) + '" aria-label="' + esc(p.name) + '"><img src="' + mainImg(p) + '" alt="' + esc(p.name) + '" loading="lazy">' +
    (p.images && p.images[1] ? '<img class="alt" src="' + imgUrl(p.images[1]) + '" alt="" loading="lazy">' : '') +
    '<span class="pidx">' + pad(i + 1) + '</span>' + (onSale(p) ? '<span class="ptag sale">PROMO</span>' : (p.featured ? '<span class="ptag">NEW</span>' : '')) + '</button>' +
    '<div class="pmeta"><div><h3 data-view="' + esc(p.id) + '">' + esc(p.name) + '</h3><small>' + esc(c.name) + '</small></div>' +
    '<span class="pprice">' + priceHtml(p) + '</span></div>' +
    (isQuote(p) ? '' : '<button class="quick" data-quick="' + esc(p.id) + '">+ AGREGAR</button>') +
    '</article>';
}

function render() {
  const b = brand();
  const name = b.name || 'TRIP PAD';
  document.title = name + ' — ' + (b.tagline || 'Shop');
  const featured = S.products.filter((p) => p.featured);
  const heroPics = (featured.length ? featured : S.products).slice(0, 8);
  const nav = '<a href="#shop">Shop</a><a href="#drop">' + esc(b.drop || 'Drop') + '</a><a href="#info">Info</a>';
  let h = '';
  if (S.demo) h += '<div class="demo-bar">MODO DEMOSTRACIÓN — conecta Supabase en js/config.js para activar cuentas y pedidos.</div>';
  h += ticker(b.announcement || (name + ' — ' + (b.drop || '') + ' disponible'), 'ann');
  h += '<header class="hdr"><div class="hdr-in">' +
    '<nav class="hnav">' + nav + '</nav>' +
    '<button class="menu-btn" data-act="menu" aria-label="Menú"><span></span><span></span></button>' +
    '<a class="logo" href="#top" aria-label="' + esc(name) + '">' + wordmark() + '</a>' +
    '<div class="hact"><button class="hlink" data-act="account">' + (S.user ? 'Cuenta' : 'Ingresar') + '</button>' +
    '<button class="hlink bag" data-act="cart">' + BAG + '<span class="bag-txt">Bag</span><span class="badge">' + cartCount() + '</span></button></div>' +
    '</div><nav class="mnav" id="mnav">' + nav.replace(/<a /g, '<a data-act="mclose" ') +
    '<a href="#" data-act="account">' + (S.user ? 'Mi cuenta / pedidos' : 'Ingresar / Crear cuenta') + '</a></nav></header>';

  // Hero
  h += '<section class="hero" id="top"><div class="hero-type" aria-hidden="true">' + bigType(name) + '</div>' +
    '<div class="hero-top"><span>' + esc(b.drop || 'DROP 001') + '</span><span>' + S.products.length + ' DISEÑOS</span><span>' + esc((b.city || '').toUpperCase()) + '</span></div>' +
    '<div class="hero-rail"><div class="rail-track">' + [...heroPics, ...heroPics].map((p) =>
      '<button class="rail-item" data-view="' + esc(p.id) + '"><img src="' + mainImg(p) + '" alt="' + esc(p.name) + '"><span>' + esc(p.name) + '</span></button>').join('') + '</div></div>' +
    '<div class="hero-foot"><div><p class="hero-kicker">' + esc(b.tagline || '') + '</p><h1>' + esc(b.slogan || '') + '</h1></div>' +
    '<a class="btn btn-inv" href="#shop">Shop now ' + ARROW + '</a></div></section>';

  h += ticker(name + ' · DESK GOODS · ' + (b.parent ? 'BY ' + b.parent : 'LIMITED'), 'thin');

  // Shop
  const visible = S.products.filter((p) => S.filter === 'all' || p.category_id === S.filter);
  h += '<section class="shop" id="shop"><div class="shop-head"><h2>Shop <sup>' + visible.length + '</sup></h2><div class="filters">' +
    '<button class="flt' + (S.filter === 'all' ? ' on' : '') + '" data-filter="all">Todo</button>' +
    S.categories.filter((c) => S.products.some((p) => p.category_id === c.id)).map((c) =>
      '<button class="flt' + (S.filter === c.id ? ' on' : '') + '" data-filter="' + esc(c.id) + '">' + esc(c.name) + '</button>').join('') +
    '</div></div><div class="pgrid">' + visible.map(productCard).join('') + '</div></section>';

  // Editorial
  const ed = featured[0] || S.products[0];
  h += '<section class="edit" id="drop"><div class="edit-img">' + (ed ? '<img src="' + mainImg(ed) + '" alt="' + esc(ed.name) + '" loading="lazy">' : '') + '</div>' +
    '<div class="edit-txt"><p class="eyebrow">' + esc(b.drop || 'DROP 001') + (b.parent ? ' — ' + esc(b.parent) : '') + '</p>' +
    '<h2>No es solo un<br>mouse pad.</h2>' +
    '<p>Arte urbano, cine, arcade y cultura de calle llevados a tu escritorio. Tiradas cortas: cuando un diseño se acaba, puede no volver.</p>' +
    (ed ? '<button class="btn btn-inv" data-view="' + esc(ed.id) + '">Ver ' + esc(ed.name) + ' ' + ARROW + '</button>' : '') + '</div></section>';

  // Info: cómo comprar + pago
  h += '<section class="info" id="info"><div class="info-head"><p class="eyebrow">Info</p><h2>Cómo comprar</h2></div><ol class="steps">' +
    '<li><b>01</b><h4>Elige</h4><p>Abre el diseño que te guste y agrégalo a tu bag.</p></li>' +
    '<li><b>02</b><h4>Confirma</h4><p>Compra como invitado o con tu cuenta para seguir tus pedidos.</p></li>' +
    '<li><b>03</b><h4>Transfiere</h4><p>Paga por transferencia a nuestra cuenta del ' + esc(bank().bank || 'banco') + '.</p></li>' +
    '<li><b>04</b><h4>Coordina la entrega</h4><p>Mándanos el comprobante por WhatsApp y coordinamos día y hora en La Pradera. Entrega gratis.</p></li></ol>' +
    '<div class="specs-row"><div><p class="eyebrow">Detalles del pad</p><ul class="dperks">' + specs().map(([k, v]) => '<li><span>' + esc(k || 'Detalle') + '</span><b>' + esc(v) + '</b></li>').join('') + '</ul></div>' + deliveryBox() + '</div>' +
    '<div class="pay"><div><p class="eyebrow">Pago</p><h3>Transferencia bancaria</h3><p class="muted">Escribe tu código de pedido en la descripción de la transferencia y envíanos el comprobante por WhatsApp.</p>' +
    '<a class="btn" href="' + wa('Hola ' + name + ', adjunto mi comprobante de pago.') + '" target="_blank" rel="noopener">Enviar comprobante ' + ARROW + '</a></div>' + bankCard() + '</div></section>';

  // Footer
  h += '<footer class="ftr"><div class="ftr-cols">' +
    '<div><p class="eyebrow">Shop</p><a href="#shop" data-filter="all">Todo</a>' + S.categories.filter((c) => S.products.some((p) => p.category_id === c.id)).map((c) => '<a href="#shop" data-filter="' + esc(c.id) + '">' + esc(c.name) + '</a>').join('') + '</div>' +
    '<div><p class="eyebrow">Info</p><a href="#info">Cómo comprar</a><a href="#info">Pago</a><a href="#" data-act="account">Mi cuenta</a></div>' +
    '<div><p class="eyebrow">Contacto</p>' + (b.whatsapp ? '<a href="' + wa('Hola ' + name) + '" target="_blank" rel="noopener">WhatsApp ' + esc(prettyPhone(b.whatsapp)) + '</a>' : '') +
    (b.email ? '<a href="mailto:' + esc(b.email) + '">' + esc(b.email) + '</a>' : '') +
    (b.instagram ? '<a href="https://instagram.com/' + encodeURIComponent(b.instagram) + '" target="_blank" rel="noopener">Instagram @' + esc(b.instagram) + '</a>' : '') + '</div>' +
    '<div class="ftr-note"><p>' + esc(b.slogan || '') + '</p></div></div>' +
    '<div class="ftr-mark" aria-hidden="true">' + bigType(name) + '</div>' +
    '<div class="ftr-bot"><span>© ' + new Date().getFullYear() + ' ' + esc(name) + (b.parent ? ' — a ' + esc(b.parent) + ' brand' : '') + '</span><a href="admin.html">Admin</a></div></footer>';

  $('#root').innerHTML = h;
  updateCartUI();
  renderCart();
}

function prettyPhone(n) {
  const d = String(n || '').replace(/\D/g, '');
  if (d.startsWith('593') && d.length === 12) return '0' + d.slice(3, 5) + ' ' + d.slice(5, 8) + ' ' + d.slice(8);
  return n || '';
}

function bankCard() {
  const k = bank();
  const row = (lbl, val, copy) => (val ? '<div class="bank-row"><span>' + lbl + '</span><div><strong>' + esc(val) + '</strong>' + (copy ? '<button class="copy" data-copy="' + esc(val) + '">Copiar</button>' : '') + '</div></div>' : '');
  return '<div class="bank-card"><div class="bk"><span>' + esc(k.bank) + '</span><span>TRANSFER</span></div>' +
    row('Tipo', k.type, false) + row('Número', k.number, true) + row('Titular', k.holder, true) +
    row('Cédula / RUC', k.idnum, true) + row('Correo', k.email, true) + '</div>';
}

// ---------------------------------------------------------------------
// Carrito (cajón lateral)
// ---------------------------------------------------------------------
function updateCartUI() {
  document.querySelectorAll('.badge').forEach((bd) => { bd.textContent = cartCount(); });
  const cb = $('#cartbar');
  const n = cartCount();
  cb.innerHTML = '<span>BAG (' + n + ')</span><b>' + money(cartTotal()) + '</b>';
  cb.classList.toggle('show', n > 0);
  document.body.classList.toggle('has-cartbar', n > 0);
}

function renderCart() {
  const body = $('#cartbody');
  const foot = $('#cartfoot');
  $('#carthead').textContent = 'BAG (' + cartCount() + ')';
  if (!S.cart.length) {
    body.innerHTML = '<div class="empty"><p>Tu bag está vacía.</p><button class="btn" data-act="close" data-goshop="1">Ir al shop ' + ARROW + '</button></div>';
    foot.innerHTML = '';
    return;
  }
  body.innerHTML = S.cart.map((l) => {
    const p = prod(l.id);
    if (!p) return '';
    return '<div class="line"><button class="lthumb" data-view="' + esc(p.id) + '"><img src="' + mainImg(p) + '" alt=""></button><div class="linfo"><h5>' + esc(p.name) + '</h5><small>' + esc(catOf(p.category_id).name) + '</small>' +
      '<div class="qty"><button data-q="' + esc(p.id) + '" data-d="-1" aria-label="Menos">−</button><b>' + l.q + '</b><button data-q="' + esc(p.id) + '" data-d="1" aria-label="Más">+</button></div>' +
      '<button class="rm" data-rm="' + esc(p.id) + '">Quitar</button></div><b class="lprice">' + money(Number(p.price) * l.q) + '</b></div>';
  }).join('');
  foot.innerHTML = '<div class="total"><span>Subtotal</span><span>' + money(cartTotal()) + '</span></div>' +
    '<button class="btn btn-full" data-act="checkout">Checkout ' + ARROW + '</button>' +
    '<p class="note">Pago por transferencia · ' + esc(bank().bank) + '</p>';
}

// ---------------------------------------------------------------------
// Modales
// ---------------------------------------------------------------------
function openDrawer() { $('#drawer').classList.add('open'); $('#ov').classList.add('open'); }
function openModal(html, wide) {
  const m = $('#modal');
  m.innerHTML = html;
  m.classList.toggle('wide', !!wide);
  m.classList.add('open');
  $('#drawer').classList.remove('open');
  $('#ov').classList.add('open');
  m.scrollTop = 0;
}
function closeAll() {
  ['drawer', 'modal', 'ov'].forEach((id) => $('#' + id).classList.remove('open'));
  if (location.hash.startsWith('#p-')) history.replaceState(null, '', location.pathname + location.search);
}
function toast(t) {
  const e = $('#toast');
  e.textContent = t;
  e.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => e.classList.remove('show'), 2400);
}
function busy(btn, on, txt) {
  if (!btn) return;
  if (on) { btn.dataset.txt = btn.innerHTML; btn.innerHTML = txt || 'Un momento…'; btn.disabled = true; }
  else { btn.innerHTML = btn.dataset.txt || btn.innerHTML; btn.disabled = false; }
}
const formData = (f) => Object.fromEntries([...f.elements].filter((e) => e.name).map((e) => [e.name, e.type === 'checkbox' ? e.checked : e.value.trim()]));

// ---------------------------------------------------------------------
// Ficha de producto
// ---------------------------------------------------------------------
// ---------------------------------------------------------------------
// Ficha de producto
// ---------------------------------------------------------------------
let dQty = 1, dIdx = 0;
function productImages(p) {
  return p.images && p.images.length ? p.images.map(imgUrl) : [placeholder(p)];
}
function productDetail(id, keep) {
  const p = prod(id);
  if (!p) return;
  if (!keep) { dQty = 1; dIdx = 0; }
  const c = catOf(p.category_id), b = brand(), imgs = productImages(p), quote = isQuote(p);
  if (dIdx >= imgs.length) dIdx = 0;
  const idx = S.products.indexOf(p);
  const thumbs = imgs.length > 1 ? '<div class="thumbs">' + imgs.map((u, i) => '<button class="thumb' + (i === dIdx ? ' on' : '') + '" data-thumb="' + i + '" data-pid="' + esc(p.id) + '"><img src="' + u + '" alt=""></button>').join('') + '</div>' : '';
  const related = S.products.filter((x) => x.id !== p.id && x.category_id === p.category_id).concat(S.products.filter((x) => x.id !== p.id && x.category_id !== p.category_id)).slice(0, 4);
  const rel = related.length ? '<div class="related"><p class="eyebrow">También te puede gustar</p><div class="rel-row">' + related.map((r) =>
    '<button class="rel" data-view="' + esc(r.id) + '"><img src="' + mainImg(r) + '" alt=""><span>' + esc(r.name) + '</span><b>' + priceHtml(r) + '</b></button>').join('') + '</div></div>' : '';
  const buy = quote
    ? '<a class="btn btn-full" href="' + wa('Hola ' + b.name + ', quiero consultar por: ' + p.name) + '" target="_blank" rel="noopener">Consultar por WhatsApp ' + ARROW + '</a>'
    : '<div class="dqty"><span>Cantidad</span><div class="qty"><button data-dq="-1" aria-label="Menos">−</button><b id="dqv">' + dQty + '</b><button data-dq="1" aria-label="Más">+</button></div></div>' +
      '<button class="btn btn-full" data-addq="' + esc(p.id) + '">Agregar a la bag — <span id="dtot">' + money(p.price * dQty) + '</span></button>' +
      '<a class="btn btn-ghost btn-full" href="' + wa('Hola ' + b.name + ', tengo una consulta sobre: ' + p.name) + '" target="_blank" rel="noopener">Consultar por WhatsApp</a>';
  openModal('<button class="x dclose" data-act="close" aria-label="Cerrar">×</button><div class="detail">' +
    '<div class="dmedia"><div class="dmain"><img src="' + imgs[dIdx] + '" alt="' + esc(p.name) + '">' +
    (imgs.length > 1 ? '<button class="dnav prev" data-dnav="-1" data-pid="' + esc(p.id) + '" aria-label="Anterior">‹</button><button class="dnav next" data-dnav="1" data-pid="' + esc(p.id) + '" aria-label="Siguiente">›</button><span class="dcount">' + (dIdx + 1) + ' / ' + imgs.length + '</span>' : '') +
    '</div>' + thumbs + '</div>' +
    '<div class="dinfo"><p class="eyebrow"><button class="dcat" data-filter="' + esc(c.id) + '">' + esc(c.name) + '</button> — Nº ' + pad(idx + 1) + '</p>' +
    '<h2>' + esc(p.name) + '</h2><div class="dprice">' + (quote ? 'Precio a consultar' : priceHtml(p) + (onSale(p) ? ' <em class="save">Ahorras ' + money(p.compare_price - p.price) + '</em>' : '')) + '</div>' +
    '<p class="ddesc">' + esc(p.description) + '</p>' + buy +
    '<ul class="dperks">' + specs().map(([k, v]) => '<li><span>' + esc(k || 'Detalle') + '</span><b>' + esc(v) + '</b></li>').join('') +
    '<li><span>Edición</span><b>' + esc(b.drop || 'Limitada') + '</b></li><li><span>Pago</span><b>Transferencia · ' + esc(bank().bank) + '</b></li></ul>' + deliveryBox() +
    '<button class="share-btn" data-share="' + esc(p.id) + '">Compartir ' + ARROW + '</button></div></div>' + rel, true);
  if (location.hash !== '#p-' + p.id) history.replaceState(null, '', '#p-' + p.id);
}

// Agregar rápido desde la grilla y volver al shop desde la bag vacía
document.addEventListener('click', (e) => {
  const q = e.target.closest('[data-quick]');
  if (q) {
    const l = S.cart.find((x) => x.id === q.dataset.quick);
    if (l) l.q = Math.min(999, l.q + 1); else S.cart.push({ id: q.dataset.quick, q: 1 });
    saveCart(); updateCartUI(); renderCart();
    toast(prod(q.dataset.quick).name + ' — agregado a la bag');
    return;
  }
  if (e.target.closest('[data-goshop]')) setTimeout(() => $('#shop')?.scrollIntoView(), 50);
});

async function shareProduct(id) {
  const p = prod(id);
  const url = location.origin + location.pathname + '#p-' + id;
  try {
    if (navigator.share) { await navigator.share({ title: p.name, text: p.name + ' · ' + brand().name, url }); return; }
    await navigator.clipboard.writeText(url);
    toast('Enlace copiado');
  } catch { /* cancelado por el usuario */ }
}

// ---------------------------------------------------------------------
// Compra
// ---------------------------------------------------------------------
function checkout() {
  if (!S.cart.length) return;
  const pr = S.profile || {};
  const lines = S.cart.map((l) => { const p = prod(l.id); return p ? '<div><span>' + l.q + ' × ' + esc(p.name) + '</span><b>' + money(p.price * l.q) + '</b></div>' : ''; }).join('');
  let top = '';
  if (S.demo) top = '<div class="notice">Modo demostración: el pedido no se guardará.</div>';
  else if (S.user) top = '<div class="notice ok">Comprando como <b>' + esc(pr.full_name || S.user.email) + '</b>. Podrás seguir este pedido en <b>Mi cuenta</b>.</div>';
  else top = '<div class="notice">¿Ya tienes cuenta? <button class="link" data-auth="login" data-after="checkout">Ingresa</button> para seguir tus pedidos, o continúa como invitado.</div>';
  openModal('<h3>Finalizar compra</h3><p class="sub">Déjanos tus datos para preparar tu pedido.</p>' + top +
    '<form id="cform"><div class="field"><label>Nombre completo</label><input name="name" required autocomplete="name" value="' + esc(pr.full_name || '') + '"></div>' +
    '<div class="row2"><div class="field"><label>Teléfono / WhatsApp</label><input name="phone" required inputmode="tel" autocomplete="tel" value="' + esc(pr.phone || '') + '"></div>' +
    '<div class="field"><label>Ciudad (opcional)</label><input name="city" autocomplete="address-level2" value="' + esc(pr.city || 'Quito') + '"></div></div>' +
    '<div class="field"><label>¿Cuándo podrías retirar? (día y hora aproximados, opcional)</label><input name="address" placeholder="Ej.: martes después de las 18:00"></div>' +
    (!S.user ? '<div class="field"><label>Correo (opcional)</label><input name="email" type="email" autocomplete="email"></div>' : '') +
    '<div class="field"><label>Notas para tu pedido (opcional)</label><textarea name="notes" rows="3"></textarea></div>' +
    '<div class="summary">' + lines + '<div style="border-top:1px solid var(--line);margin-top:8px;padding-top:8px"><b>Total</b><b>' + money(cartTotal()) + '</b></div></div>' +
    deliveryBox() + '<p class="eyebrow" style="margin-top:16px">Pago por transferencia</p>' + bankCard() +
    '<p class="form-error" id="cerr"></p>' +
    '<div class="mbtns"><button type="button" class="btn btn-ghost" data-act="close">Seguir comprando</button><button class="btn btn-primary" type="submit">Confirmar y ver datos de pago</button></div></form>');
}

async function submitOrder(form) {
  const f = formData(form);
  const btn = form.querySelector('[type=submit]');
  $('#cerr').textContent = '';
  busy(btn, true, 'Registrando pedido…');
  try {
    const customer = { name: f.name, phone: f.phone, city: f.city, address: f.address, email: f.email || S.user?.email || '' };
    const items = S.cart.map((l) => ({ id: l.id, qty: l.q }));
    const itemsText = S.cart.map((l) => { const p = prod(l.id); return '• ' + l.q + ' x ' + p.name + ' (' + money(p.price * l.q) + ')'; }).join('\n');
    const res = await placeOrder(items, customer, f.notes, S.products);
    S.cart = [];
    saveCart();
    updateCartUI();
    renderCart();
    paymentModal(res.code, res.total, customer, itemsText, f.notes);
  } catch (err) {
    busy(btn, false);
    $('#cerr').textContent = errorText(err);
  }
}

function paymentModal(code, total, customer, itemsText, notes) {
  const msg = 'Hola ' + brand().name + ', confirmo mi pedido ' + code + ':\n' + (itemsText || '') + '\nTotal: ' + money(total) +
    '\n\nNombre: ' + customer.name + '\nTeléfono: ' + customer.phone + (customer.city ? '\nCiudad: ' + customer.city : '') +
    (customer.address ? '\nPuedo retirar: ' + customer.address : '') + (notes ? '\nNotas: ' + notes : '') +
    '\n\nYa realicé la transferencia al ' + bank().bank + '. Adjunto el comprobante.';
  openModal('<h3>¡Pedido registrado!</h3><p class="sub">Tu código de pedido es <span class="code">' + esc(code) + '</span></p>' +
    '<p style="margin-bottom:12px">Transfiere <b>' + money(total) + '</b> a la siguiente cuenta y escribe tu código en la descripción:</p>' + bankCard() +
    deliveryBox() +
    '<div class="mbtns"><a class="btn btn-primary" href="' + wa(msg) + '" target="_blank" rel="noopener">Enviar comprobante por WhatsApp</a></div>' +
    '<p class="note">Se abrirá WhatsApp con el detalle de tu pedido; solo adjunta la foto del comprobante. Tu pedido se confirma cuando verificamos el pago.' +
    (S.user ? ' Puedes ver el estado en <b>Mi cuenta → Mis pedidos</b>.' : '') + '</p>' +
    '<div class="mbtns"><button class="btn btn-ghost" data-act="close">Cerrar</button></div>');
}

// ---------------------------------------------------------------------
// Cuentas de clientes
// ---------------------------------------------------------------------
let afterAuth = null;
function authModal(mode, after) {
  if (S.demo) {
    openModal('<h3>Cuentas de clientes</h3><p class="sub">Las cuentas se activan cuando la tienda está conectada a Supabase (ver README del proyecto).</p><div class="mbtns"><button class="btn btn-ghost" data-act="close">Entendido</button></div>');
    return;
  }
  if (after !== undefined) afterAuth = after;
  const tabs = '<div class="tabs"><button class="tab' + (mode === 'login' ? ' on' : '') + '" data-auth="login">Ingresar</button><button class="tab' + (mode === 'register' ? ' on' : '') + '" data-auth="register">Crear cuenta</button></div>';
  let body = '';
  if (mode === 'login') {
    body = '<form id="loginf"><div class="field"><label>Correo</label><input name="email" type="email" required autocomplete="email"></div>' +
      '<div class="field"><label>Contraseña</label><input name="password" type="password" required autocomplete="current-password"></div>' +
      '<p class="form-error" id="aerr"></p><div class="mbtns"><button class="btn btn-primary" type="submit">Ingresar</button></div>' +
      '<p class="note" style="text-align:center"><button type="button" class="link" data-auth="reset">¿Olvidaste tu contraseña?</button></p></form>';
  } else if (mode === 'register') {
    body = '<form id="regf"><div class="field"><label>Nombre completo</label><input name="full_name" required autocomplete="name"></div>' +
      '<div class="row2"><div class="field"><label>Teléfono / WhatsApp</label><input name="phone" required inputmode="tel" autocomplete="tel"></div><div class="field"><label>Ciudad</label><input name="city" autocomplete="address-level2"></div></div>' +
      '<div class="field"><label>Correo</label><input name="email" type="email" required autocomplete="email"></div>' +
      '<div class="field"><label>Contraseña (mínimo 6 caracteres)</label><input name="password" type="password" required minlength="6" autocomplete="new-password"></div>' +
      '<p class="form-error" id="aerr"></p><div class="mbtns"><button class="btn btn-primary" type="submit">Crear mi cuenta</button></div></form>';
  } else {
    body = '<form id="resetf"><p class="sub">Te enviaremos un enlace a tu correo para crear una nueva contraseña.</p>' +
      '<div class="field"><label>Correo</label><input name="email" type="email" required autocomplete="email"></div>' +
      '<p class="form-error" id="aerr"></p><div class="mbtns"><button type="button" class="btn btn-ghost" data-auth="login">Volver</button><button class="btn btn-primary" type="submit">Enviar enlace</button></div></form>';
  }
  openModal('<button class="x dclose" data-act="close" aria-label="Cerrar">×</button><h3>' + (mode === 'reset' ? 'Recuperar contraseña' : 'Tu cuenta ' + esc(brand().name)) + '</h3>' +
    (mode === 'reset' ? '' : '<p class="sub">Con tu cuenta guardas tus datos y sigues el estado de tus pedidos.</p>' + tabs) + body);
  setTimeout(() => $('#modal input')?.focus(), 50);
}

async function afterLogin() {
  S.user = await currentUser();
  S.profile = await getProfile().catch(() => null);
  render();
  const next = afterAuth; afterAuth = null;
  if (next === 'checkout') checkout(); else closeAll();
}

async function submitAuth(form) {
  const f = formData(form);
  const btn = form.querySelector('[type=submit]');
  const err = $('#aerr');
  err.textContent = '';
  busy(btn, true);
  try {
    if (form.id === 'loginf') {
      await signIn(f.email, f.password);
      toast('¡Hola de nuevo!');
      await afterLogin();
    } else if (form.id === 'regf') {
      const r = await signUp(f.email, f.password, { full_name: f.full_name, phone: f.phone, city: f.city });
      if (r.needsConfirmation) {
        openModal('<h3>Revisa tu correo</h3><p class="sub">Te enviamos un enlace a <b>' + esc(f.email) + '</b> para confirmar tu cuenta. Después de confirmarla podrás ingresar.</p><div class="mbtns"><button class="btn btn-primary" data-auth="login">Ir a ingresar</button></div>');
      } else {
        toast('¡Cuenta creada!');
        await afterLogin();
      }
    } else if (form.id === 'resetf') {
      await sendPasswordReset(f.email);
      openModal('<h3>Revisa tu correo</h3><p class="sub">Si existe una cuenta con <b>' + esc(f.email) + '</b>, recibirás un enlace para crear una nueva contraseña.</p><div class="mbtns"><button class="btn btn-ghost" data-act="close">Cerrar</button></div>');
    } else if (form.id === 'newpwf') {
      await updatePassword(f.password);
      toast('Contraseña actualizada');
      closeAll();
    }
  } catch (e) {
    busy(btn, false);
    err.textContent = errorText(e);
  }
}

function newPasswordModal() {
  openModal('<h3>Crea tu nueva contraseña</h3><form id="newpwf"><div class="field"><label>Nueva contraseña (mínimo 6 caracteres)</label><input name="password" type="password" minlength="6" required autocomplete="new-password"></div>' +
    '<p class="form-error" id="aerr"></p><div class="mbtns"><button class="btn btn-primary" type="submit">Guardar contraseña</button></div></form>');
}

async function accountModal(tab = 'orders') {
  if (!S.user) return authModal('login');
  const pr = S.profile || {};
  const tabs = '<div class="tabs"><button class="tab' + (tab === 'orders' ? ' on' : '') + '" data-acct="orders">Mis pedidos</button><button class="tab' + (tab === 'data' ? ' on' : '') + '" data-acct="data">Mis datos</button></div>';
  const head = '<button class="x dclose" data-act="close" aria-label="Cerrar">×</button><h3>Hola, ' + esc((pr.full_name || S.user.email).split(' ')[0]) + '</h3><p class="sub">' + esc(S.user.email) + '</p>' + tabs;
  const foot = '<div class="acct-foot">' + (pr.is_admin ? '<a class="btn btn-primary" href="admin.html">Panel de administración</a>' : '') + '<button class="btn btn-ghost" data-act="logout">Cerrar sesión</button></div>';
  if (tab === 'data') {
    openModal(head + '<form id="proff"><div class="field"><label>Nombre completo</label><input name="full_name" value="' + esc(pr.full_name || '') + '"></div>' +
      '<div class="row2"><div class="field"><label>Teléfono / WhatsApp</label><input name="phone" inputmode="tel" value="' + esc(pr.phone || '') + '"></div><div class="field"><label>Ciudad</label><input name="city" value="' + esc(pr.city || '') + '"></div></div>' +
      '<div class="field"><label>Dirección de entrega</label><input name="address" value="' + esc(pr.address || '') + '"></div>' +
      '<p class="form-error" id="perr"></p><div class="mbtns"><button class="btn btn-primary" type="submit">Guardar mis datos</button></div></form>' + foot);
    return;
  }
  openModal(head + '<div id="olist"><p class="note">Cargando tus pedidos…</p></div>' + foot);
  try {
    const orders = await myOrders();
    const el = $('#olist');
    if (!el) return;
    if (!orders.length) {
      el.innerHTML = '<div class="empty"><p style="font-weight:800;color:var(--ink)">Aún no tienes pedidos</p><p>Cuando compres, aquí verás el estado de cada pedido.</p></div>';
      return;
    }
    el.innerHTML = orders.map((o) => {
      const st = STATUS[o.status] || { label: o.status, color: '#555', bg: '#eee' };
      const d = new Date(o.created_at).toLocaleDateString('es-EC', { day: 'numeric', month: 'short', year: 'numeric' });
      return '<div class="ocard"><div class="ohead"><b>' + esc(o.code) + '</b><span class="status" style="color:' + st.color + ';background:' + st.bg + '">' + st.label + '</span></div>' +
        '<p class="note" style="margin:2px 0 8px">' + d + '</p>' +
        '<ul class="oitems">' + o.items.map((i) => '<li>' + i.qty + ' × ' + esc(i.name) + '<span>' + money(i.subtotal) + '</span></li>').join('') + '</ul>' +
        '<div class="ototal"><span>Total</span><b>' + money(o.total) + '</b></div>' +
        (o.status === 'pendiente_pago' ? '<button class="btn btn-ghost" style="width:100%;margin-top:10px" data-pay="' + esc(o.code) + '" data-total="' + o.total + '">Ver datos de pago</button>' : '') + '</div>';
    }).join('');
    S._orders = orders;
  } catch (e) {
    const el = $('#olist');
    if (el) el.innerHTML = '<p class="form-error">' + esc(errorText(e)) + '</p>';
  }
}

// ---------------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------------
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-view],[data-thumb],[data-dnav],[data-dq],[data-addq],[data-act],[data-q],[data-rm],[data-filter],[data-cat],[data-copy],[data-auth],[data-acct],[data-share],[data-pay]');
  if (!t) return;
  const d = t.dataset;
  if (d.view) { productDetail(d.view); return; }
  if (d.thumb) { dIdx = Number(d.thumb); productDetail(d.pid, true); return; }
  if (d.dnav) { const n = productImages(prod(d.pid)).length; dIdx = (dIdx + Number(d.dnav) + n) % n; productDetail(d.pid, true); return; }
  if (d.dq) {
    dQty = Math.max(1, Math.min(999, dQty + Number(d.dq)));
    $('#dqv').textContent = dQty;
    const a = document.querySelector('[data-addq]');
    if (a) $('#dtot').textContent = money(prod(a.dataset.addq).price * dQty);
    return;
  }
  if (d.addq) {
    const l = S.cart.find((x) => x.id === d.addq);
    if (l) l.q = Math.min(999, l.q + dQty); else S.cart.push({ id: d.addq, q: dQty });
    saveCart(); updateCartUI(); renderCart(); closeAll();
    toast(dQty + (dQty > 1 ? ' agregados' : ' agregado') + ' al carrito');
    return;
  }
  if (d.q) {
    S.cart.forEach((x) => { if (x.id === d.q) x.q = Math.min(999, x.q + Number(d.d)); });
    S.cart = S.cart.filter((x) => x.q > 0);
    saveCart(); updateCartUI(); renderCart();
    return;
  }
  if (d.rm) { S.cart = S.cart.filter((x) => x.id !== d.rm); saveCart(); updateCartUI(); renderCart(); return; }
  if (d.filter) {
    e.preventDefault();
    S.filter = d.filter;
    closeAll(); render();
    $('#shop')?.scrollIntoView();
    return;
  }
  if (d.cat) { S.filter = d.cat; render(); $('#shop')?.scrollIntoView(); return; }
  if (d.copy) {
    try { await navigator.clipboard.writeText(d.copy); toast('Copiado: ' + d.copy); } catch { toast(d.copy); }
    return;
  }
  if (d.auth) { e.preventDefault(); authModal(d.auth, d.after); return; }
  if (d.acct) { accountModal(d.acct); return; }
  if (d.share) { shareProduct(d.share); return; }
  if (d.pay) {
    const o = (S._orders || []).find((x) => x.code === d.pay);
    const itemsText = o ? o.items.map((i) => '• ' + i.qty + ' x ' + i.name + ' (' + money(i.subtotal) + ')').join('\n') : '';
    paymentModal(d.pay, Number(d.total), o ? o.customer : { name: S.profile?.full_name || '', phone: S.profile?.phone || '' }, itemsText, o?.notes);
    return;
  }
  switch (d.act) {
    case 'cart': e.preventDefault(); openDrawer(); break;
    case 'close': closeAll(); break;
    case 'checkout': checkout(); break;
    case 'account':
      e.preventDefault();
      $('#mnav')?.classList.remove('open');
      if (S.user) accountModal(); else authModal('login', null);
      break;
    case 'logout':
      await signOut();
      S.user = null; S.profile = null;
      closeAll(); render(); toast('Sesión cerrada');
      break;
    case 'menu': $('#mnav').classList.toggle('open'); t.classList.toggle('x-on'); break;
    case 'mclose': $('#mnav').classList.remove('open'); document.querySelector('.menu-btn')?.classList.remove('x-on'); break;
  }
});

document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'cform') return submitOrder(f);
  if (['loginf', 'regf', 'resetf', 'newpwf'].includes(f.id)) return submitAuth(f);
  if (f.id === 'proff') {
    const btn = f.querySelector('[type=submit]');
    busy(btn, true, 'Guardando…');
    try {
      await saveProfile(formData(f));
      S.profile = await getProfile();
      busy(btn, false);
      toast('Datos guardados');
    } catch (err) {
      busy(btn, false);
      $('#perr').textContent = errorText(err);
    }
  }
});

document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeAll(); });
window.addEventListener('hashchange', () => {
  const m = location.hash.match(/^#p-(.+)$/);
  if (m && prod(m[1])) productDetail(m[1]);
});

// ---------------------------------------------------------------------
// Inicio
// ---------------------------------------------------------------------
async function init() {
  loadCart();
  try {
    const data = await loadCatalog();
    Object.assign(S, { settings: data.settings, categories: data.categories, products: data.products, demo: data.demo });
  } catch (err) {
    $('#root').innerHTML = '<div class="loading"><img src="img/logo.png" alt="TRIP PAD"><p>No pudimos cargar el catálogo.</p><p class="note">' + esc(errorText(err)) + '</p><button class="btn btn-primary" onclick="location.reload()">Reintentar</button></div>';
    return;
  }
  cleanCart();
  if (configured) {
    S.user = await currentUser().catch(() => null);
    if (S.user) S.profile = await getProfile().catch(() => null);
    onAuthChange(async (event, user) => {
      if (event === 'PASSWORD_RECOVERY') { newPasswordModal(); return; }
      if (event === 'SIGNED_IN' && user && !S.user) { S.user = user; S.profile = await getProfile().catch(() => null); render(); }
      if (event === 'SIGNED_OUT') { S.user = null; S.profile = null; render(); }
    });
  }
  render();
  const m = location.hash.match(/^#p-(.+)$/);
  if (m && prod(m[1])) productDetail(m[1]);
}

init();
