# Cobranças pelo WhatsApp: versão web (HTML + CSS + JS + Supabase)

É o mesmo sistema da versão Laravel, refeito para rodar **de graça na internet** e funcionar bem no celular:

- Cadastro de clientes (nome + WhatsApp)
- Cobranças com descrição, valor e vencimento, e a opção de **repetir todo mês**
- Botão **WhatsApp**, que abre a conversa com a mensagem pronta e o **Pix copia e cola** dentro (o gerador é o mesmo da versão Laravel e produz o código idêntico)
- Marcar como paga, cancelar, reabrir e excluir
- Painel com *a vencer*, *em atraso* e *recebido no mês*
- Quadro **"Para cobrar agora"**, com as atrasadas e as que vencem nos próximos 3 dias
- Registro de quando a mensagem foi enviada ("✓ enviado hoje")
- Busca por cliente
- Pode ser **instalado na tela inicial do celular**, como um aplicativo
- **Aviso diário grátis no Telegram**, com a lista de quem cobrar no dia (opcional)

## Como as peças se encaixam

| Peça | Papel | Custo |
|---|---|---|
| **GitHub Pages** | Hospeda as telas (HTML/CSS/JS) | Grátis |
| **Supabase** | Banco de dados e login (o que o Laravel + SQLite faziam) | Grátis (plano Free) |
| **GitHub Actions** | Roda o aviso diário às 8h e mantém o Supabase acordado | Grátis |
| **Telegram** | Recebe o aviso diário no celular do seu amigo | Grátis |
| **wa.me** | Abre o WhatsApp com a mensagem pronta | Grátis |

> **Sobre o envio automático para os clientes:** continua manual (um toque por cliente), como na versão Laravel. Mandar mensagens sozinho pelo WhatsApp exige a API oficial, que é paga, ou ferramentas não oficiais que podem banir o número. O aviso pelo Telegram resolve o problema de lembrar: às 8h ele recebe a lista, toca no link e envia.

---

## Passo 1: Criar o banco no Supabase (10 min)

1. Entre em **https://supabase.com**, clique em **Start your project** e entre com a conta do GitHub (fica mais fácil depois).
2. Clique em **New project**:
   - **Name:** `cobrancas`
   - **Database Password:** clique em *Generate* e guarde a senha (quase nunca é usada, mas é bom ter)
   - **Region:** *South America (São Paulo)*
   - Clique em **Create new project** e espere uns 2 minutos.
3. No menu da esquerda, abra **SQL Editor** e clique em **New query**.
4. Abra o arquivo `supabase/schema.sql` deste projeto, copie **tudo**, cole no editor e clique em **Run**.
   Deve aparecer *"Success. No rows returned"*. Ele cria as tabelas e as regras de segurança.

### Criar o login do seu amigo

5. Vá em **Authentication → Users → Add user → Create new user**.
   - Coloque o e-mail e uma senha do seu amigo.
   - Deixe marcado **Auto Confirm User**.
6. **Desligue o cadastro público**, para ninguém mais conseguir criar conta: em **Authentication → Sign In / Providers**, desmarque **Allow new users to sign up** e salve.
   *(Se o painel mudar de nome, procure por "Allow new users to sign up".)*

### Pegar as chaves

7. Clique no botão **Connect** no topo do projeto, ou vá em **Project Settings → API Keys**. Copie:
   - **Project URL**: algo como `https://abcdxyz.supabase.co`
   - **Publishable key** (`sb_publishable_...`), ou a **anon key** antiga, na aba *Legacy*. Qualquer uma serve.

> ⚠️ A **secret key** (`sb_secret_...`) ou **service_role** **nunca** vai no site. Ela só será usada no Passo 5, guardada como segredo no GitHub.

## Passo 2: Configurar o site (2 min)

Abra o arquivo `js/config.js` e substitua os dois valores:

```js
export const SUPABASE_URL = 'https://abcdxyz.supabase.co';
export const SUPABASE_ANON_KEY = 'sb_publishable_xxxxxxxxxxxx';
```

**Testar no computador (opcional):** o sistema não abre com dois cliques no `index.html`, porque o navegador bloqueia. Use uma destas opções:
- **VS Code:** instale a extensão *Live Server*, clique com o botão direito no `index.html` e escolha **Open with Live Server**.
- **Terminal**, dentro da pasta: `python -m http.server 8000` e abra http://localhost:8000

## Passo 3: Publicar no GitHub Pages (10 min)

1. Em **https://github.com**, clique em **New repository**:
   - **Name:** `cobrancas`
   - **Public** (no plano grátis, o GitHub Pages só funciona com repositório público; veja "Segurança" abaixo)
   - Clique em **Create repository**.
2. Na página do repositório vazio, clique em **uploading an existing file**.
3. Arraste **o conteúdo** da pasta do projeto (os arquivos e pastas de dentro, não a pasta em si) e clique em **Commit changes**.
4. Confira se a pasta **`.github`** subiu. Pastas que começam com ponto às vezes ficam ocultas no computador e não vão no arrasto. Se não subiu:
   **Add file → Create new file**, digite o nome `.github/workflows/aviso-diario.yml`, cole o conteúdo desse arquivo e faça o commit.
5. Vá em **Settings → Pages**:
   - **Source:** *Deploy from a branch*
   - **Branch:** `main` e `/ (root)`, depois **Save**.
6. Espere 1 ou 2 minutos e atualize a página. Vai aparecer o endereço:
   **`https://SEU-USUARIO.github.io/cobrancas/`**
7. No Supabase, em **Authentication → URL Configuration**, coloque esse endereço em **Site URL** e salve.

Abra o endereço, entre com o e-mail e a senha do Passo 1 e pronto. 🎉

## Passo 4: Primeiro uso e instalação no celular

1. Abra **Ajustes** (ou *Configurações*, no computador) e preencha:
   - **Nome da empresa** (assina a mensagem)
   - **Chave Pix**: CPF/CNPJ só com números, e-mail, telefone no formato `+5586999999999` ou chave aleatória
   - **Nome do recebedor** (até 25 letras) e **Cidade** (até 15)
2. Toque em **Copiar Pix de teste (R$ 1,00)**, pague pelo app do banco para a própria conta e confira se o dinheiro caiu certinho. **Faça isso antes de usar com clientes.**
3. **Instalar como aplicativo:**
   - **Android (Chrome):** menu ⋮ → **Adicionar à tela inicial** (ou **Instalar app**)
   - **iPhone (Safari):** botão Compartilhar → **Adicionar à Tela de Início**

O uso do dia a dia é igual ao da versão Laravel: cadastre o cliente, crie a cobrança, toque em **WhatsApp**, envie e, quando o Pix cair, toque em **Marcar pago**.

## Passo 5: Aviso diário pelo Telegram (opcional, 10 min, recomendado)

Todo dia às **8h** (horário de Fortaleza/Teresina), o seu amigo recebe no Telegram uma mensagem assim:

> 📅 **Cobranças de hoje (04/12/2026)**
> 2 para enviar · total R$ 1.400,50
>
> **Ana Souza** · R$ 150,00
> Mensalidade de novembro · 🔴 atrasada há 4 dias
> [Abrir e enviar no WhatsApp]

Ele toca no link, o sistema abre na cobrança e mais um toque manda pelo WhatsApp. Se não houver nada para cobrar, nenhuma mensagem é enviada.

### 5.1 Criar o robô do Telegram
1. No Telegram, procure **@BotFather**, envie `/newbot` e escolha um nome (ex.: *Cobranças do Zé*) e um usuário terminado em `bot`.
2. Ele responde com um **token** parecido com `7123456789:AAH...`. Guarde.
3. Procure o seu robô pelo usuário e envie qualquer mensagem para ele (ex.: "oi"). **Sem esse passo o robô não consegue falar com você.**
4. No navegador, abra (trocando `SEU_TOKEN`):
   `https://api.telegram.org/botSEU_TOKEN/getUpdates`
   Procure `"chat":{"id":` e anote o número que vem depois (ex.: `123456789`). Esse é o **chat id**.

### 5.2 Guardar os segredos no GitHub
No repositório: **Settings → Secrets and variables → Actions**.

Na aba **Secrets**, clique em **New repository secret** e crie estes 4:

| Nome | Valor |
|---|---|
| `SUPABASE_URL` | a Project URL do Passo 1 |
| `SUPABASE_SERVICE_ROLE_KEY` | a **secret key** (`sb_secret_...`) ou a **service_role** (aba *Legacy*), em *Project Settings → API Keys* |
| `TELEGRAM_BOT_TOKEN` | o token do BotFather |
| `TELEGRAM_CHAT_ID` | o número do chat id |

Na aba **Variables**, clique em **New repository variable**:

| Nome | Valor |
|---|---|
| `APP_URL` | `https://SEU-USUARIO.github.io/cobrancas/` |
| `DIAS_ANTES` | *(opcional)* quantos dias antes do vencimento avisar. Padrão: `2` |

### 5.3 Testar
Vá na aba **Actions** do repositório. Se pedir, clique em **I understand my workflows, go ahead and enable them**. Depois abra **Aviso diário de cobranças → Run workflow**. Em alguns segundos a mensagem chega no Telegram (desde que exista alguma cobrança atrasada ou vencendo).

Os segredos ficam criptografados no GitHub. Ninguém que visita o repositório consegue vê-los.

---

## Segurança: por que é seguro o repositório ser público

- O site só contém a **URL** e a **chave publishable/anon**, que são públicas por natureza.
- O que protege os dados são as **regras RLS** do `schema.sql`: cada usuário só enxerga e altera o que é dele, e visitantes sem login não veem nada. Isso foi testado: um segundo usuário não consegue ler, alterar nem vincular cobranças a clientes do primeiro.
- O **cadastro público está desligado** (Passo 1, item 6), então só existe o login que você criou.
- A **secret key** fica só nos *Secrets* do GitHub.

Para trocar a senha, use **Ajustes → Trocar senha** dentro do sistema.

## Limites do plano grátis

- **Supabase pausa projetos parados por 7 dias.** O aviso diário (Passo 5) consulta o banco todo dia e evita isso. Se não usar o aviso e o projeto pausar, entre no painel do Supabase e clique em **Restore**. Os dados não se perdem.
- **Espaço:** 500 MB de banco, o que dá para centenas de milhares de cobranças.
- **Backup:** o plano grátis não tem backup automático que você possa baixar. De vez em quando, vá em **Table Editor**, abra `clientes` e `cobrancas` e use **Export → CSV**.
- **GitHub Actions:** o GitHub pode desativar tarefas agendadas de repositórios sem nenhuma alteração por 60 dias. Ele manda um e-mail antes; basta clicar no botão para manter ativo, ou fazer qualquer commit.
- O horário do aviso pode atrasar alguns minutos nos dias em que o GitHub está muito ocupado.

## Alternativa: Netlify no lugar do GitHub Pages

Também funciona, e o repositório pode ficar privado:
1. Faça os Passos 1 e 2.
2. Abra **https://app.netlify.com/drop** e arraste a pasta do projeto. O site vai ao ar na hora.
3. Coloque o endereço do Netlify em *Site URL* no Supabase e na variável `APP_URL`.

Para o aviso diário, o repositório no GitHub continua necessário (pode ser privado). O GitHub Actions tem 2.000 minutos por mês grátis em repositórios privados, e o aviso usa menos de 1 minuto por dia.

## Problemas comuns

| Sintoma | Solução |
|---|---|
| Tela "Falta configurar" | Preencha o `js/config.js` (Passo 2). |
| "E-mail ou senha incorretos" | Confira o usuário em *Authentication → Users*, que precisa estar confirmado (*Auto Confirm*). |
| Erro "permission denied" ou "row-level security" | O `schema.sql` não foi executado inteiro. Rode de novo; ele não apaga dados. |
| Página 404 no GitHub Pages | Espere alguns minutos e confira se o `index.html` está na raiz do repositório, e não dentro de outra pasta. |
| Fiz mudanças e o celular mostra a versão antiga | Feche e abra o app de novo; o sistema sempre busca a versão nova quando tem internet. |
| Aviso do Telegram não chega | Veja a execução na aba **Actions** (a mensagem de erro aparece lá). Confira se você mandou "oi" para o robô e se o chat id está certo. |
| O Pix não é aceito no banco | Revise a chave nos Ajustes. Telefone precisa de `+55` e DDD; CPF/CNPJ só números. |

## Estrutura dos arquivos

```
index.html                 página única do sistema
css/style.css              visual (celular e computador)
js/config.js               ← URL e chave do Supabase (editar)
js/app.js                  telas e regras (clientes, cobranças, mensagem, WhatsApp)
js/pix.js                  gerador do Pix copia e cola (igual ao Pix.php)
supabase/schema.sql        tabelas + segurança (rodar no SQL Editor)
scripts/aviso-diario.js    aviso diário pelo Telegram
.github/workflows/...      agenda o aviso todo dia às 8h
manifest.webmanifest, sw.js, icons/   instalação na tela inicial
tests/pix.test.js          teste do Pix (node tests/pix.test.js)
```

### Correspondência com a versão Laravel

| Laravel | Versão web |
|---|---|
| migrations | `supabase/schema.sql` |
| `.env` (PIX_CHAVE, EMPRESA_NOME…) | tela **Ajustes** (tabela `configuracoes`) |
| `ADMIN_EMAIL` / seeder | usuário criado em *Authentication → Users* |
| `App\Services\Pix` | `js/pix.js` |
| `Cobranca::mensagem()` / `whatsappUrl()` | `mensagem()` / `whatsappUrl()` em `js/app.js` |
| controllers + validação | `js/app.js` + regras `check` e RLS no banco |
| views Blade | telas montadas em `js/app.js` |
