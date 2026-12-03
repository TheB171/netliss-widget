// TEMP: quem falou com a Liss e ficou sem resposta (chave da Anthropic vencida em 02/12/2026)
const H0 = this.helpers; const BASE = 'https://atendimento.netliss.com', APP = '845ea1e5-1514-4185-ba04-aaad318d36c4';
const seg = n => { const i = $('Segredos').all().find(x => x.json.chave === n); return i ? String(i.json.valor || '') : ''; };
const req = o => H0.httpRequest(Object.assign({ json: true, timeout: 60000, returnFullResponse: true, ignoreHttpStatusErrors: true }, o));
let hdr = {};
for (const senha of [seg('dify_senha'), Buffer.from(seg('dify_senha')).toString('base64')]) {
  const r = await req({ method: 'POST', url: BASE + '/console/api/login', body: { email: seg('dify_usuario'), password: senha, remember_me: true }, headers: { 'Content-Type': 'application/json' } });
  let sc = r.headers['set-cookie'] || []; if (!Array.isArray(sc)) sc = [sc]; const ck = sc.map(c => String(c).split(';')[0]);
  const tok = r.body && r.body.data && (r.body.data.access_token || (typeof r.body.data === 'string' ? r.body.data : ''));
  const csrf = (ck.find(c => /csrf_token=/.test(c)) || '').split('=').slice(1).join('=');
  if (r.statusCode < 300 && (tok || ck.length)) { hdr = Object.assign({}, tok ? { Authorization: 'Bearer ' + tok } : {}, ck.length ? { Cookie: ck.join('; ') } : {}, csrf ? { 'X-CSRF-Token': decodeURIComponent(csrf) } : {}); break; }
}
if (!Object.keys(hdr).length) return [{ json: { erro: 'login' } }];
const vis = {}; for (const i of $('Visitantes').all()) { const v = i.json || {}; if (v.id_netliss) vis[v.id_netliss] = v; }
const ini = Date.parse('2026-12-01T12:00:00Z');
const convs = [];
for (let pg = 1; pg <= 10; pg++) {
  const r = await req({ method: 'GET', url: BASE + '/console/api/apps/' + APP + '/chat-conversations?page=' + pg + '&limit=100&sort_by=-updated_at', headers: hdr });
  const d = (r.body && r.body.data) || []; let parar = false;
  for (const c of d) { if ((c.updated_at || c.created_at) * 1000 < ini) { parar = true; break; } convs.push(c); }
  if (parar || !(r.body && r.body.has_more)) break;
}
const f = d => new Date(d * 1000).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }).slice(0, 17);
const dbgKeys = convs.length ? Object.keys(convs[0]).join(',') : '';
const out = []; let primeiroErro = 0, ultimoErro = 0;
for (const c of convs) {
  if (c.from_source === 'console' || c.from_account_id) continue;
  const r = await req({ method: 'GET', url: BASE + '/console/api/apps/' + APP + '/chat-messages?conversation_id=' + c.id + '&limit=100', headers: hdr });
  const ms = ((r.body && r.body.data) || []).sort((a, b) => a.created_at - b.created_at);
  const id = (c.inputs && c.inputs.id_netliss) || ((ms.find(m => m.inputs && m.inputs.id_netliss) || {}).inputs || {}).id_netliss || '';
  if (/diag-claude|TESTE-CLAUDE/i.test(id)) continue;
  const ruim = m => m.status === 'error' || /api key|completion_request_error/i.test(String(m.error || ''));
  const erros = ms.filter(ruim); if (!erros.length) continue;
  const ult = erros[erros.length - 1].created_at;
  const depois = ms.some(m => m.created_at > ult && !ruim(m) && String(m.answer || '').trim());
  if (!primeiroErro || erros[0].created_at < primeiroErro) primeiroErro = erros[0].created_at;
  if (ult > ultimoErro) ultimoErro = ult;
  const v = vis[id] || {};
  out.push({
    quando: f(erros[0].created_at), ultima: f(ult), mensagens_sem_resposta: erros.length, voltou_e_foi_atendido: depois,
    nome: v.nome || '', whatsapp: v.whatsapp || '', email: v.email || '', status_cliente: v.status_cliente || '', canal: v.ultima_origem || v.origem || '',
    usuario_teste: v.usuario_teste || '', operadora: v.operadora || '',
    falou: erros.slice(0, 4).map(m => String(m.query || '').replace(/\s+/g, ' ').slice(0, 140)).join(' | '),
    id_netliss: id, conversa: c.id
  });
}
out.sort((a, b) => (a.quando < b.quando ? -1 : 1));
return [{ json: { dbgKeys, total: out.length, primeiro_erro: primeiroErro ? f(primeiroErro) : '', ultimo_erro: ultimoErro ? f(ultimoErro) : '', pessoas: out } }];
