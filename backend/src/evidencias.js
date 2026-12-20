import { mutate, readJson, uuid, validText } from './renova.js';

const rutaDecision = new RegExp('^/evidence/(' + uuid + ')/decision$', 'i');

export async function evidencias(request, path, db, perfil) {
  const decision = path.match(rutaDecision);
  if (path !== '/evidence' && !decision) return;
  if (!['organizacion', 'fundacion'].includes(perfil.rol)) return [403, { error: 'Acceso restringido.' }];
  if (path === '/evidence' && request.method === 'GET') {
    const { data } = await db.from('evidencias').select(
      'id,campana_id,posicion,ejemplo,descripcion,estado,observacion,hitos(campanas(titulo,slug))'
    ).order('creada_en', { ascending: false }).throwOnError();
    return [200, data.map(({ hitos, ...evidencia }) => ({ ...evidencia, campanas: hitos.campanas }))];
  }
  if (path === '/evidence' && request.method === 'POST' && perfil.rol === 'organizacion') {
    const input = await readJson(request);
    if (typeof input?.campana !== 'string' || !new RegExp('^' + uuid + '$', 'i').test(input.campana) ||
        ![1, 2, 3].includes(input.hito) || !['registro-entrega', 'acta-demostracion'].includes(input.ejemplo) ||
        !validText(input.descripcion, 1000)) {
      return [400, { error: 'Completa los datos de la evidencia ficticia.' }];
    }
    return mutate(db, 'presentar_evidencia', {
      campana: input.campana, hito: input.hito, ejemplo_elegido: input.ejemplo, detalle: input.descripcion
    });
  }
  if (decision && request.method === 'POST' && perfil.rol === 'fundacion') {
    const input = await readJson(request);
    if (!['ajustes', 'aprobada'].includes(input?.decision) ||
        (input.decision === 'ajustes' && !validText(input.nota, 1000)) ||
        (input.nota != null && (typeof input.nota !== 'string' || input.nota.length > 1000))) {
      return [400, { error: 'Indica una decisión y el ajuste solicitado, si aplica.' }];
    }
    return mutate(db, 'decidir_evidencia', { evidencia: decision[1], decision: input.decision, nota: input.nota ?? null });
  }
  return [403, { error: 'No tienes permiso para esta acción.' }];
}
