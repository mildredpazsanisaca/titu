# TiTu — operación de tienda

Tablero Kanban para retail hard discount, con lienzo libre al estilo Figma/FigJam. Interfaz en español, hecha con React 19,
Vite y TypeScript estricto, con Clerk (inicio de sesión), Supabase (datos e imágenes) y
React Flow (lienzo).

## Qué hace

- Varios tableros, cada uno con dos vistas: **Lienzo** y **Tablero** (columnas).
- Tarjetas con formas, colores, prioridad, fechas, etiquetas, responsables, lista de
  verificación, comentarios e imágenes adjuntas.
- Marcos, conectores entre tarjetas y dibujo a mano alzada.
- Búsqueda, deshacer y rehacer.

## Inventario y kardex

En **Inventario y kardex** se dan de alta productos, se registran entradas, salidas, merma y
conteos cíclicos, y se consulta o descarga el kardex (costo promedio ponderado). Cada usuario ve
solo su inventario. Para usarlo con Supabase ejecuta `supabase/inventory.sql` después de
`supabase/schema.sql`.

## Empezar

Requiere Node.js 22.12 o superior de la rama 22, o Node.js 24 (la que usan Netlify y CI).

```bash
npm ci
npm run dev
```

Abre <http://localhost:5173>.

**Modo demo:** en desarrollo, si falta alguna de las tres claves, la app arranca sin inicio de
sesión y guarda en `localStorage`. Este modo no existe en la compilación de producción.

## Configuración

Copia `.env.example` a `.env.local` y rellena:

| Variable | Origen |
|---|---|
| `VITE_CLERK_PUBLISHABLE_KEY` | Clerk |
| `VITE_SUPABASE_URL` | Supabase |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase |

Usa solo claves **públicas**, nunca la `secret` ni la `service_role`: todo lo que empieza por
`VITE_` se incluye en el JavaScript del navegador.

La guía paso a paso (Clerk, Supabase y base de datos) está en [docs/SETUP.md](docs/SETUP.md).

## Comandos

| Comando | Acción |
|---|---|
| `npm run dev` | Servidor de desarrollo |
| `npm run typecheck` | Comprobación de tipos |
| `npm test` | Pruebas |
| `npm run build` | Comprobación de tipos y compilación en `dist/` |
| `npm run preview` | Sirve la compilación localmente |

## Atajos de teclado

| Atajo | Acción |
|---|---|
| Ctrl/Cmd+K | Buscar |
| Ctrl+Z | Deshacer |
| Ctrl+Shift+Z o Ctrl+Y | Rehacer |
| V, N, F, D, E | Seleccionar, tarjeta, marco, dibujar, borrar (lienzo) |
| Escape | Volver a seleccionar |

## Despliegue en Netlify

1. Importa el repositorio en Netlify. `netlify.toml` ya define la compilación, la carpeta
   publicada, la versión de Node, la redirección SPA, la caché y las cabeceras de seguridad.
2. Añade las tres variables `VITE_*` en las variables de entorno del sitio y vuelve a desplegar
   (se leen al compilar).

La política de seguridad de contenido (CSP) admite una instancia de **desarrollo** de Clerk
(`*.clerk.accounts.dev`) y proyectos en `*.supabase.co`. Si usas una instancia de producción de
Clerk o un dominio propio de Supabase, añade esos dominios a la CSP en `netlify.toml`.
`npm run dev` y `npm run preview` no aplican estas cabeceras: compruébalas en un despliegue.

## Integración continua y seguridad

- `ci.yml`: instalación limpia, tipos, pruebas, compilación y `npm audit` (falla con
  vulnerabilidades altas o críticas), en PR y push a `main` y `desarrollo`.
- `security.yml`: CodeQL en PR hacia `main`, en push a `main` y `desarrollo` y cada semana;
  revisión de dependencias en los PR hacia `main`.
- `dependabot.yml`: actualizaciones semanales de npm y GitHub Actions.

> **Nota:** CodeQL y dependency review son gratis solo en repositorios **públicos**. En un
> repositorio privado requieren GitHub Code Security (de pago); sin esa licencia, esos trabajos
> fallan.
