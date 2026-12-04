-- =====================================================================
-- Cobranças pelo WhatsApp — banco de dados no Supabase
-- Cole TUDO isto no Supabase: menu "SQL Editor" > "New query" > Run.
-- Pode rodar de novo sem problema (não apaga dados).
-- =====================================================================

-- ---------- Configurações (empresa e Pix), uma linha por usuário ----------
create table if not exists public.configuracoes (
  user_id     uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  empresa     text not null default 'Minha Empresa' check (char_length(empresa) <= 60),
  pix_chave   text check (char_length(pix_chave) <= 77),
  pix_nome    text not null default 'NOME DO RECEBEDOR' check (char_length(pix_nome) <= 25),
  pix_cidade  text not null default 'TERESINA' check (char_length(pix_cidade) <= 15),
  updated_at  timestamptz not null default now()
);

-- ---------- Clientes ----------
create table if not exists public.clientes (
  id           bigint generated always as identity primary key,
  user_id      uuid not null default auth.uid() references auth.users(id) on delete cascade,
  nome         text not null check (char_length(nome) between 1 and 120),
  telefone     text not null check (telefone ~ '^[0-9 ()+-]{10,20}$'),
  observacoes  text check (char_length(observacoes) <= 1000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (id, user_id)
);

-- ---------- Cobranças ----------
create table if not exists public.cobrancas (
  id          bigint generated always as identity primary key,
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  cliente_id  bigint not null,
  descricao   text not null check (char_length(descricao) between 1 and 160),
  valor       numeric(10,2) not null check (valor >= 0.01 and valor <= 99999999),
  vencimento  date not null,
  status      text not null default 'pendente' check (status in ('pendente','pago','cancelado')),
  pago_em     timestamptz,
  enviado_em  timestamptz,               -- última vez que abriu o WhatsApp para esta cobrança
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  -- garante que a cobrança só aponta para um cliente do MESMO usuário
  foreign key (cliente_id, user_id) references public.clientes(id, user_id) on delete cascade
);

create index if not exists cobrancas_user_venc_idx on public.cobrancas (user_id, vencimento);
create index if not exists cobrancas_cliente_idx   on public.cobrancas (cliente_id);

-- ---------- updated_at automático ----------
create or replace function public.tocar_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists t_clientes_upd on public.clientes;
create trigger t_clientes_upd before update on public.clientes
  for each row execute function public.tocar_updated_at();

drop trigger if exists t_cobrancas_upd on public.cobrancas;
create trigger t_cobrancas_upd before update on public.cobrancas
  for each row execute function public.tocar_updated_at();

drop trigger if exists t_config_upd on public.configuracoes;
create trigger t_config_upd before update on public.configuracoes
  for each row execute function public.tocar_updated_at();

-- ---------- Segurança (RLS): cada usuário só vê e mexe no que é dele ----------
-- A chave "anon" que vai no site é pública. Quem protege os dados são estas regras.
alter table public.configuracoes enable row level security;
alter table public.clientes      enable row level security;
alter table public.cobrancas     enable row level security;

drop policy if exists "dono" on public.configuracoes;
create policy "dono" on public.configuracoes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "dono" on public.clientes;
create policy "dono" on public.clientes for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

drop policy if exists "dono" on public.cobrancas;
create policy "dono" on public.cobrancas for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Visitantes não logados não têm acesso a nada.
revoke all on public.configuracoes, public.clientes, public.cobrancas from anon;
grant select, insert, update, delete on public.configuracoes, public.clientes, public.cobrancas to authenticated;
