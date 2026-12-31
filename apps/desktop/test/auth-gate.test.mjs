/**
 * AuthGate: a duck-pi account is mandatory before the shell mounts.
 *
 * The real AuthGate, AuthDialog and locale are rendered through Vite SSR;
 * only the account store (network/localStorage/timers) and the window
 * chrome (reads window.piDesktop) are stubbed, so the assertions are about
 * what a signed-out window actually shows.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createInstance } from "i18next";
import { I18nextProvider } from "react-i18next";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const AUTH_STORE_STUB = fileURLToPath(
  new URL("./helpers/auth-store.gate-stub.ts", import.meta.url),
);
const WINDOW_CONTROLS_STUB = fileURLToPath(
  new URL("./helpers/window-controls.gate-stub.ts", import.meta.url),
);

const SHELL_MARKER = "shell-content-must-stay-hidden";

async function withGateRender(run) {
  const server = await createServer({
    root: ROOT,
    configFile: false,
    server: { middlewareMode: true, hmr: false, ws: false },
    esbuild: { jsx: "automatic" },
    appType: "custom",
    optimizeDeps: { noDiscovery: true, include: [] },
    plugins: [
      {
        name: "auth-gate-stubs",
        enforce: "pre",
        async resolveId(source, importer) {
          if (!importer) return null;
          const resolved = await this.resolve(source, importer, { skipSelf: true });
          const id = (resolved?.id ?? "").replaceAll("\\", "/");
          if (id.endsWith("/src/features/auth/auth-store.ts")) return AUTH_STORE_STUB;
          if (id.endsWith("/src/components/WindowControls.tsx")) return WINDOW_CONTROLS_STUB;
          return null;
        },
      },
    ],
  });
  try {
    const stub = await server.ssrLoadModule(AUTH_STORE_STUB);
    const { AuthGate } = await server.ssrLoadModule("/src/features/auth/AuthGate.tsx");
    const { AuthDialog } = await server.ssrLoadModule("/src/features/auth/AuthDialog.tsx");
    const { authEn } = await server.ssrLoadModule("/src/locales/auth.ts");
    const i18n = createInstance();
    await i18n.init({
      lng: "en",
      ns: ["auth"],
      defaultNS: "auth",
      resources: { en: { auth: authEn } },
    });
    const render = (state, element) => {
      stub.__resetGateStubState();
      stub.__setGateStubState(state);
      return renderToStaticMarkup(
        createElement(I18nextProvider, { i18n }, element),
      );
    };
    const renderGate = (state) =>
      render(
        state,
        createElement(AuthGate, null, createElement("div", null, SHELL_MARKER)),
      );
    const renderDialog = (state) => render(state, createElement(AuthDialog));
    await run({ renderGate, renderDialog });
  } finally {
    await server.close();
  }
}

test("a signed-out launch shows the gate and never mounts the shell", async () => {
  await withGateRender(({ renderGate }) => {
    const html = renderGate({ status: "signedOut" });
    assert.match(html, /data-testid="auth-gate"/);
    assert.match(html, /class="auth-gate-form"/);
    assert.match(html, /Sign in to duck-pi/);
    assert.doesNotMatch(
      html,
      new RegExp(SHELL_MARKER),
      "the shell must not be rendered behind the gate",
    );
  });
});

test("the gate cannot be dismissed: no close button, no cancel, server field tucked away", async () => {
  await withGateRender(({ renderGate }) => {
    const html = renderGate({ status: "signedOut" });
    assert.doesNotMatch(html, /auth-dialog-close/, "no close affordance on the gate");
    assert.doesNotMatch(
      html,
      /auth-dialog-overlay/,
      "the gate is the surface itself, not a dialog floating over the shell",
    );
    assert.doesNotMatch(html, />Cancel<\/button>/, "there is no way to back out");
    assert.match(html, /<details class="auth-gate-advanced">/);
    assert.match(html, /Account server settings/);
    assert.match(
      html,
      /<button[^>]*type="submit"[^>]*>Sign in<\/button>/,
      "the primary action is a sign-in submit",
    );
  });
});

test("restoring a saved session shows the boot surface, not a login-form flash", async () => {
  await withGateRender(({ renderGate }) => {
    const html = renderGate({ status: "restoring" });
    assert.match(html, /data-testid="auth-gate-boot"/);
    assert.match(html, /Restoring your session/);
    assert.doesNotMatch(html, /auth-gate-form/);
    assert.doesNotMatch(html, new RegExp(SHELL_MARKER));
  });
});

test("a signed-in session mounts the shell with no gate in front of it", async () => {
  await withGateRender(({ renderGate }) => {
    const html = renderGate({ status: "signedIn" });
    assert.match(html, new RegExp(SHELL_MARKER));
    assert.doesNotMatch(html, /data-testid="auth-gate"/);
  });
});

test("a session the server refused brings the gate back with the expiry notice", async () => {
  await withGateRender(({ renderGate }) => {
    const html = renderGate({ status: "signedOut", sessionExpired: true });
    assert.match(html, /Your session expired\. Sign in again\./);
    assert.doesNotMatch(html, new RegExp(SHELL_MARKER));
  });
});

test("the account dialog on the signed-in surface still closes and cancels", async () => {
  await withGateRender(({ renderDialog }) => {
    const html = renderDialog({ status: "signedIn", dialogOpen: true });
    assert.match(html, /class="dialog auth-dialog"/);
    assert.match(html, /auth-dialog-close/);
    assert.match(html, />Cancel<\/button>/);
  });
});
