import React, { useEffect, useState } from 'react';
import Testnet from './Testnet.jsx';

const formato = new Intl.NumberFormat('es-CO');
const moneda = valor => '$' + formato.format(valor) + ' COP';

function Hitos({ hitos }) {
  return <ol className="campaign-milestones">
    {hitos.map(h => <li key={h.posicion}><span>{h.entregable}</span><strong>{moneda(h.presupuesto_cop)}</strong></li>)}
  </ol>;
}

export function BorradorCampana({ campana, habilitada, busy, guardar }) {
  if (!campana) return null;
  const publicada = Boolean(campana.publicada_en);
  return <section className="workspace-section" aria-labelledby="gestion-campana">
    <h2 id="gestion-campana">{publicada ? 'Campaña publicada' : 'Borrador de campaña'}</h2>
    <article>
      {publicada || !habilitada ? <>
        <h3>{campana.titulo}</h3>
        <p>{campana.historia}</p>
        <strong>{moneda(campana.meta_cop)}</strong>
        <Hitos hitos={campana.hitos} />
        {publicada ? <a href={'/campanas/' + campana.slug}>Abrir enlace público</a>
          : <p>La fundación debe otorgar el Sello Renova para habilitar la edición y publicación.</p>}
      </> : <form className="workspace-form" onSubmit={event => {
        event.preventDefault();
        const values = new FormData(event.currentTarget);
        const publicar = event.nativeEvent.submitter.value === 'publicar';
        guardar(campana.id, {
          titulo: values.get('titulo'),
          historia: values.get('historia'),
          meta_cop: Number(values.get('meta')),
          hitos: campana.hitos.map(h => ({
            entregable: values.get('entregable-' + h.posicion),
            presupuesto_cop: Number(values.get('monto-' + h.posicion))
          }))
        }, publicar);
      }}>
        <label>Título<input name="titulo" defaultValue={campana.titulo} maxLength={120} required /></label>
        <label>Historia<textarea name="historia" defaultValue={campana.historia} maxLength={2000} rows={4} required /></label>
        <label>Meta (COP)<input name="meta" type="number" min={1} max={2147483647} defaultValue={campana.meta_cop} required /></label>
        {campana.hitos.map(h => <fieldset key={h.posicion}>
          <legend>Hito {h.posicion}</legend>
          <label>Entregable<input name={'entregable-' + h.posicion} defaultValue={h.entregable} maxLength={160} required /></label>
          <label>Presupuesto (COP)<input name={'monto-' + h.posicion} type="number" min={1} max={2147483647} defaultValue={h.presupuesto_cop} required /></label>
        </fieldset>)}
        <div className="workspace-actions">
          <button className="button-secondary" value="guardar" disabled={busy}>Guardar borrador</button>
          <button value="publicar" disabled={busy}>Guardar y publicar</button>
        </div>
      </form>}
    </article>
  </section>;
}

export default function CampanaPublica({ slug }) {
  const [campana, setCampana] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/public/campaigns/' + encodeURIComponent(slug), { signal: controller.signal })
      .then(async response => {
        if (response.status === 404) throw new Error('Esta campaña aún no está disponible.');
        if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
          throw new Error('No se pudo cargar la campaña. Intenta de nuevo en un momento.');
        }
        setCampana(await response.json());
      })
      .catch(error => {
        if (!controller.signal.aborted) setError(error.message);
      });
    return () => controller.abort();
  }, [slug]);

  return <main id="contenido" className="acceso campaign-public">
    {error ? <><h1>Campaña no disponible</h1><p role="alert">{error}</p><a href="/#ejemplo">Ver campaña de ejemplo</a></>
      : !campana ? <p role="status">Cargando campaña…</p>
        : <>
          <p className="eyebrow">{campana.organizacion} · Sello Renova</p>
          <h1>{campana.titulo}</h1>
          <p>{campana.historia}</p>
          <article>
            <h2>Meta del proyecto</h2>
            <strong>{moneda(campana.meta_cop)}</strong>
            <Hitos hitos={campana.hitos} />
          </article>
          <p>Presupuesto ilustrativo en COP.</p>
          <Testnet slug={slug} rol="visitante" />
        </>}
  </main>;
}
