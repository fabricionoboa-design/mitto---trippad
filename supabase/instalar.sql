-- =====================================================================
--  Trip Pad · Esquema de base de datos para Supabase
--  Ejecuta este archivo completo en Supabase → SQL Editor → New query.
--  Se puede volver a ejecutar sin perder datos.
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------
create table if not exists public.categories (
  id          text primary key,
  name        text not null,
  description text not null default '',
  color       text not null default 'black' check (color in ('black','white','grey','red','green','blue')),
  icon        text not null default 'cube',
  sort        int  not null default 0,
  active      boolean not null default true
);

create table if not exists public.products (
  id          text primary key default replace(gen_random_uuid()::text, '-', ''),
  category_id text references public.categories(id) on update cascade on delete set null,
  name        text not null,
  description text not null default '',
  price       numeric(10,2) not null default 0 check (price >= 0),   -- 0 = "bajo cotización"
  images      text[] not null default '{}',
  art         text,                                                   -- ilustración de respaldo si no hay fotos
  active      boolean not null default true,
  featured    boolean not null default false,
  sort        int not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists products_category_idx on public.products(category_id);

create table if not exists public.settings (
  key   text primary key,          -- 'brand' | 'bank'
  value jsonb not null
);

create table if not exists public.profiles (
  id         uuid primary key references auth.users(id) on delete cascade,
  full_name  text,
  phone      text,
  city       text,
  address    text,
  is_admin   boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id          bigint generated always as identity primary key,
  code        text unique not null,
  user_id     uuid references auth.users(id) on delete set null,
  customer    jsonb not null,
  items       jsonb not null,
  total       numeric(10,2) not null,
  notes       text not null default '',
  status      text not null default 'pendiente_pago'
              check (status in ('pendiente_pago','pago_recibido','en_produccion','listo','entregado','cancelado')),
  admin_notes text not null default '',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists orders_user_idx on public.orders(user_id);
create index if not exists orders_status_idx on public.orders(status);

-- Precio anterior (se muestra tachado). Vacío = sin promoción.
alter table public.products add column if not exists compare_price numeric(10,2) check (compare_price is null or compare_price >= 0);

-- Correos que se vuelven administradores automáticamente al registrarse
create table if not exists public.admin_emails (
  email text primary key
);
insert into public.admin_emails (email) values ('fabricionoboa80@gmail.com') on conflict do nothing;

-- ---------------------------------------------------------------------
-- Funciones auxiliares
-- ---------------------------------------------------------------------
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  -- Además del permiso, exige que el correo esté confirmado (evita que alguien
  -- se registre con el correo del administrador sin tener acceso a ese buzón).
  select coalesce((select p.is_admin and u.email_confirmed_at is not null
                     from public.profiles p join auth.users u on u.id = p.id
                    where p.id = auth.uid()), false);
$$;

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();
drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

-- Crea el perfil automáticamente cuando alguien se registra
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, phone, city, is_admin)
  values (new.id,
          new.raw_user_meta_data->>'full_name',
          new.raw_user_meta_data->>'phone',
          new.raw_user_meta_data->>'city',
          exists (select 1 from public.admin_emails a where lower(a.email) = lower(new.email)))
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Nadie puede darse permisos de administrador a sí mismo desde la web.
-- (Desde el SQL Editor sí se puede, porque ahí no hay usuario web.)
create or replace function public.protect_admin_flag() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.is_admin is distinct from old.is_admin
     and auth.uid() is not null and not public.is_admin() then
    raise exception 'No autorizado';
  end if;
  return new;
end $$;

drop trigger if exists profiles_protect_admin on public.profiles;
create trigger profiles_protect_admin before update on public.profiles
  for each row execute function public.protect_admin_flag();

-- ---------------------------------------------------------------------
-- Crear pedido (el total SIEMPRE se calcula aquí con los precios reales)
-- ---------------------------------------------------------------------
create or replace function public.place_order(p_items jsonb, p_customer jsonb, p_notes text default '')
returns table(order_code text, order_total numeric)
language plpgsql security definer set search_path = public as $$
declare
  v_items jsonb := '[]'::jsonb;
  v_total numeric(10,2) := 0;
  v_code  text;
  v_qty   int;
  r       record;
  p       record;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'El carrito está vacío';
  end if;
  if jsonb_array_length(p_items) > 60 then
    raise exception 'Demasiados productos en un solo pedido';
  end if;
  if coalesce(trim(p_customer->>'name'), '') = '' or coalesce(trim(p_customer->>'phone'), '') = '' then
    raise exception 'Faltan el nombre y el teléfono';
  end if;

  for r in select e->>'id' as id, e->>'qty' as qty from jsonb_array_elements(p_items) e loop
    v_qty := greatest(1, least(coalesce(nullif(left(regexp_replace(coalesce(r.qty, '1'), '\D', '', 'g'), 3), '')::int, 1), 999));
    select pr.id, pr.name, pr.price into p
      from public.products pr
     where pr.id = r.id and pr.active and pr.price > 0;
    if not found then
      raise exception 'Producto no disponible: %', r.id;
    end if;
    v_items := v_items || jsonb_build_array(jsonb_build_object(
      'id', p.id, 'name', p.name, 'price', p.price, 'qty', v_qty, 'subtotal', p.price * v_qty));
    v_total := v_total + p.price * v_qty;
  end loop;

  loop
    v_code := 'TP-' || lpad(floor(random() * 1000000)::int::text, 6, '0');
    exit when not exists (select 1 from public.orders o where o.code = v_code);
  end loop;

  insert into public.orders (code, user_id, customer, items, total, notes)
  values (
    v_code,
    auth.uid(),
    jsonb_build_object(
      'name',    left(trim(p_customer->>'name'), 120),
      'phone',   left(trim(p_customer->>'phone'), 40),
      'city',    left(coalesce(p_customer->>'city', ''), 80),
      'address', left(coalesce(p_customer->>'address', ''), 250),
      'email',   left(coalesce(p_customer->>'email', ''), 120)),
    v_items,
    v_total,
    left(coalesce(p_notes, ''), 1500)
  );

  if auth.uid() is not null then
    update public.profiles set
      full_name = coalesce(nullif(full_name, ''), left(trim(p_customer->>'name'), 120)),
      phone     = coalesce(nullif(phone, ''),     left(trim(p_customer->>'phone'), 40)),
      city      = coalesce(nullif(city, ''),      left(coalesce(p_customer->>'city', ''), 80)),
      address   = coalesce(nullif(address, ''),   left(coalesce(p_customer->>'address', ''), 250))
    where id = auth.uid();
  end if;

  return query select v_code, v_total;
end $$;

revoke all on function public.place_order(jsonb, jsonb, text) from public;
grant execute on function public.place_order(jsonb, jsonb, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Seguridad (Row Level Security)
-- ---------------------------------------------------------------------
alter table public.categories enable row level security;
alter table public.products   enable row level security;
alter table public.settings   enable row level security;
alter table public.profiles   enable row level security;
alter table public.orders     enable row level security;
alter table public.admin_emails enable row level security;   -- sin políticas: solo se edita desde el SQL Editor

drop policy if exists "categorias: lectura publica" on public.categories;
create policy "categorias: lectura publica" on public.categories for select using (true);
drop policy if exists "categorias: admin" on public.categories;
create policy "categorias: admin" on public.categories for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "productos: lectura publica" on public.products;
create policy "productos: lectura publica" on public.products for select using (active or public.is_admin());
drop policy if exists "productos: admin" on public.products;
create policy "productos: admin" on public.products for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ajustes: lectura publica" on public.settings;
create policy "ajustes: lectura publica" on public.settings for select using (true);
drop policy if exists "ajustes: admin" on public.settings;
create policy "ajustes: admin" on public.settings for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists "perfiles: ver propio" on public.profiles;
create policy "perfiles: ver propio" on public.profiles for select using (id = auth.uid() or public.is_admin());
drop policy if exists "perfiles: editar propio" on public.profiles;
create policy "perfiles: editar propio" on public.profiles for update
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());

-- Los pedidos se crean solo con place_order(); cada cliente ve los suyos.
drop policy if exists "pedidos: ver propios" on public.orders;
create policy "pedidos: ver propios" on public.orders for select using (user_id = auth.uid() or public.is_admin());
drop policy if exists "pedidos: admin actualiza" on public.orders;
create policy "pedidos: admin actualiza" on public.orders for update using (public.is_admin()) with check (public.is_admin());
drop policy if exists "pedidos: admin borra" on public.orders;
create policy "pedidos: admin borra" on public.orders for delete using (public.is_admin());

-- Permisos de acceso por la API (las reglas RLS de arriba deciden qué filas)
grant usage on schema public to anon, authenticated;
grant select on public.categories, public.products, public.settings to anon, authenticated;
grant select, insert, update, delete on public.categories, public.products, public.settings, public.orders to authenticated;
grant select, update on public.profiles to authenticated;
grant select on public.orders to anon;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------
-- Almacenamiento de fotos (bucket público "productos")
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('productos', 'productos', true)
on conflict (id) do update set public = true;

drop policy if exists "fotos: lectura publica" on storage.objects;
create policy "fotos: lectura publica" on storage.objects for select using (bucket_id = 'productos');
drop policy if exists "fotos: admin sube" on storage.objects;
create policy "fotos: admin sube" on storage.objects for insert to authenticated
  with check (bucket_id = 'productos' and public.is_admin());
drop policy if exists "fotos: admin actualiza" on storage.objects;
create policy "fotos: admin actualiza" on storage.objects for update to authenticated
  using (bucket_id = 'productos' and public.is_admin());
drop policy if exists "fotos: admin borra" on storage.objects;
create policy "fotos: admin borra" on storage.objects for delete to authenticated
  using (bucket_id = 'productos' and public.is_admin());

-- Si la cuenta del administrador ya existía antes de instalar, se activa aquí.
update public.profiles set is_admin = true
 where id in (select u.id from auth.users u join public.admin_emails a on lower(a.email) = lower(u.email));


-- Catálogo inicial de Trip Pad. Ejecutar DESPUÉS de schema.sql.
-- No sobrescribe datos existentes (on conflict do nothing).

insert into public.settings (key, value) values ('brand', '{"name": "TRIP PAD", "tagline": "Mouse pads de edición limitada", "slogan": "Built for the desk. Made for the street.", "parent": "MITTO", "drop": "DROP 001", "whatsapp": "593991633902", "email": "fabricionoboa80@gmail.com", "instagram": "", "city": "Ecuador", "announcement": "DROP 001 · PRECIO DE LANZAMIENTO $6 · PAGO POR TRANSFERENCIA · ENTREGA GRATIS EN LA PRADERA, QUITO", "specs": "Medidas: 25 × 21 cm (estándar)\nGrosor: 3 mm\nImpresión: Sublimada a todo color\nSuperficie: Tela de deslizamiento suave\nBase: Caucho antideslizante", "delivery": "Entrega gratis en el sector La Pradera (Quito), cerca de la parada del Metro La Carolina, frente al Mall El Jardín. No hacemos entregas a domicilio. Después de tu compra escríbenos por WhatsApp para coordinar el día y la hora."}'::jsonb) on conflict (key) do nothing;
insert into public.settings (key, value) values ('bank', '{"bank": "Banco Pichincha", "type": "Cuenta de ahorros", "number": "2204906371", "holder": "Fabricio Noboa", "idnum": "", "email": "fabricionoboa80@gmail.com"}'::jsonb) on conflict (key) do nothing;

insert into public.categories (id, name, description, color, icon, sort, active) values ('dark', 'DARK SERIES', 'Fondos negros, contraste brutal.', 'black', 'cube', 0, true) on conflict (id) do nothing;
insert into public.categories (id, name, description, color, icon, sort, active) values ('street', 'STREET ART', 'Ilustración urbana, color y actitud.', 'red', 'cube', 10, true) on conflict (id) do nothing;
insert into public.categories (id, name, description, color, icon, sort, active) values ('arcade', 'ARCADE / 8-BIT', 'Pixel art y nostalgia de consola.', 'green', 'cube', 20, true) on conflict (id) do nothing;
insert into public.categories (id, name, description, color, icon, sort, active) values ('cinema', 'CINEMA', 'Personajes y escenas de pantalla grande.', 'grey', 'cube', 30, true) on conflict (id) do nothing;

insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('gold-grill', 'dark', 'GOLD GRILL', 'Grillz, cadena y lengua sobre negro profundo. La pieza más pesada del drop. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/gold-grill.webp']::text[], null, true, true, 0) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('two-faces', 'dark', 'TWO FACES', 'Retrato con dos máscaras rojas y un halo de espinas en neón. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/two-faces.webp']::text[], null, true, true, 10) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('dragon-sigil', 'dark', 'DRAGON SIGIL', 'Emblema de dragón de tres cabezas en rojo sangre sobre negro. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/dragon-sigil.webp']::text[], null, true, false, 20) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('undead', 'dark', 'UNDEAD', 'Horda zombie en verde ácido. Para setups que no duermen. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/undead.webp']::text[], null, true, false, 30) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('green-smoke', 'dark', 'GREEN SMOKE', 'Calaveras, humo y ciudad en verde militar. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/green-smoke.webp']::text[], null, true, false, 40) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('hell-ride', 'street', 'HELL RIDE', 'Piloto esqueleto, lowrider rojo y un ojo con alas sobre llamas. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/hell-ride.webp']::text[], null, true, true, 0) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('doble-porcion', 'street', 'DOBLE PORCIÓN', 'Ilustración maximalista: cadenas de oro, fichas y caos total. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/doble-porcion.webp']::text[], null, true, true, 10) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('dont-wanna-wake-up', 'street', 'DON''T WANNA WAKE UP', 'Línea azul cobalto sobre fondo crema. Clean y con actitud. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/dont-wanna-wake-up.webp']::text[], null, true, false, 20) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('hora-de-brillar', 'street', 'HORA DE BRILLAR', 'Trazo blanco y fuego sobre negro: es tu hora de brillar. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/hora-de-brillar.webp']::text[], null, true, false, 30) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('vacio-existencial', 'street', 'VACÍO EXISTENCIAL', 'Cómic vintage en rojo y azul. Pruebe: materialismo. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/vacio-existencial.webp']::text[], null, true, false, 40) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('player-two', 'arcade', 'PLAYER TWO', 'Pantalla de selección de peleadores en 8-bit neón. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/player-two.webp']::text[], null, true, false, 0) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('high-score', 'arcade', 'HIGH SCORE', 'Cielo azul, patos y puntaje. Nostalgia de consola clásica. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/high-score.webp']::text[], null, true, false, 10) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('the-chemist', 'arcade', 'THE CHEMIST', 'Retrato pixel art sobre turquesa. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/the-chemist.webp']::text[], null, true, false, 20) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('black-suits', 'cinema', 'BLACK SUITS', 'Dos agentes de traje negro en una ciudad de noche. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/black-suits.webp']::text[], null, true, false, 0) on conflict (id) do nothing;
insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values ('bandana', 'cinema', 'BANDANA', 'Ilustración estilo videojuego en tonos tierra. Impresión full print de borde a borde, superficie de tela para un deslizamiento suave y base antideslizante.', 6.0, 8.0, array['img/productos/bandana.webp']::text[], null, true, false, 10) on conflict (id) do nothing;
