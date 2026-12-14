# ES-finanzas

Aplicación de finanzas personales con perfiles privados, usuario y PIN de 6 dígitos. Se publica en https://es-micost.netlify.app/ y utiliza Netlify Database (Postgres) y Netlify Functions.

El botón ☀️/🌙 junto al perfil permite alternar entre tema claro y oscuro. La elección se recuerda en este dispositivo y también se puede cambiar desde la pantalla de acceso.

## Datos y acceso

- Cada usuario solo puede leer y modificar su propio perfil. El servidor determina el propietario a partir de la sesión; el navegador no elige otro usuario.
- Solo `saeri27`, el administrador, puede crear usuarios y restablecer sus PIN. Los perfiles nuevos y los PIN restablecidos requieren elegir un PIN personal al ingresar.
- Los PIN se guardan como hashes scrypt con sal aleatoria. Las sesiones utilizan cookies Secure, HttpOnly y SameSite=Strict; caducan a los siete días. Cambiar o restablecer un PIN invalida las sesiones anteriores. Los intentos de acceso están limitados en el servidor.
- Los datos se guardan en la base central y se consultan al abrir o actualizar la app. Al volver a la pestaña se comprueban cambios, salvo que haya un formulario en edición.
- El mensaje **Guardado en la nube** confirma la escritura. Ante un error de conexión no se anuncia un guardado confirmado.

## Conflictos

Cada perfil tiene una versión que el servidor compara de forma atómica al guardar. Si otro dispositivo ya guardó, la app conserva el borrador y muestra las dos versiones. No existe un botón para sobrescribir sin comprobar la versión: descarga el borrador, abre la versión de la nube y vuelve a aplicar los cambios necesarios.

La comprobación abarca todo el perfil (movimientos, presupuestos, metas, listas y recurrencias). Esto también puede avisar si los dispositivos editaron registros distintos; es una protección conservadora para evitar pérdidas en las operaciones que actualizan varias listas a la vez.

## Tarjetas y vencimientos

Cada perfil tiene sus propias tarjetas de crédito o virtuales, identificadas por nombre y últimos cuatro dígitos. No se guardan números completos, códigos de seguridad ni claves bancarias.

- Registra días de cierre y vencimiento (1 a 31). Los meses cortos usan su último día. Una compra posterior al cierre pasa al ciclo siguiente; puedes corregir el primer vencimiento sugerido para que coincida con tu resumen real.
- Las compras incluyen un importe total final y de 1 a 120 cuotas. Los centavos se reparten sin alterar el total. Cambiar el calendario de una tarjeta no modifica las cuotas ya creadas.
- Las compras generan deuda, sin sumar un gasto al balance. Registrar un pago parcial o total aplica el importe a las cuotas más antiguas y crea exactamente un gasto asociado. No se permite pagar más que el saldo pendiente.
- Los registros de pago se gestionan desde esta sección. Anular un registro restaura el saldo y elimina su gasto asociado; no realiza ni anula operaciones bancarias. Las compras con pagos aplicados no se pueden quitar hasta anular esos registros.
- El mes elegido muestra cuotas, pagos aplicados y saldos. Los avisos aparecen en la sección y en el resumen; la anticipación se puede cambiar de 0 a 90 días. Los vencidos se muestran siempre. No se envían avisos fuera de la aplicación.
- Puedes archivar tarjetas para dejar de registrar nuevas compras, conservando sus saldos e historial. Los pagos siguen disponibles para las archivadas.

Tarjetas, compras y pagos se incluyen en los respaldos y en el control de conflictos del perfil. Los importes usan la moneda elegida en la aplicación; cambiarla no convierte los importes existentes.

## Sin conexión y respaldos

Después de una sesión con conexión, este navegador conserva una copia del perfil para consultar sin conexión. No se permiten cambios ni nuevas sesiones sin conexión. El navegador debe haber descargado la aplicación previamente para poder abrirla sin red. Los gráficos requieren que esté disponible Chart.js; el resto de la consulta funciona sin esa biblioteca.

La copia descargada contiene datos privados del perfil en el almacenamiento de este navegador. Al cerrar sesión se elimina su copia local. No uses una sesión abierta en un dispositivo compartido.

En **Herramientas → Listas y respaldos** puedes exportar JSON e importar respaldos de versiones anteriores. La importación de un archivo reemplaza el contenido del perfil después de confirmarlo y también comprueba conflictos.

**Importar datos de este navegador** combina los datos locales de la versión anterior con el perfil elegido, después de confirmarlo. Los originales locales no se borran. Si un movimiento con el mismo identificador tiene contenido diferente, se conserva una copia adicional.

## Activación del administrador

La primera activación requiere la clave privada de instalación y un PIN elegido por el propietario. La clave se generó en `.local/admin-setup.txt`, excluida de Git y del directorio publicado. El servidor solo tiene su huella SHA-256. La activación se consume cuando se crea `saeri27`; no permite restablecer un administrador existente.

No publiques ni compartas `.local/`, claves o archivos `.env`. Si el administrador olvida su PIN, la recuperación necesita una intervención del propietario del proyecto en Netlify; los usuarios normales lo recuperan mediante el administrador.

## Desarrollo y publicación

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
