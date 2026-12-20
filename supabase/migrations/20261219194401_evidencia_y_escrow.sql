begin;

create table public.evidencias (
  id uuid primary key default gen_random_uuid(),
  campana_id uuid not null,
  posicion integer not null,
  ejemplo text not null check (ejemplo in ('registro-entrega','acta-demostracion')),
  descripcion text not null check (length(btrim(descripcion)) between 1 and 1000),
  estado text not null default 'pendiente' check (estado in ('pendiente','ajustes','aprobada')),
  creada_en timestamptz not null default now(),
  revisor_id uuid references auth.users,
  decidida_en timestamptz,
  observacion text,
  foreign key (campana_id, posicion) references public.hitos on delete cascade
);
create unique index evidencia_activa on public.evidencias(campana_id,posicion) where estado in ('pendiente','aprobada');
create index evidencias_hito on public.evidencias(campana_id,posicion);
create index evidencias_revisor on public.evidencias(revisor_id);
alter table public.evidencias enable row level security;
revoke all on public.evidencias from public, anon, authenticated;
grant select on public.evidencias to authenticated;
create policy evidencia_visible on public.evidencias for select to authenticated
  using (campana_id in (select id from public.campanas));

create function cauce_private.presentar_evidencia(campana uuid, hito integer, ejemplo_elegido text, detalle text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.campanas c join public.perfiles p on c.organizacion_id=p.organizacion_id
    where c.id=campana and c.publicada_en is not null and p.id=auth.uid() and p.rol='organizacion'
  ) then raise insufficient_privilege; end if;
  if ejemplo_elegido is null or ejemplo_elegido not in ('registro-entrega','acta-demostracion')
    or coalesce(length(btrim(detalle)),0) not between 1 and 1000
    or not exists(select 1 from public.hitos where campana_id=campana and posicion=hito)
  then raise exception using errcode='PT400', message='Selecciona un ejemplo y redacta una descripción ficticia.'; end if;
  insert into public.evidencias(campana_id,posicion,ejemplo,descripcion)
  values (campana,hito,ejemplo_elegido,btrim(detalle))
  on conflict (campana_id,posicion) where estado in ('pendiente','aprobada') do nothing;
  if not found then raise exception using errcode='PT409', message='Este hito ya tiene una evidencia pendiente o aprobada.'; end if;
end;
$$;
create function cauce_private.decidir_evidencia(evidencia uuid, decision text, nota text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists(select 1 from public.perfiles where id=auth.uid() and rol='fundacion') then
    raise insufficient_privilege;
  end if;
  if decision is null or decision not in ('ajustes','aprobada') or length(nota) > 1000
    or (decision='ajustes' and coalesce(length(btrim(nota)),0)=0)
  then raise exception using errcode='PT400', message='Incluye una observación para solicitar ajustes.'; end if;
  update public.evidencias set estado=decision, decidida_en=clock_timestamp(),
    revisor_id=auth.uid(), observacion=nullif(btrim(nota),'')
  where id=evidencia and estado='pendiente';
  if not found then raise exception using errcode='PT409', message='La evidencia ya no está pendiente.'; end if;
end;
$$;
create function public.presentar_evidencia(campana uuid, hito integer, ejemplo_elegido text, detalle text) returns void
language sql security invoker set search_path='' as $$ select cauce_private.presentar_evidencia(campana,hito,ejemplo_elegido,detalle); $$;
create function public.decidir_evidencia(evidencia uuid, decision text, nota text) returns void
language sql security invoker set search_path='' as $$ select cauce_private.decidir_evidencia(evidencia,decision,nota); $$;
revoke all on function public.presentar_evidencia(uuid,integer,text,text), cauce_private.presentar_evidencia(uuid,integer,text,text),
  public.decidir_evidencia(uuid,text,text), cauce_private.decidir_evidencia(uuid,text,text) from public, anon, authenticated;
grant execute on function public.presentar_evidencia(uuid,integer,text,text), cauce_private.presentar_evidencia(uuid,integer,text,text),
  public.decidir_evidencia(uuid,text,text), cauce_private.decidir_evidencia(uuid,text,text) to authenticated;

create table public.operaciones_testnet (
  id uuid primary key default gen_random_uuid(),
  campana_id uuid not null references public.campanas on delete cascade,
  accion text not null check (accion in ('crear','aportar','marcar','aprobar','liberar')),
  -- Se usa 0 para el despliegue y el aporte, que abarcan todo el escrow.
  hito integer not null check (hito between 0 and 3),
  firmante text not null,
  proveedor text,
  contract_id text,
  tx_hash text not null unique,
  expira_en timestamptz,
  estado text not null default 'preparada' check (estado in ('preparada','enviada','confirmada','fallida','cancelada')),
  creada_en timestamptz not null default now(),
  confirmada_en timestamptz,
  check ((accion in ('crear','aportar')) = (hito=0))
);
create unique index paso_testnet_activo on public.operaciones_testnet(campana_id,accion,hito)
  where estado in ('preparada','enviada','confirmada');
create index operaciones_testnet_campana on public.operaciones_testnet(campana_id);
alter table public.operaciones_testnet enable row level security;
revoke all on public.operaciones_testnet from public, anon, authenticated;
grant select, insert, update on public.operaciones_testnet to service_role;
-- El conector de red solo lee los datos necesarios para validar una operación.
grant select on public.campanas, public.evidencias to service_role;

commit;
