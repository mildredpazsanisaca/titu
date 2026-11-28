import { ClerkFailed, ClerkLoading, ClerkProvider, UserButton, useAuth } from '@clerk/react';
import { useEffect, useRef } from 'react';
import { clerkKey } from '../config';
import { Workspace } from '../pages/Workspace';
import { esLocalization } from './localization';
import { Welcome } from './Welcome';
import './auth.css';

function AuthGate() {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const previousUser = useRef<string | null>(null);

  // Al salir o cambiar de cuenta no se conserva la ruta del usuario anterior.
  useEffect(() => {
    if (!isLoaded) return;
    const current = userId ?? null;
    if (previousUser.current && previousUser.current !== current) window.location.hash = '#/';
    previousUser.current = current;
  }, [isLoaded, userId]);

  if (!isLoaded) return null;
  if (!isSignedIn) return <Welcome />;

  // La key remonta todo al cambiar de usuario; Workspace limpia el store al desmontarse.
  return <Workspace key={userId} userId={userId} getToken={() => getToken()} account={<UserButton />} />;
}

export function ClerkApp() {
  return (
    <ClerkProvider publishableKey={clerkKey} localization={esLocalization} afterSignOutUrl="/">
      <ClerkLoading>
        <div className="auth-screen" role="status">
          <p>Cargando FigBan…</p>
        </div>
      </ClerkLoading>
      <ClerkFailed>
        <div className="auth-screen" role="alert">
          <h1>No se pudo cargar el inicio de sesión</h1>
          <p>Revisa tu conexión y la clave de Clerk.</p>
          <button type="button" className="btn btn-primary" onClick={() => window.location.reload()}>
            Reintentar
          </button>
        </div>
      </ClerkFailed>
      <AuthGate />
    </ClerkProvider>
  );
}
