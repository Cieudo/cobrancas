// Cobranças pelo WhatsApp — versão HTML/CSS/JS + Supabase
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.97.0/+esm';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from './config.js';
import { pixPayload } from './pix.js';

const $app = document.getElementById('app');
const $topo = document.getElementById('topo');
const $navBaixo = document.getElementById('nav-baixo');
const $aviso = document.getElementById('aviso');

// ---------------------------------------------------------------- utilidades
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const brl = (v) => Number(v || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pad = (n) => String(n).padStart(2, '0');
const isoLocal = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hoje = () => isoLocal(new Date());
const somarDias = (iso, n) => { const [y, m, d] = iso.split('-').map(Number); return isoLocal(new Date(y, m - 1, d + n)); };
const dataBR = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('/') : '');
const dataHoraBR = (ts) => (ts ? new Date(ts).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '');
const diasEntre = (a, b) => Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 86400000);

function somarMeses(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const ultimo = new Date(y, m - 1 + n + 1, 0).getDate(); // último dia do mês de destino
  return isoLocal(new Date(y, m - 1 + n, Math.min(d, ultimo)));
}

/** Aceita "150", "150,5", "1.500,00" ou "1500.00". */
function lerValor(txt) {
  let t = String(txt).trim().replace(/[R$\s]/g, '');
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

function avisar(texto, erro = false) {
  $aviso.textContent = texto;
  $aviso.classList.toggle('erro-aviso', erro);
  $aviso.hidden = false;
  clearTimeout(avisar.t);
  avisar.t = setTimeout(() => { $aviso.hidden = true; }, erro ? 6000 : 3000);
}

async function copiar(texto, btn) {
  try {
    await navigator.clipboard.writeText(texto);
  } catch {
    const ta = Object.assign(document.createElement('textarea'), { value: texto });
    document.body.append(ta); ta.select(); document.execCommand('copy'); ta.remove();
  }
  if (btn) { const t = btn.textContent; btn.textContent = 'Copiado ✓'; setTimeout(() => { btn.textContent = t; }, 1500); }
}

function falha(erro) {
  console.error(erro);
  const msg = erro?.message || String(erro);
  avisar(/fetch|network/i.test(msg) ? 'Sem conexão com a internet. Tente de novo.' : 'Erro: ' + msg, true);
}

// ---------------------------------------------------------------- Supabase
const configurado = !SUPABASE_URL.includes('SEU-PROJETO') && !SUPABASE_ANON_KEY.includes('COLE-AQUI');
const sb = configurado ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;

const estado = { sessao: null, config: null, clientes: [], cobrancas: [], carregadoEm: 0 };
const CONFIG_PADRAO = { empresa: 'Minha Empresa', pix_chave: '', pix_nome: 'NOME DO RECEBEDOR', pix_cidade: 'TERESINA' };

async function q(promessa) {
  const { data, error } = await promessa;
  if (error) throw error;
  return data;
}

async function carregarDados() {
  const [config, clientes, cobrancas] = await Promise.all([
    q(sb.from('configuracoes').select('*').maybeSingle()),
    q(sb.from('clientes').select('*').order('nome')),
    q(sb.from('cobrancas').select('*').order('vencimento')),
  ]);
  estado.config = config || { ...CONFIG_PADRAO };
  estado.clientes = clientes;
  estado.cobrancas = cobrancas;
  estado.carregadoEm = Date.now();
  document.getElementById('nome-empresa').textContent = estado.config.empresa || 'Cobranças';
  document.title = 'Cobranças · ' + (estado.config.empresa || '');
}

const clientePorId = (id) => estado.clientes.find((c) => c.id === Number(id));
const cobrancaPorId = (id) => estado.cobrancas.find((c) => c.id === Number(id));

// ---------------------------------------------------------------- regras (iguais ao Laravel)
const atrasada = (c) => c.status === 'pendente' && c.vencimento < hoje();
const statusExibicao = (c) => (atrasada(c) ? 'atrasado' : c.status);
const ROTULO = { pendente: 'Pendente', atrasado: 'Atrasado', pago: 'Pago', cancelado: 'Cancelado' };

function numeroWhatsapp(telefone) {
  const d = String(telefone).replace(/\D/g, '');
  return d.length <= 11 ? '55' + d : d;
}

function pixDe(c) {
  const cfg = estado.config;
  if (!cfg?.pix_chave) return null;
  return pixPayload({ chave: cfg.pix_chave, nome: cfg.pix_nome, cidade: cfg.pix_cidade, valor: Number(c.valor), txid: 'COB' + String(c.id).padStart(6, '0') });
}

function mensagem(c) {
  const cli = clientePorId(c.cliente_id);
  let t = `Olá, ${cli?.nome ?? ''}! Tudo bem?\n\n`
    + `Passando para lembrar da cobrança *${c.descricao}* `
    + `no valor de *${brl(c.valor)}*, `
    + (atrasada(c) ? 'que venceu' : 'com vencimento')
    + ` em ${dataBR(c.vencimento)}.\n`;
  const pix = pixDe(c);
  if (pix) t += `\nPara pagar por Pix, copie o código abaixo e cole no app do seu banco:\n\n${pix}\n`;
  return t + `\nQualquer dúvida é só responder aqui. Obrigado! — ${estado.config?.empresa ?? ''}`;
}

const whatsappUrl = (c) => 'https://wa.me/' + numeroWhatsapp(clientePorId(c.cliente_id)?.telefone ?? '') + '?text=' + encodeURIComponent(mensagem(c));

const botaoZap = (c, extra = '') =>
  `<a class="btn zap ${extra}" href="${esc(whatsappUrl(c))}" target="_blank" rel="noopener" data-acao="zap" data-id="${c.id}">WhatsApp</a>`;

function situacao(c) {
  const d = diasEntre(hoje(), c.vencimento);
  if (d < 0) return `atrasada há ${-d} dia${d === -1 ? '' : 's'}`;
  if (d === 0) return 'vence hoje';
  if (d === 1) return 'vence amanhã';
  return `vence em ${d} dias`;
}
const enviadoHoje = (c) => c.enviado_em && isoLocal(new Date(c.enviado_em)) === hoje();

// ---------------------------------------------------------------- telas
function telaConfigurar() {
  $app.innerHTML = `
    <div class="card login">
      <div class="logo">⚙️</div>
      <h1>Falta configurar</h1>
      <p>Abra o arquivo <b>js/config.js</b> e cole a <b>URL</b> e a <b>anon key</b> do seu projeto Supabase. O passo a passo está no README.</p>
    </div>`;
}

function telaLogin() {
  $app.innerHTML = `
    <div class="card login">
      <div class="logo">💬</div>
      <h1>Entrar</h1>
      <form id="f-login" novalidate>
        <label for="email">E-mail</label>
        <input id="email" type="email" autocomplete="username" required autofocus>
        <label for="senha">Senha</label>
        <input id="senha" type="password" autocomplete="current-password" required>
        <div id="erro-login" class="erro" hidden></div>
        <button class="btn">Entrar</button>
      </form>
    </div>`;
  const f = document.getElementById('f-login');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = f.querySelector('button'); const $erro = document.getElementById('erro-login');
    btn.disabled = true; $erro.hidden = true;
    const { error } = await sb.auth.signInWithPassword({ email: f.email.value.trim(), password: f.senha.value });
    btn.disabled = false;
    if (error) {
      $erro.textContent = /invalid/i.test(error.message) ? 'E-mail ou senha incorretos.' : error.message;
      $erro.hidden = false;
    }
  });
}

function telaCobrancas(filtro, busca = '') {
  const h = hoje();
  const pend = estado.cobrancas.filter((c) => c.status === 'pendente');
  const mes = h.slice(0, 7);
  const totais = {
    aVencer: pend.filter((c) => c.vencimento >= h).reduce((s, c) => s + Number(c.valor), 0),
    atrasado: pend.filter((c) => c.vencimento < h).reduce((s, c) => s + Number(c.valor), 0),
    pagoMes: estado.cobrancas.filter((c) => c.status === 'pago' && c.pago_em && isoLocal(new Date(c.pago_em)).slice(0, 7) === mes)
      .reduce((s, c) => s + Number(c.valor), 0),
  };

  // Painel "para cobrar agora": atrasadas + vencendo nos próximos 3 dias
  const limite = somarDias(h, 3);
  const agora = pend.filter((c) => c.vencimento <= limite).sort((a, b) => a.vencimento.localeCompare(b.vencimento));

  const filtros = { '': 'Todas', pendente: 'A vencer', atrasado: 'Atrasadas', pago: 'Pagas', cancelado: 'Canceladas' };
  let lista = estado.cobrancas.filter((c) => {
    if (filtro === 'atrasado') return atrasada(c);
    if (filtro === 'pendente') return c.status === 'pendente' && c.vencimento >= h;
    if (filtro === 'pago' || filtro === 'cancelado') return c.status === filtro;
    return true;
  });
  const termo = busca.trim().toLowerCase();
  if (termo) lista = lista.filter((c) => (clientePorId(c.cliente_id)?.nome + ' ' + c.descricao).toLowerCase().includes(termo));

  $app.innerHTML = `
    <div class="topo">
      <h1>Cobranças</h1>
      <a class="btn desk" href="#/nova-cobranca">+ Nova cobrança</a>
    </div>

    <div class="totais">
      <div class="card"><small>A vencer</small><strong>${brl(totais.aVencer)}</strong></div>
      <div class="card"><small>Em atraso</small><strong style="color:var(--vermelho)">${brl(totais.atrasado)}</strong></div>
      <div class="card"><small>Recebido no mês</small><strong style="color:var(--pago)">${brl(totais.pagoMes)}</strong></div>
    </div>

    ${estado.config?.pix_chave ? '' : '<div class="alerta">Cadastre sua chave Pix em <a href="#/config">Configurações</a> para o código Pix ir junto na mensagem.</div>'}

    <section class="card hoje">
      <h2>📅 Para cobrar agora <span class="tag ${agora.length ? 'atrasado' : 'pago'}">${agora.length}</span></h2>
      ${agora.length ? `<ul>${agora.map((c) => `
        <li>
          <div class="info">
            <b>${esc(clientePorId(c.cliente_id)?.nome)}</b>
            <small>${esc(c.descricao)} · ${brl(c.valor)} · <span style="color:${atrasada(c) ? 'var(--vermelho)' : 'inherit'}">${situacao(c)}</span>${enviadoHoje(c) ? ' · ✓ enviado hoje' : ''}</small>
          </div>
          ${botaoZap(c, 'peq')}
        </li>`).join('')}</ul>` : '<p class="vazio">Nada vencido nem vencendo nos próximos 3 dias. 🎉</p>'}
    </section>

    <div class="filtros">
      ${Object.entries(filtros).map(([v, r]) => `<a href="#/${v ? '?status=' + v : ''}" class="${(filtro || '') === v ? 'ativo' : ''}">${r}</a>`).join('')}
    </div>
    <input class="busca" id="busca" type="search" placeholder="Buscar por cliente ou descrição…" value="${esc(busca)}">

    <table>
      <thead><tr><th>Cliente</th><th>Descrição</th><th>Valor</th><th>Vencimento</th><th>Status</th><th></th></tr></thead>
      <tbody>
      ${lista.length ? lista.map((c) => {
        const st = statusExibicao(c);
        return `<tr>
          <td data-col="principal">${esc(clientePorId(c.cliente_id)?.nome)}</td>
          <td data-col="meta"><a href="#/cobranca/${c.id}">${esc(c.descricao)}</a><span class="sub mobile-only">Vence ${dataBR(c.vencimento)}</span></td>
          <td data-col="valor" class="num">${brl(c.valor)}</td>
          <td data-col="esconde" class="num">${dataBR(c.vencimento)}</td>
          <td data-col="status"><span class="tag ${st}">${ROTULO[st]}</span></td>
          <td data-col="acoes"><div class="acoes">
            ${c.status === 'pendente' ? `${botaoZap(c, 'peq')}<button class="btn sec peq" data-acao="pagar" data-id="${c.id}">Marcar pago</button>` : ''}
            <a class="btn sec peq" href="#/cobranca/${c.id}">Abrir</a>
          </div></td>
        </tr>`;
      }).join('') : '<tr><td colspan="6" class="vazio">Nenhuma cobrança por aqui.</td></tr>'}
      </tbody>
    </table>`;

  const $busca = document.getElementById('busca');
  $busca.addEventListener('input', () => {
    const pos = $busca.selectionStart;
    telaCobrancas(filtro, $busca.value);
    const novo = document.getElementById('busca'); novo.focus(); novo.setSelectionRange(pos, pos);
  });
}

function telaCobranca(id) {
  const c = cobrancaPorId(id);
  if (!c) { $app.innerHTML = '<div class="card">Cobrança não encontrada. <a href="#/">Voltar</a></div>'; return; }
  const cli = clientePorId(c.cliente_id);
  const st = statusExibicao(c);
  const pix = pixDe(c);
  $app.innerHTML = `
    <div class="topo">
      <h1>${esc(c.descricao)}</h1>
      <span class="tag ${st}">${ROTULO[st]}</span>
    </div>

    <div class="card">
      <dl class="dados">
        <dt>Cliente</dt><dd>${esc(cli?.nome)} (${esc(cli?.telefone)})</dd>
        <dt>Valor</dt><dd>${brl(c.valor)}</dd>
        <dt>Vencimento</dt><dd>${dataBR(c.vencimento)}${c.status === 'pendente' ? ` · ${situacao(c)}` : ''}</dd>
        ${c.pago_em ? `<dt>Pago em</dt><dd>${dataHoraBR(c.pago_em)}</dd>` : ''}
        ${c.enviado_em ? `<dt>Último envio</dt><dd>${dataHoraBR(c.enviado_em)}</dd>` : ''}
      </dl>
    </div>

    <div class="card">
      <h2>Mensagem para o WhatsApp</h2>
      ${pix ? '' : '<div class="alerta">Cadastre a chave Pix em <a href="#/config">Configurações</a> para incluir o Pix copia e cola na mensagem.</div>'}
      <textarea id="msg" class="msg" readonly>${esc(mensagem(c))}</textarea>
      <p class="acoes">
        ${botaoZap(c).replace('>WhatsApp<', '>Abrir no WhatsApp<')}
        <button type="button" class="btn sec" data-acao="copiar-msg">Copiar mensagem</button>
        ${pix ? '<button type="button" class="btn sec" data-acao="copiar-pix">Copiar só o Pix</button>' : ''}
      </p>
    </div>

    <div class="acoes acoes-detalhe">
      ${c.status === 'pendente'
        ? `<button class="btn" data-acao="pagar" data-id="${c.id}">Marcar como paga</button>
           <button class="btn sec" data-acao="cancelar" data-id="${c.id}">Cancelar cobrança</button>`
        : `<button class="btn sec" data-acao="reabrir" data-id="${c.id}">Reabrir</button>`}
      <button class="btn perigo" data-acao="excluir-cobranca" data-id="${c.id}">Excluir</button>
      <a class="btn sec" href="#/">Voltar</a>
    </div>`;
  telaCobranca.pix = pix;
}

function telaNovaCobranca(clienteId) {
  if (!estado.clientes.length) {
    $app.innerHTML = `<h1>Nova cobrança</h1><div class="card"><p>Cadastre um cliente antes de criar uma cobrança.</p><a class="btn" href="#/cliente/novo">Cadastrar cliente</a></div>`;
    return;
  }
  $app.innerHTML = `
    <h1>Nova cobrança</h1>
    <div class="card">
      <form id="f-cob" novalidate>
        <label for="cliente_id">Cliente</label>
        <select id="cliente_id" required>
          <option value="">Selecione…</option>
          ${estado.clientes.map((c) => `<option value="${c.id}" ${Number(clienteId) === c.id ? 'selected' : ''}>${esc(c.nome)} — ${esc(c.telefone)}</option>`).join('')}
        </select>

        <label for="descricao">Descrição</label>
        <input id="descricao" maxlength="160" placeholder="Ex.: Mensalidade de dezembro" required>

        <div class="lado">
          <div>
            <label for="valor">Valor (R$)</label>
            <input id="valor" inputmode="decimal" placeholder="150,00" required>
          </div>
          <div>
            <label for="vencimento">Vencimento</label>
            <input id="vencimento" type="date" value="${somarDias(hoje(), 5)}" required>
          </div>
        </div>

        <label for="repetir">Repetir todo mês</label>
        <select id="repetir">
          <option value="1">Não, só esta</option>
          ${[2, 3, 4, 6, 12].map((n) => `<option value="${n}">Sim, ${n} meses</option>`).join('')}
        </select>
        <div class="dica">Cria uma cobrança por mês, no mesmo dia do vencimento (ex.: mensalidades).</div>

        <div id="erro-cob" class="erro" hidden></div>
        <p class="acoes">
          <button class="btn">Criar cobrança</button>
          <a class="btn sec" href="#/">Cancelar</a>
        </p>
      </form>
    </div>`;

  const f = document.getElementById('f-cob');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const $erro = document.getElementById('erro-cob');
    const valor = lerValor(f.valor.value);
    const descricao = f.descricao.value.trim();
    const vezes = Number(f.repetir.value);
    let msg = '';
    if (!f.cliente_id.value) msg = 'Escolha o cliente.';
    else if (!descricao) msg = 'Informe a descrição.';
    else if (!(valor >= 0.01 && valor <= 99999999)) msg = 'Informe um valor válido, por exemplo 150,00.';
    else if (!f.vencimento.value) msg = 'Informe o vencimento.';
    if (msg) { $erro.textContent = msg; $erro.hidden = false; return; }

    const linhas = Array.from({ length: vezes }, (_, i) => ({
      cliente_id: Number(f.cliente_id.value),
      descricao: vezes > 1 ? `${descricao} (${i + 1}/${vezes})`.slice(0, 160) : descricao,
      valor,
      vencimento: somarMeses(f.vencimento.value, i),
    }));
    const btn = f.querySelector('button'); btn.disabled = true;
    try {
      const criadas = await q(sb.from('cobrancas').insert(linhas).select());
      await carregarDados();
      if (criadas.length === 1) { location.hash = `#/cobranca/${criadas[0].id}`; avisar('Cobrança criada. Agora é só enviar pelo WhatsApp.'); }
      else { location.hash = '#/'; avisar(`${criadas.length} cobranças criadas.`); }
    } catch (err) { falha(err); btn.disabled = false; }
  });
}

function telaClientes(busca = '') {
  const termo = busca.trim().toLowerCase();
  const lista = estado.clientes.filter((c) => !termo || (c.nome + ' ' + c.telefone).toLowerCase().includes(termo));
  const resumo = (id) => {
    const cs = estado.cobrancas.filter((c) => c.cliente_id === id);
    const aberto = cs.filter((c) => c.status === 'pendente').reduce((s, c) => s + Number(c.valor), 0);
    return { qtd: cs.length, aberto };
  };
  $app.innerHTML = `
    <div class="topo">
      <h1>Clientes</h1>
      <a class="btn" href="#/cliente/novo">+ Novo cliente</a>
    </div>
    <input class="busca" id="busca" type="search" placeholder="Buscar cliente…" value="${esc(busca)}">
    <table>
      <thead><tr><th>Nome</th><th>WhatsApp</th><th>Cobranças</th><th>Em aberto</th><th></th></tr></thead>
      <tbody>
      ${lista.length ? lista.map((c) => {
        const r = resumo(c.id);
        return `<tr>
          <td data-col="principal">${esc(c.nome)}</td>
          <td data-col="meta">${esc(c.telefone)}<span class="sub mobile-only">${r.qtd} cobrança${r.qtd === 1 ? '' : 's'}</span></td>
          <td data-col="esconde">${r.qtd}</td>
          <td data-col="valor" class="num">${r.aberto ? brl(r.aberto) : '—'}</td>
          <td data-col="acoes"><div class="acoes">
            <a class="btn peq" href="#/nova-cobranca?cliente=${c.id}">Cobrar</a>
            <a class="btn sec peq" href="#/cliente/${c.id}">Editar</a>
            <button class="btn perigo peq" data-acao="excluir-cliente" data-id="${c.id}">Excluir</button>
          </div></td>
        </tr>`;
      }).join('') : `<tr><td colspan="5" class="vazio">${termo ? 'Nenhum cliente encontrado.' : 'Nenhum cliente ainda. Cadastre o primeiro.'}</td></tr>`}
      </tbody>
    </table>`;
  const $busca = document.getElementById('busca');
  $busca.addEventListener('input', () => {
    const pos = $busca.selectionStart;
    telaClientes($busca.value);
    const novo = document.getElementById('busca'); novo.focus(); novo.setSelectionRange(pos, pos);
  });
}

function telaCliente(id) {
  const c = id === 'novo' ? null : clientePorId(id);
  if (id !== 'novo' && !c) { $app.innerHTML = '<div class="card">Cliente não encontrado. <a href="#/clientes">Voltar</a></div>'; return; }
  $app.innerHTML = `
    <h1>${c ? 'Editar cliente' : 'Novo cliente'}</h1>
    <div class="card">
      <form id="f-cli" novalidate>
        <label for="nome">Nome</label>
        <input id="nome" maxlength="120" value="${esc(c?.nome)}" autocomplete="off" required>

        <label for="telefone">WhatsApp (com DDD)</label>
        <input id="telefone" type="tel" inputmode="tel" value="${esc(c?.telefone)}" placeholder="(86) 99999-9999" required>

        <label for="observacoes">Observações</label>
        <textarea id="observacoes" rows="3" maxlength="1000">${esc(c?.observacoes)}</textarea>

        <div id="erro-cli" class="erro" hidden></div>
        <p class="acoes">
          <button class="btn">Salvar</button>
          <a class="btn sec" href="#/clientes">Cancelar</a>
        </p>
      </form>
    </div>`;
  const f = document.getElementById('f-cli');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const $erro = document.getElementById('erro-cli');
    const dados = { nome: f.nome.value.trim(), telefone: f.telefone.value.trim(), observacoes: f.observacoes.value.trim() || null };
    let msg = '';
    if (!dados.nome) msg = 'Informe o nome.';
    else if (!/^[\d\s\-()+]{10,20}$/.test(dados.telefone) || dados.telefone.replace(/\D/g, '').length < 10) msg = 'Informe o telefone com DDD, por exemplo (86) 99999-9999.';
    if (msg) { $erro.textContent = msg; $erro.hidden = false; return; }
    const btn = f.querySelector('button'); btn.disabled = true;
    try {
      if (c) await q(sb.from('clientes').update(dados).eq('id', c.id));
      else await q(sb.from('clientes').insert(dados));
      await carregarDados();
      location.hash = '#/clientes';
      avisar(c ? 'Cliente atualizado.' : 'Cliente cadastrado.');
    } catch (err) { falha(err); btn.disabled = false; }
  });
}

function telaConfig() {
  const cfg = estado.config || CONFIG_PADRAO;
  $app.innerHTML = `
    <h1>Configurações</h1>
    <div class="card">
      <form id="f-cfg" novalidate>
        <label for="empresa">Nome da empresa (assina a mensagem)</label>
        <input id="empresa" maxlength="60" value="${esc(cfg.empresa)}" required>

        <label for="pix_chave">Chave Pix</label>
        <input id="pix_chave" maxlength="77" value="${esc(cfg.pix_chave)}" autocomplete="off" placeholder="CPF/CNPJ só números, e-mail, +5586999999999 ou aleatória">
        <div class="dica">Telefone sempre com +55 e DDD, ex.: +5586999999999.</div>

        <div class="lado">
          <div>
            <label for="pix_nome">Nome do recebedor</label>
            <input id="pix_nome" maxlength="25" value="${esc(cfg.pix_nome)}" required>
            <div class="dica">Até 25 letras, sem acentos.</div>
          </div>
          <div>
            <label for="pix_cidade">Cidade do recebedor</label>
            <input id="pix_cidade" maxlength="15" value="${esc(cfg.pix_cidade)}" required>
            <div class="dica">Até 15 letras.</div>
          </div>
        </div>

        <p class="acoes">
          <button class="btn">Salvar</button>
          <button type="button" class="btn sec" data-acao="pix-teste">Copiar Pix de teste (R$ 1,00)</button>
        </p>
        <div class="dica">Antes de usar com clientes, pague o Pix de teste para a própria conta e confira se cai certinho.</div>
      </form>
    </div>
    <div class="card">
      <h2>Conta</h2>
      <p style="margin-top:0">Conectado como <b>${esc(estado.sessao?.user?.email)}</b>.</p>
      <form id="f-senha" novalidate>
        <label for="nova_senha">Trocar senha</label>
        <input id="nova_senha" type="password" autocomplete="new-password" minlength="8" placeholder="Nova senha (mínimo 8 caracteres)">
        <p class="acoes" style="margin-bottom:0"><button class="btn sec">Trocar senha</button></p>
      </form>
    </div>`;
  const fs = document.getElementById('f-senha');
  fs.addEventListener('submit', async (e) => {
    e.preventDefault();
    const senha = fs.nova_senha.value;
    if (senha.length < 8) return avisar('A senha precisa ter pelo menos 8 caracteres.', true);
    const { error } = await sb.auth.updateUser({ password: senha });
    if (error) return falha(error);
    fs.reset(); avisar('Senha trocada.');
  });
  const f = document.getElementById('f-cfg');
  f.addEventListener('submit', async (e) => {
    e.preventDefault();
    const dados = {
      empresa: f.empresa.value.trim() || 'Minha Empresa',
      pix_chave: f.pix_chave.value.trim().replace(/\s/g, '') || null,
      pix_nome: f.pix_nome.value.trim() || 'NA',
      pix_cidade: f.pix_cidade.value.trim() || 'NA',
    };
    const btn = f.querySelector('button'); btn.disabled = true;
    try {
      await q(sb.from('configuracoes').upsert({ user_id: estado.sessao.user.id, ...dados }));
      await carregarDados();
      avisar('Configurações salvas.');
    } catch (err) { falha(err); }
    btn.disabled = false;
  });
}

// ---------------------------------------------------------------- ações dos botões
async function acao(nome, id, btn) {
  const c = cobrancaPorId(id);
  switch (nome) {
    case 'zap':
      // o link abre o WhatsApp; aqui só registramos a hora do envio
      sb.from('cobrancas').update({ enviado_em: new Date().toISOString() }).eq('id', c.id).then(({ error }) => {
        if (!error) c.enviado_em = new Date().toISOString();
      });
      return;
    case 'copiar-msg': return copiar(document.getElementById('msg').value, btn);
    case 'copiar-pix': return copiar(telaCobranca.pix, btn);
    case 'pix-teste': {
      const f = document.getElementById('f-cfg');
      const chave = f.pix_chave.value.trim().replace(/\s/g, '');
      if (!chave) return avisar('Preencha a chave Pix primeiro.', true);
      return copiar(pixPayload({ chave, nome: f.pix_nome.value, cidade: f.pix_cidade.value, valor: 1, txid: 'TESTE' }), btn);
    }
  }

  const mudancas = {
    pagar: [{ status: 'pago', pago_em: new Date().toISOString() }, 'Cobrança marcada como paga.'],
    cancelar: [{ status: 'cancelado', pago_em: null }, 'Cobrança cancelada.', 'Cancelar esta cobrança?'],
    reabrir: [{ status: 'pendente', pago_em: null }, 'Cobrança reaberta.'],
  };
  try {
    if (mudancas[nome]) {
      const [dados, ok, pergunta] = mudancas[nome];
      if (pergunta && !confirm(pergunta)) return;
      btn.disabled = true;
      await q(sb.from('cobrancas').update(dados).eq('id', c.id));
      await carregarDados(); rotear(); avisar(ok);
    } else if (nome === 'excluir-cobranca') {
      if (!confirm('Excluir definitivamente?')) return;
      await q(sb.from('cobrancas').delete().eq('id', c.id));
      await carregarDados(); location.hash = '#/'; avisar('Cobrança excluída.');
    } else if (nome === 'excluir-cliente') {
      const cli = clientePorId(id);
      if (!confirm(`Remover ${cli.nome} e todas as cobranças dele?`)) return;
      await q(sb.from('clientes').delete().eq('id', cli.id));
      await carregarDados(); rotear(); avisar('Cliente removido junto com suas cobranças.');
    }
  } catch (err) { falha(err); if (btn) btn.disabled = false; }
}

$app.addEventListener('click', (e) => {
  const el = e.target.closest('[data-acao]');
  if (el) acao(el.dataset.acao, el.dataset.id, el);
});

// ---------------------------------------------------------------- rotas
function marcarAba(aba) {
  document.querySelectorAll('[data-aba]').forEach((a) => a.classList.toggle('ativo', a.dataset.aba === aba));
}

function rotear() {
  if (!configurado) return telaConfigurar();
  const logado = !!estado.sessao;
  $topo.hidden = !logado; $navBaixo.hidden = !logado;
  if (!logado) return telaLogin();

  const [caminho, busca = ''] = location.hash.replace(/^#/, '').split('?');
  const params = new URLSearchParams(busca);
  const partes = caminho.split('/').filter(Boolean);
  window.scrollTo(0, 0);

  switch (partes[0]) {
    case 'cobranca': marcarAba('cobrancas'); return telaCobranca(partes[1]);
    case 'nova-cobranca': marcarAba('nova'); return telaNovaCobranca(params.get('cliente'));
    case 'clientes': marcarAba('clientes'); return telaClientes();
    case 'cliente': marcarAba('clientes'); return telaCliente(partes[1]);
    case 'config': marcarAba('config'); return telaConfig();
    default: marcarAba('cobrancas'); return telaCobrancas(params.get('status') || '');
  }
}

window.addEventListener('hashchange', rotear);

// Ao voltar para o app (ex.: depois de enviar no WhatsApp), atualiza os dados.
document.addEventListener('visibilitychange', async () => {
  if (document.visibilityState !== 'visible' || !estado.sessao || Date.now() - estado.carregadoEm < 30000) return;
  if (document.activeElement?.matches('input, textarea, select')) return; // não atrapalha quem está digitando
  try { await carregarDados(); rotear(); } catch { /* sem internet: mantém o que já tem */ }
});

document.getElementById('sair').addEventListener('click', async () => {
  await sb.auth.signOut();
});

// ---------------------------------------------------------------- início
async function iniciar() {
  if (!configurado) return rotear();
  // setTimeout: a documentação do Supabase recomenda não chamar o banco dentro deste callback diretamente
  sb.auth.onAuthStateChange((evento, sessao) => setTimeout(async () => {
    const antes = !!estado.sessao;
    estado.sessao = sessao;
    if (sessao && !antes) {
      try { await carregarDados(); } catch (err) { falha(err); }
      if (location.hash.startsWith('#/login')) location.hash = '#/';
      rotear();
    } else if (!sessao && antes) {
      Object.assign(estado, { config: null, clientes: [], cobrancas: [] });
      location.hash = '#/login';
      rotear();
    }
  }, 0));
  const { data } = await sb.auth.getSession();
  if (!data.session) rotear();
}

iniciar();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
