// Cartola da Liga: mercado, escalação, ranking e times da rodada. As contas ficam em calc.js.
import * as C from "./calc.js?v=7";

export function criarCartola(ctx) {
  const { S, sb, isEditor, esc, $, avatar, P, toast, dialog, route, token, rpc, contaDialog, topo, nick, plural, desenhar, indisponivel } = ctx;
  let st = "carregando", D = null, txt = "", aba = "time", ver = null, ras = null, difer = 0;
  const temp = () => S().season?.number || 1;
  const cs = (n) => "C$ " + n.toFixed(1).replace(".", ","), pt = (n) => n.toFixed(1).replace(".", ","), sinal = (n) => (n > 0 ? "+" : "") + pt(n);
  const agora = () => Date.now() + difer; // relógio do servidor
  const T = (x) => Date.parse(x);
  let memo = null; const conta = () => { const k = S().updatedAt + txt; if (memo?.k !== k) memo = { k, ...C.cartola(S(), D) }; return memo; };

  async function carregar() {
    if (!sb()) { st = "erro"; return; }
    const { data, error } = await sb().rpc("liga_cartola", { p_token: token(), p_temporada: temp() }), antes = st + txt;
    if (error) st = error.code === "PGRST202" || error.code === "42883" ? "desligado" : D ? "ok" : "erro";
    else { difer = T(data.agora) - Date.now(); delete data.agora; D = data; st = "ok"; txt = JSON.stringify(data); }
    if (antes !== st + txt && !document.querySelector(".modal") && !document.activeElement?.matches?.("select, input, textarea") && ["cartola", "tabela", "", "mais", "ativar"].includes(route())) desenhar();
  }
  const aberto = () => D?.mercado.find((w) => T(w.abre) <= agora() && agora() < T(w.fecha));
  const proximo = () => D?.mercado.find((w) => T(w.abre) > agora());
  const fechados = () => (D?.mercado || []).filter((w) => T(w.fecha) <= agora());
  const eu = () => D?.eu && conta().gente.get(D.eu.a);
  const dia = (ms) => new Date(ms).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "2-digit", month: "2-digit" }).replace("-feira", "") + " às " + new Date(ms).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" });
  const fechaEm = (w) => { const f = T(w.fecha); return dia((f - 3 * 36e5) % 864e5 ? f : f - 1000); }; // meia-noite aparece como 23:59 do dia anterior
  const falta = (w) => { const m = Math.max(1, Math.floor((T(w.fecha) - agora()) / 6e4)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60); return d ? `${plural(d, "dia", "dias")}${h ? ` e ${h} h` : ""}` : h ? `${h} h${m % 60 ? ` e ${m % 60} min` : ""}` : `${m} min`; };

  // rascunho do time: começa pelo que já foi salvo na rodada
  function rascunho(w) {
    const salvo = D.eu && D.times.find((t) => t.a === D.eu.a && t.r === w.r), k = w.r + "/" + (D.eu?.a || "");
    if (ras?.k !== k) ras = { k, js: salvo ? [...salvo.js] : [], cap: salvo?.c || null };
    return { salvo, mudou: !salvo || salvo.c !== ras.cap || [...salvo.js].sort().join() !== [...ras.js].sort().join() };
  }
  const gasto = (el) => ras.js.reduce((s, i) => s + (el.get(i)?.preco || 0), 0);

  function status(w) {
    const p = proximo();
    if (w) return `<section class="ca-st on"><div><b>Rodada ${w.r}: mercado aberto</b><span>Fecha ${fechaEm(w)}</span></div><strong>${falta(w)}</strong></section>`;
    return `<section class="ca-st"><div><b>Mercado fechado</b><span>${p ? `O da rodada ${p.r} abre ${dia(T(p.abre))}` : "A temporada do Cartola terminou."}</span></div></section>`;
  }
  function souQuem() {
    return `<section class="panel cx"><h2 class="h2">Você joga a Liga?</h2><p>Ligue a sua conta ao seu nick. Quem joga não pode escalar o próprio adversário da rodada.</p>
      <label class="f" for="csq">Seu nick</label><select id="csq" class="input"><option value="">Escolha…</option><option value="-">Não jogo, sou da torcida</option>${[1, 2].map((d) => `<optgroup label="${d}ª divisão">${S().players.filter((p) => p.division === d).map((p) => `<option value="${esc(p.id)}">${esc(p.nick)}</option>`).join("")}</optgroup>`).join("")}</select>
      <button class="btn" data-n="@ser" style="margin-top:14px">Continuar</button></section>`;
  }
  function vaga(id, el) {
    if (!id) return `<div class="vg vazia"><span>＋</span><small>Vaga</small></div>`;
    const x = el.get(id), cap = ras.cap === id;
    return `<div class="vg ${cap ? "cap" : ""}">${avatar(P(id))}<b>${nick(id)}</b><small>${cs(x.preco)}</small><div><button data-n="@cap:${id}" aria-pressed="${cap}" aria-label="${cap ? "Capitão" : "Tornar capitão"}: ${nick(id)}" title="Capitão">C</button><button data-n="@tira:${id}" aria-label="Tirar ${nick(id)}">×</button></div></div>`;
  }
  function lista(d, el, dinheiro) {
    const sobra = dinheiro - gasto(el), cheio = ras.js.filter((i) => el.get(i).div === d).length >= 3;
    const media = (id) => { const j = C.jogosDe(S(), id).filter((x) => x.m.played); return j.length ? j.reduce((s, x) => s + C.pontosCartola(x.s, x.os, x.c, x.oc), 0) / j.length : 0; };
    return `<section class="panel d${d}"><div class="panel-h"><h2 class="h2">${d}ª divisão</h2><span class="mini">${ras.js.filter((i) => el.get(i).div === d).length} de 3</span></div>${[...el.values()].filter((x) => x.div === d).sort((a, b) => b.preco - a.preco).map((x) => {
      const on = ras.js.includes(x.id), mot = on ? "" : D.eu?.j && x.adv === D.eu.j ? "Seu adversário" : x.jogou ? "Já jogou" : cheio ? "" : x.preco > sobra + 1e-6 ? "Sem saldo" : "", trava = !on && (mot || cheio);
      return `<div class="jg ${on ? "on" : ""} ${trava ? "tr" : ""}">${avatar(P(x.id))}<div class="jg-i"><b>${nick(x.id)}</b><small>${x.adv ? `x ${nick(x.adv)}` : "Sem jogo"} · média ${pt(media(x.id))}</small><small class="meta">Precisa de ${pt(C.metaCartola(x.preco))} para valorizar</small></div><div class="jg-p"><b>${cs(x.preco)}</b><small class="${x.ultima > 0 ? "sobe" : x.ultima < 0 ? "cai" : ""}">${x.ultima ? `${x.ultima > 0 ? "▲" : "▼"} ${pt(Math.abs(x.ultima))}` : "–"}</small></div>
        <button class="btn ${on ? "" : "ghost"} sm" data-n="@${on ? "tira" : "poe"}:${x.id}" ${trava ? "disabled" : ""} aria-label="${on ? "Tirar" : "Escalar"} ${nick(x.id)}">${on ? "✓" : mot || "＋"}</button></div>`; }).join("")}</section>`;
  }
  function viewTime() {
    const w = aberto();
    if (!w) { const u = fechados().at(-1), m = eu(), r = u && m?.rod[u.r]; return status() + (r ? `<h2 class="h2 sec">Seu time na rodada ${u.r}</h2>${cartao(m, u.r)}` : `<section class="panel"><div class="empty">Enquanto isso, veja como estão os times da rodada.</div></section>`); }
    const el = conta().elencos.get(w.r), m = eu(), dinheiro = m ? m.dinheiroEm(w) : C.CARTOLA.inicial;
    if (D.eu && D.eu.j === null) return status(w) + souQuem();
    const { salvo, mudou } = rascunho(w); ras.js = ras.js.filter((i) => el.has(i) && !el.get(i).jogou && !(D.eu?.j && el.get(i).adv === D.eu.j)); if (!ras.js.includes(ras.cap)) ras.cap = null;
    const g = gasto(el), ant = !salvo && !ras.js.length && D.eu && D.times.filter((t) => t.a === D.eu.a && t.r < w.r).sort((a, b) => b.r - a.r)[0];
    return `${status(w)}<section class="campo">${[1, 2].map((d) => { const l = ras.js.filter((i) => el.get(i).div === d); return `<div><h3>${d}ª divisão</h3><div class="vgs">${[0, 1, 2].map((i) => vaga(l[i], el)).join("")}</div></div>`; }).join("")}
      <p class="mini">${ras.cap ? `Capitão: <b>${nick(ras.cap)}</b>, pontua em dobro.` : "Toque no C de um jogador para ser o capitão. Ele pontua em dobro."}</p>${ant ? `<button class="btn ghost sm" data-n="@repete:${ant.r}">Repetir o time da rodada ${ant.r}</button>` : ""}</section>
      <div class="ca-b"><span><small>Dinheiro</small><b>${cs(dinheiro)}</b></span><span><small>Time</small><b>${cs(g)}</b></span><span><small>Sobra</small><b class="${dinheiro - g < -1e-6 ? "cai" : ""}">${cs(dinheiro - g)}</b></span><button class="btn sm" data-n="@salva" ${salvo && !mudou ? "disabled" : ""}>${salvo ? (mudou ? "Salvar troca" : "Time salvo ✓") : `Confirmar ${ras.js.length}/6`}</button></div>
      <div class="grid2">${lista(1, el, dinheiro)}${lista(2, el, dinheiro)}</div>${isEditor() ? `<button class="btn ghost sm sec" data-n="@prazo:${w.r}">Mudar o fechamento deste mercado</button>` : ""}`;
  }
  function cartao(g, r) {
    const x = g.rod[r];
    if (!x) return "";
    if (x.invalido) return `<article class="panel tm"><header><b>${esc(g.a)}</b><strong>0,0</strong></header><p class="mini">Time fora das regras: não pontuou.</p></article>`;
    return `<article class="panel tm ${g.a === D.eu?.a ? "meu" : ""}"><header><div><b>${esc(g.a)}</b><small>${x.feitos} de 6 já jogaram · ${x.v >= 0 ? "valorizou" : "perdeu"} ${cs(Math.abs(x.v))}</small></div><strong>${pt(x.pts)}</strong></header><div class="tm-j">${x.itens.map((i) => `<div>${avatar(P(i.id))}<b>${nick(i.id)}${i.cap ? " <i>C</i>" : ""}</b><span>${i.anulado ? "anulado" : i.pts === null ? "a jogar" : pt(i.pts)}</span></div>`).join("")}</div></article>`;
  }
  function viewRodada() {
    const f = fechados(); if (!f.length) { const w = aberto(); return `<section class="panel"><div class="empty"><b>Os times ficam em segredo até o mercado fechar.</b><br>${w ? `${plural(D.escalados[w.r] || 0, "time confirmado", "times confirmados")} na rodada ${w.r}.` : ""}</div></section>`; }
    const r = f.some((w) => w.r === ver) ? ver : f.at(-1).r, l = [...conta().gente.values()].filter((g) => g.rod[r]).sort((a, b) => b.rod[r].pts - a.rod[r].pts), n = new Map();
    for (const g of l) for (const i of g.rod[r].itens) n.set(i.id, (n.get(i.id) || 0) + 1);
    const top = [...n].sort((a, b) => b[1] - a[1]).slice(0, 3);
    return `<label class="f" for="cvr">Rodada</label><select id="cvr" class="input ca-s" data-nc="@ver">${[...f].reverse().map((w) => `<option value="${w.r}" ${w.r === r ? "selected" : ""}>Rodada ${w.r}</option>`).join("")}</select>
      ${top.length ? `<p class="mini">Mais escalados: ${top.map(([i, q]) => `<b>${nick(i)}</b> (${q})`).join(", ")}</p>` : ""}<div class="tms">${l.map((g) => cartao(g, r)).join("") || `<section class="panel"><div class="empty">Ninguém escalou nesta rodada.</div></section>`}</div>`;
  }
  function viewRanking() {
    const u = fechados().at(-1)?.r, l = [...conta().gente.values()].filter((g) => Object.keys(g.rod).length).sort((a, b) => b.total - a.total || b.dinheiro - a.dinheiro || a.a.localeCompare(b.a));
    if (!u || !l.length) return `<section class="panel"><div class="empty">O ranking começa quando o primeiro mercado fechar.</div></section>`;
    const rico = [...l].sort((a, b) => b.dinheiro - a.dinheiro)[0], vis = l.filter((g) => Object.keys(g.rod).some((r) => +r <= u));
    const mito = [...vis].filter((g) => g.rod[u]?.feitos).sort((a, b) => b.rod[u].pts - a.rod[u].pts)[0];
    return `<div class="hls ca-h">${mito ? `<div class="hl"><small>🎩 Melhor da rodada ${u}</small><b>${esc(mito.a)}</b><p>${pt(mito.rod[u].pts)} pontos</p></div>` : ""}<div class="hl"><small>💰 Mais rico</small><b>${esc(rico.a)}</b><p>${cs(rico.dinheiro)}</p></div></div>
      <section class="panel"><table class="table"><thead><tr><th>#</th><th class="l">Time</th><th>R${u}</th><th>C$</th><th>Total</th></tr></thead><tbody>${vis.map((g, i) => `<tr class="${g.a === D.eu?.a ? "eu" : ""}"><td><span class="pos">${i + 1}</span></td><td class="l"><b>${esc(g.a)}</b>${g.j ? `<small class="ca-n">${nick(g.j)}</small>` : ""}</td><td>${g.rod[u] ? pt(g.rod[u].pts) : "–"}</td><td>${pt(g.dinheiro)}</td><td class="v">${pt(g.total)}</td></tr>`).join("")}</tbody></table></section>`;
  }
  const regras = () => `<details class="panel cx ca-r"><summary>Como funciona</summary><ul>
    <li><b>Time:</b> 3 jogadores da 1ª divisão e 3 da 2ª. Confirme de novo a cada rodada.</li>
    <li><b>Pontos:</b> 2 por partida vencida, mais 3 por vencer o confronto e 1 por coroa feita. Cada coroa sofrida tira 0,5. O capitão pontua em dobro.</li>
    <li><b>Dinheiro:</b> todos começam com ${cs(C.CARTOLA.inicial)}. O que o seu time valorizar ou perder muda o seu dinheiro.</li>
    <li><b>Valorização:</b> cada jogador tem uma meta, que é metade do preço dele (no máximo ${pt(C.CARTOLA.teto)} pontos). Fez mais que a meta, valoriza; fez menos, desvaloriza. Cada ponto de diferença mexe C$ 0,25, e o adversário não importa. O dobro do capitão não conta aqui. O preço vai de C$ 3 a C$ 28.</li>
    <li><b>Mercado:</b> fecha quarta e sábado, às 23:59. Abre ao meio-dia de domingo e de quinta, para a rodada seguinte.</li>
    <li><b>Preços:</b> ficam parados enquanto o mercado está aberto. Resultado que entrar no site depois da abertura só mexe no preço do mercado seguinte.</li>
    <li><b>Jogo adiantado:</b> confronto com resultado antes de o mercado fechar não vale pontos. Jogo atrasado vale quando o resultado sair.</li>
    <li><b>Adversário:</b> quem joga a Liga não pode escalar quem vai enfrentar na rodada.</li></ul></details>`;
  function view() {
    const cab = topo("🎩 Cartola da Liga", "Escale 3 jogadores de cada divisão com dinheiro contado. Quem passa da meta de pontos valoriza.");
    if (st !== "ok") return cab + indisponivel("O Cartola", st);
    if (!D.mercado.length) return cab + `<section class="panel"><div class="empty">O mercado desta temporada ainda não foi aberto.</div></section>`;
    const bar = D.eu ? `<div class="conta"><span>Você está como <b>${esc(D.eu.a)}</b>${D.eu.j ? ` (${nick(D.eu.j)})` : ""}</span><button class="btn ghost sm" data-n="sair">Trocar conta</button></div>` : `<div class="conta"><span>Entre com um apelido e um PIN para salvar o seu time. É a mesma conta do bolão.</span><button class="btn sm" data-n="conta">Entrar ou criar conta</button></div>`;
    return `${cab}${bar}<div class="tabs" role="group" aria-label="Cartola">${[["time", "Meu time"], ["ranking", "Ranking"], ["rodada", "Times"]].map(([k, l]) => `<button data-n="@aba:${k}" aria-pressed="${aba === k}" class="${aba === k ? "on" : ""}">${l}</button>`).join("")}</div>${{ time: viewTime, ranking: viewRanking, rodada: viewRodada }[aba]()}${regras()}`;
  }
  function aviso() { const w = st === "ok" && aberto(); return w ? { r: w.r, fecha: fechaEm(w), meu: !!(D.eu && D.times.some((t) => t.a === D.eu.a && t.r === w.r)) } : null; }
  function faixa() {
    const w = st === "ok" && aberto(); if (!w) return "";
    const meu = D.eu && D.times.some((t) => t.a === D.eu.a && t.r === w.r);
    return `<a class="ca-f" href="#/cartola"><i>🎩</i><span><b>${meu ? `Seu time da rodada ${w.r} está salvo` : `Escale o seu time da rodada ${w.r}`}</b><small>O mercado fecha ${fechaEm(w)}</small></span><em>${meu ? "Ver" : "Escalar"}</em></a>`;
  }
  async function clique(t) {
    const [a, x] = t.dataset.n.slice(1).split(":"), w = aberto();
    if (a === "aba") { aba = x; return desenhar(); }
    if (a === "ser") {
      const v = $("#csq").value; if (!v) return toast("Escolha uma opção.");
      if (v !== "-" && !confirm(`Você é ${P(v).nick}? Depois, só um organizador pode trocar.`)) return;
      const r = await rpc("liga_ser", { p_token: token(), p_jogador: v === "-" ? "" : v }); if (!r) return; if (r.erro) return toast(r.erro);
      $("#csq").blur(); await carregar(); return desenhar();
    }
    if (a === "prazo") return prazoDialog(+x);
    if (!w) { toast("O mercado fechou."); return carregar(); }
    rascunho(w);
    if (a === "poe" && !ras.js.includes(x)) ras.js.push(x);
    if (a === "tira") { ras.js = ras.js.filter((i) => i !== x); if (ras.cap === x) ras.cap = null; }
    if (a === "cap") ras.cap = x;
    if (a === "repete") { const o = D.times.find((q) => q.a === D.eu.a && q.r === +x), el = conta().elencos.get(w.r); ras.js = o.js.filter((i) => !el.get(i)?.jogou && el.get(i)?.adv !== (D.eu.j || "-")); ras.cap = ras.js.includes(o.c) ? o.c : null; }
    if (a !== "salva") return desenhar();
    if (!D.eu) { const meu = { js: [...ras.js], cap: ras.cap }; return contaDialog(() => { const w2 = aberto(); if (!w2 || !D.eu) return; const { salvo } = rascunho(w2); if (!salvo) Object.assign(ras, meu); desenhar(); }); }
    const def = C.defeitoTime(S(), conta().elencos.get(w.r), ras.js, ras.cap, eu().dinheiroEm(w), D.eu.j); if (def) return toast(def);
    if (ras.js.some((i) => conta().elencos.get(w.r).get(i).jogou)) return toast("Tire quem já jogou nesta rodada.");
    t.disabled = true; const r = await rpc("liga_escalar", { p_token: token(), p_temporada: temp(), p_rodada: w.r, p_jogadores: ras.js, p_capitao: ras.cap }); t.disabled = false;
    if (!r) return; if (r.erro) return toast(r.erro);
    toast("Time confirmado! Boa sorte. 🎩"); await carregar(); desenhar();
  }
  function prazoDialog(r) {
    const w = D.mercado.find((q) => q.r === r), loc = new Date(T(w.fecha) - 3 * 36e5).toISOString().slice(0, 16);
    const md = dialog(`Fechamento da rodada ${r}`, `<label class="f" for="cpz">Dia e hora de Brasília</label><input class="input" id="cpz" type="datetime-local" value="${loc}"><p class="mini">Vale para todo mundo, na hora.</p><button class="btn" id="cps">Salvar</button>`, 420);
    $("#cps", md).onclick = async () => { const v = $("#cpz", md).value; if (!v) return; const x = await rpc("liga_admin_cartola", { p_acao: "prazo", p_temporada: temp(), p_rodada: r, p_fecha: v + ":00-03:00" }); if (!x) return; toast(x.erro || "Prazo mudado."); if (x.ok) { md.remove(); await carregar(); desenhar(); } };
  }
  function mudou(t) { if (t.dataset.nc === "@ver") { ver = +t.value; t.blur(); desenhar(); } }
  return { view, faixa, aviso, clique, mudou, carregar, estado: () => st, saiu: () => { if (D) { D.eu = null; txt = ""; } ras = null; carregar(); }, nicks: () => Object.fromEntries((D?.gente || []).filter((g) => g.j).map((g) => [g.a, g.j])) };
}
