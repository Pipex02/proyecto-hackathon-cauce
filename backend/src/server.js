import { createServer } from 'node:http';
import { handleRequest } from './app.js';

const port = Number(process.env.PORT || 3001);
createServer(handleRequest).listen(port, () => {
  console.log(`Cauce backend escuchando en el puerto ${port}`);
});
