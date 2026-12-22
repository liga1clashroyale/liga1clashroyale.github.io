// Telas de esporte: tela de confronto, jogo da rodada, Ranking de Força, Seleção, recordes, prêmios e meta. As contas ficam em calc.js.
import * as C from "./calc.js?v=7";

export function criarEsporte(ctx) {
  const { S, esc, avatar, P, purl, pid2q, byQ, query, matchRow, cardTile, cardUsage, eachDeck, deckKey, copyBtn, fmtDate, todayISO, topo, quem, nick, plural, selos, falas, fala, pc, bolao, desenhar } = ctx;
  let rodada = 0;
  const memo = {}; const cache = (k, f) => { const v = S().updatedAt; if (memo[k]?.v !== v) memo[k] = { v, r: f() }; return memo[k].r; };
  const forca = () => cache("f", () => C.rankingForca(S())), vezes = () => cache("v", () => C.vezesSelecao(S())), recs = () => cache("r", () => C.recordes(S()));
  const link = (m) => `#/rivalidade?a=${pid2q(m.p1)}&b=${pid2q(m.p2)}`;
  const feitos = (id) => C.jogosDe(S(), id).filter((x) => x.m.played);
  const cartel = (id) => { const f = feitos(id), v = f.filter((x) => x.won).length; return `${v}-${f.length - v}`; };
  const apelido = (id) => { const s = selos().get(id)?.[0]; return s ? `${C.SELOS[s.k][0]} ${C.SELOS[s.k][1]}` : ""; };
  const bolas = (id) => feitos(id).slice(-5).map((x) => `<i class="fd ${x.won ? "w" : "l"}">${x.won ? "V" : "D"}</i>`).join("") || "–";
  const seq = (id) => { let n = 0; for (const x of feitos(id).reverse()) { if (!x.won) break; n++; } return n; };

  /* ---------- contagem regressiva ---------- */
  const alvo = (r, m) => (m.date && m.time ? `${m.date}T${m.time}:00-03:00` : `${r.end}T23:59:00-03:00`);
  const resta = (iso) => { const m = Math.floor((Date.parse(iso) - Date.now()) / 6e4); if (m < 0) return "Em instantes"; const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return d ? `${d}d ${h}h ${m % 60}min` : h ? `${h}h ${m % 60}min` : `${m}min`; };
  setInterval(() => document.querySelectorAll("[data-cd]").forEach((x) => { x.textContent = resta(x.dataset.cd); }), 15000);
  const contagem = (r, m) => { const a = alvo(r, m); return `<span class="vs-cd"><small>${m.date && m.time ? `${fmtDate(m.date)} às ${esc(m.time)}` : "Prazo da rodada"}</small><b data-cd="${a}">${resta(a)}</b></span>`; };

  /* ---------- jogo da rodada (início) ---------- */
  const canto = (id, l) => { const p = P(id), f = forca().linhas.find((x) => x.p.id === id); return `<span class="vs-p ${l}">${avatar(p, "duel-ava")}<b>${esc(p.nick)}</b><small>${cartel(id)} · ${f?.pos ?? "–"}º em força</small></span>`; };
  function destaque() {
    const l = C.jogoDaRodada(S(), todayISO()); if (!l.length) return "";
    const [a, b] = l;
    return `<section class="sec vs-h"><a class="vs-card" href="${link(a.m)}"><span class="vs-k">Jogo da rodada ${a.r.number} · ${a.r.division}ª divisão</span><span class="vs-l">${canto(a.m.p1, "r")}<i class="vs-x">VS</i>${canto(a.m.p2, "b")}</span>${contagem(a.r, a.m)}</a>
      ${b ? `<a class="vs-co" href="${link(b.m)}"><small>Principal da ${b.r.division}ª divisão</small><span class="who">${avatar(P(b.m.p1))}<b>${nick(b.m.p1)}</b></span><i>x</i><span class="who inv">${avatar(P(b.m.p2))}<b>${nick(b.m.p2)}</b></span></a>` : ""}${avisoRecorde()}</section>`;
  }

  /* ---------- tela de confronto ---------- */
  function confronto() {
    const a = byQ(query().get("a")), b = byQ(query().get("b"));
    if (!a || !b || a === b) return `<section class="panel"><div class="empty">Confronto não encontrado. <a href="#/rivalidades">Ver os clássicos</a></div></section>`;
    const js = C.jogosDe(S(), a.id).filter((x) => x.opp === b.id), pr = js.find((x) => !x.m.played), ja = js.filter((x) => x.m.played), t = [a, b].map((p) => { const l = C.tabela(S(), p.division), i = l.findIndex((r) => r.p.id === p.id); return { ...l[i], pos: i + 1, f: forca().linhas.find((x) => x.p.id === p.id), seq: seq(p.id), sel: vezes().get(p.id) || 0, mv: feitos(p.id).filter((x) => x.won).sort((x, y) => y.s - y.os - x.s + x.os || y.c - y.oc - x.c + x.oc)[0] }; });
    const lin = (l, f, { menor = false, m = (v) => v } = {}) => { const [x, y] = t.map(f), c = x === y ? 0 : (x > y) !== menor ? 1 : 2; return `<div class="tp"><b class="${c === 1 ? "best" : ""}">${m(x)}</b><span>${l}</span><b class="${c === 2 ? "best" : ""}">${m(y)}</b></div>`; };
    const dec = (n) => n.toFixed(1).replace(".", ","), md = (k) => (r) => (r.pj ? r[k] / r.pj : 0), ch = C.chanceConfronto(C.forca(S()), a.id, b.id);
    const v = ja.filter((x) => x.won).length, fav = [a, b].map((p) => cardUsage(p.id).troops.slice(0, 4)), rds = (p) => { const s = new Set(); eachDeck(({ r, pid }) => pid === p.id && s.add(r.number)); return [...s].sort((x, y) => x - y).join(", "); };
    const fs = falas().filter((f) => [a.id, b.id].includes(f.quem) && [a.id, b.id].includes(f.alvo));
    const lado = (p, l) => `<a class="vs-p ${l}" href="${purl(p.id)}">${avatar(p, "duel-ava")}<b>${esc(p.nick)}</b><small>${esc(p.name)}</small>${apelido(p.id) ? `<em>${apelido(p.id)}</em>` : ""}</a>`;
    return `<section class="vs-card big"><span class="vs-k">${pr ? `Rodada ${pr.r.number} · ${pr.r.division}ª divisão` : ja.length ? "Confronto encerrado nesta temporada" : "Duelo entre divisões"}</span><span class="vs-l">${lado(a, "r")}<i class="vs-x">VS</i>${lado(b, "b")}</span>${pr ? contagem(pr.r, pr.m) : ""}</section>
      <section class="panel tape"><h2 class="h2">Frente a frente</h2>
        <div class="tp"><b>${cartel(a.id)}</b><span>Cartel (vitórias e derrotas)</span><b>${cartel(b.id)}</b></div>
        ${a.division === b.division ? lin("Posição na tabela", (r) => r.pos, { menor: true, m: (n) => n + "º" }) : `<div class="tp"><b>${t[0].pos}º<small> ${a.division}ª div</small></b><span>Posição na tabela</span><b>${t[1].pos}º<small> ${b.division}ª div</small></b></div>`}
        ${lin("Ranking de Força", (r) => r.f.pos, { menor: true, m: (n) => n + "º" })}${lin("Partidas vencidas", (r) => r.pts)}${lin("Coroas por confronto", md("cg"), { m: dec })}${lin("Coroas sofridas por confronto", md("cp"), { menor: true, m: dec })}${lin("Vitórias seguidas agora", (r) => r.seq)}${lin("Vezes na Seleção da Rodada", (r) => r.sel)}
        <div class="tp"><div class="form5">${bolas(a.id)}</div><span>Últimos 5</span><div class="form5">${bolas(b.id)}</div></div>
        <div class="tp txt"><b>${t[0].mv ? `${t[0].mv.s}x${t[0].mv.os} em ${nick(t[0].mv.opp)}` : "–"}</b><span>Maior vitória</span><b>${t[1].mv ? `${t[1].mv.s}x${t[1].mv.os} em ${nick(t[1].mv.opp)}` : "–"}</b></div></section>
      <section class="panel sec cx"><h2 class="h2">Quem é o favorito?</h2><div class="cabo"><i style="width:${100 * ch}%"></i></div><div class="cabo-l"><span>${esc(a.nick)} <b>${pc(ch)}</b></span><span><b>${pc(1 - ch)}</b> ${esc(b.nick)}</span></div><p class="mini">Estimativa pelas partidas vencidas até aqui.${pr ? ` <a href="#/bolao">Dê o seu palpite</a>` : ""}</p></section>
      <section class="panel sec"><div class="panel-h"><h2 class="h2">Jogos entre eles</h2>${ja.length ? `<span class="mini">${nick(a.id)} ${v} x ${ja.length - v} ${nick(b.id)}</span>` : ""}</div>${js.length ? js.map((x) => matchRow(x)).join("") : `<div class="empty">Eles estão em divisões diferentes e não se enfrentam nesta temporada.</div>`}</section>
      ${fav[0].length && fav[1].length ? `<section class="panel sec cx"><h2 class="h2">Cartas preferidas</h2><div class="cmp-fav">${[a, b].map((p, i) => `<div><h3>${esc(p.nick)}</h3><div class="deck">${fav[i].map(([n, c]) => cardTile(n, `<div class="uses">${c.uses}x</div>`)).join("")}</div><p class="mini">Decks cadastrados nas rodadas ${rds(p)}.</p></div>`).join("")}</div></section>` : ""}
      ${fs.length ? `<h2 class="h2 sec">No mural</h2><div class="mural">${fs.map((f) => fala(f)).join("")}</div>` : ""}`;
  }

  /* ---------- Ranking de Força ---------- */
  function viewForca() {
    const { linhas, base } = forca(), mx = linhas[0].e, mn = linhas.at(-1).e;
    return topo("⚡ Ranking de Força", "As duas divisões numa lista só. Vencer alguém forte vale mais, e as rodadas do fim pesam mais.") + `<section class="panel fz">${linhas.map((x) => `<div class="fz-l ${x.pos < 4 ? "p" + x.pos : ""}"><strong>${x.pos}</strong><em class="${x.mov > 0 ? "sobe" : x.mov < 0 ? "cai" : ""}">${x.mov > 0 ? "▲" + x.mov : x.mov < 0 ? "▼" + -x.mov : "="}</em>${quem(x.p.id)}<small class="tag d${x.p.division}">${x.p.division}ª</small><span class="fz-n">${Math.round(x.e)}</span><div class="barra"><i style="width:${8 + (92 * (x.e - mn)) / (mx - mn || 1)}%"></i></div></div>`).join("")}</section>
      <p class="mini">${base ? `As setas comparam com o fim da rodada ${base}. ` : ""}Como as divisões não se enfrentam, a 1ª começa a temporada com ${C.FORCA.d1} pontos e a 2ª com ${C.FORCA.d2}. Este ranking não muda a tabela oficial.</p>`;
  }

  /* ---------- Seleção da Rodada ---------- */
  function viewSelecao() {
    const rds = C.rodadasSelecao(S()), cab = topo("🏟️ Seleção da Rodada", "Os 3 melhores de cada divisão entram na arena. O melhor de todos leva a coroa.");
    if (!rds.length) return cab + `<section class="panel"><div class="empty">A primeira seleção sai quando a rodada terminar nas duas divisões.</div></section>`;
    const n = rds.includes(rodada) ? rodada : rds.at(-1), l = C.selecao(S(), n), rk = [...vezes()].sort((a, b) => b[1] - a[1] || P(a[0]).nick.localeCompare(P(b[0]).nick)).slice(0, 8);
    const pos = (x) => `<a class="ar-p ${x === l[0] ? "mvp" : ""}" href="${purl(x.id)}">${x === l[0] ? `<i>👑</i>` : ""}${avatar(P(x.id))}<b>${nick(x.id)}</b><small>${x.s}x${x.os} · ${x.c} a ${x.oc} coroas</small><span>${x.pts.toFixed(1).replace(".", ",")}</span></a>`;
    return `${cab}<label class="f" for="slr">Rodada</label><select id="slr" class="input ca-s" data-nc="%sel">${[...rds].reverse().map((x) => `<option value="${x}" ${x === n ? "selected" : ""}>Rodada ${x}</option>`).join("")}</select>
      <section class="arena"><h2>2ª divisão</h2><div class="ar-l">${l.filter((x) => x.div === 2).map(pos).join("")}</div><div class="rio"><span></span><span></span></div><div class="ar-l">${l.filter((x) => x.div === 1).map(pos).join("")}</div><h2>1ª divisão</h2></section>
      <section class="panel cx sec"><h2 class="h2">Quem mais apareceu</h2>${rk.map(([id, q]) => `<div class="lin">${quem(id)}<strong class="ok">${plural(q, "vez", "vezes")}</strong></div>`).join("")}</section>
      <p class="mini">A nota é a mesma do Cartola: 2 por partida vencida, 3 por vencer o confronto, 1 por coroa feita e menos 0,5 por coroa sofrida.</p>`;
  }

  /* ---------- recordes ---------- */
  const REC = { seq: ["🔥", "Maior sequência", (v) => `${v} vitórias seguidas`], coroas: ["👑", "Mais coroas num confronto", (v) => `${v} coroas`], goleada: ["💥", "Maior goleada", (v) => `${v} coroas de saldo`], jogo: ["🎆", "Confronto com mais coroas", (v) => `${v} coroas somadas`], total: ["🏦", "Mais coroas na temporada", (v) => `${v} coroas`], vassoura: ["🧹", "Mais vitórias por 3 x 0", (v) => plural(v, "vez", "vezes")], zerado: ["🧱", "Mais confrontos sem levar coroa", (v) => plural(v, "confronto", "confrontos")], zebra: ["🦓", "Maior zebra", (v) => `${v} pontos de força a menos`] };
  const recInfo = (x) => (x.m ? `${x.m.p1 === x.id ? `${x.m.s1}x${x.m.s2}` : `${x.m.s2}x${x.m.s1}`} contra ${nick(x.opp)}, rodada ${x.r.number} (${x.r.division}ª div)` : `${P(x.id).division}ª divisão`);
  const novos = () => C.recordesNovos(S());
  function avisoRecorde() { const k = novos()[0]; if (!k) return ""; const r = recs()[k]; return `<a class="rec-n" href="#/recordes"><i>🚨</i><span><b>Novo recorde da Liga!</b><small>${REC[k][1]}: ${nick(r.quem[0].id)}, ${REC[k][2](r.v)}</small></span></a>`; }
  function viewRecordes() {
    const r = recs(), nv = novos();
    return topo("📖 Recordes da Liga", `As maiores marcas da temporada ${S().season?.number || 1}, desde a rodada 1.`) + `<div class="cqs">${Object.entries(REC).map(([k, [i, t, f]]) => `<section class="panel cq"><h2><i>${i}</i>${t}${nv.includes(k) ? `<span class="live">NOVO</span>` : ""}</h2>${r[k] ? `<p class="rec-v">${f(r[k].v)}</p>${r[k].quem.slice(0, 4).map((x) => (k === "jogo" ? `<div class="lin"><span><b>${nick(x.m.p1)}</b> ${x.m.s1}x${x.m.s2} <b>${nick(x.m.p2)}</b><small>Rodada ${x.r.number}, ${x.r.division}ª div · coroas ${x.m.c1} a ${x.m.c2}</small></span></div>` : `<div class="lin">${quem(x.id)}<span class="mini">${recInfo(x)}</span></div>`)).join("")}${r[k].quem.length > 4 ? `<p class="mini">E mais ${r[k].quem.length - 4} empatados.</p>` : ""}` : `<p class="mini">Ainda sem dono.</p>`}</section>`).join("")}</div>`;
  }

  /* ---------- prêmios ---------- */
  function decks() { // decks com pelo menos 2 partidas de vencedor conhecido
    const mp = new Map(); eachDeck(({ pid, d, won }) => { if (d.troops.length !== 8) return; const k = deckKey(d), o = mp.get(k) || { d, uses: 0, w: 0, n: 0, q: new Set() }; o.uses++; o.q.add(pid); if (won !== null) { o.n++; if (won) o.w++; } mp.set(k, o); });
    return [...mp.values()];
  }
  const melhorDeck = () => decks().filter((o) => o.n >= 3).sort((a, b) => (b.w + 1) / (b.n + 2) - (a.w + 1) / (a.n + 2) || b.uses - a.uses)[0];
  function viewPremios() {
    const p = cache("p", () => C.premios(S())), abertos = p.fim ? Math.min(10, 1 + Math.floor((Date.now() - (p.ult || Date.now())) / 864e5)) : 0, dk = melhorDeck(), rk = bolao()[0], ate = S().rounds.reduce((e, r) => (r.end > e ? r.end : e), "");
    const card = (i, t, d, c) => `<section class="panel cq"><h2><i>${i}</i>${t}</h2><p>${d}</p>${c || `<p class="mini">Ainda sem favorito.</p>`}</section>`, l = (id, x) => `<div class="lin">${quem(id)}<span class="mini">${x}</span></div>`;
    return topo("🏆 Prêmios da temporada", p.fim ? "A temporada acabou. Um nome do top 10 é revelado por dia, até o Jogador do Ano." : `Quem está na frente até agora. Os vencedores saem depois da rodada ${p.n}, em ${fmtDate(ate)}.`)
      + `<section class="panel cx t10"><h2 class="h2">Top 10 da temporada</h2><p class="mini">${p.fim ? (abertos < 10 ? "O próximo nome sai amanhã." : "Lista completa.") : "Fica em segredo até o fim. Depois, um nome por dia, do 10º ao 1º."}</p><div class="t10-l">${p.top.map((x, i) => ({ x, n: i + 1 })).reverse().map(({ x, n }) => (n > 10 - abertos ? `<a href="${purl(x.p.id)}" class="t10-p ${n === 1 ? "um" : ""}"><strong>${n}</strong>${avatar(x.p)}<b>${esc(x.p.nick)}</b></a>` : `<span class="t10-p sec-r"><strong>${n}</strong><span class="ava">?</span><b>Em segredo</b></span>`)).join("")}</div></section>
      <div class="cqs sec">${card("🌱", "Revelação", "Quem mais cresceu no Ranking de Força da metade ao fim.", p.revelacao ? l(p.revelacao.id, `+${p.revelacao.v} pontos`) : `<p class="mini">Começa a contar depois da rodada ${Math.floor(p.n / 2)}.</p>`)}
      ${card("🦓", "Zebra do Ano", "A vitória mais improvável, a partir da rodada 3.", p.zebra && l(p.zebra.id, recInfo(p.zebra)))}
      ${card("⚔️", "Melhor ataque", "Quem mais fez coroas.", p.ataque && l(p.ataque.p.id, `${p.ataque.cg} coroas`))}
      ${card("🧱", "Melhor defesa", "Quem menos leva coroas por confronto.", p.defesa && l(p.defesa.p.id, `${(p.defesa.cp / p.defesa.pj).toFixed(1).replace(".", ",")} por confronto`))}
      ${card("🎯", "Palpiteiro do Ano", "O 1º do ranking do bolão.", rk?.pts ? `<div class="lin"><b>${esc(rk.a)}</b><span class="mini">${plural(rk.pts, "ponto", "pontos")}</span></div>` : "")}</div>
      ${dk ? `<section class="panel cx sec"><h2 class="h2">🃏 Melhor deck</h2><p class="mini">Usado por ${[...dk.q].map(nick).join(" e ")}: ${dk.w} de ${dk.n} vencidas. Só entram partidas com deck cadastrado e vencedor conhecido.</p><div class="deck eight">${dk.d.troops.map((n) => cardTile(n)).join("")}</div><div style="margin-top:12px">${copyBtn(dk.d)}</div></section>` : ""}`;
  }

  /* ---------- meta da Liga ---------- */
  function viewMeta() {
    const us = new Map(), rd = new Map(); let n = 0; const divs = new Set();
    eachDeck(({ r, d, won }) => { if (d.troops.length !== 8) return; n++; divs.add(r.division); rd.set(r.number, (rd.get(r.number) || 0) + 1); for (const t of d.troops) { const o = us.get(t) || { u: 0, w: 0, n: 0, r: {} }; o.u++; o.r[r.number] = (o.r[r.number] || 0) + 1; if (won !== null) { o.n++; if (won) o.w++; } us.set(t, o); } });
    const cab = topo("🧠 Meta da Liga", "O que mais ganha, o que está em alta e quem joga diferente.");
    if (!n) return cab + `<section class="panel"><div class="empty">O relatório aparece quando houver decks cadastrados.</div></section>`;
    const ok = [...rd].filter(([, q]) => q >= 20).map(([x]) => x).sort((a, b) => a - b), u = ok.at(-1), a = ok.at(-2), tx = (o, r) => (o.r[r] || 0) / rd.get(r);
    const bar = (t, v, l, w) => `<div class="wr"><div class="wr-c">${cardTile(t)}</div><div><b>${esc(t)}</b><div class="wr-bar"><i style="width:${w}%"></i></div><small>${l}</small></div><strong>${v}</strong></div>`;
    const win = [...us].filter(([, o]) => o.n >= 6).sort((x, y) => (y[1].w + 1) / (y[1].n + 2) - (x[1].w + 1) / (x[1].n + 2)).slice(0, 6).map(([t, o]) => bar(t, pc(o.w / o.n), `${o.w} de ${o.n} partidas`, (100 * o.w) / o.n)).join("");
    const alta = a ? [...us].map(([t, o]) => [t, o, tx(o, u) - tx(o, a)]).filter((x) => x[2] > .04).sort((x, y) => y[2] - x[2]).slice(0, 5).map(([t, o, d]) => bar(t, "+" + Math.round(100 * d), `De ${pc(tx(o, a))} para ${pc(tx(o, u))} dos decks`, 100 * tx(o, u))).join("") : "";
    const dif = decks().filter((o) => o.uses > 1).map((o) => ({ ...o, i: o.d.troops.reduce((s, t) => s + us.get(t).u, 0) / 8 })).sort((x, y) => x.i - y.i)[0];
    return `${cab}<div class="bar">Feito com ${plural(n, "deck cadastrado", "decks cadastrados")}, das rodadas ${[...rd.keys()].sort((x, y) => x - y).join(", ")}. ${divs.has(2) ? "" : "A 2ª divisão ainda não tem decks cadastrados."}</div>
      <div class="grid2"><section class="panel cx"><h2 class="h2">Cartas que mais ganham</h2>${win || `<div class="empty">Poucas partidas com vencedor conhecido.</div>`}<p class="mini">Mínimo de 6 partidas com vencedor conhecido.</p></section>
      <section class="panel cx"><h2 class="h2">Em alta</h2>${alta || `<div class="empty">Precisa de duas rodadas com decks.</div>`}${a ? `<p class="mini">Da rodada ${a} para a ${u}, em pontos percentuais.</p>` : ""}</section></div>
      ${dif ? `<section class="panel cx sec"><h2 class="h2">🦄 O deck mais diferente</h2><p class="mini">De ${[...dif.q].map(nick).join(" e ")}: cartas que quase ninguém mais usa na Liga. Usado ${plural(dif.uses, "vez", "vezes")}.</p><div class="deck eight">${dif.d.troops.map((x) => cardTile(x)).join("")}</div><div style="margin-top:12px">${copyBtn(dif.d)}</div></section>` : ""}`;
  }

  return { destaque, confronto, views: { forca: viewForca, selecao: viewSelecao, recordes: viewRecordes, premios: viewPremios, meta: viewMeta }, titulos: { forca: "Ranking de Força", selecao: "Seleção da Rodada", recordes: "Recordes", premios: "Prêmios", meta: "Meta da Liga" },
    vezes: (id) => vezes().get(id) || 0, mudou(t) { if (t.dataset.nc === "%sel") { rodada = +t.value; t.blur(); desenhar(); } } };
}
