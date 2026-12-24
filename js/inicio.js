// Página inicial: placares, jogo da rodada, classificação, agenda e destaques.
import * as C from "./calc.js?v=11";

export function viewInicio({ S, esc, P, avatar, purl, pid2q, fmtDate, todayISO, standings, zone, latest, upcoming, whenText, roundStar, currentRound, nov }) {
  const nick = (id) => esc(P(id).nick), conf = (m) => `#/rivalidade?a=${pid2q(m.p1)}&b=${pid2q(m.p2)}`;
  const cab = (t, l, h) => `<header class="cab"><h2>${t}</h2>${l ? `<a href="${h}">${l}</a>` : ""}</header>`;
  const feitos = S.rounds.reduce((n, r) => n + r.matches.filter((m) => m.played).length, 0), todos = S.rounds.reduce((n, r) => n + r.matches.length, 0);
  const cartel = (id) => { const f = C.jogosDe(S, id).filter((x) => x.m.played), v = f.filter((x) => x.won).length; return [v, f.length - v]; };
  const qtd = (n, a, b) => `${n} ${n === 1 ? a : b}`;

  const placar = latest().slice(0, 10).map(({ r, m }) => { const l = (id, s, v) => `<span class="${v ? "vence" : ""}"><b>${nick(id)}</b><strong>${s}</strong></span>`;
    return `<button class="pl d${r.division}" data-match="${m.id}"><small>Rodada ${r.number}, ${r.division}ª divisão</small>${l(m.p1, m.s1, m.s1 > m.s2)}${l(m.p2, m.s2, m.s2 > m.s1)}</button>`; }).join("");

  const [a, b] = C.jogoDaRodada(S, todayISO());
  const lado = (id, k) => { const [v, d] = cartel(id); return `<div class="jr-p ${k}">${avatar(P(id), "jr-e")}<h3>${nick(id)}</h3><p>${qtd(v, "vitória", "vitórias")}, ${qtd(d, "derrota", "derrotas")}</p></div>`; };
  let jogo = "";
  if (a) {
    const ch = Math.round(100 * C.chanceConfronto(C.forca(S), a.m.p1, a.m.p2)), quando = a.m.date ? whenText(a) : `até ${fmtDate(a.r.end)}, às 23:59`;
    jogo = `<section class="jr"><div class="jr-c"><p class="jr-t">Jogo da rodada ${a.r.number}</p><div class="jr-l">${lado(a.m.p1, "e")}${lado(a.m.p2, "d")}</div></div>
      <div class="jr-b"><div class="jr-f"><b>${ch}%</b><div><i style="width:${ch}%"></i></div><b>${100 - ch}%</b><small>Chance de vencer o confronto</small></div><p>${a.r.division}ª divisão, ${quando}</p><a class="btn" href="${conf(a.m)}">Ver confronto</a></div>
      ${b ? `<a class="jr-o" href="${conf(b.m)}"><span>Destaque da ${b.r.division}ª divisão</span><b>${nick(b.m.p1)} x ${nick(b.m.p2)}</b></a>` : ""}</section>`;
  }

  const tab = (d) => `<section class="tb d${d}">${cab(`${d}ª divisão`, "Compartilhar", "")}<table class="cl-t"><thead><tr><th>Pos.</th><th class="l">Jogador</th><th><abbr title="Confrontos jogados">J</abbr></th><th><abbr title="Vitórias">V</abbr></th><th><abbr title="Derrotas">D</abbr></th><th><abbr title="Saldo de coroas">SC</abbr></th><th><abbr title="Partidas vencidas">Pts</abbr></th></tr></thead><tbody>${standings(d).map((r, i) => `<tr class="${zone(d, i + 1)}"><td>${i + 1}</td><td class="l"><a class="who" href="${purl(r.p.id)}">${avatar(r.p)}<b>${esc(r.p.nick)}</b></a></td><td>${r.pj}</td><td class="f">${r.v}</td><td>${r.d}</td><td>${r.sc > 0 ? "+" : ""}${r.sc}</td><td>${r.pts}</td></tr>`).join("")}</tbody></table>
    <p class="lg">${d === 1 ? `<i class="copa"></i>Vaga na Copa <i class="rebx"></i>Rebaixamento` : `<i class="acesso"></i>Acesso e Copa <i class="copa2"></i>Vaga na Copa`}</p></section>`.replace('<a href="">Compartilhar</a>', `<button class="lk" data-share="t:${d}">Compartilhar</button>`);

  const agenda = (d) => { const l = upcoming(d).slice(0, 5); return l.length ? `<div class="ag d${d}"><h3>${d}ª divisão</h3>${l.map((x) => `<button data-match="${x.m.id}"><span>${avatar(P(x.m.p1))}<b>${nick(x.m.p1)}</b></span><em>${x.m.date ? whenText(x) : `R${x.r.number}`}</em><span class="r"><b>${nick(x.m.p2)}</b>${avatar(P(x.m.p2))}</span></button>`).join("")}</div>` : ""; };

  const linhas = [1, 2].flatMap((d) => { const s = roundStar(d); return s ? [[`Melhor da rodada ${s.r.number}`, s.p, `${s.s} a ${s.os} contra ${esc(s.o.nick)}`, d]] : []; });
  const sq = S.players.map((p) => { let n = 0; for (const x of C.jogosDe(S, p.id).filter((y) => y.m.played).reverse()) { if (!x.won) break; n++; } return [p, n]; }).sort((x, y) => y[1] - x[1])[0]; if (sq?.[1] > 1) linhas.push(["Maior sequência", sq[0], `${sq[1]} vitórias seguidas`, sq[0].division]);
  const f1 = C.rankingForca(S).linhas[0]; if (feitos) linhas.push(["Líder do Ranking de Força", f1.p, `${Math.round(f1.e)} pontos`, f1.p.division]);

  const mk = nov.mercado(), part = [["cartola", "Cartola da Liga", mk ? (mk.meu ? `Seu time da rodada ${mk.r} está salvo` : `Mercado da rodada ${mk.r} fecha ${mk.fecha}`) : "Escale 3 jogadores de cada divisão"], ["bolao", "Bolão", "Palpite os placares da rodada"], ["selecao", "Seleção da Rodada", "Os 6 melhores da última rodada"], ["meta", "Meta do Clash Royale", "Cartas e decks do topo da ranqueada"]];
  return `<h1 class="sr">Liga 1 de Clash Royale</h1>
    ${placar ? `<section class="pls" aria-label="Últimos resultados">${placar}</section>` : ""}
    ${jogo}${nov.recorde()}
    <div class="tm-l"><h2>Classificação</h2><p>Temporada ${S.season?.number || 1}, rodada ${Math.max(currentRound(1), 1)} de 18. ${feitos} de ${todos} confrontos jogados.</p><a class="btn" href="#/classificacao">Ver tabela completa</a></div>
    <div class="duplo">${tab(1)}${tab(2)}</div>
    <section>${cab("Próximos confrontos", "Ver calendário", "#/partidas")}<div class="duplo">${agenda(1)}${agenda(2)}</div></section>
    <div class="duplo largo"><section>${cab("Destaques", "Ver recordes", "#/recordes")}<div class="ds">${linhas.map(([t, p, x, d]) => `<a href="${purl(p.id)}">${avatar(p)}<span><small>${t}, ${d}ª divisão</small><b>${esc(p.nick)}</b></span><em>${x}</em></a>`).join("")}</div></section>
    <section>${cab("Participe", "Ver tudo", "#/mais")}<div class="ds pt">${part.map(([k, t, x]) => `<a href="#/${k}"><span><b>${t}</b><small>${x}</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></a>`).join("")}</div></section></div>`;
}
