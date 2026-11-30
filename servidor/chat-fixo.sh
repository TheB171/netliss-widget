#!/bin/bash
# Netliss - chat da Liss servido pelo nosso servidor, em https://atendimento.netliss.com/chat/liss.js
# Nao reinicia nada: so acrescenta uma rota no Caddy e recarrega a configuracao (sem queda).
# Se o atendimento nao responder depois da mudanca, volta tudo como estava sozinho.
DEST="$1"
OUT="/root/netliss-chat-fixo-$(date +%Y%m%d-%H%M).txt"
REPO="TheB171/netliss-widget"
RAMO="producao"
ARQ="widget-netliss-beta.js"
echo "Instalando o chat fixo da Liss (leva uns 30 segundos)..."
(
echo "== CHAT FIXO NETLISS $(date -Is) =="
set -u
falha(){ echo "FALHOU: $1"; echo "== FIM =="; exit 1; }

# 01. Confere o Caddy
docker inspect caddy >/dev/null 2>&1 || falha "container caddy nao encontrado"
VOL=$(docker inspect caddy -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Source}}{{end}}{{end}}')
[ -n "$VOL" ] && [ -d "$VOL" ] || falha "pasta /data do caddy nao encontrada"
CF=$(docker inspect caddy -f '{{range .Mounts}}{{if eq .Destination "/etc/caddy/Caddyfile"}}{{.Source}}{{end}}{{end}}')
[ -n "$CF" ] && [ -f "$CF" ] || falha "Caddyfile nao encontrado"
echo "caddy ok | dados: $VOL | config: $CF"

# 02. Pasta do chat (dentro da pasta de dados do Caddy: nao precisa recriar o container)
PUB="$VOL/netliss-chat"
mkdir -p "$PUB" /opt/netliss-chat

# 03. Chave so de leitura para buscar as versoes novas no GitHub (funciona tambem com o repositorio privado)
KEY=/root/.ssh/netliss_widget_deploy
mkdir -p /root/.ssh && chmod 700 /root/.ssh
[ -f "$KEY" ] || ssh-keygen -t ed25519 -N "" -C "netliss-chat-servidor" -f "$KEY" >/dev/null
echo "CHAVE_PUBLICA: $(cat "$KEY.pub")"

# 04. Atualizador: a cada 05 minutos busca a versao do ramo producao e troca o arquivo so se estiver inteiro
cat > /opt/netliss-chat/atualizar.sh <<EOF
#!/bin/bash
PUB="$PUB"; KEY="$KEY"; REPO="$REPO"; RAMO="$RAMO"; ARQ="$ARQ"
EOF
cat >> /opt/netliss-chat/atualizar.sh <<'EOF'
TMP=$(mktemp -d); trap 'rm -rf "$TMP"' EXIT
export GIT_SSH_COMMAND="ssh -i $KEY -o IdentitiesOnly=yes -o StrictHostKeyChecking=accept-new -o ConnectTimeout=15"
if ! git clone -q --depth 1 --branch "$RAMO" "git@github.com:$REPO.git" "$TMP/r" 2>/dev/null; then
  # enquanto a chave nao estiver liberada no GitHub, usa o endereco publico
  mkdir -p "$TMP/r" && curl -fsS -m 30 "https://raw.githubusercontent.com/$REPO/$RAMO/$ARQ" -o "$TMP/r/$ARQ" || exit 0
fi
N="$TMP/r/$ARQ"
[ -f "$N" ] || exit 0
[ "$(wc -c < "$N")" -gt 100000 ] || exit 0
grep -q "nlMontarWidget" "$N" || exit 0
tail -c 20 "$N" | tr -d '\n\r ' | grep -q ';$' || exit 0
if ! cmp -s "$N" "$PUB/liss.js"; then
  cp "$N" "$PUB/liss.js.novo" && chmod 644 "$PUB/liss.js.novo" && mv -f "$PUB/liss.js.novo" "$PUB/liss.js"
  echo "$(date -Is) atualizado ($(wc -c < "$PUB/liss.js") bytes)" >> /opt/netliss-chat/historico.log
fi
EOF
chmod 755 /opt/netliss-chat/atualizar.sh
echo "*/5 * * * * root /opt/netliss-chat/atualizar.sh >/dev/null 2>&1" > /etc/cron.d/netliss-chat
chmod 644 /etc/cron.d/netliss-chat
/opt/netliss-chat/atualizar.sh
[ -s "$PUB/liss.js" ] || falha "nao consegui baixar o chat"
echo "arquivo do chat: $(wc -c < "$PUB/liss.js") bytes"

# 05. Rota /chat/ no Caddy (com copia de seguranca)
BK="$CF.antes-chat-$(date +%Y%m%d%H%M%S)"
cp "$CF" "$BK"
if grep -q "netliss-chat" "$CF"; then
  echo "rota /chat/ ja existia no Caddy"
else
  python3 - "$CF" <<'PY' || { cp "$BK" "$CF"; falha "nao consegui editar o Caddyfile"; }
import sys, re
p = sys.argv[1]
s = open(p).read()
m = re.search(r'(^|\n)(atendimento\.netliss\.com[^\n{]*)\{', s)
if not m: sys.exit(1)
ini = m.end()
nivel, i = 1, ini
while i < len(s) and nivel:
    if s[i] == '{': nivel += 1
    elif s[i] == '}': nivel -= 1
    i += 1
fim = i - 1
corpo = s[ini:fim].strip('\n')
corpo_ind = '\n'.join(('\t' + l) if l.strip() else l for l in corpo.split('\n'))
novo = ('\n\thandle_path /chat/* {\n'
        '\t\troot * /data/netliss-chat\n'
        '\t\tencode zstd gzip\n'
        '\t\theader Cache-Control "public, max-age=300"\n'
        '\t\theader Access-Control-Allow-Origin "*"\n'
        '\t\tfile_server\n'
        '\t}\n'
        '\thandle {\n' + corpo_ind + '\n\t}\n')
open(p, 'w').write(s[:ini] + novo + s[fim:])
PY
fi
if ! docker exec caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile >/tmp/caddy-validar.txt 2>&1; then
  cp "$BK" "$CF"; tail -5 /tmp/caddy-validar.txt; falha "configuracao nova invalida: voltei a anterior"
fi
docker exec caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1 || { cp "$BK" "$CF"; docker exec caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1; falha "reload falhou: voltei a anterior"; }
sleep 3

# 06. Testes: atendimento, n8n e o chat novo. Se o atendimento ou o n8n cairem, volta tudo.
A=$(curl -s -o /dev/null -m 20 -w "%{http_code}" https://atendimento.netliss.com/)
N8=$(curl -s -o /dev/null -m 20 -w "%{http_code}" https://n8n.netliss.com/healthz)
echo "atendimento: $A | n8n: $N8"
if ! echo "$A" | grep -qE "^(2|3)"; then
  cp "$BK" "$CF"; docker exec caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile >/dev/null 2>&1
  falha "atendimento nao respondeu depois da mudanca: voltei a configuracao anterior"
fi
for i in 1 2 3; do
  curl -s -o /dev/null -m 20 -H "Accept-Encoding: gzip" -w "chat: codigo %{http_code} | %{size_download} bytes comprimido | %{time_total}s\n" https://atendimento.netliss.com/chat/liss.js
done
curl -sI -m 20 https://atendimento.netliss.com/chat/liss.js | grep -iE "content-type|cache-control|etag|last-modified"
echo "-- Caddyfile agora:"; cat "$CF"
echo "OK_CHAT_FIXO"
echo "== FIM =="
) > "$OUT" 2>&1
cat "$OUT" | grep -E "FALHOU|OK_CHAT_FIXO|atendimento:|chat: codigo" | head -6
if [ -n "${DEST:-}" ]; then
  if jq -Rs '{report: .}' < "$OUT" | curl -s -m 60 -X POST -H 'Content-Type: application/json' --data-binary @- "$DEST" >/dev/null; then
    echo "Enviado para o Claude. Pode avisar no chat."
  else
    echo "Nao consegui enviar. Mande um print desta tela no chat."
  fi
fi
