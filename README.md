# Brujo Miguel Angel - Sitio Web

## Descripción

Sitio web profesional de Brujo Miguel Angel, especialista en trabajos esotéricos, amarres de amor, limpias espirituales y consultas místicas.

## Conversión AMP a HTML Puro

Este sitio web ha sido completamente convertido de AMP (Accelerated Mobile Pages) a HTML puro 100%, manteniendo toda la funcionalidad y diseño original.

### Cambios Realizados:

- ✅ Eliminación completa de elementos AMP
- ✅ Conversión de `<amp-img>` a `<img>` estándar
- ✅ Reemplazo de animaciones AMP con CSS y JavaScript nativo
- ✅ Actualización de selectores CSS
- ✅ Corrección de errores de sintaxis CSS
- ✅ Preservación total del contenido y funcionalidad

## Diseño móvil (2026)

El sitio está optimizado para leerse y usarse con una mano desde un teléfono de
360 px de ancho. Lo que cambió, y cómo comprobarlo:

- **Una sola columna y cero scroll lateral** desde 360 px. Los anchos fijos en
  píxeles se pasaron a `width: 100%` + `max-width`, y `html, body` llevan
  `overflow-x: hidden` como red de seguridad.
- **Tipografía y aire fluidos** con `clamp()`: no hay saltos entre el teléfono,
  la tablet y el escritorio. Escala en `assets/css/style.css` (bloque final,
  sección «DISEÑO MÓVIL»).
- **Colores en tokens** (`--fondo`, `--panel`, `--texto`, `--acento`,
  `--exito`, `--foco`…) declarados en `:root`, en vez de colores sueltos.
- **Carrusel**: alto con `clamp()` y `dvh`, puntos de 10 px con zona táctil de
  44 × 44 px, cambio deslizando el dedo, flechas del teclado y avance
  automático que se apaga si el sistema pide «reducir movimiento».
- **Imágenes**: todas llevan `width`/`height` (no saltan al cargar),
  `loading="lazy"` y `decoding="async"` salvo la primera del carrusel, y
  `srcset`/`sizes` con variantes WebP más livianas.
- **Áreas táctiles de 44 px** o más en botones, enlaces de acción y puntos del
  carrusel; foco visible para teclado y contraste AA sobre el fondo oscuro.
- **Barra de contacto fija** a todo el ancho, con `env(safe-area-inset-*)` para
  el notch y el gesto del iPhone.
- **Animaciones de 150–300 ms**, y `@media (prefers-reduced-motion: reduce)`
  apaga todo el movimiento.
- **Cajas con `border-box`** en todo el sitio. El HTML heredado de Blogger venía
  en `content-box`: un bloque con `width: 100%` y su propio `padding` medía
  389 px dentro de una pantalla de 360 y empujaba el contenido fuera del borde.
- **Barra superior pegada con el nombre del sitio** (`sticky`, 45 px, con
  `env(safe-area-inset-top)`). Es el `h1` de la página: el `h1` que traía el
  HTML original estaba dentro de la cabecera vieja, que quedaba oculta, así que
  la página no tenía título visible.
- **Todos los botones de contacto abren WhatsApp** (`wa.me`). Se quitó el kit
  externo de llamadas (`call-boton.js` y sus estilos) que convertía los enlaces
  en `tel:`; la barra fija de abajo deja un solo botón de WhatsApp a lo ancho,
  verde y animado (se queda quieto con «reducir movimiento»). La única llamada
  directa es el botón «Llamar» de la barra de arriba (`tel:+19498917311`).
- **Detalles táctiles**: destello dorado en vez del gris de Android al tocar,
  `scroll-margin-top` para que los enlaces internos no queden debajo de la barra
  pegada y `text-wrap: balance/pretty` para que los títulos no partan una palabra
  sola en el último renglón.

### Variantes de imagen (srcset)

Las versiones livianas se generan con ImageMagick y **no reemplazan** a los
originales:

```bash
bash scripts/variantes-movil.sh
```

Crea `*-480.webp`, `*-800.webp` y las miniaturas `*-160.webp` de los retratos
junto a cada original en `assets/images/`.

### Pruebas

```bash
npm test
```

Corre `tests/movil.test.mjs` (Node, sin dependencias): viewport, anchos,
columna única, tipos, imágenes, táctil, foco, movimiento y que no se haya
borrado ninguna imagen ni se haya roto el carrusel.

Las pruebas leen el CSS y el HTML, no un navegador. Para medir de verdad
(desbordes, áreas táctiles, alto de la barra pegada) se sirve el sitio y se abre
a 360, 390 y 768 px con un navegador headless:

```bash
python3 -m http.server 8080      # en la raíz del repo
# y con Playwright/Chrome apuntando a http://127.0.0.1:8080/index.html
```

Comprobado con esa medición: `scrollWidth` = ancho de pantalla (sin scroll
lateral) en los tres anchos, barra pegada de 45 px, botones de 48 px o más y
ningún elemento asomando fuera del borde derecho.

## Tecnologías

- HTML5 puro
- CSS3 con diseño responsivo
- JavaScript vanilla
- Compatible con todos los navegadores modernos

## Deployment

### Vercel (Recomendado)

1. Conecta este repositorio a Vercel
2. El deployment es automático - no requiere configuración adicional
3. El archivo `vercel.json` ya está configurado

### Desarrollo Local

```bash
# Instalar dependencias
npm install

# Ejecutar servidor de desarrollo
npm run dev
```

## Estructura del Proyecto

```
.
├── index.html          # Página principal
├── assets/
│   ├── css/style.css   # Hoja de estilos (el diseño móvil vive al final)
│   ├── js/             # platform.js y utilidades del sitio
│   └── images/         # Imágenes originales + variantes WebP del srcset
├── scripts/
│   └── variantes-movil.sh  # Genera las variantes WebP para móvil
├── tests/
│   └── movil.test.mjs  # Pruebas de aceptación del diseño móvil
├── package.json        # Configuración del proyecto
├── vercel.json         # Configuración de Vercel
└── README.md           # Este archivo
```

## Características

- 📱 **Totalmente Responsivo**: Optimizado para móviles, tablets y desktop
- ⚡ **Carga Rápida**: HTML puro sin dependencias pesadas
- 🎨 **Diseño Moderno**: Interfaz atractiva y profesional
- 💬 **Botones de contacto**: todos abren WhatsApp
- 🔍 **SEO Optimizado**: Meta tags y estructura semántica

## Contacto

Para consultas sobre el sitio web o servicios esotéricos, contacta a través de los botones de WhatsApp en el sitio.

---

**Nota**: Este sitio ha sido convertido profesionalmente de AMP a HTML puro, garantizando compatibilidad total y rendimiento óptimo.