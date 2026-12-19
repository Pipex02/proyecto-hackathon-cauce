import React from 'react';

const etapas = [
  ['01', 'Fortalecimiento', 'Las organizaciones se preparan con los módulos de Renova.'],
  ['02', 'Sello Renova', 'La fundación valida el proceso de formación.'],
  ['03', 'Campaña', 'Cada proyecto presenta su meta y sus hitos.'],
  ['04', 'Donación protegida', 'Los aportes se proyectan en un escrow por hitos.'],
  ['05', 'Transparencia', 'La evidencia permite seguir el impacto de cada aporte.'],
];

export default function App() {
  return (
    <main>
      <header className="header"><a className="brand" href="#inicio">cauce<span>.</span></a><span>Bloque Solidario · Reto Renova</span></header>
      <section className="hero" id="inicio">
        <p className="eyebrow">Una iniciativa para el Atlántico</p>
        <h1>Las buenas ideas merecen <em>llegar más lejos.</em></h1>
        <p className="intro">Cauce conecta el fortalecimiento de las organizaciones comunitarias con donaciones protegidas y un camino transparente hacia su impacto.</p>
        <a className="button" href="#recorrido">Conoce el recorrido <span aria-hidden="true">↗</span></a>
        <p className="notice">Prototipo inicial · Stellar Testnet prevista · Sin conexión a blockchain ni fondos reales</p>
      </section>
      <section className="journey" id="recorrido">
        <div><p className="eyebrow">De la formación al impacto</p><h2>Un camino compartido.</h2><p>Organización, fundación y donantes participan en cada paso.</p></div>
        <ol>{etapas.map(([numero, titulo, descripcion]) => <li key={numero}><span>{numero}</span><div><h3>{titulo}</h3><p>{descripcion}</p></div></li>)}</ol>
      </section>
      <footer>Cauce · Construyendo confianza para transformar comunidades.</footer>
    </main>
  );
}
