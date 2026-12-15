/* blkstudio — contenido editable.
   Todo lo que cuelga del perchero, la página de Trabajos, las fichas y las historias sale de acá.

   Para sumar una web:
     1) node tools/capturar.js https://laweb.com slug   (graba teléfono y escritorio en assets/work/)
     2) copiá el bloque que imprime y pegalo en BLK.work, en el orden en que querés que cuelgue.
   Si una web no tiene video, usá image: 'assets/work/slug.jpg' (vertical 9:16) y desk: 'assets/work/slug-desk.jpg'. */
(function () {
  const BLK = (window.BLK = window.BLK || {});

  BLK.config = {
    // WhatsApp con código de país, sin "+" ni espacios. Ej: '5491100000000'.
    // Si queda vacío, el brief se abre en WhatsApp para elegir a quién mandarlo.
    whatsapp: '',
    email: '',     // opcional
    // Formulario "Si no tenés miedo, apretá acá": los mensajes llegan a este mail (lo envía formsubmit.co).
    // La primera vez llega un mail de FormSubmit para activarlo ("Activate Form"); después te dan un
    // código que podés poner acá en lugar del mail, para que no quede a la vista en la web.
    form: 'bookings@sangre.ar',
    // Asunto de esos mails. Con la regla de tools/filtros-gmail-blkstudio.xml caen en la carpeta
    // "blkstudio" junto con todo lo que hable de web, diseño o marketing.
    formSubject: '[blkstudio]',
    instagram: '', // opcional, usuario sin @
    seconds: 3,    // cada cuánto avanza solo el perchero
  };

  // Lo que el cliente puede pedir (reemplaza a los "talles" del video)
  BLK.needs = [
    { k: 'landing', n: 'Landing', d: 'Una página para un lanzamiento, un evento o una campaña.' },
    { k: 'sitio', n: 'Sitio web', d: 'Tu web completa, rápida en el teléfono y fácil de editar.' },
    { k: 'tienda', n: 'Tienda online', d: 'Catálogo, carrito y pagos con la experiencia de tu marca.' },
    { k: 'app', n: 'App', d: 'Producto digital a medida: apps, paneles y herramientas.' },
    { k: 'marca', n: 'Identidad', d: 'Logo, sistema visual y piezas para que todo hable igual.' },
  ];

  /* Las webs, en el orden en que cuelgan.
     sample: true = proyecto de ejemplo (se marca como tal en la ficha). */
  BLK.work = [
    {
      id: 'sangre', name: 'Sangre', cat: 'Música', kind: 'Agencia de booking', need: 'sitio', url: 'https://sangre.ar',
      desc: 'Agencia de booking y management de música electrónica con base en Buenos Aires: roster de artistas y contacto para clubes y festivales de Latinoamérica y Europa.',
      services: ['Diseño web', 'Desarrollo'],
      video: 'assets/work/sangre.mp4', poster: 'assets/work/sangre.jpg',
      deskVideo: 'assets/work/sangre-desk.mp4', desk: 'assets/work/sangre-desk.jpg',
    },
    {
      id: 'laracasa', name: 'Lara Casa', cat: 'Moda', kind: 'Tienda online', need: 'tienda', url: 'https://laracasa.com',
      desc: 'Tienda online de botas, borcegos y sandalias para mujer y hombre, con cuotas sin interés y local propio.',
      services: ['E‑commerce', 'Diseño web'],
      video: 'assets/work/laracasa.mp4', poster: 'assets/work/laracasa.jpg',
      deskVideo: 'assets/work/laracasa-desk.mp4', desk: 'assets/work/laracasa-desk.jpg',
    },
    {
      id: 'theannwagners', name: 'The Ann Wagners', cat: 'Moda', kind: 'Tienda online', need: 'tienda', url: 'https://theannwagners.com',
      desc: 'Tienda online de la marca: colecciones, new in y compra con cuotas y envío a todo el país.',
      services: ['E‑commerce', 'Diseño web'],
      video: 'assets/work/theannwagners.mp4', poster: 'assets/work/theannwagners.jpg',
      deskVideo: 'assets/work/theannwagners-desk.mp4', desk: 'assets/work/theannwagners-desk.jpg',
    },
    {
      id: 'plantabaja', name: 'Planta Baja', cat: 'Inmobiliaria', kind: 'Sitio de propiedades', need: 'sitio', sample: true,
      desc: 'Buscador de propiedades por barrio, tipo y precio, destacadas de la semana y pedido de tasación.',
      services: ['Diseño web', 'Desarrollo', 'Buscador'],
      video: 'assets/work/plantabaja.mp4', poster: 'assets/work/plantabaja.jpg',
      deskVideo: 'assets/work/plantabaja-desk.mp4', desk: 'assets/work/plantabaja-desk.jpg', url: '',
    },
    {
      id: 'fresno', name: 'Fresno', cat: 'Muebles', kind: 'Tienda online', need: 'tienda', sample: true,
      desc: 'Tienda de muebles de autor: catálogo por madera y terminación, y pedidos a medida del taller.',
      services: ['E‑commerce', 'Diseño web', 'Identidad'],
      video: 'assets/work/fresno.mp4', poster: 'assets/work/fresno.jpg',
      deskVideo: 'assets/work/fresno-desk.mp4', desk: 'assets/work/fresno-desk.jpg', url: '',
    },
    {
      // La web daba error al grabarla: por ahora cuelga con su logo.
      // Cuando ande: node tools/capturar.js https://blkmarket.ar blkmarket, y cambiá image/desk por video/poster/deskVideo/desk.
      id: 'blkmarket', name: 'BLKMARKET', cat: 'Moda', kind: 'Marketplace', need: 'tienda', url: 'https://blkmarket.ar',
      desc: 'Marketplace de moda de segunda mano, vintage y custom: más de 150 marcas de diseño argentino para comprar y vender.',
      services: ['Producto', 'Diseño web', 'Desarrollo'],
      image: 'assets/work/blkmarket.jpg', poster: 'assets/work/blkmarket.jpg', desk: 'assets/work/blkmarket-desk.jpg',
    },
  ];

  /* Historias (los círculos de arriba). Cada una muestra webs: 3 segundos cada una.
     text: historias sin web, solo texto. */
  BLK.stories = [
    { id: 'musica', name: 'Música', work: ['sangre'] },
    { id: 'moda', name: 'Moda', work: ['laracasa', 'theannwagners', 'blkmarket'] },
    { id: 'tiendas', name: 'Tiendas', work: ['theannwagners', 'fresno', 'laracasa'] },
    { id: 'inmuebles', name: 'Inmuebles', work: ['plantabaja'] },
    { id: 'muebles', name: 'Muebles', work: ['fresno'] },
    {
      id: 'como', name: 'Proceso', text: [
        { t: 'Mirá las webs del perchero.', d: 'Cada pantalla es un proyecto. Tocala para verla en teléfono y en escritorio.' },
        { t: 'Sumá lo que te gusta a tu brief.', d: 'Elegí qué necesitás y usá esa web como referencia.' },
        { t: 'Mandalo y lo armamos juntos.', d: 'Se abre WhatsApp con tu brief listo. Ajustamos alcance, tiempos y presupuesto en una charla.' },
      ],
    },
  ];
})();
