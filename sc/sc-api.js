/* =============================================================
   Bienestar y felicidad — optimizada
   Solo llamadas de red. Nada de logica de flujo aqui.
   Las RPC son SECURITY DEFINER: la clave publica no da acceso a
   ninguna tabla, solo a estas cinco funciones.
   ============================================================= */

var SC_URL = 'https://sydzfwwiruxqaxojymdz.supabase.co';
var SC_KEY = 'sb_publishable_-ooEdkLOkFgPlHp4zhaqjQ_0cBVQJ3B';

function scRpc(nombre, cuerpo) {
  return fetch(SC_URL + '/rest/v1/rpc/' + nombre, {
    method: 'POST',
    headers: {
      'apikey': SC_KEY,
      'Authorization': 'Bearer ' + SC_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(cuerpo || {})
  }).then(function (r) {
    if (!r.ok) return r.text().then(function (t) { throw new Error(nombre + ': ' + r.status + ' ' + t); });
    return r.json();
  });
}

function scBanco()               { return scRpc('sc_banco', { p_version: 1 }); }
function scAbrir(token)          { return scRpc('sc_abrir', { p_token: token }); }
function scGuardar(token, resp)  { return scRpc('sc_guardar', { p_token: token, p_respuestas: resp }); }
function scFinalizar(token)      { return scRpc('sc_finalizar', { p_token: token }); }
function scResultado(token)      { return scRpc('sc_resultado', { p_token: token }); }
