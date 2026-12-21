import { Keypair, Networks, StrKey, Transaction, TransactionBuilder, rpc, scValToNative } from '@stellar/stellar-sdk';

export const USDC_ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5';
export const MONTOS = [5, 2.5, 2.5];
export const TOTAL = MONTOS.reduce((a, b) => a + b, 0);
const BASE = 'https://dev.api.trustlesswork.com';
const stellar = new rpc.Server('https://soroban-testnet.stellar.org');

export class TrustlessWorkError extends Error {
  constructor(status, motivo) {
    super('Trustless Work devolvió HTTP ' + status);
    this.status = status;
    this.motivo = motivo;
  }
}

export function configTestnet() {
  const { TRUSTLESS_WORK_API_KEY, STELLAR_FOUNDATION_ADDRESS, STELLAR_ORGANIZATION_ADDRESS, SUPABASE_SECRET_KEY } = process.env;
  return {
    lista: Boolean(TRUSTLESS_WORK_API_KEY && SUPABASE_SECRET_KEY && StrKey.isValidEd25519PublicKey(STELLAR_FOUNDATION_ADDRESS ?? '') &&
      StrKey.isValidEd25519PublicKey(STELLAR_ORGANIZATION_ADDRESS ?? '') && STELLAR_FOUNDATION_ADDRESS !== STELLAR_ORGANIZATION_ADDRESS),
    fundacion: STELLAR_FOUNDATION_ADDRESS,
    organizacion: STELLAR_ORGANIZATION_ADDRESS
  };
}

async function proveedor(path, body) {
  const response = await fetch(BASE + path, {
    method: 'POST',
    headers: { 'x-api-key': process.env.TRUSTLESS_WORK_API_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(12000)
  });
  if (!response.ok) {
    const error = await response.json().catch(() => null);
    const mensaje = typeof error?.message === 'string' ? error.message : '';
    const motivo = response.status === 400 && mensaje.includes("role 'platformAddress'") &&
      mensaje.includes('required asset') && mensaje.includes('USDC') ? 'trustline_plataforma' : null;
    throw new TrustlessWorkError(response.status, motivo);
  }
  return response.json();
}

export function solicitud(accion, { campana, hito, firmante, contrato, organizacion, evidencia }) {
  if (accion === 'crear') return ['/deployer/multi-release', {
    signer: firmante,
    engagementId: campana,
    title: 'Cauce Testnet',
    description: 'Escrow de demostración con tres hitos',
    roles: { approver: firmante, releaseSigner: firmante, platformAddress: firmante,
      disputeResolver: firmante, serviceProvider: organizacion },
    platformFee: 0,
    trustline: { address: USDC_ISSUER, symbol: 'USDC' },
    milestones: MONTOS.map((amount, index) => ({
      description: 'Hito de prueba ' + (index + 1), amount, receiver: organizacion
    }))
  }];
  const base = { contractId: contrato, milestoneIndex: String(hito - 1) };
  const multi = '/escrow/multi-release/';
  switch (accion) {
    case 'aportar': return [multi + 'fund-escrow', { contractId: contrato, signer: firmante, amount: TOTAL }];
    case 'marcar': return [multi + 'change-milestone-status', {
      ...base, serviceProvider: firmante, newStatus: 'completed', newEvidence: 'cauce-demo:' + evidencia
    }];
    case 'aprobar': return [multi + 'approve-milestone', { ...base, approver: firmante }];
    case 'liberar': return [multi + 'release-milestone-funds', { ...base, releaseSigner: firmante }];
  }
  throw new Error('Operación desconocida');
}

export function leerTransaccion(xdr, firmante, requiereFirma = false) {
  if (typeof xdr !== 'string' || xdr.length > 20000) return null;
  try {
    const tx = TransactionBuilder.fromXDR(xdr, Networks.TESTNET);
    if (!(tx instanceof Transaction) || tx.source !== firmante || !tx.operations.length) return null;
    const hash = tx.hash();
    if (requiereFirma) {
      const cuenta = Keypair.fromPublicKey(firmante);
      if (!tx.signatures.some(firma => cuenta.verify(hash, firma.signature))) return null;
    }
    const limite = Number(tx.timeBounds?.maxTime);
    return {
      hash: Buffer.from(hash).toString('hex'),
      expiry: Number.isSafeInteger(limite) && limite > 0 && limite < 8640000000000
        ? new Date(limite * 1000).toISOString() : null
    };
  } catch { return null; }
}

export async function preparar(accion, options) {
  const [path, payload] = solicitud(accion, options);
  const { unsignedTransaction } = await proveedor(path, payload);
  const tx = leerTransaccion(unsignedTransaction, options.firmante);
  if (!tx) throw new Error('No se pudo verificar la transacción antes de firmarla');
  return { ...tx, unsignedTransaction };
}

export async function enviar(signedXdr) {
  await proveedor('/helper/send-transaction', { signedXdr });
}

export async function confirmar(hash, campana) {
  const result = await stellar.getTransaction(hash);
  if (result.status !== rpc.Api.GetTransactionStatus.SUCCESS) return { estado: result.status };
  const valor = result.returnValue ? scValToNative(result.returnValue) : null;
  // V1 devuelve la dirección y los datos del escrow al desplegar desde la fábrica.
  const direccion = Array.isArray(valor)
    ? (valor[1]?.engagement_id === campana ? valor[0] : null)
    : valor;
  return { estado: result.status, contrato: typeof direccion === 'string' && StrKey.isValidContract(direccion) ? direccion : null };
}
