-- Liga 1 de Clash Royale · configuração do banco (rode uma vez no SQL Editor do Supabase)

create table if not exists public.league_state (
  id int primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);

alter table public.league_state enable row level security;

-- Permissões básicas (projetos novos do Supabase não liberam sozinhos)
grant select on public.league_state to anon, authenticated;
grant insert, update on public.league_state to authenticated;

-- Qualquer pessoa pode VER os dados do site
drop policy if exists "leitura publica" on public.league_state;
create policy "leitura publica" on public.league_state
  for select using (true);

-- Só os organizadores podem CRIAR e EDITAR
drop policy if exists "organizadores inserem" on public.league_state;
create policy "organizadores inserem" on public.league_state
  for insert to authenticated
  with check (lower(auth.jwt() ->> 'email') in (
    'liga1declashroyale@gmail.com', 'felippe-torres@ufrrj.br', 'cartolacartola105@gmail.com'));

drop policy if exists "organizadores editam" on public.league_state;
create policy "organizadores editam" on public.league_state
  for update to authenticated
  using (lower(auth.jwt() ->> 'email') in (
    'liga1declashroyale@gmail.com', 'felippe-torres@ufrrj.br', 'cartolacartola105@gmail.com'))
  with check (lower(auth.jwt() ->> 'email') in (
    'liga1declashroyale@gmail.com', 'felippe-torres@ufrrj.br', 'cartolacartola105@gmail.com'));
