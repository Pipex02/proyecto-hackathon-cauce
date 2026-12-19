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

La portada enlaza al acceso mediante Supabase Auth. El demo incluye capacitación, revisión y Sello Renova, y un borrador editable que la organización puede publicar. El escrow está pendiente.

## Desarrollo local

Se requiere Node.js 22.12 o posterior y npm. Desde la raíz:

```sh
npm install
npm run dev:backend
```

En otra terminal, ejecutar `npm run dev:frontend` y abrir la dirección que indique Vite. El backend escucha por defecto en el puerto 3001; `GET http://localhost:3001/health` responde con su estado. Para cambiar el puerto, exportar `PORT` antes de iniciar el servidor; `backend/.env.example` documenta el valor de ejemplo y no se carga automáticamente.

Para comprobar la compilación del frontend: `npm run build`.

## Acceso y capacitación Renova

Con Node 22.12 o posterior, configurar las variables de los archivos de ejemplo en
frontend/.env.local y backend/.env. Iniciar ambos servidores con los scripts de
desarrollo. Vite reenvía /api al puerto 3001. Abrir «Ingresar» en la portada.

La migración de supabase/migrations crea los módulos y la revisión automática.
Para aprovisionar las cuentas de un proyecto que ya tenga la migración, configurar
SUPABASE_SECRET_KEY únicamente para la tarea administrativa y ejecutar desde backend:

```sh
node --env-file=.env scripts/prepararDemo.js
```

El script guarda los accesos ficticios en backend/.env.demo, ignorado por Git.
Las peticiones normales usan la clave publicable y el token del usuario.
Al completar el tercer módulo, la fundación puede consultar la revisión pendiente.

La fundación puede pedir ajustes con una observación. La organización la consulta
en su panel y vuelve a solicitar revisión. Al otorgar el Sello Renova, la
organización puede editar el borrador. La publicación comprueba que los tres
hitos sumen la meta y habilita el enlace público en `/campanas/tambores-y-sonido`.
