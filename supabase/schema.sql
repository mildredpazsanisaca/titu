-- Esquema completo del tablero. Pega TODO el archivo en el SQL Editor de Supabase y pulsa Run.
-- Se puede ejecutar varias veces. Ojo: "create table if not exists" NO modifica tablas
-- que ya existen; si cambias columnas o checks, hace falta una migración aparte.
--
-- Autenticación: Clerk como proveedor third-party. El ID de usuario es el claim "sub"
-- del JWT y es TEXTO (user_...). No se usa auth.uid(), que espera un UUID.
-- Requiere Postgres 15 o superior (por "on delete set null (columna)").

begin;

-- ---------------------------------------------------------------------------
-- Tablas
-- ---------------------------------------------------------------------------

create table if not exists public.boards (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 1 and 200),
  owner_id   text not null default (auth.jwt() ->> 'sub')
             check (char_length(owner_id) between 1 and 255),
  created_at timestamptz not null default now()
);

-- El orden de creación de las claves foráneas hacia boards (lists primero, luego cards)
-- permite que el borrado en cascada de un tablero no tropiece con el "set null" de cards.
create table if not exists public.lists (
  id       uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  title    text not null default '' check (char_length(title) <= 200),
  color    text not null default 'white'
           check (color in ('white', 'yellow', 'pink', 'purple', 'blue', 'green', 'orange')),
  is_done  boolean not null default false,
  -- Los límites numéricos también rechazan NaN e Infinity.
  position double precision not null default 0 check (position between -1e9 and 1e9),
  x        double precision not null default 0 check (x between -1e7 and 1e7),
  y        double precision not null default 0 check (y between -1e7 and 1e7),
  width    double precision not null default 300 check (width > 0 and width <= 1e6),
  height   double precision not null default 640 check (height > 0 and height <= 1e7),
  unique (id, board_id)
);

create table if not exists public.cards (
  id          uuid primary key default gen_random_uuid(),
  board_id    uuid not null references public.boards (id) on delete cascade,
  list_id     uuid,
  title       text not null default '' check (char_length(title) <= 500),
  description text not null default '' check (char_length(description) <= 20000),
  shape       text not null default 'rect' check (shape in ('rect', 'square', 'sticky', 'circle')),
  color       text not null default 'white'
              check (color in ('white', 'yellow', 'pink', 'purple', 'blue', 'green', 'orange')),
  priority    text not null default 'none' check (priority in ('none', 'low', 'medium', 'high')),
  start_date  date,
  due_date    date,
  -- CASE evita llamar a jsonb_array_length sobre algo que no es un array.
  tags        jsonb not null default '[]'::jsonb check (
                case when jsonb_typeof(tags) = 'array'
                     then jsonb_array_length(tags) <= 50 and octet_length(tags::text) <= 16384
                     else false end),
  assignees   jsonb not null default '[]'::jsonb check (
                case when jsonb_typeof(assignees) = 'array'
                     then jsonb_array_length(assignees) <= 50 and octet_length(assignees::text) <= 16384
                     else false end),
  checklist   jsonb not null default '[]'::jsonb check (
                case when jsonb_typeof(checklist) = 'array'
                     then jsonb_array_length(checklist) <= 200 and octet_length(checklist::text) <= 131072
                     else false end),
  comments    jsonb not null default '[]'::jsonb check (
                case when jsonb_typeof(comments) = 'array'
                     then jsonb_array_length(comments) <= 500 and octet_length(comments::text) <= 524288
                     else false end),
  attachments jsonb not null default '[]'::jsonb check (
                case when jsonb_typeof(attachments) = 'array'
                     then jsonb_array_length(attachments) <= 50 and octet_length(attachments::text) <= 65536
                     else false end),
  cover_path  text check (char_length(cover_path) <= 1024),
  position    double precision not null default 0 check (position between -1e9 and 1e9),
  x           double precision not null default 0 check (x between -1e7 and 1e7),
  y           double precision not null default 0 check (y between -1e7 and 1e7),
  unique (id, board_id),
  -- La lista debe ser del mismo tablero. Al borrarla solo se anula list_id.
  foreign key (list_id, board_id) references public.lists (id, board_id)
    on delete set null (list_id)
);

create table if not exists public.connectors (
  id            uuid primary key default gen_random_uuid(),
  board_id      uuid not null references public.boards (id) on delete cascade,
  source_id     uuid not null,
  target_id     uuid not null,
  source_handle text not null check (source_handle in ('top', 'right', 'bottom', 'left')),
  target_handle text not null check (target_handle in ('top', 'right', 'bottom', 'left')),
  kind          text not null default 'relates' check (kind in ('relates', 'blocks')),
  label         text not null default '' check (char_length(label) <= 200),
  unique (id, board_id),
  foreign key (source_id, board_id) references public.cards (id, board_id) on delete cascade,
  foreign key (target_id, board_id) references public.cards (id, board_id) on delete cascade
);

create table if not exists public.strokes (
  id       uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.boards (id) on delete cascade,
  card_id  uuid, -- null = trazo suelto en el lienzo (la FK compuesta no se comprueba)
  points   jsonb not null check (
             case when jsonb_typeof(points) = 'array'
                  then jsonb_array_length(points) between 1 and 20000
                       and octet_length(points::text) <= 2097152
                  else false end),
  color    text not null check (color ~ '^#[0-9a-fA-F]{6}$'),
  width    double precision not null check (width > 0 and width <= 200),
  unique (id, board_id),
  foreign key (card_id, board_id) references public.cards (id, board_id) on delete cascade
);

-- ---------------------------------------------------------------------------
-- Índices
-- ---------------------------------------------------------------------------

create index if not exists boards_owner_id_idx on public.boards (owner_id, created_at desc);
create index if not exists lists_board_id_idx on public.lists (board_id);
create index if not exists cards_board_id_idx on public.cards (board_id);
create index if not exists cards_list_id_idx on public.cards (list_id, board_id);
create index if not exists connectors_board_id_idx on public.connectors (board_id);
create index if not exists connectors_source_id_idx on public.connectors (source_id, board_id);
create index if not exists connectors_target_id_idx on public.connectors (target_id, board_id);
create index if not exists strokes_board_id_idx on public.strokes (board_id);
create index if not exists strokes_card_id_idx on public.strokes (card_id, board_id);

-- ---------------------------------------------------------------------------
-- Permisos: solo "authenticated"; "anon" no recibe nada.
-- ---------------------------------------------------------------------------

revoke all on table public.boards, public.lists, public.cards, public.connectors, public.strokes
  from public, anon, authenticated;

grant usage on schema public to authenticated;
grant select, insert, update, delete
  on table public.boards, public.lists, public.cards, public.connectors, public.strokes
  to authenticated;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- Un upsert (insert ... on conflict do update) necesita pasar las políticas de insert,
-- select y update. La de update comprueba la fila EXISTENTE (using) y la NUEVA
-- (with check), así que nadie puede apropiarse de una fila ajena reutilizando su id.
-- ---------------------------------------------------------------------------

alter table public.boards enable row level security;
alter table public.lists enable row level security;
alter table public.cards enable row level security;
alter table public.connectors enable row level security;
alter table public.strokes enable row level security;

drop policy if exists boards_select on public.boards;
create policy boards_select on public.boards for select to authenticated
  using (owner_id = (select auth.jwt() ->> 'sub'));

drop policy if exists boards_insert on public.boards;
create policy boards_insert on public.boards for insert to authenticated
  with check (owner_id = (select auth.jwt() ->> 'sub'));

drop policy if exists boards_update on public.boards;
create policy boards_update on public.boards for update to authenticated
  using (owner_id = (select auth.jwt() ->> 'sub'))
  with check (owner_id = (select auth.jwt() ->> 'sub'));

drop policy if exists boards_delete on public.boards;
create policy boards_delete on public.boards for delete to authenticated
  using (owner_id = (select auth.jwt() ->> 'sub'));

-- Las tablas hijas comparten la misma regla: la fila pertenece a un tablero propio.
do $$
declare
  t text;
  own text;
begin
  foreach t in array array['lists', 'cards', 'connectors', 'strokes'] loop
    own := format(
      'exists (select 1 from public.boards b where b.id = %I.board_id '
      || 'and b.owner_id = (select auth.jwt() ->> ''sub''))', t);

    execute format('drop policy if exists %I on public.%I', t || '_select', t);
    execute format('create policy %I on public.%I for select to authenticated using (%s)',
                   t || '_select', t, own);

    execute format('drop policy if exists %I on public.%I', t || '_insert', t);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s)',
                   t || '_insert', t, own);

    execute format('drop policy if exists %I on public.%I', t || '_update', t);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)',
                   t || '_update', t, own, own);

    execute format('drop policy if exists %I on public.%I', t || '_delete', t);
    execute format('create policy %I on public.%I for delete to authenticated using (%s)',
                   t || '_delete', t, own);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Storage: bucket privado "attachments" (5 MB, solo imágenes)
-- Ruta: {userId}/{boardId}/{cardId}/{uuid}.{ext}
-- No hay política de update: los archivos no se sobrescriben (subir con upsert: false).
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 5242880,
        array['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists attachments_select on storage.objects;
create policy attachments_select on storage.objects for select to authenticated
  using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
  );

drop policy if exists attachments_insert on storage.objects;
create policy attachments_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
    -- "objects.name" va calificado: boards también tiene una columna "name".
    and exists (
      select 1 from public.boards b
      where b.id::text = (storage.foldername(objects.name))[2]
        and b.owner_id = (select auth.jwt() ->> 'sub')
    )
  );

drop policy if exists attachments_delete on storage.objects;
create policy attachments_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'attachments'
    and (storage.foldername(name))[1] = (select auth.jwt() ->> 'sub')
  );

commit;
