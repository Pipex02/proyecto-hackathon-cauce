import { randomBytes } from 'node:crypto';
import { open } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';

const { SUPABASE_URL, SUPABASE_SECRET_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SECRET_KEY) {
  throw new Error('Configura SUPABASE_URL y SUPABASE_SECRET_KEY en backend/.env.');
}
const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { autoRefreshToken: false, persistSession: false }
});
const org = '5e16bd7a-3f2e-4233-a1d6-498fbc7ed501';
await db.from('organizaciones').upsert({ id: org, nombre: 'Organización Renova Demo' }).throwOnError();
const path = new URL('../.env.demo', import.meta.url);
let cuentas;
try {
  const file = await open(path, 'wx', 0o600);
  try {
    cuentas = ['organizacion','fundacion','donante'].map(rol => ({
      rol, email: rol + '@cauce.example', password: randomBytes(24).toString('base64url')
    }));
    await file.writeFile(JSON.stringify(cuentas, null, 2));
  } finally { await file.close(); }
} catch (error) {
  if (error.code !== 'EEXIST') throw error;
  const { readFile } = await import('node:fs/promises');
  cuentas = JSON.parse(await readFile(path, 'utf8'));
}
for (const { rol, email, password } of cuentas) {
  const result = await db.auth.admin.createUser({ email, password, email_confirm: true });
  let user = result.data.user;
  if (result.error) {
    if (result.error.code !== 'email_exists') throw result.error;
    const client = createClient(SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const login = await client.auth.signInWithPassword({ email, password });
    if (login.error) throw login.error;
    user = login.data.user;
  }
  await db.from('perfiles').upsert({ id: user.id, rol, organizacion_id: rol === 'organizacion' ? org : null }).throwOnError();
}
console.log('Tres cuentas preparadas. Credenciales locales en backend/.env.demo.');
