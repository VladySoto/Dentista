-- =====================================================================
--  Avisos al celular del paciente aunque cierre la página (push)
--  Pegar en Supabase → SQL Editor → New query → Run
--  Se puede ejecutar más de una vez sin problemas.
--  Además hace falta crear la función «avisos» (ver supabase/functions/avisos).
-- =====================================================================

-- Claves para firmar los avisos. Las crea sola la función «avisos» la primera vez.
-- Nadie puede leerlas desde la app: solo la función (con la llave de servicio).
create table if not exists public.push_claves (
  id      int  primary key default 1 check (id = 1),
  publica text not null,
  privada text not null
);
alter table public.push_claves enable row level security;

-- Cada celular de paciente que pidió aviso, con su número de ficha.
create table if not exists public.avisos_push (
  turno        text        primary key,
  user_id      uuid        not null references auth.users (id) on delete cascade,
  fecha        text        not null,
  numero       int         not null,
  suscripcion  jsonb       not null,
  avisado_cerca boolean    not null default false,
  creado       timestamptz not null default now()
);
create index if not exists avisos_push_idx on public.avisos_push (user_id, fecha, numero);
alter table public.avisos_push enable row level security;

-- La página del paciente pregunta si los avisos están activos (y con qué clave).
create or replace function public.clave_push()
returns text language sql stable security definer set search_path = public as $$
  select publica from push_claves where id = 1
$$;

-- La página del paciente guarda su suscripción para su ficha.
create or replace function public.guardar_aviso(p_codigo text, p_turno text, p_suscripcion jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := _consultorio_por_codigo(p_codigo);
  v_t jsonb;
begin
  if v_uid is null then raise exception 'Consultorio no encontrado.'; end if;
  if p_suscripcion is null or coalesce(p_suscripcion->>'endpoint', '') not like 'https://%'
     or length(p_suscripcion::text) > 2000 then
    raise exception 'Aviso no válido.';
  end if;
  select data into v_t from registros where user_id = v_uid and tabla = 'turnos' and id = p_turno and not borrado;
  if v_t is null then raise exception 'Su ficha ya no está en la lista.'; end if;
  -- Limpieza: los avisos viejos ya no sirven
  delete from avisos_push where creado < now() - interval '2 days';
  if (select count(*) from avisos_push where user_id = v_uid) >= 300 then
    raise exception 'Se alcanzó el límite de avisos de hoy.';
  end if;
  insert into avisos_push (turno, user_id, fecha, numero, suscripcion)
  values (p_turno, v_uid, v_t->>'fecha', (v_t->>'numero')::int, p_suscripcion)
  on conflict (turno) do update
    set suscripcion = excluded.suscripcion, numero = excluded.numero, fecha = excluded.fecha, creado = now();
end $$;

revoke all on function public.clave_push() from public;
revoke all on function public.guardar_aviso(text, text, jsonb) from public;
grant execute on function public.clave_push() to anon, authenticated;
grant execute on function public.guardar_aviso(text, text, jsonb) to anon, authenticated;
