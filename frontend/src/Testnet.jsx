import React, { useEffect, useState } from 'react';

const testPassphrase = 'Test SDF Network ; September 2015';
const etapas = { crear: 'Crear escrow', aportar: 'Aportar en Testnet', marcar: 'Marcar entrega en Testnet',
  aprobar: 'Aprobar hito en Testnet', liberar: 'Liberar fondos de prueba' };

export async function apiPublica(path, method = 'GET', body) {
  const response = await fetch('/api/public/' + path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined
  });
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('El servicio de Cauce no está disponible.');
  }
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

export default function Testnet({ slug, rol, api = apiPublica, evidencias = [] }) {
  const path = 'escrow/' + slug;
  const storageKey = 'cauce-testnet:' + rol + ':' + slug;
  const [red, setRed] = useState(null);
  const [pendiente, setPendiente] = useState(() => sessionStorage.getItem(storageKey));
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api(path).then(data => { if (active) setRed(data); })
      .catch(err => { if (active) setError(err.message); });
    return () => { active = false; };
  }, [api, path]);

  const confirmado = (accion, hito = 0) => red?.operaciones.some(op => op.accion === accion && op.hito === hito);
  const enProceso = (accion, hito = 0) => red?.pendientes.find(op => op.accion === accion && op.hito === hito);

  function guardarPendiente(id) {
    if (id) sessionStorage.setItem(storageKey, id);
    else sessionStorage.removeItem(storageKey);
    setPendiente(id);
  }

  async function resultado(id, resultado) {
    const { estado } = resultado;
    if (estado === 'enviada') {
      guardarPendiente(id);
      setMensaje('La transacción todavía no está confirmada. Consulta de nuevo en unos segundos.');
    } else {
      guardarPendiente(null);
      setMensaje(estado === 'confirmada' ? 'Transacción confirmada en Stellar Testnet.'
        : estado === 'fallida' ? 'Stellar rechazó la transacción. Puedes preparar un nuevo intento.'
          : 'La operación está ' + estado + '.');
    }
    setRed(await api(path));
  }

  async function accionar(accion, hito) {
    setError('');
    setMensaje('');
    setOcupado(true);
    let id;
    let firmado = false;
    try {
      const { requestAccess, getNetwork, signTransaction } = await import('@stellar/freighter-api');
      const acceso = await requestAccess();
      if (acceso.error || !acceso.address) throw new Error('Conecta una wallet compatible para continuar.');
      const network = await getNetwork();
      if (network.networkPassphrase !== testPassphrase) throw new Error('Cambia tu wallet a Stellar Testnet.');
      const operacion = await api(path, 'POST', { accion, hito, firmante: acceso.address });
      id = operacion.id;
      const firma = await signTransaction(operacion.xdr, { networkPassphrase: testPassphrase, address: acceso.address });
      if (firma.error || !firma.signedTxXdr || firma.signerAddress !== acceso.address) {
        throw new Error('La firma fue cancelada o la cuenta cambió.');
      }
      firmado = true;
      guardarPendiente(id);
      await resultado(id, await api(path + '/' + id, 'POST', { xdr: firma.signedTxXdr }));
    } catch (err) {
      if (id && !firmado) await api(path + '/' + id, 'DELETE').catch(() => {});
      setError(err.message);
    } finally { setOcupado(false); }
  }

  async function comprobar(id) {
    setOcupado(true);
    setError('');
    try { await resultado(id, await api(path + '/' + id)); }
    catch (err) { setError(err.message); }
    finally { setOcupado(false); }
  }

  function control(accion, hito = 0) {
    if (confirmado(accion, hito)) return null;
    const espera = enProceso(accion, hito);
    if (espera && espera.id === pendiente) return null;
    if (espera) return <button disabled={ocupado} type="button" onClick={() => comprobar(espera.id)}>Consultar {etapas[accion].toLowerCase()}</button>;
    return <button disabled={ocupado || Boolean(pendiente)} type="button" onClick={() => accionar(accion, hito)}>{etapas[accion]}</button>;
  }

  return <section className="workspace-section testnet-panel" aria-label="Escrow de prueba">
    <h2>Escrow · Stellar Testnet</h2>
    {red && !red.habilitado && <p>La conexión a Testnet está pendiente de configuración.</p>}
    {red?.contrato && <p><a href={'https://stellar.expert/explorer/testnet/contract/' + red.contrato}>Ver contrato en Stellar Expert</a></p>}
    {red?.habilitado && <p>Aporte único de {red.total} USDC de prueba. Los montos de los hitos en Testnet son independientes del presupuesto COP.</p>}
    {!red && !error && <p role="status">Consultando el escrow…</p>}
    <div className="workspace-actions">
      {red?.habilitado && rol === 'fundacion' && control('crear')}
      {red?.habilitado && confirmado('crear') && rol === 'visitante' && control('aportar')}
      {pendiente && <button disabled={ocupado} type="button" onClick={() => comprobar(pendiente)}>Consultar transacción</button>}
    </div>
    {red?.habilitado && confirmado('aportar') && rol !== 'visitante' && <ol>
      {evidencias.filter(e => e.estado === 'aprobada').map(e => <li key={e.id}>
        <span>Hito {e.posicion} · {red.montos[e.posicion - 1]} USDC de prueba</span>
        {rol === 'organizacion' && control('marcar', e.posicion)}
        {rol === 'fundacion' && confirmado('marcar', e.posicion) && control('aprobar', e.posicion)}
        {rol === 'fundacion' && confirmado('aprobar', e.posicion) && control('liberar', e.posicion)}
      </li>)}
    </ol>}
    {red?.operaciones.length > 0 && <ul>
      {red.operaciones.map(op => <li key={op.tx_hash}>
        <a href={'https://stellar.expert/explorer/testnet/tx/' + op.tx_hash}>
          {etapas[op.accion]}{op.hito > 0 && ' · Hito ' + op.hito} · Confirmada
        </a>
      </li>)}
    </ul>}
    {mensaje && <p role="status">{mensaje}</p>}
    {error && <p role="alert">{error}</p>}
  </section>;
}
