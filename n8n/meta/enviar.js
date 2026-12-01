// Conversoes da Meta pela API: a cada 15 min manda para a Meta quem ficou com o teste ONLINE e quem COMPROU (inclusive quem voltou depois).
// So entra quem aceitou os cookies no site (tem registro em meta_identidades).
const seg = {}; for (const i of $('Ler segredos').all()) if (i.json && i.json.chave) seg[i.json.chave] = i.json.valor;
const token = String(seg.meta_capi_token || '').trim(); if (token.length < 20) return [];
const testeCode = String(seg.meta_test_event_code || '').trim();
const PIXEL = '1088847870879372', SITE = 'https://www.netliss.com/';
function sha256(txt) {
  const s = unescape(encodeURIComponent(txt)); const K = [], H = []; let n = 2, c = 0;
  const frac = x => ((x - Math.floor(x)) * 4294967296) | 0;
  while (c < 64) { let p = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { p = false; break; } if (p) { if (c < 8) H[c] = frac(Math.pow(n, 1 / 2)); K[c] = frac(Math.pow(n, 1 / 3)); c++; } n++; }
  const w = []; const L = s.length * 8; const bytes = []; for (let i = 0; i < s.length; i++) bytes.push(s.charCodeAt(i));
  bytes.push(0x80); while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (L >>> (i * 8)) & 255);
  const r = (x, k) => (x >>> k) | (x << (32 - k));
  for (let o = 0; o < bytes.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
    for (let i = 16; i < 64; i++) { const s0 = r(w[i - 15], 7) ^ r(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = r(w[i - 2], 17) ^ r(w[i - 2], 19) ^ (w[i - 2] >>> 10); w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0; }
    let [a, b, cc, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) { const t1 = (h + (r(e, 6) ^ r(e, 11) ^ r(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0, t2 = ((r(a, 2) ^ r(a, 13) ^ r(a, 22)) + ((a & b) ^ (a & cc) ^ (b & cc))) | 0; h = g; g = f; f = e; e = (d + t1) | 0; d = cc; cc = b; b = a; a = (t1 + t2) | 0; }
    H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + cc) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + h) | 0;
  }
  return H.map(x => ('00000000' + (x >>> 0).toString(16)).slice(-8)).join('');
}
const ids = {}; for (const i of $('Ler identidades').all()) { const r = i.json || {}; if (r.id_netliss) ids[r.id_netliss] = r; }
const feitos = new Set(); for (const i of $('Ler enviados').all()) if (i.json && i.json.chave) feitos.add(String(i.json.chave));
const pags = $('Ler Pagamentos').all().map(i => i.json || {}).filter(p => p.payment_id);
const agora = Math.floor(Date.now() / 1000), LIM = agora - 6 * 86400 - 20 * 3600;
const br = s => { const m = String(s || '').match(/(\d{2})\/(\d{2})\/(\d{4}),?\s+(\d{2}):(\d{2})/); return m ? Math.floor(Date.UTC(+m[3], +m[2] - 1, +m[1], +m[4] + 3, +m[5]) / 1000) : 0; };
const iso = s => { const m = String(s || '').match(/(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})/); return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4] + 3, +m[5]) / 1000) : 0; };
const num = s => { s = String(s || '').replace('R$', '').trim(); if (!s) return 0; const t = s.includes(',') ? s.split('.').join('').replace(',', '.') : s; const n = Number(t); return isNaN(n) ? 0 : n; };
const ehTeste = p => String(p.tipo || '').indexOf('teste') === 0;
function ud(id, email) {
  const r = ids[id]; if (!r) return null;
  const u = { external_id: [sha256(String(id).toLowerCase())] };
  if (r.fbp) u.fbp = r.fbp; if (r.fbc) u.fbc = r.fbc; if (r.ip) u.client_ip_address = r.ip; if (r.ua) u.client_user_agent = r.ua;
  const e = String(email || '').trim().toLowerCase(); if (/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) u.em = [sha256(e)];
  return u;
}
const evs = [], marcas = [];
const add = (chave, ev) => { if (feitos.has(chave)) return; feitos.add(chave); evs.push(ev); marcas.push({ chave, evento: ev.event_name }); };
for (const i of $('Ler testes').all()) {
  const t = i.json || {}; if (t.conectou !== 'sim' || !t.usuario) continue;
  const ts = iso(t.primeira_conexao); if (!ts || ts < LIM) continue;
  const p = pags.find(x => x.payment_id === 'TESTE-' + t.usuario); if (!p) continue;
  const u = ud(p.id_netliss, ''); if (!u) continue;
  add('O:' + t.usuario, { event_name: 'TesteOnline', event_time: Math.min(ts, agora), event_id: 'O:' + t.usuario, action_source: 'website', event_source_url: SITE, user_data: u, custom_data: { content_name: 'teste_online', value: 0, currency: 'BRL' } });
}
for (const p of pags) {
  if (String(p.status_pagamento || '').trim() !== 'approved' || ehTeste(p)) continue;
  const v = num(p.valor); if (!(v > 0)) continue;
  const ts = br(p.data_aprovacao) || br(p.data_criacao); if (!ts || ts < LIM) continue;
  const u = ud(p.id_netliss, p.email); if (!u) continue;
  const outros = pags.filter(x => x !== p && x.id_netliss && x.id_netliss === p.id_netliss);
  const tTeste = Math.min(Infinity, ...outros.filter(ehTeste).map(x => br(x.data_criacao)).filter(Boolean));
  const jaComprou = outros.some(x => String(x.status_pagamento || '').trim() === 'approved' && !ehTeste(x) && (br(x.data_aprovacao) || br(x.data_criacao)) < ts);
  const dias = isFinite(tTeste) ? Math.max(0, Math.floor((ts - tTeste) / 86400)) : null;
  const tipo = jaComprou ? 'renovacao' : (dias !== null && dias >= 1 ? 'voltou_depois' : 'na_hora');
  const us = String(p.usuario_entregue || '').trim();
  const cd = { value: v, currency: 'BRL', content_name: 'plano_netliss', content_category: tipo }; if (dias !== null) cd.dias_desde_teste = dias;
  add('C:' + p.payment_id, { event_name: 'Purchase', event_time: Math.min(ts, agora), event_id: us ? 'P:' + us : 'C:' + p.payment_id, action_source: 'website', event_source_url: SITE, user_data: u, custom_data: cd });
  if (tipo === 'voltou_depois') add('V:' + p.payment_id, { event_name: 'VoltouEComprou', event_time: Math.min(ts, agora), event_id: 'V:' + p.payment_id, action_source: 'website', event_source_url: SITE, user_data: u, custom_data: cd });
}
if (!evs.length) return [];
const body = { data: evs.slice(0, 500), access_token: token }; if (testeCode) body.test_event_code = testeCode;
const resp = await this.helpers.httpRequest({ method: 'POST', url: 'https://graph.facebook.com/v26.0/' + PIXEL + '/events', body, json: true, returnFullResponse: true, ignoreHttpStatusErrors: true, timeout: 20000 });
const quando = new Date().toISOString();
const ok = resp.statusCode === 200 && resp.body && resp.body.events_received;
if (!ok) return [{ json: { chave: 'ERRO:' + quando.slice(0, 13), evento: 'erro', enviado_em: quando, resposta: JSON.stringify(resp.body || {}).slice(0, 300) } }];
if (testeCode) return [{ json: { chave: 'TESTE:' + quando, evento: marcas.map(m => m.evento).join(','), enviado_em: quando, resposta: 'recebidos ' + resp.body.events_received } }];
return marcas.slice(0, 500).map(m => ({ json: Object.assign(m, { enviado_em: quando, resposta: 'ok' }) }));
