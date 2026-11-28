const env = import.meta.env;

export const clerkKey: string = env.VITE_CLERK_PUBLISHABLE_KEY ?? '';
export const supabaseUrl: string = env.VITE_SUPABASE_URL ?? '';
export const supabaseKey: string = env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '';

export const isConfigured = Boolean(clerkKey && supabaseUrl && supabaseKey);
// Sin claves y solo en desarrollo: app sin login que guarda en localStorage.
export const isDemoMode = !isConfigured && env.DEV;
