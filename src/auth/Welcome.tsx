import { SignInButton, SignUpButton } from '@clerk/react';
import './auth.css';

const NOTES = [
  { text: 'Reposición 📦', color: 'yellow' },
  { text: 'Caja 🧾', color: 'blue' },
  { text: '¡En piso! ✅', color: 'green' },
  { text: 'Caducidades 📅', color: 'pink' },
] as const;

export function Welcome() {
  return (
    <main className="auth-screen">
      <ul className="welcome-notes" aria-hidden="true">
        {NOTES.map(note => (
          <li key={note.color} className="welcome-note" style={{ background: `var(--c-${note.color})` }}>
            {note.text}
          </li>
        ))}
      </ul>
      <div className="welcome-panel">
        <h1>FigBan</h1>
        <p>Las tareas del equipo de tienda en un solo tablero: recibo, reposición, precios, caja y limpieza.</p>
        <div className="welcome-actions">
          <SignInButton mode="modal">
            <button type="button" className="btn">Iniciar sesión</button>
          </SignInButton>
          <SignUpButton mode="modal">
            <button type="button" className="btn btn-primary">Crear cuenta</button>
          </SignUpButton>
        </div>
      </div>
    </main>
  );
}
