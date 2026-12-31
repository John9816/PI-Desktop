/**
 * Stand-in for the renderer-drawn window controls in the AuthGate render
 * test: the real component reads `window.piDesktop` at render time, which a
 * static render does not have. On macOS it renders nothing anyway.
 */
export function WindowControls() {
  return null;
}
