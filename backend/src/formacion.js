import { createClient } from '@supabase/supabase-js';
import { campaignPublic, renova } from './renova.js';
import { evidencias } from './evidencias.js';
import { escrow } from './escrow.js';

export async function formacion(request, path) {
  const token = request.headers.authorization?.match(/^Bearer (\S+)$/i)?.[1];
  const isPublic = path.startsWith('/public/');
  if (!token && !isPublic) return [401, { error: 'Inicia sesión.' }];
  const db = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, {
    global: { headers: token && !isPublic ? { Authorization: 'Bearer ' + token } : {} },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  if (isPublic) return await escrow(request, path) ?? campaignPublic(path, request.method, db);
  const { data: { user }, error } = await db.auth.getUser(token);
  if (error || !user) return [401, { error: 'La sesión ha caducado.' }];
  const { data: perfil } = await db.from('perfiles').select('rol,organizacion_id').eq('id', user.id).maybeSingle().throwOnError();
  if (!perfil) return [403, { error: 'Cuenta pendiente de asignación de rol.' }];
  if (path === '/me' && request.method === 'GET') return [200, perfil];
  const resultado = await renova(request, path, db, perfil)
    ?? await evidencias(request, path, db, perfil)
    ?? await escrow(request, path, perfil);
  if (resultado) return resultado;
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
