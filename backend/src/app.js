import { formacion } from "./formacion.js";

export async function handleRequest(request, response) {
  if (request.method === 'GET' && request.url === '/health') {
    response.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
    response.end(JSON.stringify({ status: 'ok', service: 'cauce-backend' }));
    return;
  }

  if (request.url.startsWith('/api/')) {
    let status, data;
    try {
      [status, data] = await formacion(request, request.url.slice(4));
    } catch {
      status = 503;
      data = { error: 'No se pudo consultar Supabase. Intenta de nuevo.' };
    }
    response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    response.end(JSON.stringify(data));
    return;
  }
  response.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
  response.end(JSON.stringify({ error: 'Not found' }));
}
