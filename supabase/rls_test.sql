-- Prueba de seguridad (RLS). Ejecuta antes schema.sql y luego pega TODO este archivo
-- en el SQL Editor. Todo ocurre en una transacción que termina en ROLLBACK: no deja datos.
--   Sin errores            = todas las comprobaciones pasaron.
--   Error "FALLO RLS: ..." = hay un agujero; no publiques la app.
-- Cualquier otro error también significa que la prueba NO se ha superado.

begin;

-- Solo para esta transacción: Supabase bloquea el DELETE por SQL en storage.objects
-- con un trigger. Se habilita para poder probar la política de borrado (hay rollback).
set local storage.allow_delete_query = 'true';

-- 0) RLS activado en las cinco tablas y en storage.objects
do $$
begin
  if (select count(*) from pg_class
      where oid in ('public.boards'::regclass, 'public.lists'::regclass, 'public.cards'::regclass,
                    'public.connectors'::regclass, 'public.strokes'::regclass,
                    'storage.objects'::regclass)
        and relrowsecurity) <> 6 then
    raise exception 'FALLO RLS: hay tablas sin row level security';
  end if;
end $$;

-- ===========================================================================
-- 1) Usuario A crea sus datos
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"user_rls_test_a","role":"authenticated"}';

insert into public.boards (id, name)
values ('a0000000-0000-4000-8000-000000000001', 'Tablero A');

insert into public.lists (id, board_id, title)
values ('a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Lista A');

insert into public.cards (id, board_id, list_id, title) values
  ('a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001',
   'a0000000-0000-4000-8000-000000000002', 'Tarjeta A1'),
  ('a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000001',
   null, 'Tarjeta A2');

insert into public.connectors (id, board_id, source_id, target_id, source_handle, target_handle)
values ('a0000000-0000-4000-8000-000000000005', 'a0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000004',
        'right', 'left');

insert into public.strokes (id, board_id, card_id, points, color, width)
values ('a0000000-0000-4000-8000-000000000006', 'a0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000003', '[[0,0,0.5],[1,1,0.5]]', '#000000', 4);

insert into storage.objects (bucket_id, name)
values ('attachments',
  'user_rls_test_a/a0000000-0000-4000-8000-000000000001/a0000000-0000-4000-8000-000000000003/a.png');

-- El upsert sobre filas propias debe funcionar (así guarda la app).
insert into public.lists (id, board_id, title)
values ('a0000000-0000-4000-8000-000000000002', 'a0000000-0000-4000-8000-000000000001', 'Lista A')
on conflict (id) do update set board_id = excluded.board_id, title = excluded.title;

insert into public.cards (id, board_id, list_id, title)
values ('a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000001',
        'a0000000-0000-4000-8000-000000000002', 'Tarjeta A1')
on conflict (id) do update
  set board_id = excluded.board_id, list_id = excluded.list_id, title = excluded.title;

do $$
begin
  if (select owner_id from public.boards where id = 'a0000000-0000-4000-8000-000000000001')
     is distinct from 'user_rls_test_a' then
    raise exception 'FALLO RLS: owner_id no se rellena desde el JWT';
  end if;
end $$;

-- ===========================================================================
-- 2) Usuario B crea sus datos e intenta acceder a los de A
-- ===========================================================================
set local request.jwt.claims = '{"sub":"user_rls_test_b","role":"authenticated"}';

insert into public.boards (id, name)
values ('b0000000-0000-4000-8000-000000000001', 'Tablero B');

insert into public.lists (id, board_id, title)
values ('b0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'Lista B');

insert into public.cards (id, board_id, title)
values ('b0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'Tarjeta B');

insert into public.connectors (id, board_id, source_id, target_id, source_handle, target_handle)
values ('b0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000001',
        'b0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000003',
        'top', 'bottom');

insert into public.strokes (id, board_id, points, color, width)
values ('b0000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000001',
        '[[0,0,0.5]]', '#000000', 4);

-- 2a) Leer, modificar y borrar: no debe ver ni tocar ninguna fila de A.
do $$
declare
  a_board constant uuid := 'a0000000-0000-4000-8000-000000000001';
  t text;
  key text;
  n bigint;
begin
  foreach t in array array['boards', 'lists', 'cards', 'connectors', 'strokes'] loop
    key := case when t = 'boards' then 'id' else 'board_id' end;

    execute format('select count(*) from public.%I where %I = $1', t, key) into n using a_board;
    if n <> 0 then raise exception 'FALLO RLS: B puede leer % de A', t; end if;

    execute format('update public.%I set %I = %I where %I = $1', t, key, key, key) using a_board;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FALLO RLS: B puede modificar % de A', t; end if;

    execute format('delete from public.%I where %I = $1', t, key) using a_board;
    get diagnostics n = row_count;
    if n <> 0 then raise exception 'FALLO RLS: B puede borrar % de A', t; end if;
  end loop;

  select count(*) into n from storage.objects
  where bucket_id = 'attachments' and name like 'user\_rls\_test\_a/%';
  if n <> 0 then raise exception 'FALLO RLS: B puede ver archivos de A'; end if;

  delete from storage.objects
  where bucket_id = 'attachments' and name like 'user\_rls\_test\_a/%';
  get diagnostics n = row_count;
  if n <> 0 then raise exception 'FALLO RLS: B puede borrar archivos de A'; end if;
end $$;

-- 2b) Escrituras que deben ser rechazadas.
do $$
declare
  caso record;
  bloqueado boolean;
begin
  for caso in
    select * from (values
      -- Insertar en el tablero de A o a nombre de A
      ('crear tablero a nombre de A',
       $q$insert into public.boards (name, owner_id) values ('x', 'user_rls_test_a')$q$),
      ('regalar tablero propio a A',
       $q$update public.boards set owner_id = 'user_rls_test_a' where id = 'b0000000-0000-4000-8000-000000000001'$q$),
      ('insertar lista en tablero de A',
       $q$insert into public.lists (board_id) values ('a0000000-0000-4000-8000-000000000001')$q$),
      ('insertar tarjeta en tablero de A',
       $q$insert into public.cards (board_id) values ('a0000000-0000-4000-8000-000000000001')$q$),
      ('insertar conector en tablero de A',
       $q$insert into public.connectors (board_id, source_id, target_id, source_handle, target_handle)
          values ('a0000000-0000-4000-8000-000000000001', 'a0000000-0000-4000-8000-000000000003',
                  'a0000000-0000-4000-8000-000000000004', 'top', 'top')$q$),
      ('insertar trazo en tablero de A',
       $q$insert into public.strokes (board_id, points, color, width)
          values ('a0000000-0000-4000-8000-000000000001', '[[0,0,0.5]]', '#000000', 4)$q$),
      -- Robar filas de A con un upsert que reutiliza su id
      ('robar tablero con upsert',
       $q$insert into public.boards (id, name) values ('a0000000-0000-4000-8000-000000000001', 'robado')
          on conflict (id) do update set name = excluded.name, owner_id = excluded.owner_id$q$),
      ('robar lista con upsert',
       $q$insert into public.lists (id, board_id, title)
          values ('a0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001', 'robada')
          on conflict (id) do update set board_id = excluded.board_id, title = excluded.title$q$),
      ('robar tarjeta con upsert',
       $q$insert into public.cards (id, board_id, title)
          values ('a0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000001', 'robada')
          on conflict (id) do update set board_id = excluded.board_id, title = excluded.title$q$),
      ('robar conector con upsert',
       $q$insert into public.connectors (id, board_id, source_id, target_id, source_handle, target_handle)
          values ('a0000000-0000-4000-8000-000000000005', 'b0000000-0000-4000-8000-000000000001',
                  'b0000000-0000-4000-8000-000000000003', 'b0000000-0000-4000-8000-000000000003', 'top', 'top')
          on conflict (id) do update set board_id = excluded.board_id,
            source_id = excluded.source_id, target_id = excluded.target_id$q$),
      ('robar trazo con upsert',
       $q$insert into public.strokes (id, board_id, points, color, width)
          values ('a0000000-0000-4000-8000-000000000006', 'b0000000-0000-4000-8000-000000000001',
                  '[[0,0,0.5]]', '#ff0000', 4)
          on conflict (id) do update set board_id = excluded.board_id, color = excluded.color$q$),
      -- Mover filas propias al tablero de A
      ('mover lista propia al tablero de A',
       $q$update public.lists set board_id = 'a0000000-0000-4000-8000-000000000001'
          where id = 'b0000000-0000-4000-8000-000000000002'$q$),
      ('mover trazo propio al tablero de A',
       $q$update public.strokes set board_id = 'a0000000-0000-4000-8000-000000000001'
          where id = 'b0000000-0000-4000-8000-000000000006'$q$),
      -- Referencias cruzadas entre tableros
      ('tarjeta propia en lista de A',
       $q$update public.cards set list_id = 'a0000000-0000-4000-8000-000000000002'
          where id = 'b0000000-0000-4000-8000-000000000003'$q$),
      ('conector propio desde tarjeta de A',
       $q$update public.connectors set source_id = 'a0000000-0000-4000-8000-000000000003'
          where id = 'b0000000-0000-4000-8000-000000000005'$q$),
      ('conector propio hacia tarjeta de A',
       $q$update public.connectors set target_id = 'a0000000-0000-4000-8000-000000000003'
          where id = 'b0000000-0000-4000-8000-000000000005'$q$),
      ('trazo propio sobre tarjeta de A',
       $q$update public.strokes set card_id = 'a0000000-0000-4000-8000-000000000003'
          where id = 'b0000000-0000-4000-8000-000000000006'$q$),
      -- Storage
      ('subir a la carpeta de A',
       $q$insert into storage.objects (bucket_id, name)
          values ('attachments', 'user_rls_test_a/a0000000-0000-4000-8000-000000000001/c/b.png')$q$),
      ('subir a la carpeta de A con tablero propio',
       $q$insert into storage.objects (bucket_id, name)
          values ('attachments', 'user_rls_test_a/b0000000-0000-4000-8000-000000000001/c/b.png')$q$),
      ('subir a carpeta propia con tablero de A',
       $q$insert into storage.objects (bucket_id, name)
          values ('attachments', 'user_rls_test_b/a0000000-0000-4000-8000-000000000001/c/b.png')$q$),
      ('subir sin carpeta de tablero',
       $q$insert into storage.objects (bucket_id, name)
          values ('attachments', 'user_rls_test_b/b.png')$q$)
    ) as c(nombre, sentencia)
  loop
    bloqueado := false;
    begin
      execute caso.sentencia;
    exception
      -- 42501 = RLS o permisos; 23503 = clave foránea compuesta
      when insufficient_privilege or foreign_key_violation then
        bloqueado := true;
    end;
    if not bloqueado then
      raise exception 'FALLO RLS: B pudo %', caso.nombre;
    end if;
  end loop;
end $$;

-- B sí puede subir y borrar en su propio tablero.
insert into storage.objects (bucket_id, name)
values ('attachments', 'user_rls_test_b/b0000000-0000-4000-8000-000000000001/c/ok.png');

do $$
declare n bigint;
begin
  delete from storage.objects
  where bucket_id = 'attachments'
    and name = 'user_rls_test_b/b0000000-0000-4000-8000-000000000001/c/ok.png';
  get diagnostics n = row_count;
  if n <> 1 then raise exception 'FALLO RLS: B no puede borrar su propio archivo'; end if;
end $$;

-- ===========================================================================
-- 3) Sin sesión (anon): ningún acceso
-- ===========================================================================
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

do $$
declare
  t text;
  n bigint;
  bloqueado boolean;
begin
  foreach t in array array['boards', 'lists', 'cards', 'connectors', 'strokes'] loop
    if has_table_privilege('anon', 'public.' || t, 'select, insert, update, delete') then
      raise exception 'FALLO RLS: anon tiene permisos sobre %', t;
    end if;
    bloqueado := false;
    begin
      execute format('select count(*) from public.%I', t) into n;
    exception when insufficient_privilege then
      bloqueado := true;
    end;
    if not bloqueado then raise exception 'FALLO RLS: anon puede consultar %', t; end if;
  end loop;

  -- En storage puede dar "permiso denegado" o devolver cero filas; ambas valen.
  begin
    select count(*) into n from storage.objects where bucket_id = 'attachments';
  exception when insufficient_privilege then
    n := 0;
  end;
  if n <> 0 then raise exception 'FALLO RLS: anon puede ver archivos'; end if;
end $$;

-- ===========================================================================
-- 4) A comprueba que sigue todo intacto, que no ve a B y que las cascadas funcionan
-- ===========================================================================
set local role authenticated;
set local request.jwt.claims = '{"sub":"user_rls_test_a","role":"authenticated"}';

do $$
declare
  a_board constant uuid := 'a0000000-0000-4000-8000-000000000001';
  b_board constant uuid := 'b0000000-0000-4000-8000-000000000001';
  n bigint;
begin
  if (select count(*) from public.boards where id = a_board and name = 'Tablero A') <> 1
     or (select count(*) from public.lists where board_id = a_board and title = 'Lista A') <> 1
     or (select count(*) from public.cards where board_id = a_board and title like 'Tarjeta A%') <> 2
     or (select count(*) from public.connectors where board_id = a_board) <> 1
     or (select count(*) from public.strokes where board_id = a_board and color = '#000000') <> 1
     or (select count(*) from storage.objects
         where bucket_id = 'attachments' and name like 'user\_rls\_test\_a/%') <> 1 then
    raise exception 'FALLO RLS: los datos de A fueron alterados';
  end if;

  if exists (select 1 from public.boards where id = b_board)
     or exists (select 1 from public.lists where board_id = b_board)
     or exists (select 1 from public.cards where board_id = b_board)
     or exists (select 1 from public.connectors where board_id = b_board)
     or exists (select 1 from public.strokes where board_id = b_board) then
    raise exception 'FALLO RLS: A puede leer datos de B';
  end if;

  delete from public.lists where id = 'a0000000-0000-4000-8000-000000000002';
  if (select count(*) from public.cards
      where id = 'a0000000-0000-4000-8000-000000000003'
        and list_id is null and board_id = a_board) <> 1 then
    raise exception 'FALLO: al borrar una lista la tarjeta no quedó suelta';
  end if;

  delete from public.cards where id = 'a0000000-0000-4000-8000-000000000003';
  if exists (select 1 from public.connectors where board_id = a_board)
     or exists (select 1 from public.strokes where board_id = a_board) then
    raise exception 'FALLO: al borrar una tarjeta quedaron conectores o trazos';
  end if;

  delete from public.boards where id = a_board;
  get diagnostics n = row_count;
  if n <> 1 or exists (select 1 from public.cards where board_id = a_board) then
    raise exception 'FALLO: el borrado del tablero no se propagó';
  end if;

  raise notice 'Pruebas RLS superadas';
end $$;

rollback;
