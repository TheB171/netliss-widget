// A cada 10 min: confere no Dify se a Liss deu erro nas conversas recentes (chave vencida, saldo, Anthropic fora do ar...).
// Avisa no grupo do Telegram na hora, repete no maximo 01 vez por hora enquanto durar, e avisa quando voltar.
// Tambem avisa se ninguem conseguir falar com a Liss por 04 horas entre 10h e 22h (site ou chat quebrado).
const H0 = this.helpers; const BASE = 'https://atendimento.netliss.com', APP = '845ea1e5-1514-4185-ba04-aaad318d36c4';
const st = $getWorkflowStaticData('global');
const seg = n => { const i = $('Segredos').all().find(x => x.json.chave === n); return i ? String(i.json.valor || '') : ''; };
const req = o => H0.httpRequest(Object.assign({ json: true, timeout: 30000, returnFullResponse: true, ignoreHttpStatusErrors: true }, o));
const agora = Date.now(), MIN = 60000;
const hora = Number(new Date().toLocaleString('en-US', { timeZone: 'America/Sao_Paulo', hour: 'numeric', hour12: false }));
const f = ms => new Date(ms).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' }).slice(12, 17);
const out = [];
const avisa = t => out.push({ json: { texto: t } });

let hdr = {};
for (const senha of [seg('dify_senha'), Buffer.from(seg('dify_senha')).toString('base64')]) {
  const r = await req({ method: 'POST', url: BASE + '/console/api/login', body: { email: seg('dify_usuario'), password: senha, remember_me: true }, headers: { 'Content-Type': 'application/json' } });
  let sc = r.headers['set-cookie'] || []; if (!Array.isArray(sc)) sc = [sc]; const ck = sc.map(c => String(c).split(';')[0]);
  const tok = r.body && r.body.data && (r.body.data.access_token || (typeof r.body.data === 'string' ? r.body.data : ''));
  const csrf = (ck.find(c => /csrf_token=/.test(c)) || '').split('=').slice(1).join('=');
  if (r.statusCode < 300 && (tok || ck.length)) { hdr = Object.assign({}, tok ? { Authorization: 'Bearer ' + tok } : {}, ck.length ? { Cookie: ck.join('; ') } : {}, csrf ? { 'X-CSRF-Token': decodeURIComponent(csrf) } : {}); break; }
}
if (!Object.keys(hdr).length) {
  st.falhasLogin = (st.falhasLogin || 0) + 1;
  if (st.falhasLogin === 2) avisa('🚨 <b>ATENDIMENTO: o servidor da Liss não está respondendo</b>\n\nO painel do Dify (atendimento.netliss.com) não respondeu em 02 checagens seguidas. Pode ser o servidor (Contabo) fora do ar.\n\nTeste o chat em www.netliss.com e me chame no Claude.');
  return out;
}
if (st.falhasLogin >= 2) avisa('✅ <b>Servidor da Liss respondendo de novo</b> (' + f(agora) + ').');
st.falhasLogin = 0;

const r = await req({ method: 'GET', url: BASE + '/console/api/apps/' + APP + '/chat-conversations?page=1&limit=40&sort_by=-updated_at', headers: hdr });
const convs = ((r.body && r.body.data) || []).filter(c => !(c.from_source === 'console' || c.from_account_id));
const ultimaConversa = convs.length ? (convs[0].updated_at || convs[0].created_at) * 1000 : 0;
const erros = []; let ok = 0;
for (const c of convs) {
  if ((c.updated_at || c.created_at) * 1000 < agora - 15 * MIN) break;
  const m = await req({ method: 'GET', url: BASE + '/console/api/apps/' + APP + '/chat-messages?conversation_id=' + c.id + '&limit=10', headers: hdr });
  for (const x of ((m.body && m.body.data) || [])) {
    if (x.created_at * 1000 < agora - 12 * MIN) continue;
    if (x.status === 'error') erros.push(String(x.error || 'erro sem descrição').slice(0, 160)); else if (String(x.answer || '').trim()) ok++;
  }
}

if (erros.length && ok === 0) {
  if (!st.foraDesde) st.foraDesde = agora;
  if (!st.ultimoAviso || agora - st.ultimoAviso > 60 * MIN) {
    st.ultimoAviso = agora;
    const motivo = erros[0];
    const dica = /api key/i.test(motivo) ? 'A chave da Anthropic usada pela Liss não está valendo (venceu ou foi apagada). Crie uma nova sem validade e troque no Dify.'
      : /credit|balance|billing/i.test(motivo) ? 'Parece falta de saldo na Anthropic. Confira o saldo e a recarga automática.'
      : /overloaded|529|rate/i.test(motivo) ? 'A Anthropic está sobrecarregada ou limitando pedidos. Costuma voltar sozinho em minutos.'
      : 'Me chame no Claude com este aviso.';
    avisa('🚨 <b>ATENDIMENTO PARADO: a Liss não está respondendo</b>\n\nDesde ' + f(st.foraDesde) + ', ' + erros.length + ' mensagem(ns) de clientes sem resposta nos últimos 12 min.\n\nErro: ' + motivo.replace(/</g, '') + '\n\n' + dica);
  }
} else if (ok > 0 && st.foraDesde) {
  avisa('✅ <b>A Liss voltou a responder</b> (' + f(agora) + '). Ficou parada desde ' + f(st.foraDesde) + '.');
  st.foraDesde = 0; st.ultimoAviso = 0;
}

if (hora >= 10 && hora < 22 && ultimaConversa && agora - ultimaConversa > 4 * 60 * MIN) {
  if (!st.avisoSilencio || agora - st.avisoSilencio > 4 * 60 * MIN) {
    st.avisoSilencio = agora;
    avisa('⚠️ <b>Ninguém falou com a Liss nas últimas 04 horas</b>\n\nA última conversa foi às ' + f(ultimaConversa) + '. Pode ser só movimento fraco, mas vale abrir www.netliss.com e testar o chat.');
  }
}
return out;
