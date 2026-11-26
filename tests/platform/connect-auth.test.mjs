import test from 'node:test';
import assert from 'node:assert/strict';
import {openSqlite} from '../../lib/status/sqlite-db.mjs';
import {BUSINESS_ORIGIN, CONNECT_AUTH_SCHEMA, CONNECT_ORIGIN, CONNECT_OWNER_ID, handleConnectAuth, ownerSession, verifyOwnerWrite} from '../../lib/noor/connect-auth.mjs';

const START = '/api/noor/auth/github/start', CALLBACK = '/api/noor/auth/github/callback';
const SESSION = '/api/noor/auth/session', LOGOUT = '/api/noor/auth/logout';
const NOW = 1793707200000;
const req = (path, options) => new Request(CONNECT_ORIGIN + path, options);
const cookiePair = response => response.headers.getSetCookie().map(value => value.split(';')[0]);
const sidPair = response => cookiePair(response).find(value => value.startsWith('__Host-noor-session='));
const count = (f, table) => f.sql.prepare('SELECT COUNT(*) AS n FROM ' + table).get().n;

function fixture() {
 const sqlite = openSqlite(':memory:');
 sqlite.sql.exec(CONNECT_AUTH_SCHEMA);
 const env = {DB: sqlite.db, GITHUB_CLIENT_ID: 'SyntheticClientId1234', GITHUB_CLIENT_SECRET: 'synthetic-client-secret-not-real'};
 let seed = 0;
 const random = length => new Uint8Array(length).fill(++seed);
 const calls = [];
 const fetchImpl = async (url, options) => {
  calls.push({url, options});
  return url.endsWith('/access_token')
   ? Response.json({access_token: 'synthetic-access-token-not-real', token_type: 'bearer', scope: ''})
   : Response.json({id: 298165262});
 };
 const invoke = (request, options = {}) => handleConnectAuth(request, env, {now: NOW, random, fetchImpl, ...options});
 const begin = async options => {
  const response = await invoke(req(START), options);
  const state = new URL(response.headers.get('location')).searchParams.get('state');
  return {response, state, headers: {cookie: cookiePair(response)[0]}};
 };
 const login = async options => {
  const started = await begin(options);
  return invoke(req(CALLBACK + '?code=synthetic-code&state=' + started.state, {headers: started.headers}), options);
 };
 return {...sqlite, env, random, calls, invoke, begin, login};
}

test('owner authentication stays closed without configuration and rejects wrong origins, queries and methods', async () => {
 const f = fixture();
 try {
  for (const env of [{}, {...f.env, DB: null}, {...f.env, GITHUB_CLIENT_ID: ''}, {...f.env, GITHUB_CLIENT_SECRET: ''}]) {
   assert.equal((await handleConnectAuth(req(START), env)).status, 503);
   assert.equal(await ownerSession(req(SESSION), env), null);
  }
  assert.equal((await f.invoke(new Request('https://example.invalid' + START))).status, 400);
  assert.equal((await f.invoke(req(START + '?next=https://example.invalid'))).status, 400);
  assert.equal((await f.invoke(req(START, {method: 'POST'}))).status, 405);
  assert.equal((await f.invoke(req('/api/noor/auth/not-real'))).status, 404);
  assert.equal(f.calls.length, 0);
  assert.equal(count(f, 'noor_connect_oauth'), 0);
 } finally { f.close(); }
});

test('business login and writes stay on the business origin', async () => {
 const f = fixture();
 const business = (path, options) => new Request(BUSINESS_ORIGIN + path, options);
 try {
  const started = await f.invoke(business(START));
  assert.equal(started.status, 302);
  const location = new URL(started.headers.get('location'));
  assert.equal(location.searchParams.get('redirect_uri'), BUSINESS_ORIGIN + CALLBACK);
  const callbackPath = CALLBACK + '?code=synthetic-code&state=' + location.searchParams.get('state');
  const callbackOptions = {headers: {cookie: cookiePair(started)[0]}};
  assert.equal((await f.invoke(req(callbackPath, callbackOptions))).status, 401);
  const completed = await f.invoke(business(callbackPath, callbackOptions));
  assert.equal(completed.status, 303);
  assert.equal(f.calls[0].options.body.get('redirect_uri'), BUSINESS_ORIGIN + CALLBACK);
  const cookie = sidPair(completed);
  const session = await ownerSession(business(SESSION, {headers: {cookie}}), f.env, {now: NOW});
  assert.equal(session?.ownerId, CONNECT_OWNER_ID);
  assert.equal(await ownerSession(req(SESSION, {headers: {cookie}}), f.env, {now: NOW}), null);
  const logout = origin => business(LOGOUT, {method: 'POST', headers: {cookie, origin, 'x-noor-csrf': session.csrf}});
  assert.equal((await f.invoke(logout(CONNECT_ORIGIN))).status, 403);
  assert.equal((await f.invoke(logout(BUSINESS_ORIGIN))).status, 200);
  assert.equal(await ownerSession(business(SESSION, {headers: {cookie}}), f.env, {now: NOW}), null);
 } finally { f.close(); }
});

test('configuration reports only fixed failure codes and keeps invalid values out of responses', async () => {
 const f = fixture();
 try {
  const cases = [
   [{...f.env, DB: null}, 'auth_db_binding'],
   [{...f.env, GITHUB_CLIENT_ID: 'bad id'}, 'auth_client_id_invalid'],
   [{...f.env, GITHUB_CLIENT_SECRET: 'bad secret with inner spaces'}, 'auth_client_secret_invalid'],
   [{...f.env, GITHUB_CLIENT_SECRET: 'short'}, 'auth_client_secret_invalid']
  ];
  for (const [env, code] of cases) {
   const response = await handleConnectAuth(req(START), env);
   assert.equal(response.status, 503);
   const body = await response.json();
   assert.equal(body.error.code, code);
   assert.deepEqual(Object.keys(body.error).sort(), ['code', 'message']);
   assert.doesNotMatch(JSON.stringify(body), /SyntheticClientId|synthetic-client-secret|bad secret|bad id|\bshort\b/);
   assert.equal(await ownerSession(req(SESSION), env), null);
  }
  assert.equal(count(f, 'noor_connect_oauth'), 0);
  assert.equal(f.calls.length, 0);
 } finally { f.close(); }
});

test('copied outer whitespace is trimmed for authorization and token exchange without changing bindings', async () => {
 const f = fixture();
 try {
  const id = f.env.GITHUB_CLIENT_ID, secret = f.env.GITHUB_CLIENT_SECRET;
  f.env.GITHUB_CLIENT_ID = ' \n' + id + '\t';
  f.env.GITHUB_CLIENT_SECRET = '\t' + secret + ' \n';
  const started = await f.begin();
  assert.equal(started.response.status, 302);
  assert.equal(new URL(started.response.headers.get('location')).searchParams.get('client_id'), id);
  const response = await f.invoke(req(CALLBACK + '?code=synthetic-code&state=' + started.state, {headers: started.headers}));
  assert.equal(response.status, 303);
  assert.equal(f.calls[0].options.body.get('client_id'), id);
  assert.equal(f.calls[0].options.body.get('client_secret'), secret);
  assert.equal(f.env.GITHUB_CLIENT_ID, ' \n' + id + '\t');
  assert.equal(f.env.GITHUB_CLIENT_SECRET, '\t' + secret + ' \n');
  assert.equal((await ownerSession(req(SESSION, {headers: {cookie: sidPair(response)}}), f.env, {now: NOW}))?.ownerId, CONNECT_OWNER_ID);
 } finally { f.close(); }
});

test('login starts with a bounded state, S256 PKCE and a host-only cookie without requesting repository or email scopes', async () => {
 const f = fixture();
 try {
  const {response, state} = await f.begin();
  assert.equal(response.status, 302);
  const location = new URL(response.headers.get('location'));
  assert.equal(location.origin + location.pathname, 'https://github.com/login/oauth/authorize');
  assert.equal(location.searchParams.get('redirect_uri'), CONNECT_ORIGIN + CALLBACK);
  assert.equal(location.searchParams.get('code_challenge_method'), 'S256');
  assert.match(location.searchParams.get('code_challenge'), /^[\w-]{43}$/);
  assert.equal(location.searchParams.has('scope'), false);
  assert.equal(location.searchParams.get('allow_signup'), 'false');
  const cookie = response.headers.get('set-cookie');
  assert.match(cookie, /__Host-noor-oauth=[\w-]{43}; Path=\/; Secure; HttpOnly; SameSite=Lax; Max-Age=300/);
  assert.doesNotMatch(cookie, /Domain=/i);
  const row = f.sql.prepare('SELECT * FROM noor_connect_oauth').get();
  assert.notEqual(row.state_hash, state);
  assert.match(row.state_hash, /^[a-f0-9]{64}$/);
  assert.equal(row.expires_at, NOW + 300000);
  assert.equal(row.consumed_at, null);
  assert.equal(response.headers.get('cache-control'), 'private, no-store');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
 } finally { f.close(); }
});

test('verified owner gets only an opaque expiring session; no provider token or raw session reaches the database', async () => {
 const f = fixture();
 try {
  assert.deepEqual(await (await f.invoke(req(SESSION))).json(), {authenticated: false});
  const response = await f.login();
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/connect/');
  const sid = sidPair(response);
  assert.match(response.headers.get('set-cookie'), /Secure; HttpOnly; SameSite=Lax; Max-Age=3600/);
  assert.equal(f.calls.length, 2);
  const body = f.calls[0].options.body;
  assert.equal(body.get('client_secret'), f.env.GITHUB_CLIENT_SECRET);
  assert.equal(body.get('redirect_uri'), CONNECT_ORIGIN + CALLBACK);
  assert.equal(f.calls[0].options.redirect, 'manual');
  assert.equal(f.calls[1].options.redirect, 'manual');
  assert.equal(f.calls[1].url, 'https://api.github.com/user');
  const row = f.sql.prepare('SELECT * FROM noor_connect_sessions').get();
  assert.equal(row.owner_id, CONNECT_OWNER_ID);
  assert.equal(row.expires_at, NOW + 3600000);
  assert.notEqual(row.session_hash, sid.split('=')[1]);
  assert.equal(JSON.stringify(row).includes('synthetic-access-token'), false);
  const session = await ownerSession(req(SESSION, {headers: {cookie: sid}}), f.env, {now: NOW});
  assert.equal(session.ownerId, CONNECT_OWNER_ID);
  assert.match(session.csrf, /^[a-f0-9]{64}$/);
  assert.deepEqual(await (await f.invoke(req(SESSION, {headers: {cookie: sid}}))).json(), {authenticated: true, csrf: session.csrf});
  assert.equal(await ownerSession(req(SESSION, {headers: {cookie: sid}}), f.env, {now: NOW + 3600000}), null);
 } finally { f.close(); }
});

test('GitHub issuer callbacks complete the same owner login and preserve the original PKCE verifier', async () => {
 const f = fixture();
 try {
  const started = await f.begin();
  const stored = f.sql.prepare('SELECT verifier FROM noor_connect_oauth').get();
  const callback = CALLBACK + '?code=synthetic-code&state=' + started.state + '&iss=' + encodeURIComponent('https://github.com/login/oauth');
  const response = await f.invoke(req(callback, {headers: started.headers}));
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/connect/');
  assert.equal(f.calls.length, 2);
  assert.equal(f.calls[0].options.body.get('code_verifier'), stored.verifier);
  assert.equal(f.calls[0].options.body.get('redirect_uri'), CONNECT_ORIGIN + CALLBACK);
  assert.equal((await ownerSession(req(SESSION, {headers: {cookie: sidPair(response)}}), f.env, {now: NOW}))?.ownerId, CONNECT_OWNER_ID);
  assert.equal(count(f, 'noor_connect_sessions'), 1);
 } finally { f.close(); }
});

test('provider requests use Workers-supported manual redirect mode instead of error mode', async () => {
 const f = fixture();
 try {
  const urls = [];
  const response = await f.login({fetchImpl: async (url, options) => {
   if (options.redirect === 'error') throw new TypeError('Unsupported redirect mode');
   assert.equal(options.redirect, 'manual');
   urls.push(url);
   return url.endsWith('/access_token')
    ? Response.json({access_token: 'synthetic-access-token-not-real', token_type: 'bearer', scope: ''})
    : Response.json({id: 298165262});
  }});
  assert.equal(response.status, 303);
  assert.deepEqual(urls, ['https://github.com/login/oauth/access_token', 'https://api.github.com/user']);
  assert.equal(count(f, 'noor_connect_sessions'), 1);
 } finally { f.close(); }
});

test('all token or identity 3xx responses are explicitly refused without following another host or creating a session', async () => {
 for (const stage of ['token', 'identity']) for (const status of [300, 301, 302, 303, 304, 305, 306, 307, 308, 399]) {
  const f = fixture();
  try {
   const urls = [];
   const response = await f.login({fetchImpl: async (url, options) => {
    assert.equal(options.redirect, 'manual');
    urls.push(url);
    if (stage === 'token' || !url.endsWith('/access_token')) {
     return new Response(null, {status, headers: {Location: 'https://outside.invalid/never-follow'}});
    }
    return Response.json({access_token: 'synthetic-access-token-not-real', token_type: 'bearer', scope: ''});
   }});
   await fixedFailure(response, 'oauth_' + stage + '_redirect_refused');
   assert.deepEqual(urls, stage === 'token'
    ? ['https://github.com/login/oauth/access_token']
    : ['https://github.com/login/oauth/access_token', 'https://api.github.com/user']);
   assert.equal(count(f, 'noor_connect_sessions'), 0);
  } finally { f.close(); }
 }
});

test('unknown, empty or repeated issuers and other callback parameters are rejected before consuming state or contacting GitHub', async () => {
 const f = fixture();
 try {
  const started = await f.begin();
  const callback = CALLBACK + '?code=synthetic-code&state=' + started.state;
  const issuer = encodeURIComponent('https://github.com/login/oauth');
  const invalidQueries = [
   '&iss=',
   '&iss=' + encodeURIComponent('https://example.invalid/login/oauth'),
   '&iss=' + encodeURIComponent('https://github.com/login/oauth/'),
   '&iss=' + encodeURIComponent('https://github.com/login/oauth?aud=noor'),
   '&iss=' + issuer + '&iss=' + issuer,
   '&iss=' + issuer + '&redirect_uri=' + encodeURIComponent('https://example.invalid')
  ];
  for (const query of invalidQueries) {
   const response = await f.invoke(req(callback + query, {headers: started.headers}));
   assert.equal(response.status, 401, query);
   assert.equal((await response.json()).error.code, 'oauth_state_invalid');
   assert.equal(f.sql.prepare('SELECT consumed_at FROM noor_connect_oauth').get().consumed_at, null);
  }
  assert.equal(f.calls.length, 0);
  assert.equal(count(f, 'noor_connect_sessions'), 0);
 } finally { f.close(); }
});

test('a valid issuer never relaxes callback cookie binding, parameter uniqueness or state expiry', async () => {
 const f = fixture();
 try {
  const started = await f.begin();
  const callback = CALLBACK + '?code=synthetic-code&state=' + started.state + '&iss=' + encodeURIComponent('https://github.com/login/oauth');
  const cases = [
   [callback, {}, 'oauth_state_invalid'],
   [callback, {headers: {cookie: '__Host-noor-oauth=' + 'Z'.repeat(43)}}, 'oauth_state_invalid'],
   [callback + '&state=' + started.state, {headers: started.headers}, 'oauth_state_invalid'],
   [callback + '&code=another-synthetic-code', {headers: started.headers}, 'oauth_state_invalid']
  ];
  for (const [path, options, code] of cases) {
   const response = await f.invoke(req(path, options));
   assert.equal(response.status, 401);
   assert.equal((await response.json()).error.code, code);
  }
  const expired = await f.invoke(req(callback, {headers: started.headers}), {now: NOW + 300000});
  assert.equal(expired.status, 401);
  assert.equal((await expired.json()).error.code, 'oauth_state_expired');
  assert.equal(f.calls.length, 0);
  assert.equal(count(f, 'noor_connect_sessions'), 0);
 } finally { f.close(); }
});

test('state is bound to its cookie, expires and is consumed atomically before provider exchange', async () => {
 const f = fixture();
 try {
  const started = await f.begin();
  const path = CALLBACK + '?code=synthetic-code&state=' + started.state;
  assert.equal((await f.invoke(req(path))).status, 401);
  assert.equal((await f.invoke(req(path, {headers: {cookie: started.headers.cookie + '; ' + started.headers.cookie}}))).status, 401);
  assert.equal((await f.invoke(req(path + '&state=' + started.state, {headers: started.headers}))).status, 401);
  assert.equal((await f.invoke(req(path + '&redirect_uri=https://example.invalid', {headers: started.headers}))).status, 401);
  assert.equal((await f.invoke(req(path, {headers: started.headers}), {now: NOW + 300000})).status, 401);
  assert.equal(f.calls.length, 0);
  const responses = await Promise.all([f.invoke(req(path, {headers: started.headers})), f.invoke(req(path, {headers: started.headers}))]);
  assert.deepEqual(responses.map(r => r.status).sort(), [303, 401]);
  assert.equal(f.calls.length, 2, 'only the single successful claim can contact the mocked provider');
  assert.equal(count(f, 'noor_connect_sessions'), 1);
  assert.equal((await f.invoke(req(path, {headers: started.headers}))).status, 401);
 } finally { f.close(); }
});

test('non-owner identity, non-empty or unknown scopes and wrong token type never obtain a session', async () => {
 for (const scenario of ['owner', 'scope', 'scope-missing', 'token-type']) {
  const f = fixture();
  try {
   let calls = 0;
   const response = await f.login({fetchImpl: async url => {
    calls++;
    if (!url.endsWith('/access_token')) return Response.json({id: 1});
    const token = {access_token: 'synthetic-access-token-not-real', token_type: 'bearer', scope: ''};
    if (scenario === 'scope') token.scope = 'repo';
    if (scenario === 'scope-missing') delete token.scope;
    if (scenario === 'token-type') token.token_type = 'other';
    return Response.json(token);
   }});
   assert.equal(response.status, 403, scenario);
   assert.equal(count(f, 'noor_connect_sessions'), 0);
   assert.equal(calls, scenario === 'owner' ? 2 : 1);
  } finally { f.close(); }
 }
});

test('write verification requires same-origin JSON and a session-bound CSRF value; logout really revokes the session', async () => {
 const f = fixture();
 try {
  const response = await f.login(), sid = sidPair(response);
  const request = req(SESSION, {headers: {cookie: sid}});
  const session = await ownerSession(request, f.env, {now: NOW});
  const validHeaders = {cookie: sid, origin: CONNECT_ORIGIN, 'x-noor-csrf': session.csrf, 'content-type': 'application/json'};
  const write = headers => req('/api/noor/connect/v1/jobs', {method: 'POST', headers, body: '{}'});
  assert.equal(verifyOwnerWrite(write(validHeaders), session), true);
  for (const headers of [
   {...validHeaders, origin: 'https://example.invalid'},
   {...validHeaders, 'sec-fetch-site': 'cross-site'},
   {...validHeaders, 'x-noor-csrf': ''},
   {...validHeaders, 'x-noor-csrf': 'a'.repeat(64)},
   {...validHeaders, 'content-type': 'text/plain'}
  ]) assert.equal(verifyOwnerWrite(write(headers), session), false);
  assert.equal(verifyOwnerWrite(write(validHeaders), null), false);
  assert.equal(await ownerSession(req(SESSION, {headers: {cookie: sid, origin: 'https://example.invalid'}}), f.env, {now: NOW}), null);
  assert.equal((await f.invoke(req(LOGOUT, {method: 'POST', headers: {cookie: sid, origin: CONNECT_ORIGIN}}))).status, 403);
  assert.equal(count(f, 'noor_connect_sessions'), 1);
  const loggedOut = await f.invoke(req(LOGOUT, {method: 'POST', headers: {cookie: sid, origin: CONNECT_ORIGIN, 'x-noor-csrf': session.csrf}}));
  assert.equal(loggedOut.status, 200);
  assert.match(loggedOut.headers.get('set-cookie'), /Max-Age=0/);
  assert.equal(count(f, 'noor_connect_sessions'), 0);
  assert.equal(await ownerSession(request, f.env, {now: NOW}), null);
 } finally { f.close(); }
});

test('database and provider failures are unavailable responses without secret-bearing diagnostics', async () => {
 const f = fixture();
 try {
  const unavailable = await f.login({fetchImpl: async () => { throw Error(f.env.GITHUB_CLIENT_SECRET); }});
  assert.equal(unavailable.status, 503);
  assert.doesNotMatch(await unavailable.text(), /synthetic-client-secret/);
  assert.equal(count(f, 'noor_connect_sessions'), 0);
  const oversized = await f.login({fetchImpl: async () => new Response('x'.repeat(16385))});
  assert.equal(oversized.status, 503);
  const saved = f.env.DB;
  f.env.DB = {prepare() { throw Error('internal database details'); }};
  const failed = await f.invoke(req(START));
  assert.equal(failed.status, 503);
  assert.doesNotMatch(await failed.text(), /database details/);
  f.env.DB = saved;
 } finally { f.close(); }
});

async function fixedFailure(response, code) {
 assert.equal(response.status, 503);
 const body = await response.json();
 assert.equal(body.error.code, code);
 assert.deepEqual(Object.keys(body.error).sort(), ['code', 'message']);
 assert.doesNotMatch(JSON.stringify(body), /synthetic-sensitive-diagnostic|synthetic-client-secret|synthetic-access-token/);
}

test('callback database failures identify state consumption or session persistence without provider or database details', async () => {
 for (const [statement, code, calls] of [
  ['UPDATE noor_connect_oauth', 'oauth_state_storage_unavailable', 0],
  ['DELETE FROM noor_connect_sessions', 'session_storage_unavailable', 2],
  ['INSERT INTO noor_connect_sessions', 'session_storage_unavailable', 2]
 ]) {
  const f = fixture();
  try {
   const db = f.env.DB;
   f.env.DB = {prepare(sql) { if (sql.startsWith(statement)) throw Error('synthetic-sensitive-diagnostic'); return db.prepare(sql); }};
   await fixedFailure(await f.login(), code);
   assert.equal(f.calls.length, calls);
   assert.equal(count(f, 'noor_connect_sessions'), 0);
   if (calls === 0) assert.equal(f.sql.prepare('SELECT consumed_at FROM noor_connect_oauth').get().consumed_at, null);
  } finally { f.close(); }
 }
});

test('token transport, HTTP and malformed responses have fixed distinct codes and never create a session', async () => {
 for (const [reply, code] of [
  [() => { throw Error('synthetic-sensitive-diagnostic'); }, 'oauth_token_network_error'],
  [() => { throw Object.assign(Error('synthetic-sensitive-diagnostic'), {name: 'TimeoutError'}); }, 'oauth_token_timeout'],
  [() => new Response('synthetic-sensitive-diagnostic', {status: 502}), 'oauth_token_http_error'],
  [() => new Response('synthetic-sensitive-diagnostic'), 'oauth_token_response_invalid'],
  [() => new Response('x'.repeat(16385)), 'oauth_token_response_invalid']
 ]) {
  const f = fixture();
  try {
   let calls = 0;
   await fixedFailure(await f.login({fetchImpl: async () => { calls++; return reply(); }}), code);
   assert.equal(calls, 1);
   assert.equal(count(f, 'noor_connect_sessions'), 0);
  } finally { f.close(); }
 }
});

test('documented GitHub token errors map only to local allowlisted codes, including non-200 JSON errors', async () => {
 for (const [error, code] of [
  ['incorrect_client_credentials', 'oauth_client_credentials_refused'],
  ['redirect_uri_mismatch', 'oauth_redirect_uri_mismatch'],
  ['bad_verification_code', 'oauth_code_refused'],
  ['unverified_user_email', 'oauth_email_unverified'],
  ['synthetic-sensitive-diagnostic', 'oauth_token_refused'],
  ['toString', 'oauth_token_refused']
 ]) {
  const f = fixture();
  try {
   let calls = 0;
   await fixedFailure(await f.login({fetchImpl: async () => { calls++; return Response.json({error, error_description: 'synthetic-sensitive-diagnostic'}, {status: 400}); }}), code);
   assert.equal(calls, 1);
   assert.equal(count(f, 'noor_connect_sessions'), 0);
  } finally { f.close(); }
 }
});

test('identity transport, HTTP and malformed responses remain distinguishable without retaining the access token', async () => {
 for (const [reply, code] of [
  [() => { throw Error('synthetic-sensitive-diagnostic'); }, 'oauth_identity_network_error'],
  [() => { throw Object.assign(Error('synthetic-sensitive-diagnostic'), {name: 'AbortError'}); }, 'oauth_identity_timeout'],
  [() => Response.json({message: 'synthetic-sensitive-diagnostic'}, {status: 403}), 'oauth_identity_http_error'],
  [() => new Response('synthetic-sensitive-diagnostic'), 'oauth_identity_response_invalid']
 ]) {
  const f = fixture();
  try {
   let calls = 0;
   await fixedFailure(await f.login({fetchImpl: async url => {
    calls++;
    return url.endsWith('/access_token') ? Response.json({access_token: 'synthetic-access-token-not-real', token_type: 'bearer', scope: ''}) : reply();
   }}), code);
   assert.equal(calls, 2);
   assert.equal(count(f, 'noor_connect_sessions'), 0);
  } finally { f.close(); }
 }
});

test('malformed token types remain an authorization refusal rather than an unclassified exception', async () => {
 const f = fixture();
 try {
  const response = await f.login({fetchImpl: async () => Response.json({access_token: 'synthetic-access-token-not-real', token_type: 42, scope: ''})});
  assert.equal(response.status, 403);
  assert.equal((await response.json()).error.code, 'oauth_scope_refused');
  assert.equal(count(f, 'noor_connect_sessions'), 0);
 } finally { f.close(); }
});

test('login storage and active sessions are bounded and expired state is removed', async () => {
 const f = fixture();
 try {
  for (let i = 0; i < 20; i++) assert.equal((await f.invoke(req(START))).status, 302);
  assert.equal((await f.invoke(req(START))).status, 429);
  assert.equal(count(f, 'noor_connect_oauth'), 20);
  assert.equal((await f.invoke(req(START), {now: NOW + 300001})).status, 302);
  assert.equal(count(f, 'noor_connect_oauth'), 1);
 } finally { f.close(); }
 const f2 = fixture();
 try {
  for (let i = 0; i < 10; i++) assert.equal((await f2.login()).status, 303);
  assert.equal((await f2.login()).status, 503);
  assert.equal(count(f2, 'noor_connect_sessions'), 10);
 } finally { f2.close(); }
});
