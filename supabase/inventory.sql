-- Inventario y kardex. Ejecutar en el SQL Editor DESPUÉS de schema.sql. Re-ejecutable.
-- Cada usuario ve solo su inventario. Los movimientos no se editan ni se borran.

begin;

create table if not exists public.products (
  id         uuid primary key default gen_random_uuid(),
  owner_id   text not null default (auth.jwt() ->> 'sub'),
  sku        text not null check (char_length(btrim(sku)) between 1 and 40),
  name       text not null check (char_length(btrim(name)) between 1 and 120),
  category   text not null default '' check (char_length(category) <= 60),
  unit       text not null default 'pza' check (char_length(unit) between 1 and 12),
  min_stock  numeric(14,3) not null default 0 check (min_stock between 0 and 1000000000),
  created_at timestamptz not null default now(),
  unique (id, owner_id)
);
create unique index if not exists products_owner_sku_idx on public.products (owner_id, lower(sku));

create table if not exists public.movements (
  id         uuid primary key default gen_random_uuid(),
  seq        bigint generated always as identity,
  owner_id   text not null default (auth.jwt() ->> 'sub'),
  product_id uuid not null,
  moved_on   date not null,
  type       text not null check (type in ('entrada', 'salida', 'merma', 'ajuste_entrada', 'ajuste_salida')),
  quantity   numeric(14,3) not null check (quantity > 0 and quantity <= 1000000000),
  unit_cost  numeric(14,4) check (unit_cost between 0 and 1000000000),
  reference  text not null default '' check (char_length(reference) <= 120),
  created_at timestamptz not null default now(),
  check ((type = 'entrada') = (unit_cost is not null)),
  -- El producto debe pertenecer al mismo dueño.
  foreign key (product_id, owner_id) references public.products (id, owner_id) on delete cascade
);
create index if not exists movements_product_idx on public.movements (product_id, seq);
create index if not exists movements_owner_idx on public.movements (owner_id, seq);

-- Reglas del kardex: sin existencia negativa, sin fechas futuras ni anteriores al último movimiento.
create or replace function public.check_movement() returns trigger
language plpgsql
set search_path = ''
as $$
declare
  available numeric;
  last_date date;
begin
  -- Serializa los movimientos del mismo producto.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.product_id::text, 0));

  select coalesce(sum(case when m.type in ('entrada', 'ajuste_entrada') then m.quantity else -m.quantity end), 0),
         max(m.moved_on)
    into available, last_date
    from public.movements m
   where m.product_id = new.product_id;

  -- Un día de margen por la diferencia horaria entre el navegador y el servidor.
  if new.moved_on > current_date + 1 then
    raise exception 'La fecha no puede ser futura';
  end if;
  if new.moved_on < last_date then
    raise exception 'La fecha no puede ser anterior al ultimo movimiento';
  end if;
  if new.type not in ('entrada', 'ajuste_entrada') and new.quantity > available then
    raise exception 'Existencia insuficiente: hay %', available;
  end if;
  return new;
end $$;

drop trigger if exists movements_check on public.movements;
create trigger movements_check before insert on public.movements
  for each row execute function public.check_movement();

revoke all on table public.products, public.movements from public, anon, authenticated;
grant select, insert on table public.products, public.movements to authenticated;

alter table public.products enable row level security;
alter table public.movements enable row level security;

drop policy if exists products_select on public.products;
create policy products_select on public.products for select to authenticated
  using (owner_id = (select auth.jwt() ->> 'sub'));
drop policy if exists products_insert on public.products;
create policy products_insert on public.products for insert to authenticated
  with check (owner_id = (select auth.jwt() ->> 'sub'));

drop policy if exists movements_select on public.movements;
create policy movements_select on public.movements for select to authenticated
  using (owner_id = (select auth.jwt() ->> 'sub'));
drop policy if exists movements_insert on public.movements;
create policy movements_insert on public.movements for insert to authenticated
  with check (owner_id = (select auth.jwt() ->> 'sub'));

commit;
