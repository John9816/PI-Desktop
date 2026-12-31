import { ErrorBoundary } from "./features/app/chrome";
import { AppShell } from "./features/app/AppShell";
import { AuthGate } from "./features/auth/AuthGate";

export default function App() {
  return (
    <ErrorBoundary>
      {/* A duck-pi account is mandatory: the shell (and everything it
          holds) only mounts once AuthGate sees an active session. */}
      <AuthGate>
        <AppShell />
      </AuthGate>
    </ErrorBoundary>
  );
}
