// Guarda a "digital" da Meta (fbp/fbc), navegador e IP de quem aceitou cookies e falou com a Liss.
const w = $input.first().json; const b = (typeof w.body === 'object' && w.body) || {}; const h = w.headers || {};
const limpa = (v, n) => String(v || '').replace(/[^A-Za-z0-9_.:-]/g, '').slice(0, n);
const id = limpa(b.id_netliss, 60); if (!/^NL-/.test(id)) return [];
const r = { id_netliss: id, atualizado: new Date().toISOString() };
const fbp = limpa(b.fbp, 120), fbc = limpa(b.fbc, 400), ua = String(b.ua || '').replace(/[^ -~]/g, '').slice(0, 400);
const ip = String(h['x-forwarded-for'] || h['x-real-ip'] || '').split(',')[0].trim().replace(/[^0-9a-fA-F:.]/g, '').slice(0, 45);
if (fbp) r.fbp = fbp; if (fbc) r.fbc = fbc; if (ua) r.ua = ua; if (ip) r.ip = ip;
const url = String(b.url || ''); if (url.indexOf('https://') === 0) r.url = url.slice(0, 200);
return [{ json: r }];
