// Capa de datos compartida por la tienda y el panel de administración.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';

export const configured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

let sb = null;
export async function client() {
  if (!configured) return null;
  if (sb) return sb;
  const { createClient } = await import('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
  sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });
  return sb;
}

export const STATUS = {
  pendiente_pago: { label: 'Pendiente de pago', color: '#B7791F', bg: '#FFF3CF' },
  pago_recibido:  { label: 'Pago recibido',     color: '#13889A', bg: '#D9F4F6' },
  en_produccion:  { label: 'En producción',     color: '#5B3FB5', bg: '#F1EAFC' },
  listo:          { label: 'Listo para entregar', color: '#3E3A9E', bg: '#E8E6FA' },
  entregado:      { label: 'Entregado',         color: '#1F7A4D', bg: '#DFF5E9' },
  cancelado:      { label: 'Cancelado',         color: '#B23A48', bg: '#FDE4E8' },
};

export const money = (n) => '$' + Number(n || 0).toFixed(2);

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function imgUrl(path) {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/.test(path)) return path;
  return new URL(path, document.baseURI).href;
}

export function waLink(number, text) {
  return 'https://wa.me/' + String(number || '').replace(/\D/g, '') + '?text=' + encodeURIComponent(text);
}

/** Traduce los errores más comunes de Supabase al español. */
export function errorText(err) {
  const m = String(err?.message || err || '');
  const map = [
    [/invalid login credentials/i, 'Correo o contraseña incorrectos.'],
    [/already registered|already exists/i, 'Ya existe una cuenta con ese correo. Ingresa o recupera tu contraseña.'],
    [/email not confirmed/i, 'Aún no confirmas tu correo. Revisa tu bandeja de entrada.'],
    [/password should be at least|weak password/i, 'La contraseña debe tener al menos 6 caracteres.'],
    [/rate limit|too many/i, 'Demasiados intentos. Espera un momento y vuelve a intentar.'],
    [/invalid email|unable to validate email/i, 'Revisa el correo electrónico.'],
    [/failed to fetch|network/i, 'No hay conexión. Revisa tu internet e intenta de nuevo.'],
  ];
  for (const [re, txt] of map) if (re.test(m)) return txt;
  return m || 'Ocurrió un error. Intenta de nuevo.';
}

// ---------------------------------------------------------------------
// Catálogo
// ---------------------------------------------------------------------
export async function loadCatalog({ includeInactive = false } = {}) {
  if (!configured) {
    const r = await fetch('data/seed.json', { cache: 'no-cache' });
    const d = await r.json();
    return {
      demo: true,
      settings: d.settings,
      categories: d.categories.filter((c) => includeInactive || c.active),
      products: d.products.filter((p) => includeInactive || p.active),
    };
  }
  const s = await client();
  const [st, cats, prods] = await Promise.all([
    s.from('settings').select('key,value'),
    s.from('categories').select('*').order('sort'),
    s.from('products').select('*').order('sort').order('created_at'),
  ]);
  for (const r of [st, cats, prods]) if (r.error) throw r.error;
  const settings = { brand: {}, bank: {} };
  st.data.forEach((r) => { settings[r.key] = r.value; });
  return {
    demo: false,
    settings,
    categories: cats.data.filter((c) => includeInactive || c.active),
    products: prods.data.filter((p) => includeInactive || p.active),
  };
}

// ---------------------------------------------------------------------
// Cuentas
// ---------------------------------------------------------------------
export async function currentUser() {
  const s = await client();
  if (!s) return null;
  const { data } = await s.auth.getSession();
  return data.session?.user || null;
}

export async function onAuthChange(cb) {
  const s = await client();
  if (!s) return;
  s.auth.onAuthStateChange((event, session) => cb(event, session?.user || null));
}

export async function signIn(email, password) {
  const s = await client();
  const { data, error } = await s.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data.user;
}

/** Devuelve { user, needsConfirmation } */
export async function signUp(email, password, meta) {
  const s = await client();
  const { data, error } = await s.auth.signUp({
    email, password,
    options: { data: meta, emailRedirectTo: location.origin + location.pathname },
  });
  if (error) throw error;
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
    throw new Error('already registered');
  }
  return { user: data.user, needsConfirmation: !data.session };
}

export async function signOut() {
  const s = await client();
  if (s) await s.auth.signOut();
}

export async function sendPasswordReset(email) {
  const s = await client();
  const { error } = await s.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  if (error) throw error;
}

export async function updatePassword(password) {
  const s = await client();
  const { error } = await s.auth.updateUser({ password });
  if (error) throw error;
}

export async function getProfile() {
  const s = await client();
  const user = await currentUser();
  if (!s || !user) return null;
  const { data, error } = await s.from('profiles').select('*').eq('id', user.id).maybeSingle();
  if (error) throw error;
  return data ? { ...data, email: user.email } : { id: user.id, email: user.email, is_admin: false };
}

export async function saveProfile(fields) {
  const s = await client();
  const user = await currentUser();
  const { full_name, phone, city, address } = fields;
  const { error } = await s.from('profiles').update({ full_name, phone, city, address }).eq('id', user.id);
  if (error) throw error;
}

// ---------------------------------------------------------------------
// Pedidos
// ---------------------------------------------------------------------
/** items: [{id, qty}] — el total real lo calcula la base de datos. */
export async function placeOrder(items, customer, notes, productsForDemo = []) {
  if (!configured) {
    const total = items.reduce((t, it) => {
      const p = productsForDemo.find((x) => x.id === it.id);
      return t + (p ? p.price * it.qty : 0);
    }, 0);
    return { code: 'DEMO-' + Math.floor(100000 + Math.random() * 900000), total, demo: true };
  }
  const s = await client();
  const { data, error } = await s.rpc('place_order', { p_items: items, p_customer: customer, p_notes: notes || '' });
  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  return { code: row.order_code, total: Number(row.order_total), demo: false };
}

export async function myOrders() {
  const s = await client();
  if (!s) return [];
  const { data, error } = await s.from('orders').select('*').order('created_at', { ascending: false }).limit(50);
  if (error) throw error;
  return data;
}
