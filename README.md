# ESfp

Aplicación de finanzas personales hecha con HTML, CSS y JavaScript. Los datos quedan en el navegador y, opcionalmente, se sincronizan con Supabase.

## Archivos

- `index.html`: interfaz y dashboard.
- `extras.js`: presupuestos, metas, listas editables, recurrencias, respaldos y sincronización.
- `supabase_schema.sql`: tabla y políticas de seguridad para Supabase.

Mantén `index.html` y `extras.js` en la misma carpeta.

## Activar sincronización con Supabase

1. Crea un proyecto en Supabase.
2. En **SQL Editor**, abre una consulta, pega `supabase_schema.sql` y ejecútala.
3. Copia **Project URL** y la clave pública **anon/publishable** del proyecto.
4. Abre ESfp, pega esos valores en **Sincronización entre dispositivos** y guarda la conexión.
5. Crea una cuenta con correo y contraseña o inicia sesión en el otro dispositivo con la misma cuenta.

Repite la configuración de URL y clave pública en cada navegador/dispositivo. Los movimientos se sincronizan por esa cuenta; si ambos dispositivos ya tenían movimientos, ESfp combina sus listas al sincronizar.

No uses ni publiques una clave `service_role`. La tabla aplica Row Level Security para que cada usuario autenticado solo tenga acceso a su propio registro. Si está activada la confirmación de email en Supabase, confirma el correo antes de iniciar sesión.

## Publicar con GitHub Pages

En el repositorio, abre **Settings → Pages**. En **Build and deployment**, selecciona **Deploy from a branch**, la rama `main` y la carpeta `/(root)`, y guarda. GitHub publicará `index.html` y sus archivos junto a él.


