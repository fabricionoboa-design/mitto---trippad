# TRIP PAD · Tienda en línea

Tienda en línea de **TRIP PAD**, la línea de mouse pads de edición limitada de **MITTO**. Estética streetwear / alta costura: blanco hueso, negro, tipografía condensada y fotos grandes.

- **Shop** con filtros por serie (Dark Series, Street Art, Arcade / 8-bit, Cinema), ficha de cada diseño con galería, "agregar rápido" desde la grilla y bag lateral.
- **Pago por transferencia al Banco Pichincha** y envío del comprobante por WhatsApp.
- **Cuentas de clientes** (correo + contraseña) con historial y estado de pedidos. También se puede comprar como invitado.
- **Panel de administración** (`/admin.html`): pedidos y estados, productos (precios, fotos, descripciones, visibilidad, destacados), series/categorías, datos del banco, marca y barra de anuncios.

Sitio estático (HTML + JavaScript) con **[Supabase](https://supabase.com)** (plan gratuito) como base de datos, cuentas y almacenamiento de fotos. Es la misma base técnica que la tienda de ColorCraft.

> Mientras `js/config.js` esté vacío, la tienda funciona en **modo demostración** con el catálogo de `data/seed.json`.

---

## Puesta en marcha

### 1. Proyecto en Supabase
Crea un proyecto nuevo (región sugerida: *South America (São Paulo)*), por ejemplo `trippad`.

### 2. Tablas y catálogo
En Supabase → **SQL Editor → New query**, pega todo [`supabase/instalar.sql`](supabase/instalar.sql) y pulsa **Run**. Crea tablas, seguridad, el espacio para fotos y carga las 4 series y los 15 diseños.

### 3. Conectar la tienda
Supabase → **Project Settings → API**: copia la **Project URL** y la clave **publishable / anon** en [`js/config.js`](js/config.js). Nunca pongas ahí la clave secreta (`service_role`).

### 4. Publicar en Netlify
Netlify → **Add new site → Import from GitHub** → `mitto---trippad`. Sin comando de build, carpeta de publicación `/`.

### 5. Enlaces de correo
Supabase → **Authentication → URL Configuration**: *Site URL* = la dirección de Netlify, y en *Redirect URLs* esa misma dirección con `/**`.
Deja activado **Confirm email** (la cuenta de administrador depende de eso, ver abajo).

### 6. Administrador
El correo **fabricionoboa80@gmail.com** ya está autorizado como administrador (tabla `admin_emails`):
1. En la tienda: **Ingresar → Crear cuenta** con ese correo y tu contraseña.
2. Confirma la cuenta desde el enlace que llega a ese correo.
3. Entra a `https://TU-TIENDA/admin.html`.

Los permisos de administrador solo se activan con el correo confirmado, así nadie puede apropiarse del correo registrándolo primero.
Para agregar otro administrador, en el SQL Editor:
```sql
insert into public.admin_emails (email) values ('otro@correo.com');
-- si esa persona ya tenía cuenta:
update public.profiles set is_admin = true
 where id = (select id from auth.users where email = 'otro@correo.com');
```

---

## Uso diario del panel

| Sección | Qué puedes hacer |
|---|---|
| **Resumen** | Pendientes de pago, por preparar, ventas del mes. |
| **Pedidos** | Datos del cliente, cambio de estado, mensaje de WhatsApp ya armado, notas internas. |
| **Productos** | Precio directo en la lista, ocultar/mostrar, editar nombre/descripción/serie, marcar **destacados** (salen en el carrusel de la portada con la etiqueta NEW) y subir/ordenar fotos. |
| **Categorías** | Las series del shop: crear, renombrar, ocultar, reordenar. |
| **Ajustes y banco** | Cuenta para transferencias, nombre, eslogan, nombre del drop, barra de anuncios, WhatsApp, Instagram y correo. |

## Seguridad
Reglas en la base de datos (Row Level Security): el catálogo es público; solo administradores cambian productos, ajustes y fotos; el total del pedido lo calcula la base de datos; cada cliente ve solo sus pedidos. Probado con PostgreSQL 16 simulando visitante, cliente y administrador.

## Estructura
```
index.html / admin.html     Tienda y panel
css/styles.css              Estilo de la tienda (streetwear)
css/admin.css               Estilo del panel
js/config.js                ← Datos de Supabase
js/data.js · store.js · admin.js
img/productos/              Fotos de los 15 diseños (WebP)
data/seed.json              Catálogo inicial
supabase/schema.sql         Tablas y seguridad
supabase/seed.sql           Catálogo inicial
supabase/instalar.sql       schema + seed en un solo archivo
supabase/generar_seed.py    Regenera seed.sql e instalar.sql desde data/seed.json
```
Probar en tu computadora: `python3 -m http.server 8000` y abre `http://localhost:8000`.

## Antes de publicar
- **Precios:** todos están en **$15.00** como ejemplo. Ajústalos en **Productos**.
- **Descripciones:** mencionan impresión full print, superficie de tela y base antideslizante; confirma que coincida con tu producto.
- **Marcas de terceros:** varios diseños usan personajes, logos o títulos registrados (Game of Thrones/Targaryen, Breaking Bad, Men in Black, Fight Club, Cypress Hill, Duck Hunt/Nintendo y retratos de artistas). En una tienda pública eso puede generar reclamos o bajadas de la página o de redes; lo más seguro es vender diseños propios o con licencia. Puedes ocultar cualquier diseño desde **Productos**.
- **Cédula / RUC:** no está cargada; si quieres que aparezca en los datos de pago, agrégala en **Ajustes y banco**.
