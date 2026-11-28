import './auth.css';

const VARIABLES = ['VITE_CLERK_PUBLISHABLE_KEY', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_PUBLISHABLE_KEY'];

export function MissingConfig() {
  return (
    <main className="auth-screen">
      <div className="welcome-panel">
        <h1>Falta configuración</h1>
        <p>Define estas variables de entorno y vuelve a desplegar la aplicación:</p>
        <ul className="config-list">
          {VARIABLES.map(name => (
            <li key={name}><code>{name}</code></li>
          ))}
        </ul>
        <p>La guía paso a paso está en <code>docs/SETUP.md</code>.</p>
      </div>
    </main>
  );
}
