# ESfp — paquete listo para Netlify

Aplicación estática de finanzas personales. No requiere Node.js, dependencias ni compilación. `index.html` y `extras.js` deben permanecer juntos en la raíz publicada.

## Publicar manualmente

1. Inicia sesión en Netlify y abre https://app.netlify.com/drop (o el área de proyectos y elige **Deploy manually**).
2. Arrastra la carpeta `ESfp-Netlify` al área de despliegue. Si descargaste el ZIP, extráelo antes y sube la carpeta resultante.
3. Espera el despliegue y abre la URL `*.netlify.app` que Netlify asigne.

El archivo `netlify.toml` ya indica que el directorio publicable es la raíz (`.`) y que no hay comando de compilación.

## Publicar conectando GitHub

1. En Netlify elige importar un proyecto existente y conecta GitHub.
2. Selecciona `sofiaarg2025/ESmicost` y la rama `main`.
3. El archivo `netlify.toml` define el directorio de publicación. No hace falta instalar dependencias ni ejecutar un build.
4. Pulsa **Deploy**. Los nuevos commits de la rama conectada activarán despliegues posteriores.

## Supabase (opcional)

La aplicación funciona sin Supabase y guarda datos en el navegador. Para sincronizar entre dispositivos, crea el proyecto Supabase, ejecuta `supabase_schema.sql` desde su SQL Editor y configura la misma URL y clave pública anon/publishable en cada dispositivo. Después inicia sesión con la misma cuenta. ESfp combina los movimientos existentes al sincronizar. No uses una clave `service_role`.
