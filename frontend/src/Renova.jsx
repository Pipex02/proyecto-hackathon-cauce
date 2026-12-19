import React from 'react';

const estados = { pendiente: 'En revisión', ajustes: 'Ajustes solicitados', aprobada: 'Sello Renova otorgado' };

export function EstadoRenova({ revisiones, busy, enviar }) {
  const [actual, ...anteriores] = revisiones;
  return <section className="workspace-section" aria-labelledby="estado-renova">
    <h2 id="estado-renova">Sello Renova</h2>
    <article>
      <h3>{actual ? estados[actual.estado] : 'Completa la capacitación'}</h3>
      {!actual && <p>Al completar los tres módulos, la fundación recibe tu solicitud.</p>}
      {actual?.estado === 'pendiente' && <p>La fundación ya puede revisar tu formación.</p>}
      {actual?.estado === 'aprobada' && <p>Tu organización está habilitada para publicar su campaña.</p>}
      {actual?.observacion && <p>{actual.observacion}</p>}
      {actual?.estado === 'ajustes' && <button disabled={busy} onClick={enviar}>Volver a solicitar revisión</button>}
      {anteriores.length > 0 && <details>
        <summary>Historial de revisiones</summary>
        {anteriores.map(item => <p key={item.id}>{estados[item.estado]}{item.observacion && ' · ' + item.observacion}</p>)}
      </details>}
    </article>
  </section>;
}

export function RevisionesFundacion({ revisiones, busy, decidir }) {
  return <section className="workspace-section" aria-labelledby="revisiones-renova">
    <h2 id="revisiones-renova">Revisiones Renova pendientes</h2>
    {revisiones.length === 0 && <p>Aún no hay revisiones pendientes.</p>}
    {revisiones.map(item => <article key={item.id}>
      <h3>{item.organizaciones.nombre}</h3>
      <p>Completó los tres módulos de formación.</p>
      <form className="workspace-form" onSubmit={event => {
        event.preventDefault();
        const intent = event.nativeEvent.submitter.value;
        decidir(item.id, intent, new FormData(event.currentTarget).get('nota'));
      }}>
        <label>Observación
          <textarea name="nota" maxLength={1000} rows={3} placeholder="Indica qué debe ajustar la organización" />
        </label>
        <div className="workspace-actions">
          <button name="decision" value="aprobada" disabled={busy}>Otorgar Sello Renova</button>
          <button name="decision" value="ajustes" className="button-secondary" disabled={busy}>Pedir ajustes</button>
        </div>
      </form>
    </article>)}
  </section>;
}
