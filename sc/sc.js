/* =============================================================
   Bienestar y felicidad — optimizada. Flujo y render.

   Se entra SOLO con ?t=<token>, que sale de la app del cliente.
   Sin token la pagina no ofrece nada: no hay forma de empezar
   una evaluacion desde aqui.

   El frontend NO sabe puntuar. No conoce los cortes ni los niveles:
   manda el tramo elegido y el backend decide. Si algun dia se mueve
   un corte, esta pagina no se entera.
   ============================================================= */

var S = {
  token: null,
  banco: [],        // todos los items que le tocan a este perro, en orden
  i: 0,             // item actual
  resp: {},         // { 'F1.1': { principal: 0, analitica: 1 } }
  ctx: {},          // { cachorro, anciano, otros_perros }
  perro: {},
  bloqueVisto: {}   // bloques cuya portada ya se mostro
};

/* Vocabulario de cliente. Aqui NUNCA aparecen las palabras de EDUCAN. */
var BLOQUES = {
  descarte:  { num: '',    tit: 'Para empezar',  txt: 'Tres preguntas cortas antes de entrar en materia.' },
  fisica:    { num: 'Uno', tit: 'El cuerpo',     txt: 'Como esta de salud, de sentidos, de comida y de casa.' },
  emocional: { num: 'Dos', tit: 'Las emociones', txt: 'Como lleva la espera, los sustos y el dia a dia.' },
  social:    { num: 'Tres',tit: 'La convivencia',txt: 'Como se entiende con vosotros y con otros perros.' },
  cognitiva: { num: 'Cuatro', tit: 'La cabeza',  txt: 'Que resuelve, que explora y como vive su casa.' }
};

/* ---------------------------------------------------------- utilidades */
function $(id) { return document.getElementById(id); }
function ver(id) {
  var vs = document.querySelectorAll('.sc-view');
  for (var i = 0; i < vs.length; i++) vs[i].classList.add('oculto');
  $(id).classList.remove('oculto');
  window.scrollTo(0, 0);
}
function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* ---------------------------------------------------------- arranque */
function scInit() {
  var params = new URLSearchParams(window.location.search);
  S.token = (params.get('t') || '').trim();

  if (!S.token) { ver('sc-sinllave'); return; }

  Promise.all([scAbrir(S.token), scBanco()])
    .then(function (r) {
      var a = r[0], banco = r[1];
      if (a && a.error) {
        $('sc-sinllave-motivo').textContent =
          a.error === 'token_caducado'
            ? 'Este enlace ha caducado. Abrelo otra vez desde tu app.'
            : '';
        ver('sc-sinllave');
        return;
      }
      S.perro = a.perro || {};
      S.ctx   = a.contexto || {};
      S.resp  = a.respuestas || {};
      S.banco = filtrar(banco);
      montarPortada();
      ver('sc-portada');
    })
    .catch(function (e) {
      console.error(e);
      $('sc-sinllave-motivo').textContent = 'No hemos podido cargar la medicion. Prueba en un rato.';
      ver('sc-sinllave');
    });
}

/* Quita los items que no le tocan a este perro.
   El servidor manda el banco entero; el recorte es local y no afecta
   al calculo: un item que no se responde no hunde su area. */
function filtrar(banco) {
  return banco.filter(function (it) {
    var c = it.condicional;
    if (!c) return true;
    if (c.no_si === 'cachorro' && S.ctx.cachorro) return false;
    return true;
  });
}

/* ---------------------------------------------------------- portada */
function montarPortada() {
  var n = S.perro.nombre || 'tu perro';
  $('sc-portada-claim').textContent = 'Pinta el mural de ' + n;
  $('sc-portada-meta').textContent = S.banco.length + ' preguntas · 10 min';
  if (S.perro.foto_url) {
    $('sc-portada-foto').innerHTML =
      '<img class="sc-foto" src="' + esc(S.perro.foto_url) + '" alt="">';
  }
  $('sc-empezar').onclick = function () { S.i = 0; irA(0); };
  $('sc-bloque-seguir').onclick = function () { pintarPregunta(); };
  $('sc-atras').onclick = atras;
  $('sc-siguiente').onclick = siguiente;
}

/* ---------------------------------------------------------- navegacion */
function irA(i) {
  if (i >= S.banco.length) { terminar(); return; }
  S.i = i;
  var b = S.banco[i].bloque;
  if (!S.bloqueVisto[b]) {
    S.bloqueVisto[b] = true;
    var d = BLOQUES[b] || { num: '', tit: '', txt: '' };
    $('sc-bloque-num').textContent = d.num;
    $('sc-bloque-tit').textContent = d.tit;
    $('sc-bloque-txt').textContent = d.txt;
    ver('sc-bloque');
    return;
  }
  pintarPregunta();
}

function atras() {
  if (S.i === 0) { ver('sc-portada'); return; }
  S.i--;
  pintarPregunta();
}

function siguiente() {
  var it = S.banco[S.i];
  var paquete = {};
  paquete[it.codigo] = S.resp[it.codigo] || {};

  /* E4.1 se autocompleta con lo que ya dijo en D.2: no se pregunta dos veces. */
  var sig = S.banco[S.i + 1];
  if (sig && sig.autocompleta_de) {
    var de = sig.autocompleta_de;
    var origen = S.resp[de.item];
    if (origen && origen[de.campo] != null && !S.resp[sig.codigo]) {
      S.resp[sig.codigo] = { principal: origen[de.campo] };
      paquete[sig.codigo] = S.resp[sig.codigo];
    }
  }

  $('sc-siguiente').disabled = true;
  scGuardar(S.token, paquete)
    .then(function (r) {
      if (r && r.parar) { ver('sc-parada'); return; }
      var salto = (sig && S.resp[sig.codigo] && sig.autocompleta_de) ? 2 : 1;
      irA(S.i + salto);
    })
    .catch(function (e) { console.error(e); irA(S.i + 1); })
    .then(function () { $('sc-siguiente').disabled = false; });
}

/* ---------------------------------------------------------- pregunta */
function pintarPregunta() {
  var it = S.banco[S.i];
  ver('sc-pregunta');

  $('sc-prog-act').textContent = String(S.i + 1);
  $('sc-prog-tot').textContent = String(S.banco.length);
  $('sc-prog-fill').style.width = ((S.i) / S.banco.length * 100) + '%';

  $('sc-q-enunciado').textContent = textoEnunciado(it);
  var ay = $('sc-q-ayuda');
  if (it.ayuda) { ay.textContent = it.ayuda; ay.classList.remove('oculto'); }
  else ay.classList.add('oculto');

  $('sc-campos').innerHTML = it.campos.map(campoHTML.bind(null, it)).join('');
  cablear(it);
  aplicarDependencias(it);
  revisar(it);
}

/* Si el perro vive solo con personas, las preguntas de roces hablan de personas. */
function textoEnunciado(it) {
  var t = it.enunciado;
  var c = it.condicional;
  if (c && c.reformula_si === 'sin_otros_perros' && !S.ctx.otros_perros) {
    t = t.replace('con alguien cerca', 'con vosotros cerca')
         .replace('de tension en casa', 'de tension en casa entre el y vosotros');
  }
  return t;
}

function campoHTML(it, c) {
  var val = (S.resp[it.codigo] || {})[c.clave];
  var h = '<div class="sc-campo" data-campo="' + esc(c.clave) + '">';
  if (c.enunciado) h += '<div class="sc-campo-lbl">' + esc(c.enunciado) + '</div>';

  if (c.tipo === 'texto') {
    h += '<input type="text" class="sc-input" data-c="' + esc(c.clave) + '" ' +
         'value="' + esc(val || '') + '" maxlength="120" autocomplete="off">';
  } else if (c.tipo === 'multiple') {
    h += '<div class="sc-ops">' + c.opciones.map(function (o) {
      var on = Array.isArray(val) && val.indexOf(o.tramo) !== -1;
      return '<button type="button" class="sc-op' + (on ? ' on' : '') + '" ' +
             'data-c="' + esc(c.clave) + '" data-t="' + o.tramo + '" data-multi="1">' +
             esc(o.etiqueta) + '</button>';
    }).join('') + '</div>';
  } else {
    h += '<div class="sc-ops">' + c.opciones.map(function (o) {
      var on = val === o.tramo;
      return '<button type="button" class="sc-op' + (on ? ' on' : '') + '" ' +
             'data-c="' + esc(c.clave) + '" data-t="' + o.tramo + '">' +
             esc(o.etiqueta) + '</button>';
    }).join('') + '</div>';
  }
  return h + '</div>';
}

function cablear(it) {
  var cont = $('sc-campos');
  var ops = cont.querySelectorAll('.sc-op');
  for (var i = 0; i < ops.length; i++) {
    ops[i].onclick = function () {
      var clave = this.dataset.c, tramo = parseInt(this.dataset.t, 10);
      var campo = buscarCampo(it, clave);
      S.resp[it.codigo] = S.resp[it.codigo] || {};

      if (this.dataset.multi) {
        var arr = S.resp[it.codigo][clave];
        if (!Array.isArray(arr)) arr = [];
        var ultimo = campo.opciones[campo.opciones.length - 1].tramo;
        if (tramo === ultimo) {
          /* "Nada de esto" / "En ninguno": excluye a las demas */
          arr = (arr.length === 1 && arr[0] === ultimo) ? [] : [ultimo];
        } else {
          arr = arr.filter(function (x) { return x !== ultimo; });
          var p = arr.indexOf(tramo);
          if (p === -1) arr.push(tramo); else arr.splice(p, 1);
        }
        S.resp[it.codigo][clave] = arr;
      } else {
        S.resp[it.codigo][clave] = tramo;
      }
      repintarCampo(it, clave);
      aplicarDependencias(it);
      revisar(it);
    };
  }
  var ins = cont.querySelectorAll('.sc-input');
  for (var j = 0; j < ins.length; j++) {
    ins[j].oninput = function () {
      S.resp[it.codigo] = S.resp[it.codigo] || {};
      S.resp[it.codigo][this.dataset.c] = this.value;
    };
  }
}

function buscarCampo(it, clave) {
  for (var i = 0; i < it.campos.length; i++) if (it.campos[i].clave === clave) return it.campos[i];
  return null;
}

function repintarCampo(it, clave) {
  var val = (S.resp[it.codigo] || {})[clave];
  var ops = $('sc-campos').querySelectorAll('.sc-op[data-c="' + clave + '"]');
  for (var i = 0; i < ops.length; i++) {
    var t = parseInt(ops[i].dataset.t, 10);
    var on = Array.isArray(val) ? val.indexOf(t) !== -1 : val === t;
    ops[i].classList.toggle('on', on);
  }
}

/* Items con un campo "tiene" (si/no): el resto solo aparece si contesto que si. */
function aplicarDependencias(it) {
  var tiene = buscarCampo(it, 'tiene');
  if (!tiene) return;
  var v = (S.resp[it.codigo] || {}).tiene;
  var mostrar = (v === 0); /* 0 = Si */
  var cajas = $('sc-campos').querySelectorAll('.sc-campo');
  for (var i = 0; i < cajas.length; i++) {
    if (cajas[i].dataset.campo === 'tiene') continue;
    cajas[i].classList.toggle('oculto', !mostrar);
  }
}

/* Siguiente se enciende cuando estan los campos de opciones visibles.
   Los de texto son aclaraciones: nunca bloquean. */
function revisar(it) {
  var r = S.resp[it.codigo] || {};
  var falta = false;
  for (var i = 0; i < it.campos.length; i++) {
    var c = it.campos[i];
    if (c.tipo === 'texto') continue;
    var caja = $('sc-campos').querySelector('.sc-campo[data-campo="' + c.clave + '"]');
    if (caja && caja.classList.contains('oculto')) continue;
    var v = r[c.clave];
    if (v == null || (Array.isArray(v) && v.length === 0)) falta = true;
  }
  $('sc-siguiente').disabled = falta;
}

/* ---------------------------------------------------------- final */
function terminar() {
  ver('sc-cargando');
  scFinalizar(S.token)
    .then(function (f) {
      if (f && f.estado === 'detenida') { ver('sc-parada'); return null; }
      return scResultado(S.token);
    })
    .then(function (res) { if (res) pintarMuro(res); })
    .catch(function (e) { console.error(e); ver('sc-parada'); });
}
