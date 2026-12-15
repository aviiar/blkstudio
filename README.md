# blkstudio

Web de la agencia. La home es una sola pantalla: historias arriba, un perchero del que cuelgan
las webs del estudio (se arrastra, se balancea y pasa solo cada 3 segundos) y la frase
"If you can dream it, you can do it with Nacho Saenz." abajo.

La home nunca scrollea. Bajar o ir al costado con la rueda, el trackpad, el dedo o las flechas
del teclado solo pasa a la web siguiente del perchero (subir o ir a la izquierda, a la anterior).
Un gesto de trackpad con su inercia cuenta como una sola web. En el teléfono el perchero se
arrastra con el dedo desde cualquier parte de la home (menos la fila de historias, que se corre
sola), y cualquier arrastre de costado de más de 30px cambia de web. En pantallas bajas (teléfono acostado) el header se achica, la frase y
las flechas van en una fila y debajo de cada pieza queda solo el nombre.

Desde el menú se entra a **Trabajos** (cada web en una fila, con teléfono y escritorio),
**Servicios**, **Si no tenés miedo, apretá acá** (un formulario de contacto común, sin elegir
trabajos). Tocás una pantalla y se abre su ficha, con la web en teléfono y escritorio y el link a
la web en vivo. La bolsa del header ("presupuesto"), "Escribinos" y el final de la historia
"Proceso" llevan al mismo formulario.

El panel del brief (`#cart`) sigue en el código pero ya no se abre desde ningún lado.

HTML, CSS y JavaScript sin frameworks ni build: se sube tal cual a cualquier hosting estático
(Vercel, Netlify, GitHub Pages, Cloudflare Pages).

## Verla en tu compu

```bash
cd blkstudio
python3 -m http.server 8000
```

Abrí http://localhost:8000 (también funciona con `npx serve`).

## Qué editar

| Archivo | Para qué |
| --- | --- |
| `js/data.js` | Webs del perchero y de Trabajos, historias, servicios, WhatsApp, email, Instagram y segundos del avance automático. |
| `css/styles.css` | Colores (`--acc` es el rojo), tipografía y tamaños. |
| `index.html` | Textos fijos: frase de la home, títulos de las páginas, formulario de contacto, pie. |
| `assets/work/` | Videos y capturas de cada web. |
| `js/smoke.js` | Humo rojo que sigue al mouse (solo en compu). Colores en `PALETTE`; intensidad, tamaño y duración en `CFG`. |

Las páginas del menú son `#trabajos`, `#servicios` y `#contacto` (se pueden compartir con ese enlace;
`#proceso` lleva al contacto).

## Formulario de contacto y carpeta "blkstudio"

El formulario de "Si no tenés miedo, apretá acá" pide nombre, mail, marca (opcional) y mensaje, y lo
manda por mail con [FormSubmit](https://formsubmit.co), sin servidor propio.

1. En `js/data.js`, `form` es el mail donde llegan los mensajes (hoy: bookings@sangre.ar).
2. Mandá un mensaje de prueba desde la web publicada. A ese mail llega un correo de FormSubmit:
   tocá **Activate Form**. Desde ahí llegan todos los mensajes.
3. Opcional: FormSubmit te da un código; ponelo en `form` en lugar del mail para que no quede a la vista.

Llegan con el asunto `[blkstudio] Nuevo contacto: Nombre` (se cambia en `formSubject`), y al
responder le contestás directo a la persona.

Para que todo lo de la agencia caiga en la carpeta **blkstudio** (los mensajes del formulario y
cualquier mail con asunto de web, diseño, marketing, redes, branding, etc.):

- **Gmail:** ⚙ → Ver todos los ajustes → Filtros y direcciones bloqueadas → **Importar filtros** →
  elegí `tools/filtros-gmail-blkstudio.xml` → Abrir archivo → marcá "Aplicar los filtros nuevos a las
  conversaciones existentes" → **Crear filtros**. Los del formulario nunca van a spam; el resto del
  spam sigue en spam.
- **Outlook:** Configuración → Correo → Reglas → Nueva regla. Condición "El asunto incluye" con las
  palabras de abajo, acción "Mover a" la carpeta `blkstudio`.

Palabras: blkstudio, web, website, sitio web, página web, landing, tienda online, ecommerce,
e-commerce, app, diseño, design, desarrollo, developer, branding, logo, identidad visual, marketing,
mkt, redes sociales, community manager, SEO, publicidad, campaña, anuncios, ads.

## Sumar una web

Con la herramienta incluida (necesita Node, Playwright y ffmpeg):

```bash
npm i -D playwright
npx playwright install chromium
node tools/capturar.js https://laweb.com slug
```

Abre la web, la recorre de verdad y genera en `assets/work/`:

- `slug.mp4`: video vertical del teléfono, arranca arriba, baja y vuelve a subir (loop perfecto)
- `slug.jpg`: primer cuadro, se ve mientras carga
- `slug-desk.mp4` y `slug-desk.jpg`: lo mismo en escritorio, para la ficha y para Trabajos

Opciones útiles:

- `--luego https://laweb.com/coleccion`: muestra la portada un segundo y después baja por esa página
  (para portadas que ocupan una sola pantalla, como una tienda).
- `--ocultar ".popup, .chat-widget"`: esconde popups o burbujas de chat.
- `--bajar 3`: cuántas pantallas baja el video.

Después pegá en `BLK.work` (en `js/data.js`) el bloque que imprime la herramienta y completá nombre,
categoría y descripción. El orden de `BLK.work` es el orden del perchero.

Si preferís usar tu propio material: un video vertical sin audio (`video`) o una imagen 9:16 (`image`),
más el `poster` y la vista de escritorio (`deskVideo` o la imagen `desk`).

## WhatsApp

En `js/data.js` → `BLK.config.whatsapp` poné el número con código de país, sin `+` ni espacios
(ej. `5491100000000`). Si lo completás, aparece un link a WhatsApp en el pie de las páginas.
