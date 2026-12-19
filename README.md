# Cauce

Cauce es un MVP para el reto **Bloque Solidario — Renova** de Reciclando Sonrisas. Busca acompañar a organizaciones comunitarias del Atlántico desde su fortalecimiento hasta la financiación de sus iniciativas, con donaciones protegidas y trazabilidad para la fundación y los donantes.

## Nuestro enfoque

Priorizar un recorrido completo y fácil de demostrar para tres actores: organización comunitaria, fundación y donante:

1. La organización completa los módulos de Renova: marketing digital, formulación de proyectos y contabilidad.
2. La fundación valida el proceso y concede el Sello Renova, que habilita la solicitud de fondos.
3. La organización presenta una campaña con presupuesto, entregables e hitos.
4. Las donaciones se protegen en un escrow; la organización presenta evidencia y la fundación aprueba cada liberación.
5. La fundación y los donantes consultan los aportes, fondos retenidos, liberaciones y evidencias. La fundación emite los certificados de donación.

Como ejemplo de demostración, una organización busca $1.000.000 para tambores y equipo de sonido, con tres hitos de $500.000, $250.000 y $250.000.

## Tecnología prevista

Monorepositorio con frontend React y backend Node.js modular; Supabase para datos y autenticación; Stellar Testnet y Trustless Work para el escrow por hitos; y Varial para la interacción con la wallet. Se contempla preparar el despliegue con Docker y Dokploy y dejar abierta una integración futura con n8n. La estructura y las integraciones están por validar e implementar.

## Principios del prototipo

- Trabajar únicamente en Stellar Testnet, sin fondos reales, y distinguir en la interfaz lo simulado de lo realmente ejecutado.
- No publicar datos personales en blockchain; usar datos ficticios o identificadores sintéticos, especialmente al representar a menores.
- Asumir que la fundación verifica a los donantes fuera de la plataforma.
- No incluir claves privadas, frases semilla ni secretos en el repositorio.

## Estado

Base inicial con una página informativa y un endpoint de salud. El recorrido es una propuesta, no un flujo funcional: Supabase, autenticación, escrow, Stellar, wallet y despliegue aún no están implementados.

## Desarrollo local

Se requiere Node.js 20.19+ o 22.12+ y npm. Desde la raíz:

```sh
npm install
npm run dev:backend
```

En otra terminal, ejecutar `npm run dev:frontend` y abrir la dirección que indique Vite. El backend escucha por defecto en el puerto 3001; `GET http://localhost:3001/health` responde con su estado. Para cambiar el puerto, exportar `PORT` antes de iniciar el servidor; `backend/.env.example` documenta el valor de ejemplo y no se carga automáticamente.

Para comprobar la compilación del frontend: `npm run build`.
