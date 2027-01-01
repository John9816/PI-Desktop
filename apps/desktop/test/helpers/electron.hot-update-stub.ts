/** Minimal `electron` stand-in so hot-update.ts can load under Vite SSR. */
export const app = {
  isPackaged: true,
  getVersion: () => "0.25.0-beta.4",
  getPath: () => process.env.DUCKPI_TEST_USERDATA ?? "/tmp/duckpi-hot-update-test",
};
