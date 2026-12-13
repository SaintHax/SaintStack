# SaintStack

Proyecto web completo con interfaz nueva y motor de apilado escrito en JavaScript. Incluye controles táctiles, teclado, estilos de torre, diamantes obtenidos jugando, sonido, récord y progreso local.

## Probar

Con Node.js instalado, ejecuta `npm start` y abre http://localhost:8080. No necesita instalar dependencias.

## Publicar en GitHub Pages

1. Crea un repositorio y sube el contenido de esta carpeta a su raíz. Debe quedar `index.html` junto a `styles.css`, `game.js` y `assets`.
2. En Settings → Pages, selecciona Deploy from a branch.
3. Selecciona la rama `main`, la carpeta `/ (root)` y guarda.
4. Abre la dirección que indique GitHub Pages cuando termine el despliegue.

Los recursos usan rutas relativas y funcionan dentro de la subcarpeta de un repositorio. La publicación no requiere compilación. [Documentación de GitHub Pages](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)

## Móvil y modo sin conexión

La interfaz se adapta a Android, iPhone, iPad y ordenador, en vertical y horizontal. En Android se puede instalar desde el navegador compatible. En iPhone o iPad, abre la web en Safari y usa Compartir → Añadir a pantalla de inicio. El navegador decide qué opciones de instalación ofrece. [Instalación de aplicaciones web](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps/Guides/Making_PWAs_installable)

El service worker guarda los archivos tras la primera carga completa por HTTPS o localhost. Después permite jugar sin conexión. Los puntos, diamantes y estilos se guardan por navegador y dispositivo. Al borrar los datos del sitio se pierde ese progreso.

Para publicar una actualización, cambia el identificador de caché en `sw.js`. La actualización se activa cuando se cierran las pestañas de la versión anterior.

## Archivos

- `index.html` contiene las pantallas y controles accesibles.
- `styles.css` define la estética SaintStack y la adaptación a pantallas.
- `game.js` contiene el motor, los controles y el progreso.
- `assets/` contiene el logo transparente y los iconos locales.
- `manifest.webmanifest` y `sw.js` permiten la instalación y el uso sin conexión.
- `server.cjs` permite probar el proyecto en local.

El logo de SaintStack es una imagen nueva generada para este proyecto. La estética utiliza como referencia los archivos de referencia facilitados por el solicitante. Esta carpeta contiene una nueva implementación del juego y usa su propio almacenamiento, independiente del launcher anterior.

## Verificación

Probado en Chromium con tamaños 1200×850, 390×844, 320×568 y 844×390. La prueba incluye apilado, puntuación, diamantes, final de partida, tienda, persistencia, entrada táctil emulada y recarga sin conexión. La comprobación de dispositivos físicos Android y Safari en iOS queda pendiente.
