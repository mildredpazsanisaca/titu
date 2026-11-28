# Puesta en marcha paso a paso

Vas a conectar tres servicios: **Clerk** (inicio de sesión), **Supabase** (base de datos e imágenes)
y **Netlify** (publicar la web).

> Los paneles cambian a menudo y suelen estar en inglés. Los pasos marcados con
> **(sin confirmar)** no se han verificado en la documentación oficial: si un botón se llama
> distinto, busca el equivalente. Documentación consultada el 27-11-2026; nadie ha recorrido
> esta guía en los paneles reales y el SQL todavía no se ha ejecutado contra un proyecto.

## 0. Antes de empezar

- Node.js 22 LTS o posterior, con npm **(sin confirmar: versión mínima exacta)**.
- Una cuenta en [Clerk](https://clerk.com), [Supabase](https://supabase.com) y
  [Netlify](https://www.netlify.com).
- Un bloc de notas para apuntar tres valores:

| Valor | Aspecto | De dónde sale |
|---|---|---|
| Clave publicable de Clerk | `pk_test_...` | paso 1 |
| URL del proyecto Supabase | `https://xxxx.supabase.co` | paso 5 |
| Clave publicable de Supabase | `sb_publishable_...` | paso 5 |

**Nunca** copies en este proyecto la *secret key* de Clerk (`sk_...`), ni la clave `sb_secret_...`
o `service_role` de Supabase, ni la contraseña de la base de datos. Todo lo que empieza por
`VITE_` queda visible en el navegador.

## 1. Crear la aplicación en Clerk

1. Entra en <https://dashboard.clerk.com> y crea una aplicación nueva (**Create application**)
   **(sin confirmar: texto del botón)**.
2. Ponle un nombre y elige cómo se iniciará sesión (por ejemplo, correo electrónico).
3. Quédate en la instancia de desarrollo (**Development**), que es la que se usa por defecto.
   - Admite hasta 100 usuarios y muestra un aviso de desarrollo.
   - Sus claves funcionan en `localhost` y en direcciones `*.netlify.app`.
   - Una instancia de producción exige un dominio propio, así que aquí no la necesitas.
4. Registro abierto: busca la página **Access mode** **(sin confirmar: en qué menú está)**,
   elige **Open** y pulsa **Save**. Es el valor por defecto: cualquiera que tenga la dirección
   de tu web podrá registrarse, pero cada persona solo verá sus propios tableros.
5. En la sección **API keys**, copia la **Publishable key** (`pk_test_...`)
   **(sin confirmar: ubicación exacta)**.

## 2. Activar la integración con Supabase en Clerk

Se usa la integración nativa (*third-party auth*). **No crees ninguna "JWT template" de
Supabase** ni copies el "JWT secret": ese método está obsoleto desde el 1 de abril de 2025.
Ignora los tutoriales que lo usen.

1. Con tu aplicación seleccionada, abre <https://dashboard.clerk.com/setup/supabase>.
2. Elige las opciones que pida y pulsa **Activate Supabase integration**.
3. Copia el **Clerk domain** que aparece (en desarrollo suele terminar en
   `.clerk.accounts.dev`).

La integración añade `"role": "authenticated"` a los tokens de sesión, que es lo que Supabase
necesita para aplicar los permisos. Si ya tenías una sesión abierta en la app, ciérrala y vuelve
a entrar.

## 3. Crear el proyecto de Supabase y añadir Clerk

1. En <https://supabase.com/dashboard> crea un proyecto (**New project**): nombre, región cercana
   y una contraseña para la base de datos. Guárdala en un gestor de contraseñas; la app no la usa.
2. Espera a que el proyecto termine de crearse.
3. Ve a **Authentication > Sign In / Providers**, apartado de proveedores de terceros
   (*Third-Party Auth*). Enlace directo:
   <https://supabase.com/dashboard/project/_/auth/third-party>.
4. Pulsa **Add provider**, elige **Clerk**, pega el **Clerk domain** del paso 2 y guarda.

## 4. Ejecutar el SQL

1. En Supabase abre **SQL Editor** y crea una consulta nueva.
2. Abre `supabase/schema.sql`, copia **todo** su contenido, pégalo y pulsa **Run**.
   Si Supabase avisa de que hay operaciones destructivas (son los `drop policy` y `revoke`),
   confirma **(sin confirmar: si aparece el aviso)**. Se puede ejecutar más de una vez.
3. Crea otra consulta, pega todo `supabase/rls_test.sql` y pulsa **Run**.
   - Sin errores: la seguridad funciona. El script deshace sus cambios (`rollback`).
   - Cualquier error, en especial `FALLO RLS: ...`: no publiques la app hasta resolverlo.
**Inventario y kardex:** crea otra consulta, pega todo `supabase/inventory.sql` y pulsa **Run**
(siempre después de `schema.sql`). Crea las tablas `products` y `movements`.

4. Comprueba que en **Table Editor** aparecen `boards`, `lists`, `cards`, `connectors` y
   `strokes`, y que en **Storage** existe el bucket `attachments` marcado como privado.
   No lo hagas público.

## 5. Copiar las claves públicas a `.env.local`

1. URL del proyecto: botón **Connect** de la parte superior, o la configuración de la API del
   proyecto **(sin confirmar: ubicación exacta)**. Tiene la forma `https://xxxx.supabase.co`.
2. Clave: **Settings > API Keys**, pestaña de claves *publishable and secret*. Copia solo la
   **Publishable key** (`sb_publishable_...`).
3. En la carpeta del proyecto, copia `.env.example` como `.env.local`. En PowerShell:

   ```powershell
   Copy-Item .env.example .env.local
   ```

   Si `.env.local` ya existe, no ejecutes el comando (lo sobrescribiría); edítalo.
4. Rellénalo sin comillas ni espacios:

   ```ini
   VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   ```

5. No subas `.env.local` a GitHub.

## 6. Probar en tu ordenador

```powershell
npm install
npm run dev
```

Abre la dirección que muestre la terminal (normalmente `http://localhost:5173`). Si cambias
`.env.local`, detén el servidor (Ctrl+C) y arráncalo otra vez.

Si falta alguna de las tres variables, en desarrollo la app entra en **modo demo**: sin inicio de
sesión y guardando solo en el navegador.

Comprueba: regístrate, crea un tablero y una tarjeta, adjunta una imagen y recarga la página.
Después entra con una segunda cuenta: no debe ver el tablero de la primera.

## 7. Publicar en Netlify

1. Sube el proyecto a un repositorio de GitHub (sin `.env.local` ni `node_modules`).
2. En <https://app.netlify.com> elige añadir un proyecto nuevo importándolo desde Git
   (**Add new project > Import an existing project**) **(sin confirmar: texto de los botones)**.
3. Selecciona el repositorio. Comando de compilación: `npm run build`. Carpeta de publicación:
   `dist`. Si el repositorio incluye `netlify.toml`, esos valores salen de ahí.
4. Añade las tres variables en **Project configuration > Environment variables > Add a variable**
   (o **Import from a .env file**), con los mismos nombres y valores que en `.env.local`.
   Deben estar disponibles para la compilación (*Builds*) y para el contexto de producción.
5. Despliega. Si añadiste o cambiaste variables después de un despliegue, lanza otro
   (**Deploys > Trigger deploy**) **(sin confirmar: texto del botón)**: los valores se
   incorporan al compilar.
6. Abre la dirección `https://tu-proyecto.netlify.app` y repite las comprobaciones del paso 6.

Si Netlify detiene la compilación diciendo que ha encontrado secretos, revisa qué valor señala.
Las tres variables de esta guía son públicas; ninguna otra clave debe estar ahí
**(sin confirmar: si el escáner llega a marcarlas)**.

## Problemas frecuentes

| Síntoma | Qué revisar |
|---|---|
| `permission denied for table boards` o error 401/403 | Integración del paso 2 activada (claim `role`), sesión cerrada y abierta de nuevo, `schema.sql` ejecutado. |
| Error de token o `No suitable key` **(sin confirmar: texto exacto)** | El Clerk domain del paso 3 debe ser el de la misma instancia que la clave `pk_test_`. |
| `new row violates row-level security policy` | Se intenta escribir en un tablero de otra cuenta, o la ruta de la imagen no empieza por tu usuario y un tablero tuyo. |
| No se sube una imagen | Máximo 5 MB; solo PNG, JPEG, GIF o WebP. |
| `relation ... does not exist` | Ejecuta `schema.sql` en el proyecto correcto. |
| La web publicada no conecta | Nombres de las variables en Netlify y nuevo despliegue. |
| Supabase no responde tras días sin uso | En el plan gratuito el proyecto puede pausarse; reactívalo desde el panel **(sin confirmar: plazo)**. |

## 8. Borrar todo al terminar

El borrado es **permanente**. Si quieres conservar datos o imágenes, descárgalos antes.

1. **Netlify**: abre el proyecto y, en **Project configuration > General**, usa la opción de
   borrar el proyecto (**Delete project**) **(sin confirmar: ubicación exacta)**.
2. **Supabase**: en **Storage**, vacía y borra el bucket `attachments`. Después, en
   **Project Settings > General**, pulsa **Delete project**
   **(sin confirmar: ubicación exacta)**. Borra los archivos desde Storage, no con SQL:
   un borrado por SQL no elimina los archivos reales y Supabase lo bloquea.
3. **Clerk**: en los ajustes de la aplicación, elige borrarla (**Delete application**)
   **(sin confirmar: ubicación exacta)**. Con ella se eliminan sus usuarios de prueba.
4. **Tu ordenador**: borra `.env.local`.
5. **GitHub**: si ya no lo quieres, borra el repositorio desde sus ajustes.

## Referencias

- [Supabase: Clerk como proveedor externo](https://supabase.com/docs/guides/auth/third-party/clerk)
- [Clerk: integración con Supabase](https://clerk.com/docs/guides/development/integrations/databases/supabase)
- [Clerk: modos de acceso](https://clerk.com/docs/guides/secure/restricting-access)
- [Clerk: entornos](https://clerk.com/docs/guides/development/managing-environments)
- [Supabase: claves de API](https://supabase.com/docs/guides/api/api-keys)
- [Netlify: variables de entorno](https://docs.netlify.com/build/environment-variables/get-started/)
