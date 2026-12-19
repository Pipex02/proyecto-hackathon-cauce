import React, { useEffect, useState } from 'react';
import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const auth = url && key ? createClient(url, key).auth : null;
const roles = { organizacion: 'Organización', fundacion: 'Fundación', donante: 'Donante' };

async function api(path, method = 'GET') {
  const { data: { session } } = await auth.getSession();
  if (!session) throw new Error('Tu sesión terminó. Inicia sesión de nuevo.');
  const res = await fetch('/api/' + path, {
    method, headers: { Authorization: 'Bearer ' + session.access_token }
  });
  if (!res.headers.get('content-type')?.includes('application/json')) {
    throw new Error('El servicio de Cauce no está disponible. Vuelve a intentarlo en un momento.');
  }
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Intenta de nuevo en un momento.');
  return data;
}

export default function Acceso() {
  const [session, setSession] = useState(undefined);
  const [panel, setPanel] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [intento, setIntento] = useState(0);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (!auth) return;
    const { data } = auth.onAuthStateChange((_event, next) => {
      history.replaceState(null, '', next ? '/panel' : '/login');
      document.title = next ? 'Mi espacio | Cauce' : 'Iniciar sesión | Cauce';
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, []);
  useEffect(() => {
    let active = true;
    setPanel(null);
    setError('');
    if (session) (async () => {
      const { rol } = await api('me');
      const items = rol === 'organizacion' ? await api('training')
        : rol === 'fundacion' ? await api('renova/reviews') : [];
      if (active) setPanel({ rol, items });
    })().catch(e => active && setError(e.message));
    return () => { active = false; };
  }, [session, intento]);

  async function run(action) {
    setBusy(true);
    setError('');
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
      setPanel({ rol: 'organizacion', items: await api('training') });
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
    </>}
    {panel?.rol === 'fundacion' && <><h3>Revisiones Renova pendientes</h3>
      {panel.items.length ? panel.items.map(r => <p key={r.id}>{r.organizaciones.nombre} · Pendiente</p>) : <p>Aún no hay revisiones pendientes.</p>}
    </>}
    {panel?.rol === 'donante' && <a href="/#ejemplo">Ver la campaña de ejemplo</a>}
    {error && <p role="alert">{error}</p>}
    {error && !panel && <button onClick={() => setIntento(i => i + 1)}>Reintentar</button>}
  </main>;
}
