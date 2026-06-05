-- =============================================
-- Aura Poty - Esquema de base de datos Supabase
-- Se puede correr multiples veces sin errores
-- =============================================

-- ── Tablas ────────────────────────────────────

create table if not exists products (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  brand       text,
  description text,
  price       numeric(10,2) not null default 0,
  category    text default 'Perfumes',
  gender      text default 'unisex' check (gender in ('femenino', 'masculino', 'unisex')),
  emoji       text default '✨',
  image_url   text,
  is_active   boolean default true,
  stock       integer default 0,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

create table if not exists combos (
  id             uuid primary key default gen_random_uuid(),
  name           text,
  container_type text default 'caja' check (container_type in ('caja', 'bolsa', 'mesita')),
  total_price    numeric(10,2) default 0,
  created_at     timestamptz default now()
);

create table if not exists combo_items (
  id            uuid primary key default gen_random_uuid(),
  combo_id      uuid references combos(id) on delete cascade,
  product_id    uuid references products(id) on delete cascade,
  quantity      integer default 1,
  price_at_time numeric(10,2)
);

create table if not exists flash_sales (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  brand       text,
  description text,
  price       numeric(10,2) not null default 0,
  sale_price  numeric(10,2),
  category    text default 'Perfumes',
  emoji       text default '⚡',
  image_url   text,
  is_active   boolean default true,
  stock       integer default 0,
  ends_at     timestamptz,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

-- ── Row Level Security ────────────────────────

alter table products    enable row level security;
alter table combos      enable row level security;
alter table combo_items enable row level security;
alter table flash_sales enable row level security;

-- ── Políticas: products ───────────────────────

drop policy if exists "Productos visibles para todos"        on products;
drop policy if exists "Admin puede leer todos los productos" on products;
drop policy if exists "Admin puede insertar productos"       on products;
drop policy if exists "Admin puede actualizar productos"     on products;
drop policy if exists "Admin puede eliminar productos"       on products;

create policy "Productos visibles para todos" on products
  for select using (is_active = true);

create policy "Admin puede leer todos los productos" on products
  for select using (auth.role() = 'authenticated');

create policy "Admin puede insertar productos" on products
  for insert with check (auth.role() = 'authenticated');

create policy "Admin puede actualizar productos" on products
  for update using (auth.role() = 'authenticated');

create policy "Admin puede eliminar productos" on products
  for delete using (auth.role() = 'authenticated');

-- ── Políticas: flash_sales ────────────────────

drop policy if exists "Flash sales visibles para todos"  on flash_sales;
drop policy if exists "Admin puede insertar flash sales" on flash_sales;
drop policy if exists "Admin puede actualizar flash sales" on flash_sales;
drop policy if exists "Admin puede eliminar flash sales" on flash_sales;

create policy "Flash sales visibles para todos" on flash_sales
  for select using (true);

create policy "Admin puede insertar flash sales" on flash_sales
  for insert with check (auth.role() = 'authenticated');

create policy "Admin puede actualizar flash sales" on flash_sales
  for update using (auth.role() = 'authenticated');

create policy "Admin puede eliminar flash sales" on flash_sales
  for delete using (auth.role() = 'authenticated');

-- ── Storage ───────────────────────────────────

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict do nothing;

drop policy if exists "Imagenes publicas"          on storage.objects;
drop policy if exists "Admin puede subir imagenes" on storage.objects;

create policy "Imagenes publicas" on storage.objects
  for select using (bucket_id = 'product-images');

create policy "Admin puede subir imagenes" on storage.objects
  for insert with check (bucket_id = 'product-images' and auth.role() = 'authenticated');

-- ── Función updated_at ────────────────────────

create or replace function update_updated_at()
returns trigger as $$
begin
  new.updated_at = now();
  return new;
end;
$$ language plpgsql;

-- ── Triggers ──────────────────────────────────

drop trigger if exists update_products_updated_at    on products;
drop trigger if exists update_flash_sales_updated_at on flash_sales;

create trigger update_products_updated_at
  before update on products
  for each row execute function update_updated_at();

create trigger update_flash_sales_updated_at
  before update on flash_sales
  for each row execute function update_updated_at();
