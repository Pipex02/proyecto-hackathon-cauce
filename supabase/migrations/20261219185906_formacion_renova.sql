create schema cauce_private;
revoke all on schema cauce_private from public;
create table public.organizaciones (
  id uuid primary key default gen_random_uuid(),
  nombre text not null
);
create table public.perfiles (
  id uuid primary key references auth.users on delete cascade,
  rol text not null check (rol in ('organizacion','fundacion','donante')),
  organizacion_id uuid references public.organizaciones,
  check ((rol = 'organizacion') = (organizacion_id is not null))
);
create index perfiles_organizacion on public.perfiles(organizacion_id);
create table public.modulos (
  codigo text primary key,
  orden smallint not null unique,
  titulo text not null,
  objetivo text not null
);
create table public.finalizaciones (
  organizacion_id uuid references public.organizaciones,
  modulo text references public.modulos,
  completado_en timestamptz not null default now(),
  primary key (organizacion_id, modulo)
);
create index finalizaciones_modulo on public.finalizaciones(modulo);
create table public.revisiones_renova (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references public.organizaciones,
  estado text not null default 'pendiente' check (estado in ('pendiente','ajustes','aprobada')),
  solicitada_en timestamptz not null default now()
);
create unique index revision_pendiente on public.revisiones_renova(organizacion_id) where estado='pendiente';
create index revisiones_organizacion on public.revisiones_renova(organizacion_id);

alter table public.perfiles enable row level security;
alter table public.organizaciones enable row level security;
alter table public.modulos enable row level security;
alter table public.finalizaciones enable row level security;
alter table public.revisiones_renova enable row level security;
revoke all on public.perfiles, public.organizaciones, public.modulos, public.finalizaciones, public.revisiones_renova from public, anon, authenticated;
grant select on public.perfiles, public.organizaciones, public.modulos, public.finalizaciones, public.revisiones_renova to authenticated;
grant select, insert, update on public.perfiles, public.organizaciones to service_role;
create policy perfil_propio on public.perfiles for select to authenticated using (id=(select auth.uid()));
create policy organizaciones_visibles on public.organizaciones for select to authenticated using (
  exists(select 1 from public.perfiles p where p.id=(select auth.uid()) and (p.rol='fundacion' or p.organizacion_id=organizaciones.id))
);
create policy modulos_formacion on public.modulos for select to authenticated using (
  exists(select 1 from public.perfiles where id=(select auth.uid()) and rol in ('organizacion','fundacion'))
);
create policy avance_visible on public.finalizaciones for select to authenticated using (
  organizacion_id in (select id from public.organizaciones)
);
create policy revisiones_visibles on public.revisiones_renova for select to authenticated using (
  organizacion_id in (select id from public.organizaciones)
);
insert into public.modulos values
 ('marketing',1,'Marketing digital','Identificar el público de una campaña comunitaria.'),
 ('proyectos',2,'Formulación de proyectos','Definir entregables y presupuestos por hito.'),
 ('contabilidad',3,'Contabilidad','Registrar aportes y justificar gastos.');

create function cauce_private.completar_modulo(codigo_modulo text) returns void
language plpgsql security definer set search_path = '' as $$
declare org uuid;
begin
  select o.id into org from public.organizaciones o join public.perfiles p on p.organizacion_id=o.id
  where p.id=auth.uid() and p.rol='organizacion' for update of o;
  if org is null then raise insufficient_privilege; end if;
  insert into public.finalizaciones(organizacion_id,modulo) values(org,codigo_modulo) on conflict do nothing;
  if found and (select count(*) from public.finalizaciones where organizacion_id=org)=3 then
    insert into public.revisiones_renova(organizacion_id) values(org);
  end if;
end;
$$;
create function public.completar_modulo(codigo_modulo text) returns void
language sql security invoker set search_path = '' as $$
  select cauce_private.completar_modulo(codigo_modulo);
$$;
revoke all on function cauce_private.completar_modulo(text), public.completar_modulo(text) from public, anon, authenticated;
grant usage on schema cauce_private to authenticated;
grant execute on function cauce_private.completar_modulo(text), public.completar_modulo(text) to authenticated;
