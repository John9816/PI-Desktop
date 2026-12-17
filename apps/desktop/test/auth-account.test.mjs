/**
 * duck-pi account sign-in: the main-process client's wire translation and
 * envelope handling, plus the renderer's persisted-session rules.
 *
 * The backend contract pinned here: `{ code, message, data }` with
 * code 0 = success, login takes username XOR email, registration only
 * accepts QQ / @751152.xyz mailboxes, and a refusal must stay
 * distinguishable from an unreachable server (only the former signs the
 * user out).
 */
import assert from "node:assert/strict";
import test from "node:test";
import {
  normalizeAuthBaseUrl,
  performAuthRequest,
} from "../electron/main/auth-client.ts";
import {
  accessTokenNeedsRefresh,
  isRegisterableEmail,
  isValidPassword,
  isValidUsername,
  loadAuthSession,
  loginIdentifierFields,
  saveAuthSession,
  sessionFromLogin,
} from "../src/features/auth/auth-session.ts";

const BASE = "https://api.751152.xyz";

function jsonResponse(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

/** Records calls and answers with the given handler. */
function fakeFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    return handler(url, init);
  };
  return { calls, fetchImpl };
}

test("base URL: https anywhere, http only on loopback, no credentials", () => {
  assert.equal(normalizeAuthBaseUrl(BASE), BASE);
  assert.equal(normalizeAuthBaseUrl(`${BASE}/`), BASE);
  assert.equal(normalizeAuthBaseUrl(" https://example.com/host/ "), "https://example.com/host");
  assert.equal(normalizeAuthBaseUrl("http://localhost:8080"), "http://localhost:8080");
  assert.equal(normalizeAuthBaseUrl("http://127.0.0.1:8080/"), "http://127.0.0.1:8080");
  assert.equal(normalizeAuthBaseUrl("http://api.751152.xyz"), null);
  assert.equal(normalizeAuthBaseUrl("https://user:pass@api.751152.xyz"), null);
  assert.equal(normalizeAuthBaseUrl("api.751152.xyz"), null);
  assert.equal(normalizeAuthBaseUrl(""), null);
  assert.equal(normalizeAuthBaseUrl(undefined), null);
});

test("login sends username or email, never both, and unwraps data", async () => {
  const { calls, fetchImpl } = fakeFetch(async () =>
    jsonResponse({
      code: 0,
      message: "ok",
      data: {
        token: "access",
        tokenType: "Bearer",
        expiresInMinutes: 120,
        refreshToken: "refresh",
        username: "jack",
        role: "USER",
      },
    }),
  );
  const result = await performAuthRequest(
    { action: "login", baseUrl: BASE, username: "jack", password: "secret1" },
    { fetchImpl },
  );
  assert.equal(result.ok, true);
  assert.equal(result.data.username, "jack");
  assert.equal(calls[0].url, `${BASE}/api/auth/login`);
  assert.deepEqual(JSON.parse(calls[0].init.body), {
    username: "jack",
    password: "secret1",
  });

  await performAuthRequest(
    { action: "login", baseUrl: BASE, email: "123456@qq.com", password: "secret1" },
    { fetchImpl },
  );
  assert.deepEqual(JSON.parse(calls[1].init.body), {
    email: "123456@qq.com",
    password: "secret1",
  });
});

test("register, email-code, password reset, refresh, logout, and me hit their endpoints", async () => {
  const { calls, fetchImpl } = fakeFetch(async () =>
    jsonResponse({ code: 0, message: "ok", data: null }),
  );
  await performAuthRequest(
    {
      action: "register",
      baseUrl: BASE,
      username: "jack",
      email: "123456@qq.com",
      password: "secret1",
      verificationCode: "123456",
    },
    { fetchImpl },
  );
  await performAuthRequest(
    { action: "emailCode", baseUrl: BASE, email: "123456@qq.com" },
    { fetchImpl },
  );
  await performAuthRequest(
    { action: "passwordResetCode", baseUrl: BASE, email: "123456@qq.com" },
    { fetchImpl },
  );
  await performAuthRequest(
    {
      action: "passwordReset",
      baseUrl: BASE,
      email: "123456@qq.com",
      verificationCode: "123456",
      newPassword: "secret2",
    },
    { fetchImpl },
  );
  await performAuthRequest(
    { action: "refresh", baseUrl: BASE, refreshToken: "refresh" },
    { fetchImpl },
  );
  await performAuthRequest(
    { action: "logout", baseUrl: BASE, refreshToken: "refresh" },
    { fetchImpl },
  );
  await performAuthRequest(
    { action: "me", baseUrl: BASE, token: "access" },
    { fetchImpl },
  );
  assert.deepEqual(
    calls.map((call) => `${call.init.method} ${call.url}`),
    [
      `POST ${BASE}/api/auth/register`,
      `POST ${BASE}/api/auth/email-code`,
      `POST ${BASE}/api/auth/password-reset/email-code`,
      `POST ${BASE}/api/auth/password-reset/confirm`,
      `POST ${BASE}/api/auth/refresh`,
      `POST ${BASE}/api/auth/logout`,
      `GET ${BASE}/api/user/me`,
    ],
  );
  assert.deepEqual(JSON.parse(calls[3].init.body), {
    email: "123456@qq.com",
    verificationCode: "123456",
    newPassword: "secret2",
  });
  assert.equal(calls[6].init.headers.authorization, "Bearer access");
  assert.equal(calls[6].init.body, undefined);
});

test("a refused request keeps the server code and message", async () => {
  const { fetchImpl } = fakeFetch(async () =>
    jsonResponse({ code: 401, message: "bad credentials", data: null }),
  );
  const result = await performAuthRequest(
    { action: "login", baseUrl: BASE, username: "jack", password: "wrong1" },
    { fetchImpl },
  );
  assert.deepEqual(result, {
    ok: false,
    message: "bad credentials",
    code: 401,
    status: 200,
  });
});

test("an unreachable server is a network failure, not a refusal", async () => {
  const { fetchImpl } = fakeFetch(async () => {
    throw new TypeError("fetch failed");
  });
  const result = await performAuthRequest(
    { action: "refresh", baseUrl: BASE, refreshToken: "refresh" },
    { fetchImpl },
  );
  assert.equal(result.ok, false);
  assert.equal(result.network, true);
  assert.equal(result.code, undefined);
});

test("a non-envelope reply (proxy 502) reports the HTTP status", async () => {
  const { fetchImpl } = fakeFetch(
    async () => new Response("<html>Bad Gateway</html>", { status: 502 }),
  );
  const result = await performAuthRequest(
    { action: "me", baseUrl: BASE, token: "access" },
    { fetchImpl },
  );
  assert.equal(result.ok, false);
  assert.equal(result.status, 502);
  assert.equal(result.network, undefined);
});

test("malformed requests never reach the network", async () => {
  const { calls, fetchImpl } = fakeFetch(async () =>
    jsonResponse({ code: 0, message: "ok", data: null }),
  );
  for (const request of [
    null,
    { action: "login", baseUrl: "http://api.751152.xyz", username: "jack", password: "x" },
    { action: "login", baseUrl: BASE, password: "secret1" },
    { action: "register", baseUrl: BASE, username: "jack" },
    { action: "refresh", baseUrl: BASE, refreshToken: "" },
    { action: "nope", baseUrl: BASE },
  ]) {
    const result = await performAuthRequest(request, { fetchImpl });
    assert.equal(result.ok, false);
  }
  assert.equal(calls.length, 0);
});

test("session expiry derives from expiresInMinutes; refresh skew applies", () => {
  const now = 1_700_000_000_000;
  const session = sessionFromLogin(
    {
      token: "access",
      tokenType: "Bearer",
      expiresInMinutes: 120,
      refreshToken: "refresh",
      username: "jack",
      role: "USER",
    },
    BASE,
    now,
  );
  assert.equal(session.expiresAt, now + 120 * 60_000);
  assert.equal(accessTokenNeedsRefresh(session, now), false);
  assert.equal(accessTokenNeedsRefresh(session, session.expiresAt - 30_000), true);
  assert.equal(accessTokenNeedsRefresh(session, session.expiresAt), true);
});

test("session persistence round-trips and rejects corruption", () => {
  const map = new Map();
  const storage = {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
  const session = sessionFromLogin(
    {
      token: "access",
      tokenType: "Bearer",
      expiresInMinutes: 60,
      refreshToken: "refresh",
      username: "jack",
      role: "ADMIN",
    },
    BASE,
    1000,
  );
  saveAuthSession(session, storage);
  assert.deepEqual(loadAuthSession(storage), session);
  saveAuthSession(null, storage);
  assert.equal(loadAuthSession(storage), null);

  map.set("duck-pi.auth.session.v1", "{not json");
  assert.equal(loadAuthSession(storage), null);
  map.set("duck-pi.auth.session.v1", JSON.stringify({ token: "access" }));
  assert.equal(loadAuthSession(storage), null);
});

test("registration validation mirrors the backend rules", () => {
  assert.equal(isRegisterableEmail("123456@qq.com"), true);
  assert.equal(isRegisterableEmail("12345@QQ.COM"), true);
  assert.equal(isRegisterableEmail("jack@751152.xyz"), true);
  assert.equal(isRegisterableEmail("jack@gmail.com"), false);
  assert.equal(isRegisterableEmail("1234@qq.com"), false);
  assert.equal(isRegisterableEmail("jack@qq.com"), false);
  assert.equal(isValidUsername("ab"), false);
  assert.equal(isValidUsername("jack"), true);
  assert.equal(isValidUsername("x".repeat(51)), false);
  assert.equal(isValidPassword("12345"), false);
  assert.equal(isValidPassword("123456"), true);
  assert.equal(isValidPassword("x".repeat(65)), false);
  assert.deepEqual(loginIdentifierFields("jack"), { username: "jack" });
  assert.deepEqual(loginIdentifierFields(" 123456@qq.com "), {
    email: "123456@qq.com",
  });
});
