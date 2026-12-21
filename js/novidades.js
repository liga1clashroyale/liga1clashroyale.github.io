// Telas novas: bolão, craque, mural, simulador, chances, posições, conquistas, figurinhas, clássicos, retrospectiva e inscrição.
import * as C from "./calc.js?v=6";
import { criarCartola } from "./cartola.js?v=6";

export function criarNovidades(ctx) {
  const { S, sb, isEditor, esc, $, avatar, P, purl, pid2q, byQ, query, route, matchRow, cardTile, cardUsage, commit, toast, dialog, render, fmtDate, todayISO, saveCanvas, zone } = ctx;
  const guarda = { ler(k) { try { return localStorage.getItem(k); } catch { return null; } }, por(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* sem armazenamento */ } } };
  let div = 1, foco = {}, com = null, comEstado = "carregando", comTxt = "";
  let sim = {}, simRodada = {}; try { sim = JSON.parse(guarda.ler("liga-sim") || "{}") || {}; } catch { sim = {}; }
  const temp = () => S().season?.number || 1;
  const nick = (id) => esc(P(id).nick);
  const quem = (id) => `<a class="who" href="${purl(id)}">${avatar(P(id))}<b>${nick(id)}</b></a>`;
  const abas = () => `<div class="tabs" role="group" aria-label="Divisão">${[1, 2].map((x) => `<button data-n="div:${x}" aria-pressed="${div === x}" class="${div === x ? "on" : ""}">${x}ª divisão</button>`).join("")}</div>`;
  const topo = (t, p, x = "") => `<div class="pg-h"><h1 class="h2">${t}</h1><p>${p}</p>${x}</div>`;
  const pc = (x) => (x <= 0 ? "0%" : x < .01 ? "<1%" : x >= 1 ? "100%" : x > .99 ? ">99%" : Math.round(x * 100) + "%");
  const memo = {}; const cache = (k, f) => { const v = S().updatedAt; if (memo[k]?.v !== v) memo[k] = { v, r: f() }; return memo[k].r; };
  const chances = (d) => cache("ch" + d, () => C.chances(S(), d));
  const selos = () => cache("selos", () => C.conquistas(S()));
  const ultimaCheia = (d) => C.rodadasCheias(S(), d).at(-1) || 0;
  const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;

  /* ---------- comunidade (Supabase) ---------- */
  const token = () => guarda.ler("liga-token");
  async function carregar() {
    cart.carregar();
    if (!sb()) { comEstado = "erro"; return; }
    const { data, error } = await sb().rpc("liga_comunidade", { p_token: token() });
    const antes = comEstado + comTxt;
    if (error) comEstado = error.code === "PGRST202" || error.code === "42883" ? "desligado" : com ? "ok" : "erro";
    else { com = data; comEstado = "ok"; comTxt = JSON.stringify(data); if (token() && !data.eu) guarda.por("liga-token", null); }
    if (antes !== comEstado + comTxt && !document.querySelector(".modal") && !document.activeElement?.matches?.("select, input, textarea") && ["tabela", "", "bolao", "craque", "inscricao", "mais", "ativar"].includes(route())) desenhar();
  }
  // redesenha sem perder o foco do teclado
  function desenhar() { const k = document.activeElement?.dataset?.n; render(); if (k) document.querySelector(`[data-n="${CSS.escape(k)}"]`)?.focus({ preventScroll: true }); }
  async function rpc(nome, args) {
    if (!sb()) { toast("Sem conexão com o servidor."); return null; }
    const { data, error } = await sb().rpc(nome, args);
    if (error) { toast("Não deu certo agora. Tente de novo."); return null; }
    if (data?.sair) { guarda.por("liga-token", null); if (com) com.eu = null; toast(data.erro); desenhar(); contaDialog(); return null; }
    return data;
  }
  function indisponivel(oque, st = comEstado) {
    if (st === "ok") return "";
    if (st === "carregando") return `<section class="panel"><div class="empty">Carregando…</div></section>`;
    if (st === "erro") return `<section class="panel"><div class="empty">Não consegui falar com o servidor. Recarregue a página em instantes.</div></section>`;
    return `<section class="panel"><div class="empty"><b>${oque} abre em breve.</b><br>Os organizadores estão preparando tudo.${isEditor() ? `<br><br><a class="btn sm" href="#/ativar">Ativar agora</a>` : ""}</div></section>`;
  }
  function contaBarra(para) {
    return com?.eu ? `<div class="conta"><span>Você está como <b>${esc(com.eu)}</b></span><button class="btn ghost sm" data-n="sair">Trocar conta</button></div>`
      : `<div class="conta"><span>Entre com um apelido e um PIN para ${para}.</span><button class="btn sm" data-n="conta">Entrar ou criar conta</button></div>`;
  }
  function contaDialog(depois) {
    let nova = true;
    const md = dialog("Entrar na brincadeira", `<div class="tabs"><button data-m="1" class="on">Criar conta</button><button data-m="0">Já tenho conta</button></div>
      <form><label class="f" for="ap">Apelido (aparece no ranking)</label><input class="input" id="ap" maxlength="20" autocomplete="username" required>
      <label class="f" for="pn" style="margin-top:12px">PIN de 4 a 8 números</label><input class="input" id="pn" type="password" inputmode="numeric" pattern="[0-9]{4,8}" maxlength="8" autocomplete="off" required>
      <p class="mini">Invente um PIN só para o site; não use a senha do banco nem do celular. Se esquecer, um organizador cria outro.</p><p class="erro" role="alert"></p><button class="btn" style="width:100%">Continuar</button></form>`, 420);
    md.querySelectorAll("[data-m]").forEach((b) => b.onclick = () => { nova = b.dataset.m === "1"; md.querySelectorAll("[data-m]").forEach((x) => x.classList.toggle("on", x === b)); });
    $("form", md).onsubmit = async (e) => {
      e.preventDefault(); const b = $("form .btn", md); b.disabled = true;
      const r = await rpc("liga_entrar", { p_apelido: $("#ap", md).value, p_pin: $("#pn", md).value, p_nova: nova }); b.disabled = false;
      if (!r) return; if (r.erro) { $(".erro", md).textContent = r.erro; return; }
      guarda.por("liga-token", r.token); md.remove(); toast(`Bem-vindo, ${r.apelido}!`); await Promise.all([carregar(), cart.carregar()]); desenhar(); depois?.();
    };
    $("#ap", md).focus();
  }

  /* ---------- bolão ---------- */
  const botoes = (m, marcado, acao) => `<div class="pl4" role="group" aria-label="Placar">${C.PLACARES.map(([a, b]) => `<button data-n="${acao}:${m.id}:${a}" aria-pressed="${marcado === a}" aria-label="${nick(m.p1)} ${a} a ${b} ${nick(m.p2)}" class="${marcado === a ? "on" : ""}">${a}x${b}</button>`).join("")}</div>`;
  const dupla = (m) => `<div class="dp"><span class="who">${avatar(P(m.p1))}<b>${nick(m.p1)}</b></span><i>x</i><span class="who inv">${avatar(P(m.p2))}<b>${nick(m.p2)}</b></span></div>`;
  function viewBolao() {
    const cab = topo("🎯 Bolão da rodada", "Palpite o placar dos confrontos e suba no ranking. Placar exato vale 3 pontos; só o vencedor, 1.");
    if (comEstado !== "ok") return cab + indisponivel("O bolão");
    const v = C.validos(S(), com.palpites), meus = new Map(v.filter((x) => x.a === com.eu).map((x) => [x.j, x.s]));
    const galera = new Map(); for (const x of v) { const g = galera.get(x.j) || [0, 0]; g[x.s > 1 ? 0 : 1]++; galera.set(x.j, g); }
    const rds = S().rounds.filter((r) => r.division === div && r.matches.some((m) => C.aberto(m))).slice(0, 3);
    const jogos = rds.map((r) => `<section class="panel d${div} bl"><div class="round-h"><div>Rodada ${r.number}</div><span>${fmtDate(r.start)} a ${fmtDate(r.end)}</span></div>${r.matches.filter((m) => C.aberto(m)).map((m) => {
      const g = galera.get(m.id), n = g ? g[0] + g[1] : 0;
      return `<div class="pal">${dupla(m)}${botoes(m, meus.get(m.id), "pal")}<small>${m.date && m.time ? `Fecha ${fmtDate(m.date)} às ${esc(m.time)}` : ""}${n && m.date && m.time ? " · " : ""}${n ? `${g[0] === g[1] ? "galera dividida" : `${Math.round((100 * Math.max(...g)) / n)}% da galera vai de ${nick(g[0] > g[1] ? m.p1 : m.p2)}`}` : ""}</small></div>`; }).join("")}</section>`).join("");
    const rk = C.ranking(S(), com.palpites), feitos = v.filter((x) => x.a === com.eu && x.m.played).sort((a, b) => b.r.number - a.r.number).slice(0, 8);
    return `${cab}${contaBarra("palpitar")}<div class="duas"><div>${abas()}${jogos || `<section class="panel"><div class="empty">Nenhum confronto aberto nesta divisão.</div></section>`}</div>
      <div><section class="panel cx"><h2 class="h2">🏆 Ranking</h2>${rk.length ? `<ol class="rk">${rk.slice(0, 30).map((r) => `<li class="${r.a === com.eu ? "eu" : ""}"><b>${esc(r.a)}</b><span>${r.feitos ? `${plural(r.exatos, "exato", "exatos")} · acertou ${r.certos} de ${r.feitos}` : plural(r.abertos, "palpite esperando resultado", "palpites esperando resultado")}</span><strong>${r.pts}</strong></li>`).join("")}</ol>` : `<div class="empty">Ninguém palpitou ainda. Seja o primeiro!</div>`}</section>
      ${feitos.length ? `<section class="panel cx"><h2 class="h2">Seus últimos palpites</h2>${feitos.map((x) => { const p = C.pontos(x.m, x.s); return `<div class="lin"><span>${nick(x.m.p1)} <b>${x.m.s1}x${x.m.s2}</b> ${nick(x.m.p2)}<small>Você: ${x.s}x${3 - x.s}</small></span><strong class="${p ? "ok" : ""}">+${p}</strong></div>`; }).join("")}</section>` : ""}
      <p class="mini">O palpite pode ser trocado até fechar. Confronto com horário marcado fecha nesse horário. Sem horário, valem os palpites feitos até ${C.MARGEM_H} horas antes de o resultado entrar no site.</p></div></div>`;
  }

  /* ---------- craque ---------- */
  const votosDe = (k) => (com?.votos || []).filter((v) => v.r === k).sort((a, b) => b.n - a.n);
  const candidatos = (d, n) => S().rounds.find((r) => r.division === d && r.number === n).matches.flatMap((m) => [[m.p1, m.p2, m.s1, m.s2, m.c1, m.c2], [m.p2, m.p1, m.s2, m.s1, m.c2, m.c1]]).sort((a, b) => b[2] - a[2] || b[4] - b[5] - a[4] + a[5] || b[4] - a[4]);
  function viewCraque() {
    const cab = topo("⭐ Craque da rodada", "Quem jogou mais na última rodada encerrada? A votação vai até a próxima rodada da divisão terminar.");
    if (comEstado !== "ok") return cab + indisponivel("A votação");
    const n = ultimaCheia(div), k = `${temp()}/${div}/${n}`;
    if (!n) return cab + abas() + `<section class="panel"><div class="empty">A votação começa quando a primeira rodada terminar.</div></section>`;
    const vs = votosDe(k), tot = vs.reduce((s, v) => s + v.n, 0), meu = com.meus[k];
    const ant = C.rodadasCheias(S(), div).filter((x) => x !== n).reverse().map((x) => [x, votosDe(`${temp()}/${div}/${x}`)]).filter(([, v]) => v.length);
    return `${cab}${contaBarra("votar")}${abas()}<section class="panel d${div} cx"><h2 class="h2">Rodada ${n}</h2><p class="mini">${plural(tot, "voto", "votos")}</p>${candidatos(div, n).map(([p, o, s, os, c, oc]) => { const q = vs.find((v) => v.p === p)?.n || 0;
      return `<div class="vt ${meu === p ? "eu" : ""}">${quem(p)}<div class="vt-i"><small>${s}x${os} contra ${nick(o)} · 👑 ${c} a ${oc}</small><div class="barra"><i style="width:${tot ? (100 * q) / tot : 0}%"></i></div></div><button class="btn ${meu === p ? "" : "ghost"} sm" data-n="voto:${k}:${p}" aria-pressed="${meu === p}" aria-label="Votar em ${nick(p)}">${meu === p ? "✓ " : ""}${tot ? plural(q, "voto", "votos") : "Votar"}</button></div>`; }).join("")}</section>
      ${ant.length ? `<section class="panel cx sec"><h2 class="h2">Craques anteriores</h2>${ant.map(([x, v]) => `<div class="lin">${v.filter((y) => y.n === v[0].n).map((y) => quem(y.p)).join("")}<span class="mini">Rodada ${x} · ${plural(v[0].n, "voto", "votos")}</span></div>`).join("")}</section>` : ""}`;
  }
  function craques() {
    if (comEstado !== "ok") return [];
    return [1, 2].map((d) => { const n = ultimaCheia(d), v = n ? votosDe(`${temp()}/${d}/${n}`) : []; return v.length ? `<div class="hl"><small>🗳️ Craque da galera · rodada ${n} · ${d}ª divisão</small>${v.filter((x) => x.n === v[0].n).slice(0, 2).map((x) => quem(x.p)).join("")}<p>${plural(v[0].n, "voto", "votos")}. <a href="#/craque">Votar</a></p></div>` : ""; });
  }

  /* ---------- mural ---------- */
  const ST = { aberta: ["⏳", "Em aberto"], cumpriu: ["✅", "Cumpriu"], pipocou: ["🍿", "Pipocou"], resenha: ["💬", "Resenha"] };
  const falas = () => [...(S().wall || [])].sort((a, b) => (b.data || "").localeCompare(a.data || ""));
  const fala = (f, ed) => `<article class="fala ${f.st}"><header>${f.quem ? quem(f.quem) : `<b>${esc(f.nome || "Anônimo")}</b>`}<span class="carimbo">${ST[f.st]?.[0] || ""} ${ST[f.st]?.[1] || ""}</span></header><blockquote>“${esc(f.texto)}”</blockquote><footer>${f.data ? fmtDate(f.data) : ""}${f.alvo ? ` · para ${nick(f.alvo)}` : ""}${ed ? ` <button class="btn ghost sm" data-n="fala:${esc(f.id)}">Editar</button>` : ""}</footer></article>`;
  function viewMural() {
    const l = falas(), n = (s) => l.filter((f) => f.st === s).length;
    return topo("💬 Mural da resenha", "Promessas e pérolas do grupo. Depois do jogo vem o carimbo.", isEditor() ? `<button class="btn sm" data-n="fala:">＋ Nova frase</button>` : "")
      + (l.length ? `<div class="chips esq"><span class="chip">✅ <b>${n("cumpriu")}</b> cumpridas</span><span class="chip">🍿 <b>${n("pipocou")}</b> pipocadas</span><span class="chip">⏳ <b>${n("aberta")}</b> em aberto</span></div><div class="mural">${l.map((f) => fala(f, isEditor())).join("")}</div>`
        : `<section class="panel"><div class="empty"><b>O mural está esperando a primeira pérola.</b><br>Viu uma promessa boa no grupo? Mande para os organizadores.</div></section>`);
  }
  function falaDialog(id) {
    const f = (S().wall || []).find((x) => x.id === id) || { st: "aberta", data: todayISO(), texto: "" };
    const op = (v) => `<option value="">Ninguém em especial</option>` + S().players.map((p) => `<option value="${esc(p.id)}" ${v === p.id ? "selected" : ""}>${esc(p.nick)}</option>`).join("");
    const md = dialog(id ? "Editar frase" : "Nova frase", `<label class="f" for="ft">Frase, do jeito que a pessoa escreveu</label><textarea id="ft" rows="3" maxlength="280">${esc(f.texto)}</textarea>
      <div class="form-row" style="margin-top:12px"><div><label class="f" for="fq">Quem falou</label><select id="fq">${op(f.quem)}</select></div><div><label class="f" for="fa">Para quem</label><select id="fa">${op(f.alvo)}</select></div></div>
      <div class="form-row"><div><label class="f" for="fd">Dia</label><input class="input" id="fd" type="date" value="${esc(f.data)}"></div><div><label class="f" for="fs">Carimbo</label><select id="fs">${Object.entries(ST).map(([k, v]) => `<option value="${k}" ${f.st === k ? "selected" : ""}>${v.join(" ")}</option>`).join("")}</select></div></div>
      <div class="acts wrap"><button class="btn" id="fo">Salvar</button>${id ? `<button class="btn ghost" id="fx">Apagar</button>` : ""}</div>`);
    $("#fo", md).onclick = async () => {
      const n = { id: id || Math.random().toString(36).slice(2, 10), texto: $("#ft", md).value.trim().replace(/^["“]|["”]$/g, ""), quem: $("#fq", md).value, alvo: $("#fa", md).value, data: $("#fd", md).value, st: $("#fs", md).value };
      if (!n.texto || !n.quem) return toast("Preencha a frase e quem falou.");
      if (await commit((s) => { s.wall = [...(s.wall || []).filter((x) => x.id !== n.id), n]; }, "Frase no mural!", "Mural: " + n.texto.slice(0, 50))) md.remove();
    };
    if (id) $("#fx", md).onclick = async () => { if (confirm("Apagar esta frase do mural?") && await commit((s) => { s.wall = (s.wall || []).filter((x) => x.id !== id); }, "Frase apagada.", "Apagou uma frase do mural")) md.remove(); };
  }

  /* ---------- simulador ---------- */
  function viewSimulador() {
    const agora = C.tabela(S(), div), depois = C.tabela(S(), div, { sim }), antes = new Map(agora.map((r, i) => [r.p.id, i]));
    const rds = S().rounds.filter((r) => r.division === div && r.matches.some((m) => !m.played)), i = Math.max(0, rds.findIndex((r) => r.number === simRodada[div])), r = rds[i];
    const falta = rds.reduce((n, x) => n + x.matches.filter((m) => !m.played && !sim[m.id]).length, 0), feitos = rds.reduce((n, x) => n + x.matches.filter((m) => !m.played && sim[m.id]).length, 0);
    if (!r) return topo("🔮 Simulador", "A temporada desta divisão já terminou.") + abas();
    return `${topo("🔮 Simulador", "Escolha os placares que faltam e veja a tabela mudar na hora. Só você vê; nada disso é oficial.")}${abas()}
      <div class="duas"><section class="panel d${div} bl"><div class="round-h pager"><button class="btn ghost sm" data-n="sr:${rds[i - 1]?.number}" ${i ? "" : "disabled"} aria-label="Rodada anterior">◀</button><div>Rodada ${r.number}</div><button class="btn ghost sm" data-n="sr:${rds[i + 1]?.number}" ${i < rds.length - 1 ? "" : "disabled"} aria-label="Próxima rodada">▶</button></div>
      ${r.matches.map((m) => m.played ? `<div class="pal feito">${dupla(m)}<small>Resultado oficial: ${m.s1}x${m.s2}</small></div>` : `<div class="pal">${dupla(m)}${botoes(m, sim[m.id]?.[0], "sim")}</div>`).join("")}
      <div class="acts wrap cx"><button class="btn sm" data-n="sorteio" ${falta ? "" : "disabled"}>🎲 Sortear o que falta</button><button class="btn ghost sm" data-n="limpar" ${feitos ? "" : "disabled"}>Limpar</button><span class="mini">${falta ? `${plural(falta, "jogo", "jogos")} sem palpite` : "Temporada completa!"}</span></div></section>
      <section class="panel d${div}"><div class="panel-h"><h2 class="h2">${feitos ? "Tabela simulada" : "Tabela atual"}</h2></div><table class="table"><thead><tr><th>#</th><th class="l">Jogador</th><th>V</th><th>P</th><th>SC</th></tr></thead><tbody>${depois.map((x, p) => { const d = antes.get(x.p.id) - p; return `<tr><td><span class="pos ${zone(div, p + 1)}">${p + 1}</span></td><td class="l"><span class="who">${avatar(x.p)}<b>${esc(x.p.nick)}</b>${d ? `<em class="${d > 0 ? "sobe" : "cai"}">${d > 0 ? "▲" : "▼"}${Math.abs(d)}</em>` : ""}</span></td><td class="v">${x.v}</td><td>${x.pts}</td><td class="sc">${x.sc > 0 ? "+" : ""}${x.sc}</td></tr>`; }).join("")}</tbody></table>
      <p class="mini cx">Na simulação, cada partida vencida vale 1 coroa.</p></section></div>`;
  }

  /* ---------- chances ---------- */
  function viewChances() {
    const l = chances(div), col = div === 1 ? [["titulo", "Título"], ["copa", "G4 e Copa"], ["queda", "Rebaixamento"]] : [["titulo", "Título"], ["acesso", "Acesso"], ["copa", "Vaga na Copa"]];
    return `${topo("📊 Chances de cada um", "O computador joga o resto da temporada 4.000 vezes e conta onde cada um termina.")}${abas()}
      <section class="panel d${div}"><table class="table ch"><thead><tr><th class="l">Jogador</th>${col.map(([, t]) => `<th>${t}</th>`).join("")}</tr></thead><tbody>${l.map((r) => `<tr><td class="l">${quem(r.p.id)}</td>${col.map(([k]) => `<td><b>${r.fim ? pc(r[k]) : r[k] >= 1 ? ">99%" : pc(r[k])}</b><div class="barra ${k === "queda" ? "ruim" : ""}"><i style="width:${100 * r[k]}%"></i></div></td>`).join("")}</tr>`).join("")}</tbody></table>
      <p class="mini cx">É uma estimativa, não uma previsão. Usa só as partidas vencidas até agora e os confrontos que faltam. Com poucas rodadas, um ou dois resultados mudam bastante os números.</p></section>`;
  }

  /* ---------- posições ---------- */
  function viewPosicoes() {
    const { rodadas, linhas } = C.posicoes(S(), div), N = linhas.size, cab = topo("📈 Sobe e desce", "A posição de cada um ao fim de cada rodada. Toque em um nome para destacar.");
    if (rodadas.length < 2) return cab + abas() + `<section class="panel"><div class="empty">O gráfico aparece depois da segunda rodada encerrada.</div></section>`;
    const lista = C.tabela(S(), div, { ate: rodadas.at(-1) }).map((r) => r.p), sel = lista.some((p) => p.id === foco[div]) ? foco[div] : lista[0].id;
    const W = Math.min(innerWidth, 1100) < 700 ? 360 : 860, L = 26, R = 128, T = 14, H = 34, X = (i) => L + (i * (W - L - R)) / (rodadas.length - 1), Y = (p) => T + (p - .5) * H, B = T + N * H;
    const cam = (l) => l.map((p, i) => `${i ? "L" : "M"}${X(i).toFixed(1)} ${Y(p)}`).join("");
    const ordem = [...lista.filter((p) => p.id !== sel), P(sel)];
    const l = linhas.get(sel), d = l[0] - l.at(-1);
    return `${cab}${abas()}<section class="panel d${div} cx"><h2 class="h2">${esc(P(sel).nick)}</h2><p>Começou em ${l[0]}º e está em <b>${l.at(-1)}º</b>${d ? `: ${d > 0 ? "subiu" : "caiu"} ${plural(Math.abs(d), "posição", "posições")}` : ", na mesma posição"}. Melhor momento: ${Math.min(...l)}º.</p>
      <svg class="graf" viewBox="0 0 ${W} ${B + 26}" role="group" aria-label="Posição por rodada na ${div}ª divisão">
      ${[...Array(N)].map((_, i) => `<text x="4" y="${Y(i + 1) + 4}" class="ex">${i + 1}</text><line x1="${L}" x2="${W - R}" y1="${Y(i + 1)}" y2="${Y(i + 1)}" class="gr"/>`).join("")}
      ${rodadas.map((n, i) => `<text x="${X(i)}" y="${B + 18}" class="ex m">R${n}</text>`).join("")}
      ${ordem.map((p) => { const on = p.id === sel, li = linhas.get(p.id), nm = [...p.nick.trim()], y = Y(li.at(-1)); return `<g class="${on ? "sel" : ""}" data-foco="${esc(p.id)}"><path d="${cam(li)}" class="ln"/><path d="${cam(li)}" class="alvo"/>${li.map((v, i) => `<circle cx="${X(i)}" cy="${Y(v)}" r="${on ? 5 : 4}"><title>${esc(p.nick)}: ${v}º na rodada ${rodadas[i]}</title></circle>`).join("")}<text x="${W - R + 12}" y="${y + 4}" class="nm">${esc(nm.length > 14 ? nm.slice(0, 13).join("") + "…" : nm.join(""))}</text></g>`; }).join("")}</svg>
      <label class="f" for="pf">Destacar</label><select id="pf" class="input" data-nc="foco">${lista.map((p) => `<option value="${esc(p.id)}" ${p.id === sel ? "selected" : ""}>${esc(p.nick)}</option>`).join("")}</select>
      <h3 class="h3">Em números</h3><div class="rola"><table class="table"><thead><tr><th class="l">Jogador</th>${rodadas.map((n) => `<th>R${n}</th>`).join("")}</tr></thead><tbody>${lista.map((p) => `<tr class="${p.id === sel ? "eu" : ""}"><td class="l">${esc(p.nick)}</td>${linhas.get(p.id).map((v) => `<td>${v}º</td>`).join("")}</tr>`).join("")}</tbody></table></div>
      <p class="mini">Só entram rodadas em que todos os confrontos da divisão já aconteceram.</p></section>`;
  }

  /* ---------- conquistas ---------- */
  const selo = (k, info) => `<span class="selo"><i>${C.SELOS[k][0]}</i><span><b>${C.SELOS[k][1]}</b><small>${esc(info)}</small></span></span>`;
  function selosDe(id) { const l = selos().get(id) || []; return l.length ? `<section class="panel sec cx"><h2 class="h2">🏅 Conquistas</h2><div class="selos">${l.map((x) => selo(x.k, x.info)).join("")}</div></section>` : ""; }
  function viewConquistas() {
    const m = selos();
    return topo("🏅 Conquistas", "Selos que o site entrega sozinho, a cada resultado novo.") + `<div class="cqs">${Object.entries(C.SELOS).map(([k, [ic, n, d]]) => {
      const l = S().players.filter((p) => m.get(p.id).some((x) => x.k === k));
      return `<section class="panel cq"><h2><i>${ic}</i>${n}</h2><p>${d}</p>${l.length ? l.map((p) => `<div class="lin">${quem(p.id)}<span class="mini">${esc(m.get(p.id).find((x) => x.k === k).info)}</span></div>`).join("") : `<p class="mini">Ninguém conquistou ainda.</p>`}</section>`; }).join("")}</div>`;
  }

  /* ---------- figurinhas ---------- */
  function ficha(p) {
    const t = C.tabela(S(), p.division), i = t.findIndex((r) => r.p.id === p.id), pos = i + 1;
    return { ...t[i], pos, rar: pos === 1 ? ["Lendária", "len"] : pos <= 4 ? ["Épica", "epi"] : pos <= 7 ? ["Rara", "rar"] : ["Comum", "com"], num: String(S().players.indexOf(p) + 1).padStart(2, "0"), fav: cardUsage(p.id).troops[0]?.[0] || "", sel: (selos().get(p.id) || []).slice(0, 4) };
  }
  function figura(p) {
    const f = ficha(p);
    return `<article class="fig ${f.rar[1]}"><div class="fig-t"><span>Nº ${f.num}</span><span>${f.rar[0]}</span></div>${avatar(p, "fig-f")}<h2>${esc(p.nick)}</h2><p>${esc(p.name)} · ${p.division}ª divisão</p>
      <div class="fig-n"><span><b>${f.pos}º</b>lugar</span><span><b>${f.v}</b>${f.v === 1 ? "vitória" : "vitórias"}</span><span><b>${f.cg}</b>coroas</span></div>
      <div class="fig-c">${f.fav ? `<div>${cardTile(f.fav)}</div><small>Carta favorita</small>` : `<small>Sem decks cadastrados</small>`}</div><div class="fig-s">${f.sel.map((x) => `<i title="${C.SELOS[x.k][1]}">${C.SELOS[x.k][0]}</i>`).join("") || "&nbsp;"}</div></article>`;
  }
  function viewFigurinhas() {
    const um = byQ(query().get("id")), l = um ? [um] : S().players.filter((p) => p.division === div);
    return topo("🎴 Figurinhas da Liga", "A raridade muda com a posição na tabela: líder é Lendária, G4 é Épica.", um ? `<a href="#/figurinhas">Ver o álbum completo</a>` : "") + (um ? "" : abas())
      + `<div class="album ${um ? "uma" : ""}">${l.map((p) => `<div>${figura(p)}<button class="btn sm" data-n="fig:${esc(p.id)}">Compartilhar</button></div>`).join("")}</div>`;
  }
  const imagem = (src) => new Promise((ok) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });
  async function tela(W, H, cores) {
    await Promise.all([document.fonts.load("60px 'Lilita One'"), document.fonts.load("800 30px Inter")]).catch(() => {});
    const c = document.createElement("canvas"); c.width = W; c.height = H; const x = c.getContext("2d"), g = x.createLinearGradient(0, 0, W, H); cores.forEach((k, i) => g.addColorStop(i / (cores.length - 1), k)); x.fillStyle = g; x.fillRect(0, 0, W, H);
    const cx = (X, Y, w, h, r, f) => { x.beginPath(); x.roundRect(X, Y, w, h, r); x.fillStyle = f; x.fill(); };
    const tx = (t, X, Y, tam, cor, { al = "center", max = W - 120, disp = false } = {}) => { t = String(t); let s = tam; const fo = () => (x.font = disp ? `${s}px 'Lilita One',sans-serif` : `800 ${s}px Inter,sans-serif`); fo(); while (x.measureText(t).width > max && s > 16) { s -= 2; fo(); } x.fillStyle = cor; x.textAlign = al; x.textBaseline = "middle"; x.fillText(t, X, Y); };
    const im = (i, X, Y, w, h, r) => { x.save(); x.beginPath(); x.roundRect(X, Y, w, h, r); x.clip(); const e = Math.max(w / i.width, h / i.height); x.drawImage(i, X + (w - i.width * e) / 2, Y + (h - i.height * e) / 2, i.width * e, i.height * e); x.restore(); };
    return { c, x, cx, tx, im };
  }
  const arq = (s) => s.normalize("NFD").replace(/[^\w ]/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "jogador";
  const rosto = async (p) => (p.photo && (await imagem(p.photo))) || (await imagem("assets/rei.webp"));
  async function figImagem(id) {
    const p = P(id), f = ficha(p), cor = { len: ["#7c3aed", "#db2777", "#f59e0b"], epi: ["#4c1d95", "#7e22ce"], rar: ["#9a3412", "#ea580c"], com: ["#1e3a8a", "#2563eb"] }[f.rar[1]];
    const { c, cx, tx, im } = await tela(900, 1260, cor), r = await rosto(p);
    cx(36, 36, 828, 1188, 48, "rgba(7,10,24,.82)"); tx("Nº " + f.num, 90, 96, 32, "#ffe58a", { al: "left" }); tx(f.rar[0].toUpperCase(), 810, 96, 32, "#ffe58a", { al: "right" });
    cx(240, 146, 420, 420, 60, cor.at(-1)); if (r) im(r, 252, 158, 396, 396, 50);
    tx(p.nick.trim(), 450, 640, 84, "#f8c537", { disp: true, max: 740 }); tx(`${p.name} · ${p.division}ª divisão`, 450, 712, 32, "#d5dbf7");
    [[f.pos + "º", "lugar"], [f.v, f.v === 1 ? "vitória" : "vitórias"], [f.cg, "coroas"]].forEach(([v, l], i) => { const X = 90 + i * 250; cx(X, 764, 220, 150, 26, "rgba(255,255,255,.09)"); tx(v, X + 110, 824, 66, "#fff", { disp: true, max: 200 }); tx(l, X + 110, 884, 26, "#a3acd6"); });
    if (f.fav) { tx("Carta favorita", 450, 972, 26, "#a3acd6"); tx(f.fav, 450, 1020, 40, "#fff", { max: 740 }); }
    if (f.sel.length) tx(f.sel.map((s) => C.SELOS[s.k][0]).join("  "), 450, f.fav ? 1100 : 1030, f.fav ? 54 : 72, "#fff");
    tx("liga1clashroyale.github.io", 450, 1180, 26, "#ffe58a"); await saveCanvas(c, `figurinha-${arq(p.nick)}.png`);
  }

  /* ---------- clássicos ---------- */
  function resumo(js, a, b) {
    const t = { va: 0, vb: 0, pa: 0, pb: 0, ca: 0, cb: 0, n: 0 };
    for (const { m } of js) if (m.played) { const i = m.p1 === a; t.n++; const s = i ? [m.s1, m.s2, m.c1, m.c2] : [m.s2, m.s1, m.c2, m.c1]; t.pa += s[0]; t.pb += s[1]; t.ca += s[2]; t.cb += s[3]; s[0] > s[1] ? t.va++ : t.vb++; }
    return t;
  }
  function viewRivalidades() {
    return topo("🔥 Clássicos", "Os confrontos mais quentes do momento: gente próxima na tabela, no alto dela, e com jogo equilibrado.") + abas() + `<div class="cls">${C.classicos(S(), div).slice(0, 10).map((x) => { const t = resumo(x.js, x.a, x.b);
      return `<a class="cl d${div}" href="#/rivalidade?a=${pid2q(x.a)}&b=${pid2q(x.b)}"><span class="cl-p">${avatar(P(x.a))}<b>${nick(x.a)}</b><small>${x.pa}º</small></span><span class="cl-m">${t.n ? `<strong>${t.pa} x ${t.pb}</strong><small>partidas</small>` : `<strong>VS</strong><small>inédito</small>`}</span><span class="cl-p">${avatar(P(x.b))}<b>${nick(x.b)}</b><small>${x.pb}º</small></span></a>`; }).join("")}</div>
      <p class="mini">Quer outro par? Use <a href="#/comparar">Comparar jogadores</a>.</p>`;
  }
  function viewRivalidade() {
    const a = byQ(query().get("a")), b = byQ(query().get("b"));
    if (!a || !b || a === b) return `<section class="panel"><div class="empty">Clássico não encontrado. <a href="#/rivalidades">Ver todos</a></div></section>`;
    const js = C.jogosDe(S(), a.id).filter((x) => x.opp === b.id), t = resumo(js, a.id, b.id), pr = js.find((x) => !x.m.played), fs = falas().filter((f) => [a.id, b.id].includes(f.quem) && [a.id, b.id].includes(f.alvo));
    const ch = pr && C.chanceConfronto(C.forca(S()), a.id, b.id), lin = (l, x, y) => `<div class="cmp"><b class="${x > y ? "best" : ""}">${x}</b><span>${l}</span><b class="${y > x ? "best" : ""}">${y}</b></div>`;
    return `<section class="panel d${a.division} cx clas"><div class="scoreline"><a href="${purl(a.id)}">${avatar(a, "duel-ava")}<b>${esc(a.nick)}</b></a><div class="big">VS</div><a href="${purl(b.id)}">${avatar(b, "duel-ava")}<b>${esc(b.nick)}</b></a></div>
      ${t.n ? lin("Confrontos vencidos", t.va, t.vb) + lin("Partidas vencidas", t.pa, t.pb) + lin("Coroas", t.ca, t.cb) : `<p class="empty">${js.length ? "Eles ainda não se enfrentaram nesta temporada." : "Eles estão em divisões diferentes e não se enfrentam nesta temporada."}</p>`}</section>
      ${js.length ? `<section class="panel sec"><div class="panel-h"><h2 class="h2">Todos os confrontos</h2></div>${js.map((x) => matchRow(x)).join("")}</section>` : ""}
      ${pr ? `<section class="panel sec cx"><h2 class="h2">Quem leva o próximo?</h2><div class="cabo"><i style="width:${100 * ch}%"></i></div><div class="cabo-l"><span>${esc(a.nick)} <b>${pc(ch)}</b></span><span><b>${pc(1 - ch)}</b> ${esc(b.nick)}</span></div><p class="mini">Estimativa pelas partidas vencidas até aqui. <a href="#/bolao">Dê o seu palpite</a></p></section>` : ""}
      ${fs.length ? `<h2 class="h2 sec">No mural</h2><div class="mural">${fs.map((f) => fala(f)).join("")}</div>` : ""}`;
  }

  /* ---------- retrospectiva ---------- */
  function retro(p) {
    const js = C.jogosDe(S(), p.id), f = js.filter((x) => x.m.played), v = f.filter((x) => x.won), saldo = (x) => x.c - x.oc, t = ficha(p), ps = C.posicoes(S(), p.division).linhas.get(p.id);
    const mv = [...v].sort((a, b) => b.s - b.os - a.s + a.os || saldo(b) - saldo(a))[0], pd = f.filter((x) => !x.won).sort((a, b) => a.s - a.os - b.s + b.os || saldo(a) - saldo(b))[0];
    const dk = new Set(); for (const x of f) for (const g of x.m.games || []) { const d = g?.[p.id]; if (d?.troops?.length === 8) dk.add([...d.troops].sort().join("|")); }
    const top = cardUsage(p.id).troops[0];
    return { t, f, v, mv, pd, fim: js.length > 0 && f.length === js.length, itens: [
      ["🏁", `${plural(f.length, "confronto", "confrontos")}`, `${plural(v.length, "vitória", "vitórias")} e ${plural(f.length - v.length, "derrota", "derrotas")}`],
      ["👑", `${plural(t.cg, "coroa", "coroas")}`, `saldo de ${t.sc > 0 ? "+" : ""}${t.sc}`],
      ps.length && ["📈", `${Math.min(...ps)}º lugar`, "foi a melhor posição ao fim de uma rodada"],
      C.maiorSequencia(S(), p.id) > 1 && ["🔥", `${C.maiorSequencia(S(), p.id)} seguidas`, "maior sequência de vitórias"],
      mv && ["💪", `${mv.s}x${mv.os} em ${P(mv.opp).nick.trim()}`, `a maior vitória, na rodada ${mv.r.number}`],
      pd && ["🩹", `${pd.s}x${pd.os} para ${P(pd.opp).nick.trim()}`, `a derrota mais doída, na rodada ${pd.r.number}`],
      top && ["🃏", top[0], `carta mais usada, em ${plural(top[1].uses, "partida", "partidas")}`],
      dk.size > 0 && ["🦎", plural(dk.size, "deck diferente", "decks diferentes"), "nas partidas com deck cadastrado"],
    ].filter(Boolean) };
  }
  function viewRetro() {
    const p = byQ(query().get("id")), cab = topo("🎬 Retrospectiva", "A temporada de cada um em poucos cartões, pronta para mandar no grupo.");
    const esc1 = `<label class="f" for="rs">Jogador</label><select id="rs" class="input" data-nc="retro"><option value="">Escolha…</option>${[1, 2].map((d) => `<optgroup label="${d}ª divisão">${S().players.filter((x) => x.division === d).map((x) => `<option value="${pid2q(x.id)}" ${x === p ? "selected" : ""}>${esc(x.nick)}</option>`).join("")}</optgroup>`).join("")}</select>`;
    if (!p) return `${cab}<section class="panel cx">${esc1}</section>`;
    const r = retro(p);
    return `${cab}<section class="panel cx">${esc1}</section>${r.f.length ? `<section class="retro"><header>${avatar(p, "duel-ava")}<div><small>Temporada ${temp()}${r.fim ? "" : " · parcial"}</small><h2>${esc(p.nick)}</h2><p>${r.t.pos}º lugar na ${p.division}ª divisão</p></div></header><div class="rt">${r.itens.map(([i, a, b]) => `<div><i>${i}</i><b>${esc(a)}</b><span>${b}</span></div>`).join("")}</div>
      <button class="btn" data-n="retroimg:${esc(p.id)}">Compartilhar imagem</button></section>` : `<section class="panel sec"><div class="empty">${esc(p.nick)} ainda não jogou nesta temporada.</div></section>`}`;
  }
  async function retroImagem(id) {
    const p = P(id), r = retro(p), n = r.itens.length, { c, cx, tx, im } = await tela(1080, 470 + n * 128 + 90, ["#5b0f22", "#1a1240", "#0f3a92"]), i = await rosto(p);
    if (i) im(i, 60, 70, 220, 220, 48); tx(`TEMPORADA ${temp()}${r.fim ? "" : " · PARCIAL"}`, 320, 110, 30, "#d5dbf7", { al: "left", max: 700 }); tx(p.nick.trim(), 320, 180, 84, "#f8c537", { al: "left", max: 700, disp: true }); tx(`${r.t.pos}º lugar na ${p.division}ª divisão`, 320, 252, 36, "#fff", { al: "left", max: 700 });
    tx("Minha retrospectiva na Liga 1", 60, 372, 46, "#ffe58a", { al: "left", disp: true, max: 960 });
    r.itens.forEach(([ic, a, b], k) => { const y = 430 + k * 128; cx(60, y, 960, 112, 26, "rgba(255,255,255,.08)"); tx(ic, 124, y + 57, 50, "#fff"); tx(a, 190, y + 40, 40, "#fff", { al: "left", max: 800 }); tx(b, 190, y + 82, 27, "#c3cbf0", { al: "left", max: 800 }); });
    tx("liga1clashroyale.github.io", 540, 470 + n * 128 + 36, 28, "#ffe58a"); await saveCanvas(c, `retrospectiva-${arq(p.nick)}.png`);
  }

  /* ---------- inscrição ---------- */
  function viewInscricao() {
    const aberta = S().signup?.open !== false, cab = topo("📝 Próxima temporada", "Quer jogar a Liga 1? Deixe seus dados e os organizadores chamam você.");
    if (comEstado !== "ok") return cab + indisponivel("A inscrição");
    return `${cab}${isEditor() ? `<div class="acts wrap esq"><button class="btn sm" data-n="inscritos">Ver inscritos (${com.inscritos})</button><button class="btn ghost sm" data-n="abrir">${aberta ? "Fechar inscrições" : "Abrir inscrições"}</button><button class="btn ghost sm" data-n="contas">Contas</button></div>` : ""}
      ${aberta ? `<section class="panel cx"><form id="insc" class="insc"><div class="form-row"><div><label class="f" for="i1">Seu nome</label><input class="input" id="i1" required maxlength="60" autocomplete="name"></div><div><label class="f" for="i2">Nick no Clash Royale</label><input class="input" id="i2" required maxlength="30" autocomplete="off"></div></div>
      <div class="form-row"><div><label class="f" for="i3">Tag do jogador (opcional)</label><input class="input" id="i3" placeholder="#ABC123" maxlength="13" autocomplete="off"></div><div><label class="f" for="i4">Cidade e estado</label><input class="input" id="i4" maxlength="60"></div></div>
      <label class="f" for="i5">WhatsApp com DDD</label><input class="input" id="i5" type="tel" inputmode="tel" required maxlength="20" autocomplete="tel"><p class="mini">Só os organizadores veem o seu WhatsApp, e usam apenas para falar da Liga. A inscrição entra na lista de espera; não garante vaga.</p><p class="erro" role="alert"></p><button class="btn" data-n="inscrever" type="button">Enviar inscrição</button></form></section>`
      : `<section class="panel"><div class="empty">As inscrições estão fechadas no momento.</div></section>`}`;
  }
  async function inscrever(b) {
    const f = $("#insc"); if (!f.reportValidity()) return; b.disabled = true;
    const r = await rpc("liga_inscrever", { p_nome: $("#i1").value, p_nick: $("#i2").value, p_tag: $("#i3").value, p_cidade: $("#i4").value, p_contato: $("#i5").value }); b.disabled = false;
    if (!r) return; if (r.erro) { $(".erro", f).textContent = r.erro; return; }
    f.outerHTML = `<div class="empty" role="status"><b>Inscrição enviada! 👑</b><br>Os organizadores vão falar com você pelo WhatsApp.</div>`;
  }
  async function inscritosDialog() {
    const { data, error } = await sb().from("liga_inscricoes").select("*").order("em"); if (error) return toast("Não consegui abrir os inscritos.");
    const S3 = { nova: "Nova", aprovada: "Aprovada", espera: "Lista de espera" };
    const md = dialog(`Inscritos (${data.length})`, data.length ? data.map((x) => `<div class="hrow ins"><div><b>${esc(x.nick)}</b> ${esc(x.tag)}<small>${esc(x.nome)}${x.cidade ? " · " + esc(x.cidade) : ""} · ${new Date(x.em).toLocaleDateString("pt-BR")}</small><a href="https://wa.me/${x.contato.length <= 11 ? "55" : ""}${esc(x.contato)}" target="_blank" rel="noopener">Chamar no WhatsApp</a></div><div><select data-i="${x.id}" aria-label="Situação de ${esc(x.nick)}">${Object.entries(S3).map(([k, v]) => `<option value="${k}" ${x.situacao === k ? "selected" : ""}>${v}</option>`).join("")}</select><button class="btn ghost sm" data-x="${x.id}">Apagar</button></div></div>`).join("") : `<div class="empty">Ninguém se inscreveu ainda.</div>`);
    md.querySelectorAll("[data-i]").forEach((s) => s.onchange = async () => { const { error: e } = await sb().from("liga_inscricoes").update({ situacao: s.value }).eq("id", +s.dataset.i); toast(e ? "Não consegui salvar." : "Salvo."); });
    md.querySelectorAll("[data-x]").forEach((b) => b.onclick = async () => { if (!confirm("Apagar esta inscrição?")) return; const { error: e } = await sb().from("liga_inscricoes").delete().eq("id", +b.dataset.x); if (e) return toast("Não consegui apagar."); b.closest(".hrow").remove(); });
  }
  async function contasDialog() {
    const l = await rpc("liga_admin", { p_acao: "listar" }); if (!l || l.erro) return l && toast(l.erro);
    const nicks = cart.nicks(); const md = dialog(`Contas (${l.length})`, l.map((x) => `<div class="hrow"><div><b>${esc(x.apelido)}</b><small>${nicks[x.apelido] ? `Joga como ${nick(nicks[x.apelido])} · ` : ""}${plural(x.palpites, "palpite", "palpites")} · ${plural(x.votos, "voto", "votos")} · desde ${new Date(x.criado).toLocaleDateString("pt-BR")}</small></div><div class="acts"><button class="btn ghost sm" data-p="${x.id}">Novo PIN</button>${nicks[x.apelido] ? `<button class="btn ghost sm" data-s="${x.id}">Soltar nick</button>` : ""}<button class="btn ghost sm" data-r="${x.id}">Remover</button></div></div>`).join("") || `<div class="empty">Nenhuma conta criada ainda.</div>`);
    md.querySelectorAll("[data-p]").forEach((b) => b.onclick = async () => { const n = prompt("Novo PIN (4 a 8 números):"); if (!n) return; if (!/^\d{4,8}$/.test(n)) return toast("Use de 4 a 8 números."); const r = await rpc("liga_admin", { p_acao: "pin", p_id: +b.dataset.p, p_pin: n }); if (r) toast(r.erro || "PIN trocado. Avise a pessoa."); });
    md.querySelectorAll("[data-s]").forEach((b) => b.onclick = async () => { if (!confirm("Desligar esta conta do nick? A pessoa poderá escolher de novo.")) return; const r = await rpc("liga_admin_cartola", { p_acao: "soltar", p_id: +b.dataset.s }); if (r) { toast(r.erro || "Nick liberado."); if (r.ok) { b.remove(); cart.carregar(); } } });
    md.querySelectorAll("[data-r]").forEach((b) => b.onclick = async () => { if (!confirm("Remover esta conta, com palpites e votos?")) return; const r = await rpc("liga_admin", { p_acao: "remover", p_id: +b.dataset.r }); if (r?.ok) { b.closest(".hrow").remove(); carregar(); } });
  }
  function viewAtivar() {
    if (comEstado === "ok" && cart.estado() === "ok") return topo("Tudo ativado ✅", "Cartola, bolão, craque da rodada e inscrições já estão funcionando.") + `<a class="btn" href="#/cartola">Ir para o Cartola</a>`;
    if (comEstado === "carregando" || cart.estado() === "carregando") return topo("Ativar", "Conferindo…");
    return topo(comEstado === "ok" ? "Ativar o Cartola da Liga" : "Ativar tudo", "Para os organizadores. Só precisa ser feito uma vez.") + `<section class="panel cx passos"><ol><li>Toque em <b>Copiar código</b>.<br><button class="btn sm" data-n="copiar">Copiar código</button></li><li>Abra o <a href="https://supabase.com/dashboard/project/gcazyjtwzlumklxkwrdg/sql/new" target="_blank" rel="noopener">editor do Supabase</a> e entre na sua conta.</li><li>Cole o código na área em branco e toque em <b>Run</b>. Se aparecer um aviso, confirme.</li><li>Deve aparecer "Pronto!". Volte aqui e recarregue a página para conferir.</li></ol></section>`;
  }

  /* ---------- entradas ---------- */
  const TILES = [["cartola", "🎩", "Cartola da Liga", "Escale 6 e dispute"], ["bolao", "🎯", "Bolão", "Palpite e dispute o ranking", 1], ["craque", "⭐", "Craque da rodada", "Vote em quem jogou mais", 1], ["mural", "💬", "Mural da resenha", "Promessas com carimbo"], ["simulador", "🔮", "Simulador", "Monte o fim da temporada"], ["chances", "📊", "Chances", "Título, G4 e queda"], ["posicoes", "📈", "Sobe e desce", "A corrida rodada a rodada"], ["conquistas", "🏅", "Conquistas", "Os selos de cada um"], ["figurinhas", "🎴", "Figurinhas", "O álbum da Liga"], ["rivalidades", "🔥", "Clássicos", "Os duelos mais quentes"], ["retro", "🎬", "Retrospectiva", "A temporada em cartões"], ["inscricao", "📝", "Inscrição", "Jogue a próxima temporada", 1], ["campeoes", "👑", "Campeões", "Os donos da coroa"], ["comparar", "⚔️", "Comparar", "Dois jogadores lado a lado"], ["regulamento", "📜", "Regulamento", "Como funciona a Liga"]];
  const tiles = (l) => `<div class="tiles">${l.map(([k, i, t, d, s]) => `<a class="tile" href="#/${k}"><i>${i}</i><b>${t}</b><span>${(s && comEstado === "desligado") || (k === "cartola" && cart.estado() === "desligado") ? "Abre em breve" : d}</span></a>`).join("")}</div>`;
  const viewMais = () => topo("Mais da Liga", "Tudo o que dá para fazer por aqui.") + tiles(TILES);
  function inicio() {
    const f = falas()[0], ids = comEstado === "ok" ? ["cartola", "bolao", "craque", "simulador"] : ["simulador", "chances", "posicoes", "figurinhas"];
    return `<section class="sec"><div class="sec-h"><h2 class="h2">Entre no jogo</h2><a href="#/mais">Ver tudo</a></div>${cart.faixa()}${tiles(TILES.filter((t) => ids.includes(t[0])))}${f ? `<div class="mural um">${fala(f)}</div>` : ""}</section>`;
  }

  async function clique(t) {
    const [a, x, y] = t.dataset.n.split(":");
    if (a === "div") { div = +x; return desenhar(); }
    if (a === "conta") return contaDialog();
    if (a === "sair") { await rpc("liga_sair", { p_token: token() }); guarda.por("liga-token", null); com.eu = null; com.meus = {}; cart.saiu(); return desenhar(); }
    if (a === "pal" || a === "voto") {
      if (!com?.eu) return contaDialog(() => clique(t));
      t.disabled = true;
      const r = a === "pal" ? await rpc("liga_palpitar", { p_token: token(), p_jogo: x, p_s1: +y }) : await rpc("liga_votar", { p_token: token(), p_rodada: x, p_jogador: y });
      t.disabled = false; if (!r) return; if (r.erro) return toast(r.erro);
      toast(a === "pal" ? "Palpite salvo!" : "Voto registrado!"); await carregar(); return desenhar();
    }
    if (a === "fala") return falaDialog(x);
    if (a === "sr") { simRodada[div] = +x; return desenhar(); }
    if (a === "sim") { sim[x]?.[0] === +y ? delete sim[x] : (sim[x] = [+y, 3 - y]); }
    if (a === "sorteio") sim = { ...C.sortear(S(), div, Math.random), ...sim };
    if (a === "limpar") for (const r of S().rounds) if (r.division === div) for (const m of r.matches) delete sim[m.id];
    if (["sim", "sorteio", "limpar"].includes(a)) { guarda.por("liga-sim", JSON.stringify(sim)); return desenhar(); }
    if (a === "fig" || a === "retroimg") { t.disabled = true; try { await (a === "fig" ? figImagem(x) : retroImagem(x)); } catch (e) { console.error(e); toast("Não consegui gerar a imagem."); } t.disabled = false; return; }
    if (a === "inscrever") return inscrever(t);
    if (a === "inscritos") return inscritosDialog();
    if (a === "contas") return contasDialog();
    if (a === "abrir") return commit((s) => { s.signup = { ...(s.signup || {}), open: s.signup?.open === false }; }, "Inscrições atualizadas!", "Abriu ou fechou as inscrições");
    if (a[0] === "@") return cart.clique(t);
    if (a === "copiar") { try { await navigator.clipboard.writeText((await Promise.all((comEstado === "ok" ? ["cartola"] : ["novidades", "cartola"]).map(async (f) => (await fetch(`supabase/${f}.sql?v=6`)).text()))).join("\n\n")); toast("Código copiado!"); } catch { toast("Não consegui copiar. Abra pelo Chrome ou Safari."); } }
  }
  function mudou(t) { if (t.dataset.nc[0] === "@") return cart.mudou(t); if (t.dataset.nc === "foco") { foco[div] = t.value; t.blur(); render(); } if (t.dataset.nc === "retro") { t.blur(); location.hash = t.value ? `#/retro?id=${t.value}` : "#/retro"; } }
  document.addEventListener("click", (e) => { const g = e.target.closest?.("[data-foco]"); if (g) { foco[div] = g.dataset.foco; render(); } });

  const cart = criarCartola({ ...ctx, token, rpc, contaDialog, topo, quem, nick, plural, desenhar, indisponivel: (o, st) => indisponivel(o, st) });
  return { views: { mais: viewMais, cartola: cart.view, bolao: viewBolao, craque: viewCraque, mural: viewMural, simulador: viewSimulador, chances: viewChances, posicoes: viewPosicoes, conquistas: viewConquistas, figurinhas: viewFigurinhas, rivalidades: viewRivalidades, rivalidade: viewRivalidade, retro: viewRetro, inscricao: viewInscricao, ativar: viewAtivar },
    titulos: { cartola: "Cartola da Liga", bolao: "Bolão", craque: "Craque da rodada", mural: "Mural da resenha", simulador: "Simulador", chances: "Chances", posicoes: "Sobe e desce", conquistas: "Conquistas", figurinhas: "Figurinhas", rivalidades: "Clássicos", rivalidade: "Clássico", retro: "Retrospectiva", inscricao: "Inscrição", ativar: "Ativar" },
    inicio, craques, selosDe, clique, mudou, carregar };
}
