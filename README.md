# ES-finanzas

<<<<<<< Updated upstream
<<<<<<< HEAD
Aplicación de finanzas personales hecha con HTML, CSS y JavaScript. Los datos quedan guardados en el navegador. Puedes exportar e importar respaldos JSON y descargar movimientos en CSV.
=======
Aplicación de finanzas personales con perfiles privados, usuario y PIN de 6 dígitos. Se publica en https://es-micost.netlify.app/ y utiliza Netlify Database (Postgres) y Netlify Functions.
>>>>>>> ab9b2374431f0d14b7652ccc0e0bdadfeca7cc01

## Datos y acceso

<<<<<<< HEAD
- `index.html`: interfaz y dashboard.
- `extras.js`: presupuestos, metas, listas editables, recurrencias, respaldos.
- `logo.svg`: icono de la aplicación, con signo de pesos sobre fondo azul.
- `netlify.toml`: configuración para publicar en Netlify.
=======
=======
Aplicación de finanzas personales con perfiles privados, usuario y PIN de 6 dígitos. Se publica en https://es-micost.netlify.app/ y utiliza Netlify Database (Postgres) y Netlify Functions.

## Datos y acceso

>>>>>>> Stashed changes
- Cada usuario solo puede leer y modificar su propio perfil. El servidor determina el propietario a partir de la sesión; el navegador no elige otro usuario.
- Solo `saeri27`, el administrador, puede crear usuarios y restablecer sus PIN. Los perfiles nuevos y los PIN restablecidos requieren elegir un PIN personal al ingresar.
- Los PIN se guardan como hashes scrypt con sal aleatoria. Las sesiones utilizan cookies Secure, HttpOnly y SameSite=Strict; caducan a los siete días. Cambiar o restablecer un PIN invalida las sesiones anteriores. Los intentos de acceso están limitados en el servidor.
- Los datos se guardan en la base central y se consultan al abrir o actualizar la app. Al volver a la pestaña se comprueban cambios, salvo que haya un formulario en edición.
- El mensaje **Guardado en la nube** confirma la escritura. Ante un error de conexión no se anuncia un guardado confirmado.
<<<<<<< Updated upstream
>>>>>>> ab9b2374431f0d14b7652ccc0e0bdadfeca7cc01

## Conflictos

<<<<<<< HEAD
## Datos y respaldos

Los movimientos, presupuestos, metas y listas se guardan en este navegador. En **Herramientas → Listas y respaldos** puedes exportar una copia JSON o importar un respaldo, incluidos los de versiones anteriores. La importación reemplaza los datos actuales.
=======
Cada perfil tiene una versión que el servidor compara de forma atómica al guardar. Si otro dispositivo ya guardó, la app conserva el borrador y muestra las dos versiones. No existe un botón para sobrescribir sin comprobar la versión: descarga el borrador, abre la versión de la nube y vuelve a aplicar los cambios necesarios.

La comprobación abarca todo el perfil (movimientos, presupuestos, metas, listas y recurrencias). Esto también puede avisar si los dispositivos editaron registros distintos; es una protección conservadora para evitar pérdidas en las operaciones que actualizan varias listas a la vez.

## Sin conexión y respaldos

Después de una sesión con conexión, este navegador conserva una copia del perfil para consultar sin conexión. No se permiten cambios ni nuevas sesiones sin conexión. El navegador debe haber descargado la aplicación previamente para poder abrirla sin red. Los gráficos requieren que esté disponible Chart.js; el resto de la consulta funciona sin esa biblioteca.
>>>>>>> ab9b2374431f0d14b7652ccc0e0bdadfeca7cc01

La copia descargada contiene datos privados del perfil en el almacenamiento de este navegador. Al cerrar sesión se elimina su copia local. No uses una sesión abierta en un dispositivo compartido.

En **Herramientas → Listas y respaldos** puedes exportar JSON e importar respaldos de versiones anteriores. La importación de un archivo reemplaza el contenido del perfil después de confirmarlo y también comprueba conflictos.

**Importar datos de este navegador** combina los datos locales de la versión anterior con el perfil elegido, después de confirmarlo. Los originales locales no se borran. Si un movimiento con el mismo identificador tiene contenido diferente, se conserva una copia adicional.

## Activación del administrador

La primera activación requiere la clave privada de instalación y un PIN elegido por el propietario. La clave se generó en `.local/admin-setup.txt`, excluida de Git y del directorio publicado. El servidor solo tiene su huella SHA-256. La activación se consume cuando se crea `saeri27`; no permite restablecer un administrador existente.

=======

## Conflictos

Cada perfil tiene una versión que el servidor compara de forma atómica al guardar. Si otro dispositivo ya guardó, la app conserva el borrador y muestra las dos versiones. No existe un botón para sobrescribir sin comprobar la versión: descarga el borrador, abre la versión de la nube y vuelve a aplicar los cambios necesarios.

La comprobación abarca todo el perfil (movimientos, presupuestos, metas, listas y recurrencias). Esto también puede avisar si los dispositivos editaron registros distintos; es una protección conservadora para evitar pérdidas en las operaciones que actualizan varias listas a la vez.

## Sin conexión y respaldos

Después de una sesión con conexión, este navegador conserva una copia del perfil para consultar sin conexión. No se permiten cambios ni nuevas sesiones sin conexión. El navegador debe haber descargado la aplicación previamente para poder abrirla sin red. Los gráficos requieren que esté disponible Chart.js; el resto de la consulta funciona sin esa biblioteca.

La copia descargada contiene datos privados del perfil en el almacenamiento de este navegador. Al cerrar sesión se elimina su copia local. No uses una sesión abierta en un dispositivo compartido.

En **Herramientas → Listas y respaldos** puedes exportar JSON e importar respaldos de versiones anteriores. La importación de un archivo reemplaza el contenido del perfil después de confirmarlo y también comprueba conflictos.

**Importar datos de este navegador** combina los datos locales de la versión anterior con el perfil elegido, después de confirmarlo. Los originales locales no se borran. Si un movimiento con el mismo identificador tiene contenido diferente, se conserva una copia adicional.

## Activación del administrador

La primera activación requiere la clave privada de instalación y un PIN elegido por el propietario. La clave se generó en `.local/admin-setup.txt`, excluida de Git y del directorio publicado. El servidor solo tiene su huella SHA-256. La activación se consume cuando se crea `saeri27`; no permite restablecer un administrador existente.

>>>>>>> Stashed changes
No publiques ni compartas `.local/`, claves o archivos `.env`. Si el administrador olvida su PIN, la recuperación necesita una intervención del propietario del proyecto en Netlify; los usuarios normales lo recuperan mediante el administrador.

## Desarrollo y publicación

<<<<<<< Updated upstream
<<<<<<< HEAD
1. Prepara una carpeta con `index.html`, `extras.js`, `logo.svg` y `netlify.toml` de la raíz del repositorio.
2. Abre [Netlify Drop](https://app.netlify.com/drop) y arrastra esa carpeta al área de despliegue.
3. Abre la URL `*.netlify.app` asignada al proyecto.
=======
=======
>>>>>>> Stashed changes
Requiere Node.js 22.12 o posterior y npm.

```sh
npm ci
npm test
npm run build
```

`netlify.toml` publica únicamente `dist/`; el código del servidor, las pruebas y la clave de instalación no se sirven como archivos estáticos. Netlify instala `@netlify/database`, aprovisiona la base y aplica las migraciones de `netlify/database/migrations` antes de publicar. Las credenciales de Postgres se resuelven en el servidor y nunca se envían al navegador.

Conecta Netlify a `sofiaarg2025/ESmicost`, rama `main`. Los cambios se publican desde GitHub. GitHub Pages por sí solo no ejecuta el servidor; su enlace redirige a la aplicación de Netlify.

Se mantiene el plan Free. La base, las funciones, el tráfico y los despliegues consumen los créditos compartidos del equipo. No se contratan planes ni recargas automáticas; alcanzar el límite puede interrumpir el servicio hasta la renovación de créditos.

Las pruebas utilizan Postgres local compatible (PGlite) y un DOM de pruebas; verifican aislamiento, PIN, sesiones, conflictos simultáneos, persistencia entre sesiones, importación y consulta sin conexión sin utilizar datos de producción.
<<<<<<< Updated upstream
>>>>>>> ab9b2374431f0d14b7652ccc0e0bdadfeca7cc01
=======
>>>>>>> Stashed changes
