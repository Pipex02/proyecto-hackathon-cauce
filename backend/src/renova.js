export const uuid = '[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}';
const decisionPath = new RegExp('^/renova/reviews/(' + uuid + ')/decision$', 'i');
const campaignPath = new RegExp('^/campaigns/(' + uuid + ')(/publish)?$', 'i');

export async function readJson(request) {
  request.setEncoding('utf8');
  let text = '';
  for await (const chunk of request) {
    text += chunk;
    if (Buffer.byteLength(text) > 24000) return null;
  }
  try { return JSON.parse(text); } catch { return null; }
}

export async function mutate(db, functionName, args) {
  const { error } = await db.rpc(functionName, args);
  if (!error) return [200, { ok: true }];
  if (error.code === '42501') return [403, { error: 'No tienes permiso para realizar esta acción.' }];
  if (error.code === 'PT409') return [409, { error: error.message }];
  if (error.code === 'PT400') return [400, { error: error.message }];
  throw error;
}

export function validText(value, max) {
  return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max;
}

function validCop(value) {
  return Number.isInteger(value) && value > 0 && value <= 2147483647;
}

export async function renova(request, path, db, profile) {
  const { method } = request;
  if (path === '/renova/reviews') {
    if (method === 'GET' && ['organizacion', 'fundacion'].includes(profile.rol)) {
      let query = db.from('revisiones_renova')
        .select('id,estado,observacion,solicitada_en,decidida_en,organizaciones(nombre)')
        .order('solicitada_en', { ascending: false });
      if (profile.rol === 'fundacion') query = query.eq('estado', 'pendiente');
      const { data } = await query.throwOnError();
      return [200, data];
    }
    if (method === 'POST' && profile.rol === 'organizacion') return mutate(db, 'reenviar_revision');
    return [403, { error: 'No tienes acceso a esta revisión.' }];
  }

  const review = path.match(decisionPath);
  if (review && method === 'POST') {
    if (profile.rol !== 'fundacion') return [403, { error: 'Acceso reservado a la fundación.' }];
    const body = await readJson(request);
    if (!['aprobada', 'ajustes'].includes(body?.decision) ||
        (body.decision === 'ajustes' && !validText(body.nota, 1000)) ||
        (body.nota != null && (typeof body.nota !== 'string' || body.nota.length > 1000))) {
      return [400, { error: 'Selecciona una decisión e incluye una observación si pides ajustes.' }];
    }
    return mutate(db, 'decidir_revision', { revision_id: review[1], decision: body.decision, nota: body.nota ?? null });
  }

  const campaign = path.match(campaignPath);
  if (path === '/campaigns' || campaign) {
    if (path === '/campaigns' && method === 'GET' && ['organizacion', 'fundacion'].includes(profile.rol)) {
      let query = db.from('campanas')
        .select('id,slug,titulo,historia,meta_cop,publicada_en,hitos(posicion,entregable,presupuesto_cop)')
        .order('posicion', { referencedTable: 'hitos' });
      if (profile.rol === 'fundacion') query = query.not('publicada_en', 'is', null);
      const { data } = await query.throwOnError();
      return [200, data];
    }
    if (profile.rol !== 'organizacion') return [403, { error: 'Acceso reservado a la organización.' }];
    if (campaign?.[2] && method === 'POST') return mutate(db, 'publicar_campana', { campana: campaign[1] });
    if (campaign && !campaign[2] && method === 'PATCH') {
      const body = await readJson(request);
      if (!validText(body?.titulo, 120) || !validText(body?.historia, 2000) ||
          !validCop(body?.meta_cop) || !Array.isArray(body?.hitos) || body.hitos.length !== 3 ||
          !body.hitos.every(h => validText(h?.entregable, 160) && validCop(h?.presupuesto_cop))) {
        return [400, { error: 'Completa el título, la historia y los tres hitos con montos válidos.' }];
      }
      return mutate(db, 'editar_campana', {
        campana: campaign[1], nuevo_titulo: body.titulo, nueva_historia: body.historia,
        nueva_meta: body.meta_cop, nuevos_hitos: body.hitos
      });
    }
  }
}

export async function campaignPublic(path, method, db) {
  const match = path.match(/^\/public\/campaigns\/([a-z0-9-]{1,120})$/);
  if (!match || method !== 'GET') return [404, { error: 'Ruta inexistente.' }];
  const { data } = await db.rpc('campana_publica', { campana_slug: match[1] }).throwOnError();
  return data ? [200, data] : [404, { error: 'Campaña no disponible.' }];
}
