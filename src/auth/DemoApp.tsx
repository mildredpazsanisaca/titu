import { Workspace } from '../pages/Workspace';

const noToken = () => Promise.resolve(null);

export function DemoApp() {
  return (
    <Workspace
      userId="demo"
      getToken={noToken}
      notice={
        <>
          <strong>Modo demo</strong> · sin inicio de sesión; los datos se guardan solo en este navegador.
        </>
      }
    />
  );
}
