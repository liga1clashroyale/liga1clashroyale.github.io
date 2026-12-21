-- Liga 1 · Bolão, craque da rodada e inscrições. Rode uma vez no SQL Editor do Supabase (pode rodar de novo sem perder dados).
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.liga_participantes (
  id bigint generated always as identity primary key,
  apelido text not null, chave text not null unique, pin text not null,
  falhas int not null default 0, travado timestamptz, criado timestamptz not null default now());
create table if not exists public.liga_sessoes (
  token text primary key, participante bigint not null references public.liga_participantes on delete cascade, expira timestamptz not null);
create table if not exists public.liga_palpites (
  id bigint generated always as identity primary key,
  participante bigint not null references public.liga_participantes on delete cascade,
  jogo text not null, s1 smallint not null check (s1 between 0 and 3), em timestamptz not null default now());
create index if not exists liga_palpites_idx on public.liga_palpites (participante, jogo);
create table if not exists public.liga_votos (
  participante bigint not null references public.liga_participantes on delete cascade,
  rodada text not null, jogador text not null, em timestamptz not null default now(), primary key (participante, rodada));
create table if not exists public.liga_inscricoes (
  id bigint generated always as identity primary key,
  nome text not null, nick text not null, tag text not null default '', cidade text not null default '', contato text not null,
  chave text not null unique, situacao text not null default 'nova' check (situacao in ('nova','aprovada','espera')), em timestamptz not null default now());

-- Ninguém mexe direto nas tabelas: visitantes só usam as funções abaixo. Inscrições só os organizadores leem.
alter table public.liga_participantes enable row level security;
alter table public.liga_sessoes enable row level security;
alter table public.liga_palpites enable row level security;
alter table public.liga_votos enable row level security;
alter table public.liga_inscricoes enable row level security;
revoke all on public.liga_participantes, public.liga_sessoes, public.liga_palpites, public.liga_votos, public.liga_inscricoes from anon, authenticated;
grant select, delete, update (situacao) on public.liga_inscricoes to authenticated;

create or replace function public.liga_organizador() returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce(lower(auth.jwt() ->> 'email') in ('liga1declashroyale@gmail.com', 'felippe-torres@ufrrj.br', 'cartolacartola105@gmail.com'), false) $$;
drop policy if exists "organizadores leem" on public.liga_inscricoes;
create policy "organizadores leem" on public.liga_inscricoes for select to authenticated using (public.liga_organizador());
drop policy if exists "organizadores mudam" on public.liga_inscricoes;
create policy "organizadores mudam" on public.liga_inscricoes for update to authenticated using (public.liga_organizador()) with check (public.liga_organizador());
drop policy if exists "organizadores apagam" on public.liga_inscricoes;
create policy "organizadores apagam" on public.liga_inscricoes for delete to authenticated using (public.liga_organizador());

create or replace function public.liga_quem(p_token text) returns bigint language sql stable security definer set search_path = '' as $$
  select participante from public.liga_sessoes where token = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') and expira > now() $$;

-- Conta simples: apelido + PIN de 4 a 8 números. O PIN fica guardado embaralhado e 5 erros travam por 15 minutos.
create or replace function public.liga_entrar(p_apelido text, p_pin text, p_nova boolean) returns json language plpgsql security definer set search_path = '' as $$
declare v_nome text := btrim(regexp_replace(coalesce(p_apelido, ''), '\s+', ' ', 'g')); v_chave text := lower(v_nome); v public.liga_participantes; v_token text;
begin
  if char_length(v_nome) not between 2 and 20 or v_nome ~ '[[:cntrl:]<>]' then return json_build_object('erro', 'Use um apelido de 2 a 20 letras.'); end if;
  if coalesce(p_pin, '') !~ '^[0-9]{4,8}$' then return json_build_object('erro', 'O PIN precisa ter de 4 a 8 números.'); end if;
  if p_nova then
    if (select count(*) from public.liga_participantes where criado > now() - interval '1 hour') >= 40 then return json_build_object('erro', 'Muitas contas novas agora. Tente daqui a pouco.'); end if;
    insert into public.liga_participantes (apelido, chave, pin) values (v_nome, v_chave, extensions.crypt(p_pin, extensions.gen_salt('bf', 8))) on conflict (chave) do nothing returning * into v;
    if v.id is null then return json_build_object('erro', 'Esse apelido já existe. Se é seu, toque em "Já tenho conta".'); end if;
  else
    select * into v from public.liga_participantes where chave = v_chave for update;
    if v.id is null then return json_build_object('erro', 'Apelido ou PIN errado.'); end if;
    if v.travado > now() then return json_build_object('erro', 'Muitas tentativas. Espere 15 minutos.'); end if;
    if v.pin <> extensions.crypt(p_pin, v.pin) then
      update public.liga_participantes set falhas = case when falhas >= 4 then 0 else falhas + 1 end, travado = case when falhas >= 4 then now() + interval '15 minutes' end where id = v.id;
      return json_build_object('erro', 'Apelido ou PIN errado.');
    end if;
    update public.liga_participantes set falhas = 0, travado = null where id = v.id;
  end if;
  delete from public.liga_sessoes where expira < now();
  v_token := encode(extensions.gen_random_bytes(32), 'hex');
  insert into public.liga_sessoes values (encode(sha256(convert_to(v_token, 'UTF8')), 'hex'), v.id, now() + interval '200 days');
  return json_build_object('token', v_token, 'apelido', v.apelido);
end $$;
create or replace function public.liga_sair(p_token text) returns void language sql security definer set search_path = '' as $$
  delete from public.liga_sessoes where token = encode(sha256(convert_to(coalesce(p_token, ''), 'UTF8')), 'hex') $$;

-- Cada palpite vira uma linha nova com a hora do servidor; o site só conta o último feito dentro do prazo.
create or replace function public.liga_palpitar(p_token text, p_jogo text, p_s1 int) returns json language plpgsql security definer set search_path = '' as $$
declare v bigint := public.liga_quem(p_token); v_jogo jsonb;
begin
  if v is null then return json_build_object('erro', 'Entre de novo para palpitar.', 'sair', true); end if;
  if coalesce(p_jogo, '') !~ '^[A-Za-z0-9_-]{4,20}$' or p_s1 is null or p_s1 not between 0 and 3 then return json_build_object('erro', 'Palpite inválido.'); end if;
  select m into v_jogo from public.league_state s, jsonb_array_elements(s.data -> 'rounds') r, jsonb_array_elements(r -> 'matches') m where s.id = 1 and m ->> 'id' = p_jogo;
  if (v_jogo ->> 'played')::boolean then return json_build_object('erro', 'Esse confronto já aconteceu.'); end if;
  perform 1 from public.liga_participantes where id = v for update;
  if (select count(*) from public.liga_palpites where participante = v and jogo = p_jogo) >= 15 then return json_build_object('erro', 'Você já mudou esse palpite muitas vezes.'); end if;
  if (select count(*) from public.liga_palpites where participante = v) >= 2500 then return json_build_object('erro', 'Limite de palpites atingido.'); end if;
  insert into public.liga_palpites (participante, jogo, s1) values (v, p_jogo, p_s1);
  return json_build_object('ok', true, 'em', now());
end $$;
create or replace function public.liga_votar(p_token text, p_rodada text, p_jogador text) returns json language plpgsql security definer set search_path = '' as $$
declare v bigint := public.liga_quem(p_token);
begin
  if v is null then return json_build_object('erro', 'Entre de novo para votar.', 'sair', true); end if;
  if coalesce(p_rodada, '') !~ '^[0-9]{1,3}/[12]/[0-9]{1,2}$' or coalesce(p_jogador, '') !~ '^#[0-9]{1,5}$' then return json_build_object('erro', 'Voto inválido.'); end if;
  insert into public.liga_votos values (v, p_rodada, p_jogador, now()) on conflict (participante, rodada) do update set jogador = excluded.jogador, em = now();
  return json_build_object('ok', true);
end $$;

-- O que o site mostra para todo mundo (sem PIN, sem contato).
create or replace function public.liga_comunidade(p_token text default null) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object(
    'eu', (select apelido from public.liga_participantes where id = public.liga_quem(p_token)),
    'palpites', coalesce((select json_agg(json_build_object('a', p.apelido, 'j', x.jogo, 's', x.s1, 'e', x.em) order by x.id) from public.liga_palpites x join public.liga_participantes p on p.id = x.participante), '[]'::json),
    'votos', coalesce((select json_agg(json_build_object('r', rodada, 'p', jogador, 'n', n)) from (select rodada, jogador, count(*) n from public.liga_votos group by 1, 2) t), '[]'::json),
    'meus', coalesce((select json_object_agg(rodada, jogador) from public.liga_votos where participante = public.liga_quem(p_token)), '{}'::json),
    'inscritos', (select count(*) from public.liga_inscricoes)) $$;

create or replace function public.liga_inscrever(p_nome text, p_nick text, p_tag text, p_cidade text, p_contato text) returns json language plpgsql security definer set search_path = '' as $$
declare v_nome text := btrim(coalesce(p_nome, '')); v_nick text := btrim(coalesce(p_nick, '')); v_tag text := upper(btrim(coalesce(p_tag, ''))); v_tel text := regexp_replace(coalesce(p_contato, ''), '\D', '', 'g'); v bigint;
begin
  if char_length(v_nome) not between 2 and 60 or char_length(v_nick) not between 1 and 30 or char_length(coalesce(p_cidade, '')) > 60 then return json_build_object('erro', 'Confira o nome, o nick e a cidade.'); end if;
  if v_tag <> '' and v_tag !~ '^#?[0-9A-Z]{3,12}$' then return json_build_object('erro', 'A tag deve ser como #ABC123.'); end if;
  if char_length(v_tel) not between 10 and 13 then return json_build_object('erro', 'Coloque o WhatsApp com DDD.'); end if;
  if (select count(*) from public.liga_inscricoes where em > now() - interval '1 hour') >= 40 then return json_build_object('erro', 'Muitas inscrições agora. Tente daqui a pouco.'); end if;
  insert into public.liga_inscricoes (nome, nick, tag, cidade, contato, chave) values (v_nome, v_nick, v_tag, btrim(coalesce(p_cidade, '')), v_tel, right(v_tel, 10) || '/' || lower(v_nick)) on conflict (chave) do nothing returning id into v;
  if v is null then return json_build_object('erro', 'Essa inscrição já foi feita.'); end if;
  return json_build_object('ok', true);
end $$;

-- Organizadores: ver contas, trocar PIN esquecido e remover conta falsa.
create or replace function public.liga_admin(p_acao text, p_id bigint default null, p_pin text default null) returns json language plpgsql security definer set search_path = '' as $$
begin
  if not public.liga_organizador() then return json_build_object('erro', 'Só os organizadores podem fazer isso.'); end if;
  if p_acao = 'listar' then return coalesce((select json_agg(json_build_object('id', id, 'apelido', apelido, 'criado', criado, 'palpites', (select count(distinct jogo) from public.liga_palpites where participante = p.id), 'votos', (select count(*) from public.liga_votos where participante = p.id)) order by criado desc) from public.liga_participantes p), '[]'::json);
  elsif p_acao = 'pin' and coalesce(p_pin, '') ~ '^[0-9]{4,8}$' then
    update public.liga_participantes set pin = extensions.crypt(p_pin, extensions.gen_salt('bf', 8)), falhas = 0, travado = null where id = p_id;
    delete from public.liga_sessoes where participante = p_id;
  elsif p_acao = 'remover' then delete from public.liga_participantes where id = p_id;
  else return json_build_object('erro', 'Ação inválida.'); end if;
  return json_build_object('ok', true);
end $$;

revoke all on function public.liga_quem(text), public.liga_organizador(), public.liga_entrar(text, text, boolean), public.liga_sair(text), public.liga_palpitar(text, text, int), public.liga_votar(text, text, text), public.liga_comunidade(text), public.liga_inscrever(text, text, text, text, text), public.liga_admin(text, bigint, text) from public, anon, authenticated;
grant execute on function public.liga_entrar(text, text, boolean), public.liga_sair(text), public.liga_palpitar(text, text, int), public.liga_votar(text, text, text), public.liga_comunidade(text), public.liga_inscrever(text, text, text, text, text) to anon, authenticated;
grant execute on function public.liga_organizador(), public.liga_admin(text, bigint, text) to authenticated;
notify pgrst, 'reload schema';
select 'Pronto! Bolão, craque e inscrições ativados.' as resultado;
