"""Genera supabase/seed.sql a partir de data/seed.json (catálogo inicial)."""
import json, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
d = json.loads((root / 'data/seed.json').read_text(encoding='utf-8'))
q = lambda s: "null" if s is None else "'" + str(s).replace("'", "''") + "'"
arr = lambda xs: "array[" + ",".join(q(x) for x in xs) + "]::text[]" if xs else "'{}'::text[]"
out = ["-- Catálogo inicial de Trip Pad. Ejecutar DESPUÉS de schema.sql.",
       "-- No sobrescribe datos existentes (on conflict do nothing).", ""]
for k, v in d['settings'].items():
    out.append(f"insert into public.settings (key, value) values ({q(k)}, {q(json.dumps(v, ensure_ascii=False))}::jsonb) on conflict (key) do nothing;")
out.append("")
for c in d['categories']:
    out.append("insert into public.categories (id, name, description, color, icon, sort, active) values "
               f"({q(c['id'])}, {q(c['name'])}, {q(c['description'])}, {q(c['color'])}, {q(c['icon'])}, {c['sort']}, {str(c['active']).lower()}) on conflict (id) do nothing;")
out.append("")
for p in d['products']:
    out.append("insert into public.products (id, category_id, name, description, price, compare_price, images, art, active, featured, sort) values "
               f"({q(p['id'])}, {q(p['category_id'])}, {q(p['name'])}, {q(p['description'])}, {p['price']}, {p.get('compare_price') or 'null'}, {arr(p['images'])}, {q(p.get('art'))}, "
               f"{str(p['active']).lower()}, {str(p['featured']).lower()}, {p['sort']}) on conflict (id) do nothing;")
seed = "\n".join(out) + "\n"
(root / 'supabase/seed.sql').write_text(seed, encoding='utf-8')
schema = (root / 'supabase/schema.sql').read_text(encoding='utf-8')
(root / 'supabase/instalar.sql').write_text(schema + "\n\n" + seed, encoding='utf-8')
print("seed.sql listo:", len(d['categories']), "categorías,", len(d['products']), "productos")
