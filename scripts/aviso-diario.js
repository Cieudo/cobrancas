// Aviso diário grátis pelo Telegram: lista as cobranças atrasadas e as que vencem nos próximos dias.
// Roda sozinho todo dia pelo GitHub Actions (.github/workflows/aviso-diario.yml).
// Também mantém o projeto Supabase ativo (no plano grátis ele pausa após 7 dias sem uso).
//
// Variáveis (cadastradas em GitHub > Settings > Secrets and variables > Actions):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID, APP_URL
//   DIAS_ANTES (opcional, padrão 2)

const env = (k, padrao) => {
  const v = process.env[k]?.trim();
  if (!v && padrao === undefined) { console.error(`Falta o secret ${k}. Veja o README, parte 5.`); process.exit(1); }
  return v || padrao;
};

const SUPABASE_URL = env('SUPABASE_URL').replace(/\/$/, '');
const SERVICE_KEY = env('SUPABASE_SERVICE_ROLE_KEY');
const BOT = env('TELEGRAM_BOT_TOKEN');
const CHAT = env('TELEGRAM_CHAT_ID');
const APP_URL = env('APP_URL', '').replace(/\/$/, '');
const DIAS_ANTES = Number(env('DIAS_ANTES', '2'));

const esc = (s) => String(s ?? '').replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]));
const brl = (v) => Number(v).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBR = (iso) => iso.split('-').reverse().join('/');

// "hoje" no horário de Fortaleza/Teresina (o GitHub roda em UTC)
const hojeISO = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
const somarDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const diasEntre = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / 86400000);
const limite = somarDias(hojeISO, DIAS_ANTES);

async function rest(caminho) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/${caminho}`, {
    // chave nova (sb_secret_...) vai só no "apikey"; a antiga (service_role, um JWT) vai nos dois
    headers: SERVICE_KEY.startsWith('sb_') ? { apikey: SERVICE_KEY } : { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` },
  });
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${await r.text()}`);
  return r.json();
}

async function telegram(texto) {
  const r = await fetch(`https://api.telegram.org/bot${BOT}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: CHAT, text: texto, parse_mode: 'HTML', disable_web_page_preview: true }),
  });
  if (!r.ok) throw new Error(`Telegram ${r.status}: ${await r.text()}`);
}

const cobrancas = await rest(`cobrancas?select=id,cliente_id,descricao,valor,vencimento&status=eq.pendente&vencimento=lte.${limite}&order=vencimento`);
const clientes = await rest('clientes?select=id,nome');
const nome = Object.fromEntries(clientes.map((c) => [c.id, c.nome]));

console.log(`Hoje ${hojeISO}: ${cobrancas.length} cobrança(s) para avisar.`);
if (!cobrancas.length) process.exit(0); // nada a cobrar: não manda mensagem

const linha = (c) => {
  const d = diasEntre(hojeISO, c.vencimento);
  const quando = d < 0 ? `🔴 atrasada há ${-d} dia${d === -1 ? '' : 's'}` : d === 0 ? '🟡 vence HOJE' : `🟢 vence em ${d} dia${d === 1 ? '' : 's'} (${dataBR(c.vencimento)})`;
  const titulo = `<b>${esc(nome[c.cliente_id])}</b> · ${brl(c.valor)}`;
  const link = APP_URL ? `\n<a href="${APP_URL}/#/cobranca/${c.id}">Abrir e enviar no WhatsApp</a>` : '';
  return `${titulo}\n${esc(c.descricao)} · ${quando}${link}`;
};

const total = cobrancas.reduce((s, c) => s + Number(c.valor), 0);
const blocos = [`📅 <b>Cobranças de hoje (${dataBR(hojeISO)})</b>\n${cobrancas.length} para enviar · total ${brl(total)}`, ...cobrancas.map(linha)];

// O Telegram aceita até 4096 caracteres por mensagem: divide se precisar
let atual = '';
for (const b of blocos) {
  if ((atual + '\n\n' + b).length > 3900) { await telegram(atual); atual = b; }
  else atual = atual ? `${atual}\n\n${b}` : b;
}
if (atual) await telegram(atual);
console.log('Aviso enviado pelo Telegram.');
