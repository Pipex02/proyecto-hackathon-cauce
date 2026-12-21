import React from 'react';
import { Link, Outlet, Route, Routes, useLocation, useParams } from 'react-router';
import Acceso from './Acceso.jsx';
import CampanaPublica from './Campana.jsx';
import logo from './assets/logo-cauce.jpeg';

const etapas = [
  ['01', 'Fortalecimiento', 'Las organizaciones se preparan con los módulos simulados de Renova.'],
  ['02', 'Sello Renova', 'La fundación valida el proceso y habilita a la organización.'],
  ['03', 'Campaña', 'Cada proyecto presenta su meta, presupuesto y entregables.'],
  ['04', 'Donación protegida', 'Los aportes de prueba se destinan a un escrow por hitos.'],
  ['05', 'Transparencia', 'La evidencia permite seguir el camino de cada aporte.'],
];

function Layout() {
  const { pathname } = useLocation();
  const inicio = pathname === '/';

  return (
    <>
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <header className="header">
        <Link className="brand" to="/" aria-label="Cauce, inicio">
          <span className="brand-icon"><img src={logo} alt="" /></span>
          <span className="brand-name">cauce<span>.</span></span>
        </Link>
        {inicio ? <nav aria-label="Navegación principal"><a href="#inicio">Inicio</a><a href="#recorrido">El recorrido</a><a href="#ejemplo">Campaña de ejemplo</a><Link to="/login">Ingresar</Link></nav> : <Link className="volver" to="/">Volver al inicio</Link>}
        <span className="event-label">Bloque Solidario · Reto Renova</span>
      </header>
      <Outlet />
      <footer><span className="footer-brand">cauce<span>.</span></span><span>Construyendo confianza para transformar comunidades.</span><span>Bloque Solidario · Reciclando Sonrisas</span></footer>
    </>
  );
}

function Inicio() {
  return (
    <main id="contenido">
      <section className="hero" id="inicio">
        <div className="hero-copy">
          <p className="eyebrow">Una iniciativa para el Atlántico</p>
          <h1>Las buenas ideas merecen <em>llegar más lejos.</em></h1>
          <p className="intro">Cauce busca conectar el fortalecimiento de las organizaciones comunitarias con donaciones protegidas y un camino transparente hacia su impacto.</p>
          <div className="actions"><a className="button button-primary" href="#recorrido">Conoce el recorrido <span aria-hidden="true">↗</span></a><a className="button button-secondary" href="#ejemplo">Ver campaña de ejemplo <span aria-hidden="true">↗</span></a></div>
          <p className="notice"><span aria-hidden="true" /> Prototipo inicial · Stellar Testnet prevista · Sin fondos reales ni conexión a blockchain</p>
        </div>
        <div className="hero-visual" id="ejemplo">
          <div className="pattern" aria-hidden="true" />
          <article className="campaign-card" aria-labelledby="campaign-title">
            <div className="card-top"><span className="card-label">Una historia para imaginar</span><span className="badge">Ejemplo ficticio</span></div>
            <h2 id="campaign-title">Tambores y sonido para la comunidad</h2>
            <p>Una campaña de ejemplo para acompañar el talento y las ideas de una organización comunitaria.</p>
            <div className="card-divider" />
            <div className="goal"><span>Meta ilustrativa</span><strong>$1.000.000 COP</strong></div>
            <p className="milestone-label">Tres hitos propuestos</p>
            <div className="milestones"><span>$500.000</span><span>$250.000</span><span>$250.000</span></div>
            <p className="card-note">Sin recaudación ni escrow activo. Montos solo ilustrativos.</p>
          </article>
        </div>
      </section>
      <section className="journey" id="recorrido" aria-labelledby="journey-title">
        <div className="journey-intro"><p className="eyebrow">De la formación al impacto</p><h2 id="journey-title">Un camino compartido.</h2><p>Organización, fundación y donantes participan en cada paso.</p><p className="journey-note">Este recorrido es la visión del proyecto; sus funciones aún están en construcción.</p></div>
        <ol>{etapas.map(([numero, titulo, descripcion]) => <li key={numero}><span className="step-number">{numero}</span><div><h3>{titulo}</h3><p>{descripcion}</p></div></li>)}</ol>
      </section>
    </main>
  );
}

function NoEncontrada() {
  return (
    <main id="contenido" className="acceso">
      <h1>Página no encontrada</h1>
      <p>Es posible que el enlace haya cambiado. Puedes volver al inicio de Cauce.</p>
      <Link className="button button-primary" to="/">Ir al inicio</Link>
    </main>
  );
}

function Campana() {
  const { slug } = useParams();
  if (!/^[a-z0-9-]+$/.test(slug)) return <NoEncontrada />;
  return <CampanaPublica key={slug} slug={slug} />;
}

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Inicio />} />
        <Route path="login" element={<Acceso />} />
        <Route path="panel" element={<Acceso />} />
        <Route path="campanas/:slug" element={<Campana />} />
        <Route path="*" element={<NoEncontrada />} />
      </Route>
    </Routes>
  );
}
