/* =============================================================
   El muro.

   Cada area del test es una COLUMNA vertical. La altura dice cuanto
   llevamos en esa area: nada, media pared, o hasta arriba. Lo pintado
   revela la foto del perro; lo que no, deja la pared a la vista.

   Que quede incompleto es el mensaje, no un defecto: las columnas
   cortas son por donde hay que trabajar.

   Los porcentajes vienen del backend y no se tocan aqui.
   ============================================================= */

var MURO = {
  /* Zona pintable dentro de muro.webp, en fraccion de la imagen */
  area: { x: 0.085, y: 0.10, w: 0.83, h: 0.67 },
  /* Las cuatro poses no estan dibujadas al mismo tamano dentro de su
     lienzo de 1254: la de rodillo alto es bastante mas pequena. Sin esto
     el perro pega un salto de tamano cada vez que cambia de pose. */
  escala: { alto: 1.22, medio: 1.00, bajo: 1.00, moja: 1.02 },
  img: {},
  recortes: null,
  franjas: [],
  avance: [],      /* 0..1 por columna: cuanto lleva pintado de su altura */
  pose: 'moja',
  perroX: 0,
  mirando: false,   /* al final se aparta y se queda mirando el mural */
  animando: false
};

function cargarImg(src) {
  return new Promise(function (ok, mal) {
    var i = new Image();
    i.onload = function () { ok(i); };
    i.onerror = function () { mal(new Error('no carga ' + src)); };
    i.src = src;
  });
}

/* ---------------------------------------------------------- entrada */
function pintarMuro(res) {
  var franjas = res.franjas || [];
  $('sc-muro-nombre').textContent = (res.perro && res.perro.nombre) || '';

  var arriba = franjas.filter(function (f) { return f.pintado === 100; }).length;
  $('sc-muro-pie').textContent =
    arriba + ' de ' + franjas.length + ' areas estan pintadas hasta arriba. ' +
    'Las que quedan a medias o en blanco son por donde vamos a empezar.';
  $('sc-leyenda').innerHTML = leyendaHTML(franjas);

  MURO.franjas = franjas;
  MURO.avance = franjas.map(function () { return 0; });

  var foto = (res.perro && res.perro.foto_url) ? res.perro.foto_url : 'img/logo.webp';

  Promise.all([
    cargarImg('img/muro.webp'),
    cargarImg('img/perro-alto.webp'),
    cargarImg('img/perro-medio.webp'),
    cargarImg('img/perro-bajo.webp'),
    cargarImg('img/perro-moja.webp'),
    cargarImg(foto).catch(function () { return cargarImg('img/logo.webp'); }),
    fetch('img/sprites.json').then(function (r) { return r.json(); })
  ]).then(function (r) {
    MURO.img = { muro: r[0], alto: r[1], medio: r[2], bajo: r[3], moja: r[4], foto: r[5] };
    MURO.recortes = r[6];
    /* Primero se muestra la pantalla y despues se dibuja: dentro de una
       seccion oculta el canvas mide cero y no se pinta nada. */
    ver('sc-muro');
    window.addEventListener('resize', dibujar);
    requestAnimationFrame(function () { arrancar(); });
  }).catch(function (e) {
    console.error(e);
    ver('sc-muro');
    $('sc-canvas').parentNode.classList.add('oculto');
  });
}

function leyendaHTML(franjas) {
  var grupos = [];
  franjas.forEach(function (f) {
    var g = grupos.filter(function (x) { return x.nombre === f.grupo; })[0];
    if (!g) { g = { nombre: f.grupo, color: f.color, items: [] }; grupos.push(g); }
    g.items.push(f);
  });
  return grupos.map(function (g) {
    return '<div class="sc-leg-grupo">' +
      '<div class="sc-leg-tit" style="color:' + esc(g.color) + '">' + esc(g.nombre) + '</div>' +
      '<div class="sc-leg-items">' + g.items.map(function (f) {
        var cl = f.pintado === 100 ? 'full' : (f.pintado === 50 ? 'half' : 'none');
        return '<span class="sc-leg-item ' + cl + '">' +
               '<i style="background:' + esc(f.color) + '"></i>' + esc(f.nombre) + '</span>';
      }).join('') + '</div></div>';
  }).join('');
}

/* ---------------------------------------------------------- animacion */
function arrancar() {
  var quieto = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (quieto) {
    MURO.avance = MURO.franjas.map(function () { return 1; });
    MURO.pose = 'medio';
    MURO.mirando = true;
    dibujar();
    return;
  }
  /* Guion: antes de cada grupo moja el rodillo, y despues pinta sus columnas
     una a una. Se reproduce UNA vez; no hay bucle. */
  var pasos = [];
  var grupoAnterior = null;
  MURO.franjas.forEach(function (f, i) {
    if (f.grupo !== grupoAnterior) { pasos.push({ tipo: 'moja', i: i, ms: 520 }); grupoAnterior = f.grupo; }
    pasos.push({ tipo: 'pinta', i: i, ms: f.pintado > 0 ? 300 : 150 });
  });
  pasos.push({ tipo: 'fin', i: MURO.franjas.length - 1, ms: 700 });

  var k = 0, t0 = null;
  MURO.animando = true;
  function frame(t) {
    if (t0 === null) t0 = t;
    var paso = pasos[k];
    var p = Math.min(1, (t - t0) / paso.ms);
    MURO.perroX = paso.i;

    if (paso.tipo === 'moja') {
      MURO.pose = 'moja';
    } else if (paso.tipo === 'pinta') {
      var f = MURO.franjas[paso.i];
      MURO.pose = f.pintado === 100 ? 'alto' : (f.pintado === 50 ? 'medio' : 'bajo');
      MURO.avance[paso.i] = p * p * (3 - 2 * p);   /* arranque y frenada suaves */
    } else {
      /* Se aparta a un lado, se da la vuelta y se queda mirando lo que pinto.
         No desaparece: el mural es de los dos. */
      MURO.pose = 'medio';
      MURO.mirando = true;
    }

    dibujar();
    if (p >= 1) { k++; t0 = null; if (k >= pasos.length) { MURO.animando = false; return; } }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/* ---------------------------------------------------------- dibujo */
function dibujar() {
  var cv = $('sc-canvas'), muro = MURO.img.muro;
  if (!cv || !muro) return;

  var caja = cv.parentNode.getBoundingClientRect();
  var dpr = Math.min(2, window.devicePixelRatio || 1);
  var W = Math.max(1, Math.round(caja.width));
  var H = Math.round(W * muro.height / muro.width);

  cv.style.width = W + 'px'; cv.style.height = H + 'px';
  cv.width = W * dpr; cv.height = H * dpr;

  var g = cv.getContext('2d');
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, W, H);
  g.drawImage(muro, 0, 0, W, H);

  var ax = MURO.area.x * W, ay = MURO.area.y * H;
  var aw = MURO.area.w * W, ah = MURO.area.h * H;
  var n = MURO.franjas.length;
  if (!n) return;
  var cw = aw / n;

  /* La foto se encaja una sola vez para todas las columnas: si cada una
     tuviera su recorte, no seria el mismo perro. Anclada hacia arriba,
     que es donde suele estar la cabeza en una foto de movil. */
  var foto = MURO.img.foto;
  var r = Math.max(aw / foto.width, ah / foto.height);
  var fw = foto.width * r, fh = foto.height * r;
  var fx = ax + (aw - fw) / 2, fy = ay - (fh - ah) * 0.18;

  for (var i = 0; i < n; i++) {
    var alturaFinal = ah * (MURO.franjas[i].pintado / 100);
    var ch = alturaFinal * MURO.avance[i];
    if (ch <= 1) continue;
    pintarColumna(g, ax + i * cw, ay, cw, ah, ch, i, MURO.franjas[i].color, foto, fx, fy, fw, fh);
  }

  if (MURO.pose) dibujarPerro(g, W, H, ax, ay, aw, ah, cw);
}

/* Una columna. Nada de rectangulo limpio: borde de arriba irregular,
   vetas del rodillo y algun goteo. Tiene que parecer pintada a mano. */
function pintarColumna(g, x, ay, cw, ah, ch, idx, color, foto, fx, fy, fw, fh) {
  var top = ay + ah - ch;
  var amp = Math.max(1.5, cw * 0.10);
  var rnd = sembrar(idx * 97 + 13);

  g.save();
  g.beginPath();
  g.moveTo(x, ay + ah);
  g.lineTo(x, top + (rnd() - 0.5) * amp);
  var pasos = 4;
  for (var s = 1; s <= pasos; s++) {
    var px = x + cw * (s / pasos);
    var py = top + (rnd() - 0.5) * amp * 2;
    g.lineTo(px, py);
  }
  g.lineTo(x + cw, ay + ah);
  g.closePath();
  g.clip();

  g.drawImage(foto, fx, fy, fw, fh);

  /* mano de color del area: la pintura tine la foto, no la tapa */
  g.globalAlpha = 0.20;
  g.fillStyle = color;
  g.fillRect(x, top - amp, cw, ch + amp);

  /* vetas verticales del rodillo */
  g.globalAlpha = 0.10;
  g.fillStyle = '#FFF8E7';
  for (var v = 0; v < 3; v++) {
    var vx = x + cw * (0.15 + 0.3 * v) + (rnd() - 0.5) * cw * 0.1;
    g.fillRect(vx, top, Math.max(1, cw * 0.06), ch);
  }
  g.globalAlpha = 1;
  g.restore();

  /* goteo: una gota cuelga por debajo del borde */
  if (ch > ah * 0.12 && rnd() > 0.45) {
    var gx = x + cw * (0.25 + rnd() * 0.5);
    var gl = ah * (0.02 + rnd() * 0.03);
    g.save();
    g.globalAlpha = 0.5;
    g.strokeStyle = color;
    g.lineWidth = Math.max(1.2, cw * 0.07);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(gx, top + amp);
    g.lineTo(gx, top + amp + gl);
    g.stroke();
    g.restore();
  }
}

/* Generador estable: la misma columna tiene siempre el mismo borde,
   asi no "tiembla" al redibujar ni al girar el movil. */
function sembrar(s) {
  var x = s;
  return function () {
    x = (x * 1103515245 + 12345) & 0x7fffffff;
    return x / 0x7fffffff;
  };
}

/* El perro, anclado por el centro inferior de su lienzo completo, con la
   correccion de escala por pose. */
function dibujarPerro(g, W, H, ax, ay, aw, ah, cw) {
  var im = MURO.img[MURO.pose];
  var rec = MURO.recortes && MURO.recortes[nombreSprite(MURO.pose)];
  if (!im || !rec) return;

  /* Al terminar da un paso atras: mas pequeno y un poco mas abajo, que es
     como se ve alguien que se aleja para mirar su obra. */
  var retrato = MURO.mirando;
  var lado = ah * 0.62 * (MURO.escala[MURO.pose] || 1) * (retrato ? 0.74 : 1);
  var cx = retrato ? (ax + aw - cw * 0.2) : (ax + (MURO.perroX + 0.5) * cw);
  /* Los pies van sobre las baldosas, no sobre el zocalo: esta delante del
     muro, no dentro de el. */
  var suelo = ay + ah + H * (retrato ? 0.135 : 0.118);

  var bx = cx - lado / 2, by = suelo - lado;

  g.save();
  g.globalAlpha = 0.9;
  if (retrato) {
    /* volteado: mira hacia el mural, no hacia afuera */
    g.translate(cx, 0);
    g.scale(-1, 1);
    g.translate(-cx, 0);
  }
  g.drawImage(im,
    bx + rec.crop.left * lado, by + rec.crop.top * lado,
    rec.crop.width * lado, rec.crop.height * lado);
  g.restore();
}

function nombreSprite(p) {
  return p === 'moja' ? 'perro-moja' : ('perro-' + p);
}
