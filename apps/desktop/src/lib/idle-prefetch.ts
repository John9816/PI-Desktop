/**
 * Startup idle prefetch for lazy route chunks (duck-pi).
 *
 * Heavy surfaces stay code-split (React.lazy in AppShell/main) so first
 * paint never waits on them, but a chunk that only loads on first click
 * makes that click feel slow. Once the shell is ready, the remaining
 * route chunks are warmed one at a time during idle time: sequential so
 * prefetch never competes with itself or with foreground work for the
 * disk/network, idle-scheduled so it never competes with rendering, and
 * failure-silent because a failed prefetch just means the lazy load
 * happens on demand as before. Returns a cancel function for unmount.
 */
export type IdlePrefetchLoader = () => Promise<unknown>;

type IdleScheduler = (callback: () => void) => () => void;

const defaultScheduler: IdleScheduler = (callback) => {
  if (typeof window !== "undefined" && "requestIdleCallback" in window) {
    const handle = window.requestIdleCallback(callback, { timeout: 5_000 });
    return () => window.cancelIdleCallback(handle);
  }
  const handle = setTimeout(callback, 1_000);
  return () => clearTimeout(handle);
};

export function scheduleIdlePrefetch(
  loaders: readonly IdlePrefetchLoader[],
  schedule: IdleScheduler = defaultScheduler,
): () => void {
  let cancelled = false;
  let cancelPending: (() => void) | undefined;
  let index = 0;

  const step = (): void => {
    if (cancelled || index >= loaders.length) return;
    const load = loaders[index++];
    void Promise.resolve()
      .then(load)
      .catch(() => undefined)
      .then(() => {
        if (!cancelled && index < loaders.length) {
          cancelPending = schedule(step);
        }
      });
  };

  if (loaders.length > 0) cancelPending = schedule(step);
  return () => {
    cancelled = true;
    cancelPending?.();
  };
}
