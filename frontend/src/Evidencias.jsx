import React from 'react';

const ejemplos = {
  'registro-entrega': 'Registro ficticio de entrega',
  'acta-demostracion': 'Acta ficticia de demostración'
};

export function EvidenciasOrganizacion({ campana, evidencias, busy, enviar }) {
  return <section className="workspace-section" aria-labelledby={'evidencias-' + campana.id}>
    <h2 id={'evidencias-' + campana.id}>Evidencias de los hitos</h2>
    {campana.hitos.map(h => {
      const anterior = evidencias.find(e => e.posicion === h.posicion);
      const puedeEnviar = !anterior || anterior.estado === 'ajustes';
      return <article key={h.posicion}>
        <h3>{h.entregable}</h3>
        {anterior?.estado === 'pendiente' && <p>La fundación está revisando la evidencia.</p>}
        {anterior?.estado === 'aprobada' && <p>Evidencia aprobada por la fundación.</p>}
        {anterior?.estado === 'ajustes' && <p>Ajuste solicitado: {anterior.observacion}</p>}
        {puedeEnviar && <form className="workspace-form" onSubmit={event => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          enviar({ campana: campana.id, hito: h.posicion, ejemplo: values.get('ejemplo'), descripcion: values.get('descripcion') });
        }}>
          <label>Ejemplo de evidencia<select name="ejemplo">
            {Object.entries(ejemplos).map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select></label>
          <label>Descripción ficticia<textarea name="descripcion" rows={3} maxLength={1000} required /></label>
          <button disabled={busy}>Enviar evidencia ficticia</button>
        </form>}
      </article>;
    })}
  </section>;
}

export function EvidenciasFundacion({ evidencias, busy, decidir }) {
  return <section className="workspace-section" aria-labelledby="revision-evidencias">
    <h2 id="revision-evidencias">Revisión de evidencias</h2>
    {!evidencias.length && <p>Aún no hay evidencias para revisar.</p>}
    {evidencias.map(e => <article key={e.id}>
      <h3>{e.campanas.titulo} · Hito {e.posicion}</h3>
      <p>{ejemplos[e.ejemplo]}</p>
      <p>{e.descripcion}</p>
      <form className="workspace-form" onSubmit={event => {
        event.preventDefault();
        decidir(e.id, event.nativeEvent.submitter.value, new FormData(event.currentTarget).get('nota'));
      }}>
        <label>Observación<textarea name="nota" rows={2} maxLength={1000} /></label>
        <div className="workspace-actions">
          <button value="aprobada" disabled={busy}>Validar evidencia</button>
          <button value="ajustes" className="button-secondary" disabled={busy}>Pedir corrección</button>
        </div>
      </form>
    </article>)}
  </section>;
}
