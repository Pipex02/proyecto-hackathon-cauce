import { createClient } from '@supabase/supabase-js';
import { readJson, uuid } from './renova.js';
import { configTestnet, confirmar, enviar, leerTransaccion, MONTOS, preparar, TOTAL, TrustlessWorkError } from './testnet.js';
import { StrKey } from '@stellar/stellar-sdk';

const actions = ['crear', 'aportar', 'marcar', 'aprobar', 'liberar'];
const route = new RegExp('^/(public/)?escrow/([a-z0-9-]{1,120})(?:/(' + uuid + '))?$', 'i');
const busyStates = ['preparada', 'enviada', 'confirmada'];
const conflict = error => [409, { error }];
const denied = [403, { error: 'No tienes permiso para esta operación.' }];

function adminClient() {
  const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
  return SUPABASE_SECRET_KEY && createClient(SUPABASE_URL, SUPABASE_SECRET_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } });
}

function permite(accion, perfil, campana) {
  if (accion === 'aportar') return true;
  if (accion === 'marcar') return perfil?.rol === 'organizacion' && perfil.organizacion_id === campana.organizacion_id;
  return perfil?.rol === 'fundacion';
}

async function registrarConfirmacion(db, op) {
  const resultado = await confirmar(op.tx_hash, op.campana_id);
  if (resultado.estado === 'FAILED') {
    await db.from('operaciones_testnet').update({ estado: 'fallida' }).eq('id', op.id).eq('estado', 'enviada').throwOnError();
    return { estado: 'fallida', tx_hash: op.tx_hash };
  }
  const contrato = op.contract_id ?? resultado.contrato;
  if (resultado.estado !== 'SUCCESS' || !contrato) return { estado: 'enviada', tx_hash: op.tx_hash };
  await db.from('operaciones_testnet').update({ estado: 'confirmada', contract_id: contrato,
    confirmada_en: new Date().toISOString() }).eq('id', op.id).eq('estado', 'enviada').throwOnError();
  return { estado: 'confirmada', tx_hash: op.tx_hash };
}

async function leerPasos(db, id) {
  const { data } = await db.from('operaciones_testnet')
    .select('id,accion,hito,estado,tx_hash,contract_id,firmante,proveedor,expira_en').eq('campana_id', id)
    .in('estado', busyStates).throwOnError();
  return data;
}

function resumen(pasos, config) {
  const confirmadas = pasos.filter(p => p.estado === 'confirmada');
  return {
    habilitado: config.lista, montos: MONTOS, total: TOTAL,
    contrato: confirmadas.find(p => p.accion === 'crear')?.contract_id ?? null,
    operaciones: confirmadas.map(({ accion, hito, tx_hash }) => ({ accion, hito, tx_hash })),
    pendientes: pasos.filter(p => p.estado === 'enviada').map(({ accion, hito, id }) => ({ accion, hito, id }))
  };
}

async function iniciar(db, campana, pasos, entrada, perfil, config, publica) {
  const { accion, firmante } = entrada ?? {};
  const hito = ['crear', 'aportar'].includes(accion) ? 0 : entrada?.hito;
  if (!actions.includes(accion) || (publica && accion !== 'aportar') ||
      typeof firmante !== 'string' || !StrKey.isValidEd25519PublicKey(firmante) ||
      (hito !== 0 && ![1, 2, 3].includes(hito)) ||
      (hito === 0 && !['crear', 'aportar'].includes(accion))) {
    return [400, { error: 'Selecciona una operación y conecta una wallet válida de Testnet.' }];
  }
  if (!permite(accion, perfil, campana)) return denied;

  const previo = pasos.find(p => p.accion === accion && p.hito === hito);
  if (previo?.estado === 'preparada' && previo.expira_en && Date.parse(previo.expira_en) <= Date.now()) {
    await db.from('operaciones_testnet').update({ estado: 'cancelada' }).eq('id', previo.id).eq('estado', 'preparada').throwOnError();
  } else if (previo) {
    return conflict('Este paso ya está registrado. Comprueba su estado antes de continuar.');
  }
  const confirmado = (nombre, posicion) => pasos.find(p => p.accion === nombre && p.hito === posicion && p.estado === 'confirmada');
  const despliegue = confirmado('crear', 0);
  if (accion !== 'crear' && !despliegue) return conflict('La fundación debe crear el escrow primero.');

  const fundacion = despliegue?.firmante ?? config.fundacion;
  const organizacion = despliegue?.proveedor ?? config.organizacion;
  if (accion !== 'aportar' && firmante !== (accion === 'marcar' ? organizacion : fundacion)) {
    return conflict('Conecta la wallet de Testnet asignada a este rol.');
  }
  let evidencia;
  if (hito) {
    const { data } = await db.from('evidencias').select('id').eq('campana_id', campana.id)
      .eq('posicion', hito).eq('estado', 'aprobada').maybeSingle().throwOnError();
    if (!data) return conflict('La fundación debe validar la evidencia de este hito.');
    evidencia = data.id;
    if (!confirmado('aportar', 0)) return conflict('El aporte de prueba debe estar confirmado.');
    if (accion === 'aprobar' && !confirmado('marcar', hito)) return conflict('La organización debe marcar el hito en Testnet.');
    if (accion === 'liberar' && !confirmado('aprobar', hito)) return conflict('La fundación debe aprobar el hito en Testnet.');
  }

  const tx = await preparar(accion, { campana: campana.id, firmante, hito, contrato: despliegue?.contract_id, organizacion, evidencia });
  const { data, error } = await db.from('operaciones_testnet').insert({
    campana_id: campana.id, accion, hito, firmante, proveedor: organizacion,
    contract_id: despliegue?.contract_id ?? null, tx_hash: tx.hash,
    expira_en: tx.expiry ?? new Date(Date.now() + 120000).toISOString()
  }).select('id').single();
  if (error?.code === '23505') return conflict('Otro intento de este paso ya está registrado.');
  if (error) throw error;
  return [200, { id: data.id, xdr: tx.unsignedTransaction }];
}

async function procesar(db, request, op) {
  if (request.method === 'DELETE' && op.estado === 'preparada') {
    await db.from('operaciones_testnet').update({ estado: 'cancelada' }).eq('id', op.id).eq('estado', 'preparada').throwOnError();
    return [200, { estado: 'cancelada' }];
  }
  if (request.method === 'GET' && op.estado === 'enviada') {
    return [200, await registrarConfirmacion(db, op)];
  }
  if (request.method === 'POST' && ['preparada', 'enviada'].includes(op.estado)) {
    const { xdr } = await readJson(request) ?? {};
    const tx = leerTransaccion(xdr, op.firmante, true);
    if (tx?.hash !== op.tx_hash) return [400, { error: 'La firma no corresponde a la operación preparada.' }];
    if (op.estado === 'preparada') {
      if (op.expira_en && Date.parse(op.expira_en) <= Date.now()) {
        await db.from('operaciones_testnet').update({ estado: 'cancelada' }).eq('id', op.id).eq('estado', 'preparada').throwOnError();
        return [200, { estado: 'cancelada' }];
      }
      const { data } = await db.from('operaciones_testnet').update({ estado: 'enviada' })
        .eq('id', op.id).eq('estado', 'preparada').select('id').maybeSingle().throwOnError();
      if (!data) return conflict('El estado cambió. Actualiza la operación.');
    }
    try { await enviar(xdr); } catch {
      // Una respuesta perdida o duplicada no dice si Stellar recibió la transacción.
    }
    try { return [200, await registrarConfirmacion(db, op)]; }
    catch { return [200, { estado: 'enviada', tx_hash: op.tx_hash }]; }
  }
  return [200, { estado: op.estado, tx_hash: op.tx_hash }];
}

export async function escrow(request, path, perfil) {
  const match = path.match(route);
  if (!match) return;
  const [, publica, slug, id] = match;
  const config = configTestnet();
  const db = adminClient();
  if (!db) {
    return request.method === 'GET' && !id ? [200, resumen([], config)]
      : [503, { error: 'La integración de Testnet está pendiente de configuración.' }];
  }
  const { data: campana } = await db.from('campanas').select('id,organizacion_id,publicada_en')
    .eq('slug', slug).maybeSingle().throwOnError();
  if (!campana?.publicada_en) return [404, { error: 'Campaña no disponible.' }];
  if (id) {
    const { data: op } = await db.from('operaciones_testnet').select('*')
      .eq('id', id).eq('campana_id', campana.id).maybeSingle().throwOnError();
    if (!op || (publica && op.accion !== 'aportar') || !permite(op.accion, perfil, campana)) return denied;
    return procesar(db, request, op);
  }
  const pasos = await leerPasos(db, campana.id);
  if (request.method === 'GET') {
    const estado = resumen(pasos, config);
    if (publica) estado.pendientes = [];
    return [200, estado];
  }
  if (request.method !== 'POST') return [405, { error: 'Método no disponible.' }];
  if (!config.lista) return [503, { error: 'La integración de Testnet está pendiente de configuración.' }];
  try {
    return await iniciar(db, campana, pasos, await readJson(request), perfil, config, publica);
  } catch (error) {
    if (error instanceof TrustlessWorkError && [401, 403].includes(error.status)) {
      return [502, { error: 'Trustless Work rechazó la clave de API de Testnet. Revisa la configuración del backend.' }];
    }
    if (error instanceof TrustlessWorkError && error.motivo === 'trustline_plataforma') {
      return [409, { error: 'Agrega USDC de Testnet a la wallet Fundación en Varial. Puede tener saldo cero.' }];
    }
    return [502, { error: 'Trustless Work no pudo preparar la operación. Revisa la wallet, el saldo y la configuración de Testnet.' }];
  }
}
