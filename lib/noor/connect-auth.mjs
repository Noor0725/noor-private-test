// Owner-only OAuth for the text workspace. No provider access token is retained.
// These tables are created by an explicit migration, never by a request handler.
export const CONNECT_AUTH_SCHEMA = `
CREATE TABLE IF NOT EXISTS noor_connect_oauth (
 state_hash TEXT PRIMARY KEY, verifier TEXT NOT NULL,
 expires_at INTEGER NOT NULL, consumed_at INTEGER
);
CREATE INDEX IF NOT EXISTS noor_connect_oauth_expiry ON noor_connect_oauth(expires_at);
CREATE TABLE IF NOT EXISTS noor_connect_sessions (
 session_hash TEXT PRIMARY KEY, owner_id TEXT NOT NULL,
 expires_at INTEGER NOT NULL, created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS noor_connect_sessions_expiry ON noor_connect_sessions(expires_at);
`;

export const CONNECT_ORIGIN = 'https://ethansilas.com';
export const CONNECT_OWNER_ID = 'github:298165262';
export const BUSINESS_ORIGIN = 'https://business.ethansilas.com';
const trustedOrigin = origin => origin === CONNECT_ORIGIN || origin === BUSINESS_ORIGIN;
const callbackUrl = request => new URL('/api/noor/auth/github/callback', request.url).href;
const GITHUB_ISSUER = 'https://github.com/login/oauth';
const STATE_COOKIE = '__Host-noor-oauth', SESSION_COOKIE = '__Host-noor-session';
const STATE_TTL = 5 * 60 * 1000, SESSION_TTL = 60 * 60 * 1000;
const opaque = /^[A-Za-z0-9_-]{43}$/;
const safeHeaders = {
 'Cache-Control': 'private, no-store', 'Referrer-Policy': 'no-referrer',
 'X-Content-Type-Options': 'nosniff', 'Vary': 'Cookie',
 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'"
};
const json = (value, status = 200, extra = {}) => Response.json(value, {status, headers: {...safeHeaders, ...extra}});
const deny = (status, code = 'auth_unavailable') => json({error: {code, message: status === 503 ? '登录服务暂未就绪，请稍后重试。' : '身份验证未完成，请重新登录。'}}, status);
const configuration = env => {
 if (typeof env?.DB?.prepare !== 'function') return {error: 'auth_db_binding'};
 const clientId = typeof env.GITHUB_CLIENT_ID === 'string' ? env.GITHUB_CLIENT_ID.trim() : '';
 if (!/^[A-Za-z0-9_]{8,128}$/.test(clientId)) return {error: 'auth_client_id_invalid'};
 const clientSecret = typeof env.GITHUB_CLIENT_SECRET === 'string' ? env.GITHUB_CLIENT_SECRET.trim() : '';
 if (!/^[\x21-\x7e]{20,512}$/.test(clientSecret)) return {error: 'auth_client_secret_invalid'};
 return {clientId, clientSecret};
};
const query = (db, sql, ...args) => db.prepare(sql).bind(...args);
const cookie = (name, value, seconds) => `${name}=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${seconds}`;
const readCookie = (request, name) => {
 const raw = request.headers.get('cookie') || '';
 if (raw.length > 8192) return null;
 const matches = raw.split(';').map(s => s.trim()).filter(s => s.startsWith(name + '='));
 return matches.length === 1 ? matches[0].slice(name.length + 1) : null;
};
const base64url = bytes => btoa(String.fromCharCode(...bytes)).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
const sha256 = async value => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
const hex = bytes => [...bytes].map(x => x.toString(16).padStart(2, '0')).join('');
const hash = async value => hex(await sha256(value));
// Retain existing apex sessions and bind business sessions to their issuing host.
const credentialHash = (request, token) => {
 const origin = new URL(request.url).origin;
 return hash(origin === CONNECT_ORIGIN ? token : origin + '\n' + token);
};
const randomToken = random => {
 const bytes = random ? random(32) : crypto.getRandomValues(new Uint8Array(32));
 if (!(bytes instanceof Uint8Array) || bytes.length !== 32) throw Error('random_unavailable');
 return base64url(bytes);
};
const time = now => typeof now === 'function' ? now() : (now ?? Date.now());
const equal = (left, right) => {
 if (typeof left !== 'string' || typeof right !== 'string' || left.length > 128 || right.length > 128) return false;
 // CSRF length is public and fixed. Compare every expected position, without
 // returning at the first differing byte.
 let mismatch = left.length ^ right.length;
 for (let i = 0; i < right.length; i++) mismatch |= (left.charCodeAt(i) || 0) ^ right.charCodeAt(i);
 return mismatch === 0;
};

export async function ownerSession(request, env, {now} = {}) {
 const site = new URL(request.url).origin;
 if (configuration(env).error || !trustedOrigin(site)) return null;
 const origin = request.headers.get('origin');
 if ((origin && origin !== site) || request.headers.get('sec-fetch-site') === 'cross-site') return null;
 const sid = readCookie(request, SESSION_COOKIE);
 if (!opaque.test(sid || '')) return null;
 const row = await query(env.DB,
  'SELECT owner_id FROM noor_connect_sessions WHERE session_hash=? AND expires_at>?',
  await credentialHash(request, sid), time(now)).first();
 if (row?.owner_id !== CONNECT_OWNER_ID) return null;
 return {ownerId: CONNECT_OWNER_ID, csrf: await hash('csrf\n' + sid)};
}

function ownerWriteContext(request, session) {
 const url = new URL(request.url);
 return Boolean(session && session.ownerId === CONNECT_OWNER_ID && /^[a-f0-9]{64}$/.test(session.csrf || '')
  && trustedOrigin(url.origin) && request.method === 'POST'
  && request.headers.get('origin') === url.origin
  && request.headers.get('sec-fetch-site') !== 'cross-site'
  && equal(request.headers.get('x-noor-csrf'), session.csrf));
}
export function verifyOwnerWrite(request, session) {
 if (!ownerWriteContext(request, session)) return false;
 const type = (request.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
 const url = new URL(request.url);
 return type === 'application/json'
  || (url.pathname === '/api/noor/auth/logout' && !type && request.body === null);
}
// Business uploads use file and octet-stream bodies. The session cookie is
// SameSite=Lax; this header is the same CSRF token the text workspace uses.
export function verifyOwnerCsrf(request, session) {
 return ownerWriteContext(request, session) && request.headers.get('x-noor-request') === '1';
}

async function providerJson(response) {
 const declared = response.headers.get('content-length');
 if (declared && (!/^\d+$/.test(declared) || Number(declared) > 16384)) throw Error('provider_invalid');
 const reader = response.body?.getReader();
 if (!reader) throw Error('provider_invalid');
 let length = 0;
 const chunks = [];
 try {
  for (;;) {
   const {done, value} = await reader.read();
   if (done) break;
   length += value.length;
   if (length > 16384) throw Error('provider_invalid');
   chunks.push(value);
  }
 } catch (error) { await reader.cancel().catch(() => {}); throw error; }
 finally { reader.releaseLock(); }
 const bytes = new Uint8Array(length);
 let offset = 0;
 for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
 return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
}

// Only fixed local codes leave this boundary, never provider bodies or errors.
async function providerRequest(fetchImpl, url, options, stage) {
 const timeout = error => error?.name === 'TimeoutError' || error?.name === 'AbortError';
 let response;
 try { response = await fetchImpl(url, options); }
 catch (error) { return {error: stage + (timeout(error) ? '_timeout' : '_network_error')}; }
 if (!response || typeof response.ok !== 'boolean') return {error: stage + '_response_invalid'};
 if (response.status >= 300 && response.status < 400) return {error: stage + '_redirect_refused'};
 try { return {ok: response.ok, data: await providerJson(response)}; }
 catch (error) { return {error: stage + (timeout(error) ? '_timeout' : response.ok ? '_response_invalid' : '_http_error')}; }
}

async function start(request, env, config, {now, random}) {
 const stamp = time(now), state = randomToken(random), verifier = randomToken(random);
 // At most twenty starts in any five-minute storage window. This is a small,
 // single-owner service; do not store IP addresses or unbounded login records.
 await query(env.DB, 'DELETE FROM noor_connect_oauth WHERE expires_at<=?', stamp).run();
 const result = await query(env.DB,
  'INSERT INTO noor_connect_oauth(state_hash,verifier,expires_at,consumed_at) SELECT ?,?,?,NULL WHERE (SELECT COUNT(*) FROM noor_connect_oauth WHERE expires_at>?)<20',
  await credentialHash(request, state), verifier, stamp + STATE_TTL, stamp).run();
 if (result?.meta?.changes !== 1) return json({error: {code: 'login_rate_limited', message: '登录尝试较多，请稍后重试。'}}, 429, {'Retry-After': '300'});
 const location = new URL('https://github.com/login/oauth/authorize');
 location.searchParams.set('client_id', config.clientId);
 location.searchParams.set('redirect_uri', callbackUrl(request));
 location.searchParams.set('state', state);
 location.searchParams.set('code_challenge', base64url(await sha256(verifier)));
 location.searchParams.set('code_challenge_method', 'S256');
 location.searchParams.set('allow_signup', 'false');
 // Deliberately no repo, email, organization or other OAuth scope.
 return new Response(null, {status: 302, headers: {...safeHeaders, Location: location.href,
  'Set-Cookie': cookie(STATE_COOKIE, state, STATE_TTL / 1000)}});
}

async function callback(request, env, config, {now, random, fetchImpl}) {
 const url = new URL(request.url), state = url.searchParams.get('state'), code = url.searchParams.get('code');
 if ([...url.searchParams.keys()].some(key => !['state', 'code', 'iss'].includes(key))
  || (url.searchParams.has('iss') && (url.searchParams.getAll('iss').length !== 1 || url.searchParams.get('iss') !== GITHUB_ISSUER))
  || url.searchParams.getAll('state').length !== 1 || url.searchParams.getAll('code').length !== 1
  || !opaque.test(state || '') || !equal(state, readCookie(request, STATE_COOKIE))
  || typeof code !== 'string' || !code || code.length > 512) return deny(401, 'oauth_state_invalid');
 const stamp = time(now);
 let record;
 try {
  record = await query(env.DB,
   'UPDATE noor_connect_oauth SET consumed_at=? WHERE state_hash=? AND consumed_at IS NULL AND expires_at>? RETURNING verifier',
   stamp, await credentialHash(request, state), stamp).first();
 } catch { return deny(503, 'oauth_state_storage_unavailable'); }
 if (!record || !opaque.test(record.verifier)) return deny(401, 'oauth_state_expired');
 const tokenResponse = await providerRequest(fetchImpl, 'https://github.com/login/oauth/access_token', {
  method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(8000),
  headers: {Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded'},
  body: new URLSearchParams({client_id: config.clientId, client_secret: config.clientSecret,
   code, redirect_uri: callbackUrl(request), code_verifier: record.verifier})
 }, 'oauth_token');
 if (tokenResponse.error) return deny(503, tokenResponse.error);
 const token = tokenResponse.data;
 if (typeof token?.error === 'string') {
  const known = {
   incorrect_client_credentials: 'oauth_client_credentials_refused',
   redirect_uri_mismatch: 'oauth_redirect_uri_mismatch',
   bad_verification_code: 'oauth_code_refused',
   unverified_user_email: 'oauth_email_unverified'
  };
  return deny(503, Object.hasOwn(known, token.error) ? known[token.error] : 'oauth_token_refused');
 }
 if (!tokenResponse.ok) return deny(503, 'oauth_token_http_error');
 if (typeof token?.access_token !== 'string' || token.access_token.length < 16 || token.access_token.length > 2048
  || /[\r\n]/.test(token.access_token) || typeof token.token_type !== 'string' || token.token_type.toLowerCase() !== 'bearer'
  || typeof token.scope !== 'string' || token.scope.trim() !== '') return deny(403, 'oauth_scope_refused');
 const identityResponse = await providerRequest(fetchImpl, 'https://api.github.com/user', {
  redirect: 'manual', signal: AbortSignal.timeout(8000),
  headers: {Accept: 'application/vnd.github+json', Authorization: 'Bearer ' + token.access_token,
   'User-Agent': 'NOOR-owner-login', 'X-GitHub-Api-Version': '2022-11-28'}
 }, 'oauth_identity');
 if (identityResponse.error) return deny(503, identityResponse.error);
 if (!identityResponse.ok) return deny(503, 'oauth_identity_http_error');
 const identity = identityResponse.data;
 if (String(identity?.id) !== CONNECT_OWNER_ID.slice(7)) return deny(403, 'owner_refused');
 const sid = randomToken(random);
 let result;
 try {
  await query(env.DB, 'DELETE FROM noor_connect_sessions WHERE expires_at<=?', stamp).run();
  result = await query(env.DB,
   'INSERT INTO noor_connect_sessions(session_hash,owner_id,expires_at,created_at) SELECT ?,?,?,? WHERE (SELECT COUNT(*) FROM noor_connect_sessions WHERE expires_at>?)<10',
   await credentialHash(request, sid), CONNECT_OWNER_ID, stamp + SESSION_TTL, stamp, stamp).run();
 } catch { return deny(503, 'session_storage_unavailable'); }
 if (result?.meta?.changes !== 1) return deny(503, 'session_unavailable');
 const headers = new Headers({...safeHeaders, Location: url.origin === BUSINESS_ORIGIN ? '/#/agents' : '/connect/'});
 headers.append('Set-Cookie', cookie(STATE_COOKIE, '', 0));
 headers.append('Set-Cookie', cookie(SESSION_COOKIE, sid, SESSION_TTL / 1000));
 return new Response(null, {status: 303, headers});
}

export async function handleConnectAuth(request, env, {now, random, fetchImpl = globalThis.fetch} = {}) {
 const url = new URL(request.url), methods = {
  '/api/noor/auth/github/start': 'GET', '/api/noor/auth/github/callback': 'GET',
  '/api/noor/auth/session': 'GET', '/api/noor/auth/logout': 'POST'
 };
 const method = methods[url.pathname];
 if (!method) return deny(404, 'not_found');
 if (!trustedOrigin(url.origin)) return deny(400, 'origin_refused');
 if (request.method !== method) return json({error: {code: 'method_refused', message: '不支持此方法。'}}, 405, {Allow: method});
 if (url.pathname !== '/api/noor/auth/github/callback' && url.search) return deny(400, 'query_refused');
 const config = configuration(env);
 if (config.error) return deny(503, config.error);
 try {
  if (url.pathname === '/api/noor/auth/github/start') return await start(request, env, config, {now, random});
  if (url.pathname === '/api/noor/auth/github/callback') return await callback(request, env, config, {now, random, fetchImpl});
  const session = await ownerSession(request, env, {now});
  if (url.pathname === '/api/noor/auth/session') return json(session ? {authenticated: true, csrf: session.csrf} : {authenticated: false});
  if (!session || !verifyOwnerWrite(request, session)) return deny(403, 'csrf_refused');
  await query(env.DB, 'DELETE FROM noor_connect_sessions WHERE session_hash=? AND owner_id=?',
   await credentialHash(request, readCookie(request, SESSION_COOKIE)), CONNECT_OWNER_ID).run();
  return json({authenticated: false}, 200, {'Set-Cookie': cookie(SESSION_COOKIE, '', 0)});
 } catch { return deny(503); }
}
