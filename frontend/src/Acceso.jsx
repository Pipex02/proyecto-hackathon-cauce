import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { createClient } from '@supabase/supabase-js';
import { EstadoRenova, RevisionesFundacion } from './Renova.jsx';
import { BorradorCampana } from './Campana.jsx';
import { EvidenciasFundacion, EvidenciasOrganizacion } from './Evidencias.jsx';
import Testnet from './Testnet.jsx';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const auth = url && key ? createClient(url, key).auth : null;
const roles = { organizacion: 'Organización', fundacion: 'Fundación', donante: 'Donante' };

async function api(path, method = 'GET', body) {
  const { data: { session } } = await auth.getSession();
  if (!session) throw new Error('Tu sesión terminó. Inicia sesión de nuevo.');
  const res = await fetch('/api/' + path, {
    method,
    headers: {
      Authorization: 'Bearer ' + session.access_token,
      ...(body && { 'Content-Type': 'application/json' })
    },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!res.headers.get('content-type')?.includes('application/json')) {
    throw new Error('El servicio de Cauce no está disponible. Vuelve a intentarlo en un momento.');
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Intenta de nuevo en un momento.');
  return data;
}

async function cargarPanel() {
  const { rol } = await api('me');
  if (rol === 'organizacion') {
    const [items, revisiones, campanas, evidencias] = await Promise.all([
      api('training'), api('renova/reviews'), api('campaigns'), api('evidence')
    ]);
    return { rol, items, revisiones, campanas, evidencias };
  }
  if (rol === 'fundacion') {
    const [revisiones, campanas, evidencias] = await Promise.all([
      api('renova/reviews'), api('campaigns'), api('evidence')
    ]);
    return { rol, revisiones, campanas, evidencias };
  }
  return { rol };
}

export default function Acceso() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [session, setSession] = useState(undefined);
  const [panel, setPanel] = useState(null);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [busy, setBusy] = useState(false);
  const [intento, setIntento] = useState(0);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!auth) return;
    const { data } = auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    if (session === undefined) return;
    const destino = session ? '/panel' : '/login';
    if (pathname !== destino) navigate(destino, { replace: true });
    document.title = session ? 'Mi espacio | Cauce' : 'Iniciar sesión | Cauce';
    return () => { document.title = 'Cauce | De las ideas al impacto'; };
  }, [session, pathname, navigate]);
  useEffect(() => {
    let active = true;
    setPanel(null);
    setError('');
    setMensaje('');
    if (session) cargarPanel()
      .then(result => { if (active) setPanel(result); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [session, intento]);

  async function run(action) {
    setBusy(true);
    setError('');
    setMensaje('');
    try { await action(); } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }

  function login(event) {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    run(async () => {
      const result = await auth.signInWithPassword({ email: values.get('email'), password: values.get('password') });
      if (result.error) throw new Error('No se pudo iniciar sesión. Revisa tus credenciales.');
    });
  }

  function completar(codigo) {
    run(async () => {
      await api('training/modules/' + codigo + '/completion', 'PUT');
      setPanel(await cargarPanel());
    });
  }

  function revisar(id, decision, nota) {
    run(async () => {
      await api('renova/reviews/' + id + '/decision', 'POST', { decision, nota });
      setPanel(await cargarPanel());
      setMensaje(decision === 'aprobada' ? 'Sello Renova otorgado.' : 'La organización ya puede consultar los ajustes.');
    });
  }

  function reenviar() {
    run(async () => {
      await api('renova/reviews', 'POST');
      setPanel(await cargarPanel());
      setMensaje('La solicitud volvió a la lista de revisión.');
    });
  }

  function guardarCampana(id, body, publicar) {
    run(async () => {
      await api('campaigns/' + id, 'PATCH', body);
      setPanel(await cargarPanel());
      if (publicar) {
        await api('campaigns/' + id + '/publish', 'POST');
        setPanel(await cargarPanel());
      }
      setMensaje(publicar ? 'Campaña publicada.' : 'Borrador guardado.');
    });
  }

  function enviarEvidencia(body) {
    run(async () => {
      await api('evidence', 'POST', body);
      setPanel(await cargarPanel());
      setMensaje('Evidencia enviada a la fundación.');
    });
  }

  function decidirEvidencia(id, decision, nota) {
    run(async () => {
      await api('evidence/' + id + '/decision', 'POST', { decision, nota });
      setPanel(await cargarPanel());
      setMensaje(decision === 'aprobada' ? 'Evidencia validada.' : 'Corrección solicitada.');
    });
  }

  if (!auth || session === undefined) {
    return <main id="contenido" className="acceso"><p role="status">{auth ? 'Consultando sesión…' : 'El acceso está pendiente de configuración.'}</p></main>;
  }

  if (!session) return <main className="login-page" id="contenido">
    <div className="login-shell">
      <aside className="login-aside">
        <p>Programa Renova</p>
        <h2>Fortalecimiento comunitario</h2>
        <p>Un espacio para organizaciones, fundación y donantes del Atlántico.</p>
      </aside>
      <section className="login-card">
        <h1>Iniciar sesión</h1>
        <p>Entra con tu cuenta de Cauce.</p>
        <form onSubmit={login}>
          <label>Correo electrónico<input name="email" type="email" autoComplete="username" required /></label>
          <label htmlFor="clave">Contraseña</label>
          <div className="password-field">
            <input id="clave" name="password" type={visible ? 'text' : 'password'} autoComplete="current-password" required />
            <button type="button" onClick={() => setVisible(!visible)}>{visible ? 'Ocultar' : 'Mostrar'}</button>
          </div>
          {error && <p role="alert">{error}</p>}
          <button className="button button-primary" disabled={busy}>{busy ? 'Ingresando…' : 'Ingresar'}</button>
        </form>
      </section>
    </div>
  </main>;

  return <main id="contenido" className="acceso">
    <div className="panel-header">
      <div><p className="eyebrow">Mi espacio</p><h1>{panel ? roles[panel.rol] : 'Mi cuenta'}</h1></div>
      <button disabled={busy} onClick={() => run(async () => {
        const { error } = await auth.signOut();
        if (error) throw error;
      })}>Cerrar sesión</button>
    </div>
    {!panel && !error && <p role="status">Cargando tu espacio…</p>}
    {panel?.rol === 'organizacion' && <>
      <h3>Capacitación simulada</h3>
      <p>{panel.items.filter(m => m.finalizaciones.length).length} de 3 módulos completados</p>
      {panel.items.map(m => <article key={m.codigo}><h3>{m.titulo}</h3><p>{m.objetivo}</p>
        {m.finalizaciones.length ? 'Completado' : <button disabled={busy} onClick={() => completar(m.codigo)}>Marcar como completado</button>}
      </article>)}
      <EstadoRenova revisiones={panel.revisiones} busy={busy} enviar={reenviar} />
      {panel.campanas.map(campana => {
        const evidencia = panel.evidencias.filter(e => e.campana_id === campana.id);
        return <React.Fragment key={campana.id}>
          <BorradorCampana campana={campana}
            habilitada={panel.revisiones.some(r => r.estado === 'aprobada')} busy={busy} guardar={guardarCampana} />
          {campana.publicada_en && <>
            <EvidenciasOrganizacion campana={campana} evidencias={evidencia} busy={busy} enviar={enviarEvidencia} />
            <Testnet slug={campana.slug} rol="organizacion" api={api} evidencias={evidencia} />
          </>}
        </React.Fragment>;
      })}
    </>}
    {panel?.rol === 'fundacion' && <>
      <RevisionesFundacion revisiones={panel.revisiones} busy={busy} decidir={revisar} />
      <EvidenciasFundacion evidencias={panel.evidencias.filter(e => e.estado === 'pendiente')} busy={busy} decidir={decidirEvidencia} />
      {panel.campanas.map(c => <article key={c.id}>
        <h2>{c.titulo}</h2>
        <Testnet slug={c.slug} rol="fundacion" api={api} evidencias={panel.evidencias.filter(e => e.campana_id === c.id)} />
      </article>)}
    </>}
    {panel?.rol === 'donante' && <Link to="/campanas/tambores-y-sonido">Ver campaña de tambores y sonido</Link>}
    {mensaje && <p role="status">{mensaje}</p>}
    {error && <p role="alert">{error}</p>}
    {error && !panel && <button onClick={() => setIntento(i => i + 1)}>Reintentar</button>}
  </main>;
}
