import { ClerkApp } from './auth/ClerkApp';
import { DemoApp } from './auth/DemoApp';
import { MissingConfig } from './auth/MissingConfig';
import { isConfigured, isDemoMode } from './config';

export function App() {
  if (isConfigured) return <ClerkApp />;
  if (isDemoMode) return <DemoApp />;
  return <MissingConfig />;
}
