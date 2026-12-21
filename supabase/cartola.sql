-- Liga 1 · Cartola da Liga. Rode uma vez no SQL Editor, depois do novidades.sql (pode rodar de novo sem perder dados).
alter table public.liga_participantes add column if not exists jogador text;  -- '' = só torcedor, '#010' = jogador da Liga
create unique index if not exists liga_participantes_jogador on public.liga_participantes (jogador) where jogador <> '';
create table if not exists public.liga_mercado (temporada int not null, rodada int not null, abre timestamptz not null, fecha timestamptz not null, primary key (temporada, rodada));
create table if not exists public.liga_times (
  participante bigint not null references public.liga_participantes on delete cascade, temporada int not null, rodada int not null,
  jogadores text[] not null, capitao text not null, em timestamptz not null default now(), primary key (participante, temporada, rodada));
alter table public.liga_mercado enable row level security;
alter table public.liga_times enable row level security;
revoke all on public.liga_mercado, public.liga_times from anon, authenticated;

-- Rodadas pares: domingo a quarta. Ímpares: quinta a sábado. O mercado abre ao meio-dia do 1º dia da rodada anterior
-- e fecha à meia-noite em que a rodada começa (quarta ou sábado, 23:59).
insert into public.liga_mercado
select 1, n, ((date '2026-12-20' + ((n - 1) - 6) / 2 * 7 + ((n - 1) % 2) * 4) + time '12:00') at time zone 'America/Sao_Paulo', (date '2026-12-20' + ((n) - 6) / 2 * 7 + ((n) % 2) * 4)::timestamp at time zone 'America/Sao_Paulo'
from generate_series(7, 18) n on conflict do nothing;

create or replace function public.liga_ser(p_token text, p_jogador text) returns json language plpgsql security definer set search_path = '' as $$
declare v bigint := public.liga_quem(p_token); v_atual text;
begin
  if v is null then return json_build_object('erro', 'Entre de novo.', 'sair', true); end if;
  if coalesce(p_jogador, '') <> '' and p_jogador !~ '^#[0-9]{1,5}$' then return json_build_object('erro', 'Jogador inválido.'); end if;
  select jogador into v_atual from public.liga_participantes where id = v for update;
  if v_atual <> '' then return json_build_object('erro', 'Sua conta já está ligada a um nick. Peça a um organizador para trocar.'); end if;
  if p_jogador <> '' and exists (select 1 from public.liga_participantes where jogador = p_jogador) then return json_build_object('erro', 'Outra conta já usa esse nick. Fale com um organizador.'); end if;
  update public.liga_participantes set jogador = coalesce(p_jogador, '') where id = v;
  return json_build_object('ok', true);
exception when unique_violation then return json_build_object('erro', 'Outra conta já usa esse nick. Fale com um organizador.');
end $$;

create or replace function public.liga_escalar(p_token text, p_temporada int, p_rodada int, p_jogadores text[], p_capitao text) returns json language plpgsql security definer set search_path = '' as $$
declare v bigint := public.liga_quem(p_token); w public.liga_mercado;
begin
  if v is null then return json_build_object('erro', 'Entre de novo para escalar.', 'sair', true); end if;
  if (select jogador from public.liga_participantes where id = v) is null then return json_build_object('erro', 'Diga primeiro se você joga a Liga.'); end if;
  select * into w from public.liga_mercado where temporada = p_temporada and rodada = p_rodada;
  if w.rodada is null or now() < w.abre then return json_build_object('erro', 'O mercado desta rodada ainda não abriu.'); end if;
  if now() >= w.fecha then return json_build_object('erro', 'O mercado desta rodada já fechou.'); end if;
  if coalesce(cardinality(p_jogadores), 0) <> 6 or exists (select 1 from unnest(p_jogadores) x where x is null or x !~ '^#[0-9]{1,5}$') or (select count(distinct x) from unnest(p_jogadores) x) <> 6 or p_capitao is null or not p_capitao = any (p_jogadores)
    then return json_build_object('erro', 'Escolha 6 jogadores e o capitão.'); end if;
  insert into public.liga_times values (v, p_temporada, p_rodada, p_jogadores, p_capitao, now())
    on conflict (participante, temporada, rodada) do update set jogadores = excluded.jogadores, capitao = excluded.capitao, em = now();
  return json_build_object('ok', true);
end $$;

-- Times dos outros só aparecem depois que o mercado da rodada fecha.
create or replace function public.liga_cartola(p_token text, p_temporada int) returns json language sql stable security definer set search_path = '' as $$
  select json_build_object('agora', now(),
    'eu', (select json_build_object('a', apelido, 'j', jogador) from public.liga_participantes where id = public.liga_quem(p_token)),
    'mercado', coalesce((select json_agg(json_build_object('r', rodada, 'abre', abre, 'fecha', fecha) order by rodada) from public.liga_mercado where temporada = p_temporada), '[]'::json),
    'gente', coalesce((select json_agg(json_build_object('a', apelido, 'j', jogador)) from public.liga_participantes p where exists (select 1 from public.liga_times t where t.participante = p.id and t.temporada = p_temporada) or p.id = public.liga_quem(p_token)), '[]'::json),
    'escalados', coalesce((select json_object_agg(rodada, n) from (select rodada, count(*) n from public.liga_times where temporada = p_temporada group by 1) x), '{}'::json),
    'times', coalesce((select json_agg(json_build_object('a', p.apelido, 'r', t.rodada, 'js', t.jogadores, 'c', t.capitao)) from public.liga_times t join public.liga_participantes p on p.id = t.participante
      join public.liga_mercado w on w.temporada = t.temporada and w.rodada = t.rodada where t.temporada = p_temporada and (w.fecha <= now() or p.id = public.liga_quem(p_token))), '[]'::json)) $$;

create or replace function public.liga_admin_cartola(p_acao text, p_id bigint default null, p_temporada int default null, p_rodada int default null, p_fecha timestamptz default null) returns json language plpgsql security definer set search_path = '' as $$
begin
  if not public.liga_organizador() then return json_build_object('erro', 'Só os organizadores podem fazer isso.'); end if;
  if p_acao = 'soltar' then update public.liga_participantes set jogador = null where id = p_id;
  elsif p_acao = 'prazo' and p_fecha is not null then
    update public.liga_mercado set fecha = p_fecha where temporada = p_temporada and rodada = p_rodada and fecha > now() and p_fecha > now() and p_fecha > abre;
    if not found then return json_build_object('erro', 'Só dá para mudar o prazo de um mercado que ainda não fechou.'); end if;
  else return json_build_object('erro', 'Ação inválida.'); end if;
  return json_build_object('ok', true);
end $$;

revoke all on function public.liga_ser(text, text), public.liga_escalar(text, int, int, text[], text), public.liga_cartola(text, int), public.liga_admin_cartola(text, bigint, int, int, timestamptz) from public, anon, authenticated;
grant execute on function public.liga_ser(text, text), public.liga_escalar(text, int, int, text[], text), public.liga_cartola(text, int) to anon, authenticated;
grant execute on function public.liga_admin_cartola(text, bigint, int, int, timestamptz) to authenticated;
notify pgrst, 'reload schema';
select 'Pronto! Cartola da Liga ativado.' as resultado;
