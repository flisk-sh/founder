// Signing in for the tests: the whole way through login.flisk.si with a token of a test key.
import worker from '../src/index.js';

export const ORIGIN = 'https://founder.flisk.si';
const b64u = (b) => Buffer.from(b).toString('base64url');
const keys = await crypto.subtle.generateKey('Ed25519', true, ['sign', 'verify']);
export const LOGIN_PUBLIC_KEY = b64u(await crypto.subtle.exportKey('raw', keys.publicKey));

/** A token the way login.flisk.si makes it. */
export async function token(claims = {}, aud = ORIGIN) {
  const payload = b64u(JSON.stringify({ login: 'alice', id: 7, aud, exp: Date.now() / 1000 + 60, ...claims }));
  return `${payload}.${b64u(await crypto.subtle.sign('Ed25519', keys.privateKey, new TextEncoder().encode(payload)))}`;
}

/** From /auth/start to login.flisk.si and back to /auth/done. */
export async function signIn(env, user = {}, origin = ORIGIN) {
  const start = await worker.fetch(new Request(origin + '/auth/start'), env);
  const back = new URL(new URL(start.headers.get('location')).searchParams.get('return'));
  back.searchParams.set('flisk_token', await token(user, origin));
  const done = await worker.fetch(new Request(back, { headers: { cookie: start.headers.get('set-cookie').split(';')[0] } }), { ...env, LOGIN_PUBLIC_KEY });
  return { start, done };
}
