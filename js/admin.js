// =====================================================================
//  Trip Pad · Panel de administración
// =====================================================================
import {
  configured, client, loadCatalog, currentUser, signIn, signOut, getProfile,
  sendPasswordReset, STATUS, money, esc, imgUrl, waLink, errorText,
} from './data.js';
const productArt = (p) => 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#111"/><text x="200" y="210" fill="#fff" font-family="Arial Black,Arial" font-weight="900" font-size="26" text-anchor="middle">' + String(p?.name || 'TRIP PAD').replace(/[<&>]/g, '') + '</text></svg>');

const A = {
  demo: !configured,
  user: null,
  view: 'resumen',
  settings: { brand: {}, bank: {} },
  categories: [],
  products: [],
  orders: [],
  orderFilter: 'activos',
  prodSearch: '',
  prodCat: 'all',
};
const COLORS = { black: '#0A0A0A', white: '#E9E6E1', grey: '#8A8A8A', red: '#D7261E', green: '#4E7D3A', blue: '#2B4BD8' };
const ICONS = ['book', 'pillow', 'scissors', 'pen', 'key', 'cube', 'party', 'mega', 'mug', 'bag'];
const I = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  orders: '<path d="M6 7h12l-1 13H7L6 7z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
  products: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  cats: '<path d="M4 6h16M4 12h16M4 18h10"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  store: '<path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M9 20v-6h6v6"/>',
  out: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="M16 17l5-5-5-5M21 12H9"/>',
  upload: '<path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/>',
};
const svg = (k) => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + I[k] + '</svg>';
const $ = (s) => document.querySelector(s);
const formData = (f) => Object.fromEntries([...f.elements].filter((e) => e.name).map((e) => [e.name, e.type === 'checkbox' ? e.checked : e.value.trim()]));
const catName = (id) => (A.categories.find((c) => c.id === id) || {}).name || 'Sin categoría';
const prodImg = (p) => (p.images && p.images.length ? imgUrl(p.images[0]) : productArt(p));
const slug = (s) => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

function toast(t, err) {
  const e = $('#toast');
  e.textContent = t;
  e.classList.toggle('err', !!err);
  e.classList.add('show');
  clearTimeout(toast.t);
  toast.t = setTimeout(() => e.classList.remove('show'), err ? 4200 : 2200);
}
function openModal(html) {
  const m = $('#modal');
  m.innerHTML = '<button class="mclose" data-act="close" aria-label="Cerrar">×</button>' + html;
  m.classList.add('open');
  $('#ov').classList.add('open');
  m.scrollTop = 0;
}
function closeModal() { $('#modal').classList.remove('open'); $('#ov').classList.remove('open'); $('.side')?.classList.remove('open'); }
function busy(btn, on, txt) {
  if (!btn) return;
  if (on) { btn.dataset.txt = btn.innerHTML; btn.innerHTML = txt || 'Guardando…'; btn.disabled = true; }
  else { btn.innerHTML = btn.dataset.txt || btn.innerHTML; btn.disabled = false; }
}
function guardDemo() {
  if (A.demo) { toast('Vista previa: conecta Supabase para guardar cambios', true); return true; }
  return false;
}

// ---------------------------------------------------------------------
// Datos
// ---------------------------------------------------------------------
async function loadAll() {
  const d = await loadCatalog({ includeInactive: true });
  A.settings = d.settings;
  A.categories = d.categories;
  A.products = d.products;
  await loadOrders();
}
async function loadOrders() {
  if (A.demo) { A.orders = demoOrders(); return; }
  const s = await client();
  const { data, error } = await s.from('orders').select('*').order('created_at', { ascending: false }).limit(500);
  if (error) throw error;
  A.orders = data;
}
function demoOrders() {
  const now = Date.now();
  const mk = (i, code, status, name, items, hoursAgo) => ({
    id: i, code, status, customer: { name, phone: '0991234567', city: 'Quito' }, notes: i === 1 ? 'Entregar en la tarde' : '',
    admin_notes: '', created_at: new Date(now - hoursAgo * 3600e3).toISOString(),
    items: items.map(([id, qty]) => { const p = A.products.find((x) => x.id === id) || { name: id, price: 0 }; return { id, name: p.name, price: p.price, qty, subtotal: p.price * qty }; }),
    get total() { return this.items.reduce((t, x) => t + x.subtotal, 0); },
  });
  return [
    mk(1, 'TP-104233', 'pendiente_pago', 'Andrés Mora', [['gold-grill', 1], ['hell-ride', 1]], 3),
    mk(2, 'TP-104198', 'en_produccion', 'Daniela Ruiz', [['two-faces', 2]], 30),
    mk(3, 'TP-104150', 'entregado', 'Kevin Paz', [['high-score', 1]], 120),
  ].map((o) => ({ ...o, total: o.total }));
}

async function saveRow(table, row, isNew) {
  const s = await client();
  const q = isNew ? s.from(table).insert(row).select().single() : s.from(table).update(row).eq('id', row.id).select().single();
  const { data, error } = await q;
  if (error) throw error;
  return data;
}

/** Reduce la foto en el navegador (máx. 1600 px, JPEG) antes de subirla. */
async function compress(file) {
  if (!/^image\//.test(file.type) || file.type === 'image/gif' || file.type === 'image/svg+xml') return file;
  try {
    const bmp = await createImageBitmap(file);
    const max = 1600;
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (k === 1 && file.size < 600 * 1024) return file;
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.84));
    return blob || file;
  } catch { return file; }
}
async function uploadImage(file, productId) {
  const s = await client();
  const blob = await compress(file);
  const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
  const path = (productId || 'general') + '/' + Date.now() + '-' + Math.random().toString(36).slice(2, 7) + '.' + ext;
  const { error } = await s.storage.from('productos').upload(path, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000' });
  if (error) throw error;
  return s.storage.from('productos').getPublicUrl(path).data.publicUrl;
}
async function deleteStoredImage(url) {
  if (A.demo || !/\/storage\/v1\/object\/public\/productos\//.test(url)) return;
  const path = decodeURIComponent(url.split('/storage/v1/object/public/productos/')[1] || '');
  if (!path) return;
  const s = await client();
  await s.storage.from('productos').remove([path]);
}

// ---------------------------------------------------------------------
// Pantallas de acceso
// ---------------------------------------------------------------------
function loginScreen(msg) {
  $('#app').innerHTML = '<div class="center"><div class="card auth"><img src="img/logo.png" alt="Trip Pad" style="height:56px">' +
    '<h1>Administración</h1><p class="sub">Ingresa con tu cuenta de administrador.</p>' +
    '<form id="loginf"><div class="field"><label>Correo</label><input name="email" type="email" required autocomplete="email"></div>' +
    '<div class="field"><label>Contraseña</label><input name="password" type="password" required autocomplete="current-password"></div>' +
    '<p class="form-error" id="lerr">' + esc(msg || '') + '</p><button class="btn btn-primary" style="width:100%" type="submit">Ingresar</button></form>' +
    '<p class="hint" style="margin-top:14px;text-align:center"><button class="btn-link" data-act="reset" style="text-decoration:underline;font-weight:800;color:var(--ink)">¿Olvidaste tu contraseña?</button> · <a href="index.html" style="color:var(--ink);font-weight:800">Ir a la tienda</a></p></div></div>';
}

function notAdminScreen(email) {
  $('#app').innerHTML = '<div class="center"><div class="card setup"><h1>Tu cuenta aún no es administradora</h1>' +
    '<p style="margin-top:8px">Ingresaste como <b>' + esc(email) + '</b>. Para darle permisos de administrador, abre Supabase → <b>SQL Editor</b> y ejecuta:</p>' +
    "<pre>update public.profiles set is_admin = true\nwhere id = (select id from auth.users where email = '" + esc(email) + "');</pre>" +
    '<p>Luego vuelve a esta página.</p><div class="mbtns"><button class="btn btn-blue" onclick="location.reload()">Ya lo hice, recargar</button><button class="btn btn-ghost" data-act="logout">Cerrar sesión</button></div></div></div>';
}

// ---------------------------------------------------------------------
// Estructura
// ---------------------------------------------------------------------
const VIEWS = [
  ['resumen', 'Resumen', 'home'],
  ['pedidos', 'Pedidos', 'orders'],
  ['productos', 'Productos', 'products'],
  ['categorias', 'Categorías', 'cats'],
  ['ajustes', 'Ajustes y banco', 'settings'],
];

function shell() {
  const pend = A.orders.filter((o) => o.status === 'pendiente_pago').length;
  $('#app').innerHTML =
    '<div class="mtop"><button data-act="menu" aria-label="Menú">☰</button><b>Administración</b><img src="img/logo-white.png" alt=""></div>' +
    '<div class="shell"><aside class="side"><div class="brand"><img src="img/logo-white.png" alt="TRIP PAD"></div>' +
    VIEWS.map(([id, label, ic]) => '<button class="nav-item' + (A.view === id ? ' on' : '') + '" data-view="' + id + '">' + svg(ic) + label +
      (id === 'pedidos' && pend ? '<span class="count">' + pend + '</span>' : '') + '</button>').join('') +
    '<div class="spacer"></div><a class="nav-item" href="index.html" target="_blank">' + svg('store') + 'Ver tienda</a>' +
    (A.demo ? '' : '<button class="nav-item" data-act="logout">' + svg('out') + 'Cerrar sesión</button><div class="who">' + esc(A.user?.email || '') + '</div>') +
    '</aside><main class="main" id="main"></main></div>';
  renderView();
}

function renderView() {
  document.querySelectorAll('.nav-item[data-view]').forEach((b) => b.classList.toggle('on', b.dataset.view === A.view));
  const demo = A.demo ? '<div class="demo-bar">Vista previa con el catálogo de ejemplo. Los cambios no se guardan hasta conectar Supabase (ver README).</div>' : '';
  const v = { resumen: viewResumen, pedidos: viewPedidos, productos: viewProductos, categorias: viewCategorias, ajustes: viewAjustes }[A.view];
  $('#main').innerHTML = demo + v();
  if (location.hash !== '#' + A.view) history.replaceState(null, '', '#' + A.view);
}

// ---------------------------------------------------------------------
// Resumen
// ---------------------------------------------------------------------
function viewResumen() {
  const valid = A.orders.filter((o) => o.status !== 'cancelado');
  const now = new Date();
  const month = valid.filter((o) => { const d = new Date(o.created_at); return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear(); });
  const paid = (o) => !['pendiente_pago', 'cancelado'].includes(o.status);
  const pend = A.orders.filter((o) => o.status === 'pendiente_pago');
  const prod = A.orders.filter((o) => ['pago_recibido', 'en_produccion', 'listo'].includes(o.status));
  const noPhoto = A.products.filter((p) => p.active && !(p.images || []).length);
  let h = '<div class="top"><h1>Resumen</h1><button class="btn btn-primary" data-newprod="1">+ Nuevo producto</button></div>' +
    '<div class="stats">' +
    '<div class="stat hl"><span>Pendientes de pago</span><b>' + pend.length + '</b></div>' +
    '<div class="stat"><span>Por preparar / entregar</span><b>' + prod.length + '</b></div>' +
    '<div class="stat"><span>Pedidos este mes</span><b>' + month.length + '</b></div>' +
    '<div class="stat"><span>Ventas pagadas del mes</span><b>' + money(month.filter(paid).reduce((t, o) => t + Number(o.total), 0)) + '</b></div></div>';
  h += '<h2 class="section-title">Pedidos recientes</h2>' + ordersList(A.orders.slice(0, 6));
  if (noPhoto.length) {
    h += '<h2 class="section-title">Productos activos sin foto (' + noPhoto.length + ')</h2><p class="hint" style="margin-bottom:10px">Muestran una ilustración. Sube una foto real para vender mejor.</p>' + productsList(noPhoto.slice(0, 8));
  }
  return h;
}

// ---------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------
function ordersList(list) {
  if (!list.length) return '<div class="list"><div class="empty">No hay pedidos aquí todavía.</div></div>';
  return '<div class="list">' + list.map((o) => {
    const st = STATUS[o.status] || { label: o.status, color: '#555', bg: '#eee' };
    const d = new Date(o.created_at);
    return '<div class="item ord" data-order="' + o.id + '"><div class="c1"><span class="mono">' + esc(o.code) + '</span><p>' + d.toLocaleDateString('es-EC', { day: 'numeric', month: 'short' }) + ' · ' + d.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' }) + '</p></div>' +
      '<div class="c2" style="min-width:0"><h4>' + esc(o.customer?.name) + '</h4><p>' + o.items.reduce((n, i) => n + i.qty, 0) + ' artículo(s) · ' + esc(o.items.map((i) => i.name).join(', ')) + '</p></div>' +
      '<div class="c3"><b>' + money(o.total) + '</b></div><div class="c4"><span class="status" style="color:' + st.color + ';background:' + st.bg + '">' + st.label + '</span></div></div>';
  }).join('') + '</div>';
}

function viewPedidos() {
  const groups = {
    activos: (o) => !['entregado', 'cancelado'].includes(o.status),
    todos: () => true,
    ...Object.fromEntries(Object.keys(STATUS).map((k) => [k, (o) => o.status === k])),
  };
  const labels = { activos: 'Activos', todos: 'Todos', ...Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v.label])) };
  const list = A.orders.filter(groups[A.orderFilter] || groups.activos);
  return '<div class="top"><h1>Pedidos</h1><button class="btn btn-ghost" data-act="reload-orders">Actualizar</button></div>' +
    '<div class="chips">' + Object.keys(labels).map((k) => '<button class="chip' + (A.orderFilter === k ? ' on' : '') + '" data-ofilter="' + k + '">' + labels[k] +
      ' (' + A.orders.filter(groups[k]).length + ')</button>').join('') + '</div>' + ordersList(list);
}

function orderModal(id) {
  const o = A.orders.find((x) => String(x.id) === String(id));
  if (!o) return;
  const c = o.customer || {};
  const d = new Date(o.created_at);
  const brand = A.settings.brand || {};
  const msg = (st) => ({
    pago_recibido: 'Hola ' + c.name + ', recibimos tu pago del pedido ' + o.code + '. ¡Gracias! Ya empezamos a prepararlo. — ' + brand.name,
    en_produccion: 'Hola ' + c.name + ', tu pedido ' + o.code + ' ya está en producción. Te avisamos cuando esté listo. — ' + brand.name,
    listo: 'Hola ' + c.name + ', ¡tu pedido ' + o.code + ' está listo! Coordinemos la entrega. — ' + brand.name,
  }[st] || 'Hola ' + c.name + ', te escribimos de ' + brand.name + ' sobre tu pedido ' + o.code + '.');
  openModal('<h2>Pedido ' + esc(o.code) + '</h2><p class="sub">' + d.toLocaleString('es-EC', { dateStyle: 'long', timeStyle: 'short' }) + (o.user_id ? ' · Cliente con cuenta' : ' · Compra como invitado') + '</p>' +
    '<div class="kv"><span>Cliente</span><b>' + esc(c.name) + '</b><span>Teléfono</span><b>' + esc(c.phone) + '</b>' +
    (c.email ? '<span>Correo</span><b>' + esc(c.email) + '</b>' : '') + '<span>Ciudad</span><b>' + esc(c.city || '—') + '</b>' +
    (c.address ? '<span>Dirección</span><b>' + esc(c.address) + '</b>' : '') + '</div>' +
    (o.notes ? '<div class="notes"><b>Personalización:</b>\n' + esc(o.notes) + '</div>' : '') +
    '<div class="oitems">' + o.items.map((i) => '<div><span>' + i.qty + ' × ' + esc(i.name) + ' <span class="hint">(' + money(i.price) + ' c/u)</span></span><b>' + money(i.subtotal) + '</b></div>').join('') +
    '<div><span>Total</span><span>' + money(o.total) + '</span></div></div>' +
    '<p class="hint" style="margin-bottom:8px">Estado del pedido (el cliente lo ve en "Mi cuenta"):</p>' +
    '<div class="st-grid">' + Object.entries(STATUS).map(([k, v]) => '<button class="st-btn' + (o.status === k ? ' on' : '') + '" data-setstatus="' + k + '" data-oid="' + o.id + '" style="color:' + v.color + ';background:' + v.bg + '">' + v.label + '</button>').join('') + '</div>' +
    '<div class="field"><label>Notas internas (solo las ve el administrador)</label><textarea id="anotes" rows="2">' + esc(o.admin_notes || '') + '</textarea></div>' +
    '<div class="mbtns"><a class="btn btn-blue" target="_blank" rel="noopener" href="' + waLink(normalizePhone(c.phone), msg(o.status)) + '">Escribir por WhatsApp</a>' +
    '<button class="btn btn-ghost" data-savenotes="' + o.id + '">Guardar notas</button><span class="grow"></span>' +
    '<button class="btn btn-danger btn-sm" data-delorder="' + o.id + '">Eliminar</button></div>');
}
function normalizePhone(p) {
  const d = String(p || '').replace(/\D/g, '');
  if (d.startsWith('0') && d.length === 10) return '593' + d.slice(1);
  return d;
}
async function updateOrder(id, fields) {
  const o = A.orders.find((x) => String(x.id) === String(id));
  if (guardDemo()) return false;
  const s = await client();
  const { error } = await s.from('orders').update(fields).eq('id', o.id);
  if (error) throw error;
  Object.assign(o, fields);
  return true;
}

// ---------------------------------------------------------------------
// Productos
// ---------------------------------------------------------------------
function productsList(list) {
  if (!list.length) return '<div class="list"><div class="empty">No hay productos con ese filtro.</div></div>';
  return '<div class="list">' + list.map((p) => '<div class="item prod"><img class="thumb" src="' + prodImg(p) + '" alt="" loading="lazy">' +
    '<div class="info" style="min-width:0"><h4>' + esc(p.name) + (p.featured ? '<span class="tag">Destacado</span>' : '') + (!p.active ? '<span class="tag off">Oculto</span>' : '') + '</h4>' +
    '<p>' + esc(catName(p.category_id)) + ' · ' + (p.images || []).length + ' foto(s)</p></div>' +
    '<label class="price-inp" title="0 = bajo cotización"><span>$</span><input type="number" min="0" step="0.01" value="' + Number(p.price).toFixed(2) + '" data-price="' + esc(p.id) + '" aria-label="Precio"></label>' +
    '<div class="tgl-wrap"><button class="toggle' + (p.active ? ' on' : '') + '" data-active="' + esc(p.id) + '" aria-label="Visible en la tienda"></button>' + (p.active ? 'Visible' : 'Oculto') + '</div>' +
    '<div class="actions"><button class="btn btn-ghost btn-sm" data-editprod="' + esc(p.id) + '">Editar</button></div></div>').join('') + '</div>';
}

function viewProductos() {
  const q = A.prodSearch.toLowerCase();
  const list = A.products.filter((p) => (A.prodCat === 'all' || p.category_id === A.prodCat) && (!q || (p.name + ' ' + p.description).toLowerCase().includes(q)));
  return '<div class="top"><h1>Productos</h1><button class="btn btn-primary" data-newprod="1">+ Nuevo producto</button></div>' +
    '<div class="toolbar"><input class="inp" id="psearch" placeholder="Buscar producto…" value="' + esc(A.prodSearch) + '">' +
    '<select class="inp" id="pcat"><option value="all">Todas las categorías</option>' + A.categories.map((c) => '<option value="' + esc(c.id) + '"' + (A.prodCat === c.id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></div>' +
    '<p class="hint" style="margin-bottom:10px">Cambia el precio directamente en la lista (se guarda al salir del campo). Precio 0 = "bajo cotización".</p>' +
    '<div id="plist">' + productsList(list) + '</div>';
}

let editImgs = [];
function productModal(id) {
  const isNew = !id;
  const p = isNew ? { name: '', description: '', price: '', category_id: A.prodCat !== 'all' ? A.prodCat : (A.categories[0] || {}).id, images: [], active: true, featured: false } : A.products.find((x) => x.id === id);
  editImgs = [...(p.images || [])];
  openModal('<h2>' + (isNew ? 'Nuevo producto' : 'Editar producto') + '</h2><p class="sub">La primera foto es la principal en el catálogo.</p>' +
    '<form id="pform" data-id="' + esc(p.id || '') + '">' +
    '<div class="field"><label>Fotos</label><div class="imgs" id="imgs"></div><p class="uploading" id="upmsg"></p><input type="file" id="pfiles" accept="image/*" multiple hidden></div>' +
    '<div class="field"><label>Nombre</label><input name="name" required maxlength="120" value="' + esc(p.name) + '"></div>' +
    '<div class="field"><label>Descripción</label><textarea name="description" rows="3" maxlength="600">' + esc(p.description) + '</textarea></div>' +
    '<div class="row"><div class="field"><label>Precio (USD) · 0 = bajo cotización</label><input name="price" type="number" min="0" step="0.01" required value="' + esc(p.price) + '"></div>' +
    '<div class="field"><label>Precio anterior, tachado (vacío = sin promo)</label><input name="compare_price" type="number" min="0" step="0.01" value="' + esc(p.compare_price ?? '') + '"></div></div><div class="row">' +
    '<div class="field"><label>Categoría</label><select name="category_id">' + A.categories.map((c) => '<option value="' + esc(c.id) + '"' + (c.id === p.category_id ? ' selected' : '') + '>' + esc(c.name) + '</option>').join('') + '</select></div></div>' +
    '<label class="check"><input type="checkbox" name="active"' + (p.active ? ' checked' : '') + '> Visible en la tienda</label>' +
    '<label class="check"><input type="checkbox" name="featured"' + (p.featured ? ' checked' : '') + '> Destacado (aparece en la portada)</label>' +
    '<p class="form-error" id="perr"></p>' +
    '<div class="mbtns">' + (isNew ? '' : '<button type="button" class="btn btn-danger btn-sm" data-delprod="' + esc(p.id) + '">Eliminar</button>') +
    '<span class="grow"></span><button type="button" class="btn btn-ghost" data-act="close">Cancelar</button><button class="btn btn-primary" type="submit">Guardar</button></div></form>');
  renderImgs(p);
}
function renderImgs(p) {
  const box = $('#imgs');
  if (!box) return;
  box.innerHTML = editImgs.map((u, i) => '<div class="imgbox' + (i === 0 ? ' main' : '') + '"><img src="' + imgUrl(u) + '" alt="">' + (i === 0 ? '<span class="lbl">Principal</span>' : '') +
    '<div class="ctr"><button type="button" data-imgmove="' + i + '" data-dir="-1" title="Mover a la izquierda"' + (i === 0 ? ' style="visibility:hidden"' : '') + '>‹</button>' +
    '<button type="button" class="del" data-imgdel="' + i + '" title="Quitar">✕</button>' +
    '<button type="button" data-imgmove="' + i + '" data-dir="1" title="Mover a la derecha"' + (i === editImgs.length - 1 ? ' style="visibility:hidden"' : '') + '>›</button></div></div>').join('') +
    '<button type="button" class="drop" id="drop" data-act="pick">' + svg('upload') + 'Subir fotos<span class="hint">o arrástralas aquí</span></button>';
  if (!editImgs.length) box.insertAdjacentHTML('afterbegin', '<div class="imgbox"><img src="' + productArt(p || {}) + '" alt=""><span class="lbl" style="background:var(--muted)">Ilustración</span></div>');
  const drop = $('#drop');
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
  drop.addEventListener('drop', (e) => handleFiles(e.dataTransfer.files));
}
async function handleFiles(files) {
  files = [...(files || [])].filter((f) => /^image\//.test(f.type));
  if (!files.length) return;
  if (guardDemo()) return;
  const form = $('#pform');
  const pid = form.dataset.id || 'nuevo';
  const msg = $('#upmsg');
  const btn = form.querySelector('[type=submit]');
  btn.disabled = true;
  let done = 0;
  for (const f of files) {
    msg.textContent = 'Subiendo ' + (done + 1) + ' de ' + files.length + '…';
    try {
      editImgs.push(await uploadImage(f, pid));
      done++;
      renderImgs();
    } catch (e) {
      toast('No se pudo subir ' + f.name + ': ' + errorText(e), true);
    }
  }
  msg.textContent = done ? done + ' foto(s) subida(s). Recuerda pulsar Guardar.' : '';
  btn.disabled = false;
}

async function saveProduct(form) {
  if (guardDemo()) return;
  const f = formData(form);
  const btn = form.querySelector('[type=submit]');
  $('#perr').textContent = '';
  const isNew = !form.dataset.id;
  const row = {
    name: f.name, description: f.description, price: Math.max(0, Number(f.price) || 0),
    compare_price: Number(f.compare_price) > 0 ? Number(f.compare_price) : null,
    category_id: f.category_id || null, active: f.active, featured: f.featured, images: editImgs,
  };
  if (isNew) {
    row.id = (slug(f.name) || 'producto') + '-' + Math.random().toString(36).slice(2, 6);
    row.sort = (A.products.reduce((m, p) => Math.max(m, p.sort || 0), 0) || 0) + 10;
  } else row.id = form.dataset.id;
  busy(btn, true);
  try {
    const saved = await saveRow('products', row, isNew);
    if (isNew) A.products.push(saved);
    else Object.assign(A.products.find((p) => p.id === row.id), saved);
    closeModal(); renderView(); toast('Producto guardado');
  } catch (e) {
    busy(btn, false);
    $('#perr').textContent = errorText(e);
  }
}

async function quickUpdateProduct(id, fields, okMsg) {
  if (guardDemo()) { renderView(); return; }
  const p = A.products.find((x) => x.id === id);
  const before = { ...p };
  Object.assign(p, fields);
  try {
    const s = await client();
    const { error } = await s.from('products').update(fields).eq('id', id);
    if (error) throw error;
    toast(okMsg);
  } catch (e) {
    Object.assign(p, before);
    toast(errorText(e), true);
  }
  if (A.view === 'productos') { $('#plist').innerHTML = productsList(filteredProducts()); } else renderView();
}
function filteredProducts() {
  const q = A.prodSearch.toLowerCase();
  return A.products.filter((p) => (A.prodCat === 'all' || p.category_id === A.prodCat) && (!q || (p.name + ' ' + p.description).toLowerCase().includes(q)));
}

// ---------------------------------------------------------------------
// Categorías
// ---------------------------------------------------------------------
function viewCategorias() {
  const sorted = [...A.categories].sort((a, b) => a.sort - b.sort);
  return '<div class="top"><h1>Categorías</h1><button class="btn btn-primary" data-newcat="1">+ Nueva categoría</button></div>' +
    '<p class="hint" style="margin-bottom:10px">Usa las flechas para cambiar el orden en que aparecen en la tienda.</p>' +
    '<div class="list">' + sorted.map((c, i) => {
      const n = A.products.filter((p) => p.category_id === c.id).length;
      return '<div class="item cat"><span class="dot" style="background:' + COLORS[c.color] + '"></span><div style="min-width:0"><h4>' + esc(c.name) + (!c.active ? '<span class="tag off">Oculta</span>' : '') + '</h4><p>' + n + ' producto(s) · ' + esc(c.description) + '</p></div>' +
        '<div class="actions"><button class="btn btn-ghost btn-sm" data-catmove="' + esc(c.id) + '" data-dir="-1"' + (i === 0 ? ' disabled' : '') + ' aria-label="Subir">↑</button>' +
        '<button class="btn btn-ghost btn-sm" data-catmove="' + esc(c.id) + '" data-dir="1"' + (i === sorted.length - 1 ? ' disabled' : '') + ' aria-label="Bajar">↓</button>' +
        '<button class="btn btn-ghost btn-sm" data-editcat="' + esc(c.id) + '">Editar</button></div></div>';
    }).join('') + '</div>';
}
function categoryModal(id) {
  const isNew = !id;
  const c = isNew ? { name: '', description: '', color: 'black', icon: 'cube', active: true } : A.categories.find((x) => x.id === id);
  openModal('<h2>' + (isNew ? 'Nueva categoría' : 'Editar categoría') + '</h2><form id="cform" data-id="' + esc(c.id || '') + '">' +
    '<div class="field"><label>Nombre</label><input name="name" required maxlength="60" value="' + esc(c.name) + '"></div>' +
    '<div class="field"><label>Descripción</label><textarea name="description" rows="2" maxlength="300">' + esc(c.description) + '</textarea></div>' +
    '<div class="row"><div class="field"><label>Color</label><select name="color">' + Object.keys(COLORS).map((k) => '<option value="' + k + '"' + (c.color === k ? ' selected' : '') + '>' + ({ black: 'Negro', white: 'Hueso', grey: 'Gris', red: 'Rojo', green: 'Verde', blue: 'Azul' })[k] + '</option>').join('') + '</select></div>' +
    '<div class="field"><label>Ícono</label><select name="icon">' + ICONS.map((k) => '<option value="' + k + '"' + (c.icon === k ? ' selected' : '') + '>' + ({ book: 'Libro', pillow: 'Almohada', scissors: 'Tijeras', pen: 'Esfero', key: 'Llave', cube: 'Cubo 3D', party: 'Fiesta', mega: 'Megáfono', mug: 'Taza', bag: 'Bolso' })[k] + '</option>').join('') + '</select></div></div>' +
    '<label class="check"><input type="checkbox" name="active"' + (c.active ? ' checked' : '') + '> Visible en la tienda</label>' +
    '<p class="form-error" id="cerr"></p><div class="mbtns">' + (isNew ? '' : '<button type="button" class="btn btn-danger btn-sm" data-delcat="' + esc(c.id) + '">Eliminar</button>') +
    '<span class="grow"></span><button type="button" class="btn btn-ghost" data-act="close">Cancelar</button><button class="btn btn-primary" type="submit">Guardar</button></div></form>');
}
async function saveCategory(form) {
  if (guardDemo()) return;
  const f = formData(form);
  const isNew = !form.dataset.id;
  const row = { name: f.name, description: f.description, color: f.color, icon: f.icon, active: f.active };
  if (isNew) {
    let id = slug(f.name) || 'categoria';
    while (A.categories.some((c) => c.id === id)) id += '-2';
    row.id = id;
    row.sort = A.categories.reduce((m, c) => Math.max(m, c.sort), 0) + 10;
  } else row.id = form.dataset.id;
  const btn = form.querySelector('[type=submit]');
  busy(btn, true);
  try {
    const saved = await saveRow('categories', row, isNew);
    if (isNew) A.categories.push(saved); else Object.assign(A.categories.find((c) => c.id === row.id), saved);
    closeModal(); renderView(); toast('Categoría guardada');
  } catch (e) { busy(btn, false); $('#cerr').textContent = errorText(e); }
}
async function moveCategory(id, dir) {
  if (guardDemo()) return;
  const sorted = [...A.categories].sort((a, b) => a.sort - b.sort);
  const i = sorted.findIndex((c) => c.id === id);
  const j = i + dir;
  if (j < 0 || j >= sorted.length) return;
  [sorted[i], sorted[j]] = [sorted[j], sorted[i]];
  sorted.forEach((c, k) => { c.sort = k * 10; });
  renderView();
  try {
    const s = await client();
    const res = await Promise.all([sorted[i], sorted[j]].map((c) => s.from('categories').update({ sort: c.sort }).eq('id', c.id)));
    const err = res.find((r) => r.error);
    if (err) throw err.error;
  } catch (e) { toast(errorText(e), true); }
}

// ---------------------------------------------------------------------
// Ajustes
// ---------------------------------------------------------------------
function viewAjustes() {
  const b = A.settings.brand || {}, k = A.settings.bank || {};
  const f = (name, label, val, attrs = '') => '<div class="field"><label>' + label + '</label><input name="' + name + '" value="' + esc(val || '') + '" ' + attrs + '></div>';
  return '<div class="top"><h1>Ajustes y banco</h1></div>' +
    '<form id="bankf" class="card" style="margin-bottom:18px"><h2 style="font-size:20px;margin-bottom:4px">Cuenta para transferencias</h2><p class="hint" style="margin-bottom:14px">Es lo que ven tus clientes al finalizar la compra.</p>' +
    '<div class="row">' + f('bank', 'Banco', k.bank) + '<div class="field"><label>Tipo de cuenta</label><select name="type">' + ['Cuenta transaccional (ahorros)', 'Cuenta de ahorros', 'Cuenta corriente'].map((t) => '<option' + (k.type === t ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></div></div>' +
    '<div class="row">' + f('number', 'Número de cuenta', k.number, 'inputmode="numeric"') + f('holder', 'Titular', k.holder) + '</div>' +
    '<div class="row">' + f('idnum', 'Cédula / RUC', k.idnum, 'inputmode="numeric"') + f('email', 'Correo para comprobantes (opcional)', k.email, 'type="email"') + '</div>' +
    '<button class="btn btn-primary" type="submit">Guardar datos bancarios</button></form>' +
    '<form id="brandf" class="card"><h2 style="font-size:20px;margin-bottom:14px">Marca y contacto</h2>' +
    '<div class="row">' + f('name', 'Nombre de la marca', b.name) + f('city', 'Ciudad', b.city) + '</div>' +
    f('slogan', 'Eslogan (portada)', b.slogan) + f('tagline', 'Descripción corta', b.tagline) +
    '<div class="row">' + f('drop', 'Nombre del drop (ej. DROP 001)', b.drop) + f('parent', 'Marca madre', b.parent) + '</div>' +
    f('announcement', 'Barra de anuncios (arriba de la tienda)', b.announcement) +
    '<div class="field"><label>Detalles del pad (una línea por dato, formato "Nombre: valor")</label><textarea name="specs" rows="5">' + esc(b.specs || 'Medidas: 25 × 21 cm (estándar)\nGrosor: 3 mm\nImpresión: Sublimada a todo color\nSuperficie: Tela de deslizamiento suave\nBase: Caucho antideslizante') + '</textarea></div>' +
    '<div class="field"><label>Información de entrega</label><textarea name="delivery" rows="3">' + esc(b.delivery || 'Entrega gratis en el sector La Pradera (Quito), cerca de la parada del Metro La Carolina, frente al Mall El Jardín. No hacemos entregas a domicilio. Después de tu compra escríbenos por WhatsApp para coordinar el día y la hora.') + '</textarea></div>' +
    '<div class="row3">' + f('whatsapp', 'WhatsApp (con 593, sin +)', b.whatsapp, 'inputmode="tel"') + f('instagram', 'Instagram (sin @)', b.instagram) + f('email', 'Correo', b.email, 'type="email"') + '</div>' +
    '<button class="btn btn-primary" type="submit">Guardar marca y contacto</button></form>';
}
async function saveSettings(key, form) {
  if (guardDemo()) return;
  const value = { ...(A.settings[key] || {}), ...formData(form) };
  if (key === 'brand') value.whatsapp = String(value.whatsapp).replace(/\D/g, '').replace(/^0(\d{9})$/, '593$1');
  if (key === 'brand') value.instagram = String(value.instagram).replace(/^@/, '');
  const btn = form.querySelector('[type=submit]');
  busy(btn, true);
  try {
    const s = await client();
    const { error } = await s.from('settings').upsert({ key, value });
    if (error) throw error;
    A.settings[key] = value;
    busy(btn, false);
    toast('Guardado');
  } catch (e) { busy(btn, false); toast(errorText(e), true); }
}

// ---------------------------------------------------------------------
// Eventos
// ---------------------------------------------------------------------
document.addEventListener('click', async (e) => {
  const t = e.target.closest('[data-act],[data-view],[data-order],[data-ofilter],[data-setstatus],[data-savenotes],[data-delorder],[data-newprod],[data-editprod],[data-delprod],[data-active],[data-imgmove],[data-imgdel],[data-newcat],[data-editcat],[data-delcat],[data-catmove]');
  if (!t || t.disabled) return;
  const d = t.dataset;
  try {
    if (d.view) { A.view = d.view; closeModal(); renderView(); window.scrollTo(0, 0); return; }
    if (d.order) { orderModal(d.order); return; }
    if (d.ofilter) { A.orderFilter = d.ofilter; renderView(); return; }
    if (d.setstatus) {
      if (await updateOrder(d.oid, { status: d.setstatus })) { toast('Estado actualizado: ' + STATUS[d.setstatus].label); orderModal(d.oid); renderView(); shellCount(); }
      return;
    }
    if (d.savenotes) { if (await updateOrder(d.savenotes, { admin_notes: $('#anotes').value })) toast('Notas guardadas'); return; }
    if (d.delorder) {
      if (guardDemo()) return;
      if (t.dataset.confirm !== '1') { t.dataset.confirm = '1'; t.textContent = '¿Seguro? Toca de nuevo'; return; }
      const s = await client();
      const { error } = await s.from('orders').delete().eq('id', d.delorder);
      if (error) throw error;
      A.orders = A.orders.filter((o) => String(o.id) !== String(d.delorder));
      closeModal(); renderView(); shellCount(); toast('Pedido eliminado');
      return;
    }
    if (d.newprod) { productModal(null); return; }
    if (d.editprod) { productModal(d.editprod); return; }
    if (d.delprod) {
      if (guardDemo()) return;
      if (t.dataset.confirm !== '1') { t.dataset.confirm = '1'; t.textContent = '¿Seguro? Toca de nuevo'; return; }
      const p = A.products.find((x) => x.id === d.delprod);
      const s = await client();
      const { error } = await s.from('products').delete().eq('id', d.delprod);
      if (error) throw error;
      await Promise.all((p.images || []).map((u) => deleteStoredImage(u).catch(() => {})));
      A.products = A.products.filter((x) => x.id !== d.delprod);
      closeModal(); renderView(); toast('Producto eliminado');
      return;
    }
    if (d.active) { const p = A.products.find((x) => x.id === d.active); quickUpdateProduct(p.id, { active: !p.active }, p.active ? 'Producto oculto' : 'Producto visible'); return; }
    if (d.imgmove) {
      const i = Number(d.imgmove), j = i + Number(d.dir);
      [editImgs[i], editImgs[j]] = [editImgs[j], editImgs[i]];
      renderImgs(); return;
    }
    if (d.imgdel) { editImgs.splice(Number(d.imgdel), 1); renderImgs(); $('#upmsg').textContent = 'Foto quitada. Pulsa Guardar para confirmar.'; return; }
    if (d.newcat) { categoryModal(null); return; }
    if (d.editcat) { categoryModal(d.editcat); return; }
    if (d.catmove) { moveCategory(d.catmove, Number(d.dir)); return; }
    if (d.delcat) {
      if (guardDemo()) return;
      const n = A.products.filter((p) => p.category_id === d.delcat).length;
      if (t.dataset.confirm !== '1') { t.dataset.confirm = '1'; t.textContent = n ? '¿Seguro? ' + n + ' producto(s) quedarán sin categoría' : '¿Seguro? Toca de nuevo'; return; }
      const s = await client();
      const { error } = await s.from('categories').delete().eq('id', d.delcat);
      if (error) throw error;
      A.categories = A.categories.filter((c) => c.id !== d.delcat);
      A.products.forEach((p) => { if (p.category_id === d.delcat) p.category_id = null; });
      closeModal(); renderView(); toast('Categoría eliminada');
      return;
    }
    switch (d.act) {
      case 'close': closeModal(); break;
      case 'menu': $('.side').classList.toggle('open'); $('#ov').classList.toggle('open'); break;
      case 'pick': $('#pfiles').click(); break;
      case 'logout': await signOut(); location.reload(); break;
      case 'reload-orders': await loadOrders(); renderView(); shellCount(); toast('Pedidos actualizados'); break;
      case 'reset': {
        const email = $('#loginf [name=email]').value.trim();
        if (!email) { $('#lerr').textContent = 'Escribe tu correo y vuelve a tocar "¿Olvidaste tu contraseña?"'; return; }
        await sendPasswordReset(email);
        $('#lerr').textContent = 'Te enviamos un enlace a ' + email + '. Ábrelo y crea tu nueva contraseña desde la tienda.';
        break;
      }
    }
  } catch (err) {
    toast(errorText(err), true);
  }
});
$('#ov').addEventListener('click', closeModal);
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeModal(); });
document.addEventListener('change', (e) => {
  if (e.target.id === 'pfiles') { handleFiles(e.target.files); e.target.value = ''; }
  if (e.target.id === 'pcat') { A.prodCat = e.target.value; $('#plist').innerHTML = productsList(filteredProducts()); }
  if (e.target.dataset.price) {
    const id = e.target.dataset.price;
    const v = Math.max(0, Math.round((Number(e.target.value) || 0) * 100) / 100);
    const p = A.products.find((x) => x.id === id);
    if (Number(p.price) !== v) quickUpdateProduct(id, { price: v }, 'Precio actualizado: ' + (v ? money(v) : 'bajo cotización'));
  }
});
document.addEventListener('input', (e) => {
  if (e.target.id === 'psearch') { A.prodSearch = e.target.value; $('#plist').innerHTML = productsList(filteredProducts()); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset?.price) e.target.blur(); });
document.addEventListener('submit', async (e) => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'loginf') {
    const btn = f.querySelector('[type=submit]');
    busy(btn, true, 'Ingresando…');
    try { const { email, password } = formData(f); await signIn(email, password); await start(); }
    catch (err) { busy(btn, false); $('#lerr').textContent = errorText(err); }
    return;
  }
  if (f.id === 'pform') return saveProduct(f);
  if (f.id === 'cform') return saveCategory(f);
  if (f.id === 'bankf') return saveSettings('bank', f);
  if (f.id === 'brandf') return saveSettings('brand', f);
});
function shellCount() {
  const pend = A.orders.filter((o) => o.status === 'pendiente_pago').length;
  const b = document.querySelector('.nav-item[data-view=pedidos]');
  if (!b) return;
  b.querySelector('.count')?.remove();
  if (pend) b.insertAdjacentHTML('beforeend', '<span class="count">' + pend + '</span>');
}

// ---------------------------------------------------------------------
// Inicio
// ---------------------------------------------------------------------
async function start() {
  const h = location.hash.slice(1);
  if (VIEWS.some(([id]) => id === h)) A.view = h;
  try {
    if (!A.demo) {
      A.user = await currentUser();
      if (!A.user) return loginScreen();
      const prof = await getProfile();
      if (!prof?.is_admin) return notAdminScreen(A.user.email);
    }
    await loadAll();
    shell();
  } catch (err) {
    $('#app').innerHTML = '<div class="center"><img src="img/logo.png" alt=""><p>No se pudo cargar el panel.</p><p class="hint">' + esc(errorText(err)) + '</p><button class="btn btn-primary" onclick="location.reload()">Reintentar</button></div>';
  }
}
start();
