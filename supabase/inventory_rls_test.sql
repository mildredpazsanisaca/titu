-- Prueba de seguridad y reglas del kardex. Ejecuta antes inventory.sql.
-- Termina en ROLLBACK: no deja datos. Sin errores = superada.

begin;

set local role authenticated;
set local request.jwt.claims = '{"sub":"user_rls_test_a","role":"authenticated"}';

insert into public.products (id, sku, name)
values ('c0000000-0000-4000-8000-000000000001', 'RLS-A', 'Producto A');
insert into public.movements (product_id, moved_on, type, quantity, unit_cost)
values ('c0000000-0000-4000-8000-000000000001', current_date, 'entrada', 5, 10);

set local request.jwt.claims = '{"sub":"user_rls_test_b","role":"authenticated"}';

do $$
declare
  caso record;
  bloqueado boolean;
begin
  if exists (select 1 from public.products where sku = 'RLS-A')
     or exists (select 1 from public.movements where product_id = 'c0000000-0000-4000-8000-000000000001') then
    raise exception 'FALLO RLS: B puede ver el inventario de A';
  end if;

  for caso in
    select * from (values
      ('crear producto a nombre de A',
       $q$insert into public.products (sku, name, owner_id) values ('X', 'x', 'user_rls_test_a')$q$),
      ('mover producto de A',
       $q$insert into public.movements (product_id, moved_on, type, quantity, unit_cost)
          values ('c0000000-0000-4000-8000-000000000001', current_date, 'entrada', 1, 1)$q$),
      ('registrar a nombre de A',
       $q$insert into public.movements (owner_id, product_id, moved_on, type, quantity, unit_cost)
          values ('user_rls_test_a', 'c0000000-0000-4000-8000-000000000001', current_date, 'entrada', 1, 1)$q$),
      ('editar movimientos', $q$update public.movements set quantity = 1$q$),
      ('borrar movimientos', $q$delete from public.movements$q$)
    ) as c(nombre, sentencia)
  loop
    bloqueado := false;
    begin
      execute caso.sentencia;
    exception
      when insufficient_privilege or foreign_key_violation or raise_exception then
        bloqueado := true;
    end;
    if not bloqueado then
      raise exception using errcode = 'XX000', message = 'FALLO RLS: B pudo ' || caso.nombre;
    end if;
  end loop;
end $$;

set local request.jwt.claims = '{"sub":"user_rls_test_a","role":"authenticated"}';

do $$
declare bloqueado boolean := false;
begin
  begin
    insert into public.movements (product_id, moved_on, type, quantity)
    values ('c0000000-0000-4000-8000-000000000001', current_date, 'salida', 6);
  exception when raise_exception then
    bloqueado := true;
  end;
  if not bloqueado then
    raise exception using errcode = 'XX000', message = 'FALLO KARDEX: se permitió existencia negativa';
  end if;
end $$;

rollback;
