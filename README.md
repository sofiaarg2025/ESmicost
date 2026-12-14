# ES-finanzas

Aplicación de finanzas personales hecha con HTML, CSS y JavaScript. Los datos quedan guardados en el navegador. Puedes exportar e importar respaldos JSON y descargar movimientos en CSV.

## Archivos

- `index.html`: interfaz y dashboard.
- `extras.js`: presupuestos, metas, listas editables, recurrencias, respaldos.
- `logo.svg`: icono de la aplicación, con signo de pesos sobre fondo azul.
- `netlify.toml`: configuración para publicar en Netlify.

Mantén `index.html` y `extras.js` en la misma carpeta.

## Datos y respaldos

Los movimientos, presupuestos, metas y listas se guardan en este navegador. En **Herramientas → Listas y respaldos** puedes exportar una copia JSON o importar un respaldo, incluidos los de versiones anteriores. La importación reemplaza los datos actuales.

## Publicar con GitHub Pages

En el repositorio, abre **Settings → Pages**. En **Build and deployment**, selecciona **Deploy from a branch**, la rama `main` y la carpeta `/(root)`, y guarda. GitHub publicará `index.html` y sus archivos junto a él.

## Publicar con Netlify

La aplicación es estática: no requiere Node.js, dependencias ni compilación. `netlify.toml` configura la raíz (`.`) como directorio publicable y deja vacío el comando de compilación.

### Conectando GitHub

1. En Netlify, importa un proyecto existente y conecta GitHub.
2. Selecciona `sofiaarg2025/ESmicost` y la rama `main`.
3. Usa la configuración de `netlify.toml`, sin instalar dependencias ni ejecutar un build.
4. Publica el proyecto. Los nuevos commits de la rama conectada activarán despliegues posteriores.

### Publicación manual

1. Prepara una carpeta con `index.html`, `extras.js`, `logo.svg` y `netlify.toml` de la raíz del repositorio.
2. Abre [Netlify Drop](https://app.netlify.com/drop) y arrastra esa carpeta al área de despliegue.
3. Abre la URL `*.netlify.app` asignada al proyecto.
