import type { ClerkProviderProps } from '@clerk/react';

// Traducción parcial de los textos principales de Clerk (sin paquetes adicionales).
export const esLocalization: ClerkProviderProps['localization'] = {
  locale: 'es-ES',
  dividerText: 'o',
  formButtonPrimary: 'Continuar',
  socialButtonsBlockButton: 'Continuar con {{provider|titleize}}',
  formFieldLabel__emailAddress: 'Correo electrónico',
  formFieldLabel__password: 'Contraseña',
  formFieldLabel__firstName: 'Nombre',
  formFieldLabel__lastName: 'Apellidos',
  formFieldLabel__username: 'Nombre de usuario',
  signIn: {
    start: {
      title: 'Iniciar sesión',
      subtitle: 'Vuelve a tus tableros',
      actionText: '¿No tienes cuenta?',
      actionLink: 'Crear cuenta',
    },
  },
  signUp: {
    start: {
      title: 'Crear cuenta',
      subtitle: 'Empieza tu primer tablero',
      actionText: '¿Ya tienes cuenta?',
      actionLink: 'Iniciar sesión',
    },
  },
  userButton: {
    action__manageAccount: 'Gestionar cuenta',
    action__signOut: 'Cerrar sesión',
  },
};
