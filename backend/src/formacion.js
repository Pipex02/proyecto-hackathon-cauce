import { createClient } from '@supabase/supabase-js';

export async function formacion(request, path) {
  const token = request.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return [401, { error: 'Inicia sesión.' }];
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: { Authorization: 'Bearer ' + token } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data: { user }, error } = await db.auth.getUser(token);
  if (error || !user) return [401, { error: 'La sesión ha caducado.' }];
  const { data: perfil } = await db.from('perfiles').select('rol,organizacion_id').eq('id', user.id).maybeSingle().throwOnError();
  if (!perfil) return [403, { error: 'Cuenta pendiente de asignación de rol.' }];
  if (path === '/me' && request.method === 'GET') return [200, perfil];
  if (path === '/renova/reviews' && request.method === 'GET') {
    if (perfil.rol !== 'fundacion') return [403, { error: 'Acceso reservado a la fundación.' }];
    const { data } = await db.from('revisiones_renova').select('id,estado,organizaciones(nombre)').eq('estado','pendiente').order('solicitada_en').throwOnError();
    return [200, data];
  }
  if (perfil.rol !== 'organizacion') return [403, { error: 'Acceso reservado a la organización.' }];
  if (request.method === 'GET' && path === '/training') {
    const { data } = await db.from('modulos').select('codigo,titulo,objetivo,finalizaciones(completado_en)').order('orden').throwOnError();
    return [200, data];
  }
  const match = path.match(/^\/training\/modules\/([a-z]+)\/completion$/);
  if (request.method === 'PUT' && match) {
    const { error } = await db.rpc('completar_modulo', { codigo_modulo: match[1] });
    if (error?.code === '23503') return [404, { error: 'Módulo inexistente.' }];
    if (error) throw error;
    return [200, { completado: true }];
  }
  return [404, { error: 'Ruta inexistente.' }];
}
