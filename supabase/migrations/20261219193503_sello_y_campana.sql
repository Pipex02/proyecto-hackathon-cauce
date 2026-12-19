begin;

alter table public.revisiones_renova
  add column revisor_id uuid references auth.users,
  add column decidida_en timestamptz,
  add column observacion text,
  add constraint revision_decision_completa check (
    (estado = 'pendiente' and revisor_id is null and decidida_en is null and observacion is null)
    or (estado <> 'pendiente' and revisor_id is not null and decidida_en is not null
      and (estado <> 'ajustes' or coalesce(length(btrim(observacion)), 0) > 0))
  );
create index revisiones_revisor on public.revisiones_renova(revisor_id);
create unique index revision_aprobada on public.revisiones_renova(organizacion_id) where estado = 'aprobada';

create table public.campanas (
  id uuid primary key default gen_random_uuid(),
  organizacion_id uuid not null references public.organizaciones,
  slug text not null unique,
  titulo text not null check (length(btrim(titulo)) between 1 and 120),
  historia text not null check (length(btrim(historia)) between 1 and 2000),
  meta_cop integer not null check (meta_cop > 0),
  publicada_en timestamptz
);
create index campanas_organizacion on public.campanas(organizacion_id);
create table public.hitos (
  campana_id uuid references public.campanas on delete cascade,
  posicion integer check (posicion between 1 and 3),
  entregable text not null check (length(btrim(entregable)) between 1 and 160),
  presupuesto_cop integer not null check (presupuesto_cop > 0),
  primary key (campana_id, posicion)
);

alter table public.campanas enable row level security;
alter table public.hitos enable row level security;
revoke all on public.campanas, public.hitos from public, anon, authenticated;
grant select on public.campanas, public.hitos to authenticated;
create policy campanas_visibles on public.campanas for select to authenticated
  using (organizacion_id in (select id from public.organizaciones));
create policy hitos_visibles on public.hitos for select to authenticated
  using (campana_id in (select id from public.campanas));

insert into public.organizaciones(id, nombre)
  values ('5e16bd7a-3f2e-4233-a1d6-498fbc7ed501', 'Organización Renova Demo')
  on conflict (id) do nothing;
with borrador as (
  insert into public.campanas(organizacion_id, slug, titulo, historia, meta_cop)
  values ('5e16bd7a-3f2e-4233-a1d6-498fbc7ed501', 'tambores-y-sonido',
    'Tambores y sonido para la comunidad',
    'Una campaña de demostración para equipar a un grupo comunitario con tambores y sonido.',
    1000000)
  returning id
)
insert into public.hitos(campana_id, posicion, entregable, presupuesto_cop)
select id, paso.posicion, paso.entregable, paso.presupuesto_cop
from borrador cross join (values
  (1, 'Adquirir tambores', 500000),
  (2, 'Adquirir el equipo de sonido', 250000),
  (3, 'Preparar una jornada musical', 250000)
) as paso(posicion, entregable, presupuesto_cop);

create function cauce_private.decidir_revision(revision_id uuid, decision text, nota text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.perfiles where id = auth.uid() and rol = 'fundacion') then
    raise insufficient_privilege;
  end if;
  if decision is null or decision not in ('ajustes', 'aprobada')
    or (decision = 'ajustes' and coalesce(length(btrim(nota)), 0) = 0)
    or length(nota) > 1000 then
    raise exception using errcode = 'PT400', message = 'Indica una decisión válida y una observación si pides ajustes.';
  end if;
  update public.revisiones_renova
  set estado = decision, revisor_id = auth.uid(), decidida_en = clock_timestamp(), observacion = nullif(btrim(nota), '')
  where id = revision_id and estado = 'pendiente';
  if not found then
    raise exception using errcode = 'PT409', message = 'La revisión ya no está pendiente.';
  end if;
end;
$$;

create function cauce_private.reenviar_revision() returns void
language plpgsql security definer set search_path = '' as $$
declare org uuid;
declare ultimo_estado text;
begin
  select o.id into org from public.organizaciones o join public.perfiles p on p.organizacion_id = o.id
  where p.id = auth.uid() and p.rol = 'organizacion' for update of o;
  if org is null then raise insufficient_privilege; end if;
  select estado into ultimo_estado from public.revisiones_renova
    where organizacion_id = org order by solicitada_en desc limit 1;
  if ultimo_estado is distinct from 'ajustes' then
    raise exception using errcode = 'PT409', message = 'Solo puedes reenviar una revisión con ajustes.';
  end if;
  insert into public.revisiones_renova(organizacion_id, solicitada_en) values (org, clock_timestamp());
end;
$$;

create function cauce_private.editar_campana(campana uuid, nuevo_titulo text, nueva_historia text, nueva_meta integer, nuevos_hitos jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare publicada timestamptz;
begin
  select c.publicada_en into publicada from public.campanas c join public.perfiles p on p.organizacion_id = c.organizacion_id
  where c.id = campana and p.id = auth.uid() and p.rol = 'organizacion' for update of c;
  if not found then raise insufficient_privilege; end if;
  if publicada is not null then
    raise exception using errcode = 'PT409', message = 'La campaña publicada ya no se puede editar.';
  end if;
  if not exists (
    select 1 from public.revisiones_renova r join public.perfiles p on p.organizacion_id = r.organizacion_id
    where p.id = auth.uid() and r.estado = 'aprobada'
  ) then
    raise exception using errcode = 'PT409', message = 'Necesitas el Sello Renova para editar la campaña.';
  end if;
  if jsonb_typeof(nuevos_hitos) is distinct from 'array' then
    raise exception using errcode = 'PT400', message = 'La campaña debe tener tres hitos.';
  end if;
  if jsonb_array_length(nuevos_hitos) <> 3 then
    raise exception using errcode = 'PT400', message = 'La campaña debe tener tres hitos.';
  end if;
  update public.campanas set titulo = btrim(nuevo_titulo), historia = btrim(nueva_historia), meta_cop = nueva_meta where id = campana;
  delete from public.hitos where campana_id = campana;
  insert into public.hitos(campana_id, posicion, entregable, presupuesto_cop)
  select campana, paso.posicion, btrim(paso.datos->>'entregable'), (paso.datos->>'presupuesto_cop')::integer
  from jsonb_array_elements(nuevos_hitos) with ordinality as paso(datos, posicion);
end;
$$;

create function cauce_private.publicar_campana(campana uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare borrador public.campanas%rowtype;
begin
  select c.* into borrador from public.campanas c join public.perfiles p on p.organizacion_id = c.organizacion_id
  where c.id = campana and p.id = auth.uid() and p.rol = 'organizacion' for update of c;
  if not found then raise insufficient_privilege; end if;
  if borrador.publicada_en is not null then return; end if;
  if not exists (select 1 from public.revisiones_renova where organizacion_id = borrador.organizacion_id and estado = 'aprobada') then
    raise exception using errcode = 'PT409', message = 'Necesitas el Sello Renova para publicar.';
  end if;
  if not exists (
    select 1 from public.hitos where campana_id = campana
    having count(*) = 3 and sum(presupuesto_cop) = borrador.meta_cop
  ) then
    raise exception using errcode = 'PT409', message = 'Los tres hitos deben sumar la meta de la campaña.';
  end if;
  update public.campanas set publicada_en = clock_timestamp() where id = campana;
end;
$$;

create function cauce_private.campana_publica(campana_slug text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('slug', c.slug, 'titulo', c.titulo, 'historia', c.historia,
    'meta_cop', c.meta_cop, 'organizacion', o.nombre, 'sello_renova', true,
    'hitos', (select jsonb_agg(jsonb_build_object('posicion', h.posicion,
      'entregable', h.entregable, 'presupuesto_cop', h.presupuesto_cop) order by h.posicion)
      from public.hitos h where h.campana_id = c.id))
  from public.campanas c join public.organizaciones o on o.id = c.organizacion_id
  where c.slug = campana_slug and c.publicada_en is not null;
$$;

create function public.decidir_revision(revision_id uuid, decision text, nota text) returns void
language sql security invoker set search_path = '' as $$ select cauce_private.decidir_revision(revision_id, decision, nota); $$;
create function public.reenviar_revision() returns void
language sql security invoker set search_path = '' as $$ select cauce_private.reenviar_revision(); $$;
create function public.editar_campana(campana uuid, nuevo_titulo text, nueva_historia text, nueva_meta integer, nuevos_hitos jsonb) returns void
language sql security invoker set search_path = '' as $$ select cauce_private.editar_campana(campana, nuevo_titulo, nueva_historia, nueva_meta, nuevos_hitos); $$;
create function public.publicar_campana(campana uuid) returns void
language sql security invoker set search_path = '' as $$ select cauce_private.publicar_campana(campana); $$;
create function public.campana_publica(campana_slug text) returns jsonb
language sql stable security invoker set search_path = '' as $$ select cauce_private.campana_publica(campana_slug); $$;

revoke all on function
  cauce_private.decidir_revision(uuid,text,text), public.decidir_revision(uuid,text,text),
  cauce_private.reenviar_revision(), public.reenviar_revision(),
  cauce_private.editar_campana(uuid,text,text,integer,jsonb), public.editar_campana(uuid,text,text,integer,jsonb),
  cauce_private.publicar_campana(uuid), public.publicar_campana(uuid),
  cauce_private.campana_publica(text), public.campana_publica(text)
from public, anon, authenticated;
grant execute on function
  cauce_private.decidir_revision(uuid,text,text), public.decidir_revision(uuid,text,text),
  cauce_private.reenviar_revision(), public.reenviar_revision(),
  cauce_private.editar_campana(uuid,text,text,integer,jsonb), public.editar_campana(uuid,text,text,integer,jsonb),
  cauce_private.publicar_campana(uuid), public.publicar_campana(uuid)
to authenticated;
grant usage on schema cauce_private to anon;
grant execute on function cauce_private.campana_publica(text), public.campana_publica(text) to anon, authenticated;

commit;
