// Contas do site, sem tela: tabela, simulador, chances, posições, conquistas e bolão.
// Tudo recebe os dados da liga (state). "sim" é um mapa opcional { idDoConfronto: [s1, s2] } usado no simulador.
export const PLACARES = [[3, 0], [2, 1], [1, 2], [0, 3]];

export function tabela(state, div, { ate = Infinity, sim = null } = {}) {
  const rows = new Map(state.players.filter((p) => p.division === div).map((p) => [p.id, { p, pj: 0, v: 0, pts: 0, d: 0, cg: 0, cp: 0 }]));
  for (const r of state.rounds) {
    if (r.division !== div || r.number > ate) continue;
    for (const m of r.matches) {
      const x = m.played ? [m.s1, m.s2, m.c1, m.c2] : sim?.[m.id] ? [...sim[m.id], ...sim[m.id]] : null; // simulado: 1 coroa por partida vencida
      const a = rows.get(m.p1), b = rows.get(m.p2);
      if (!x || !a || !b) continue;
      a.pj++; b.pj++; a.pts += x[0]; b.pts += x[1]; a.cg += x[2]; a.cp += x[3]; b.cg += x[3]; b.cp += x[2];
      if (x[0] > x[1]) { a.v++; b.d++; } else if (x[1] > x[0]) { b.v++; a.d++; }
    }
  }
  return [...rows.values()].map((r) => ({ ...r, sc: r.cg - r.cp })).sort(ordem);
}
const ordem = (x, y) => y.v - x.v || y.pts - x.pts || y.sc - x.sc || y.cg - x.cg || x.p.nick.localeCompare(y.p.nick);

export const rodadasCheias = (state, div) => state.rounds.filter((r) => r.division === div && r.matches.length && r.matches.every((m) => m.played)).map((r) => r.number).sort((a, b) => a - b);
// Rodadas encerradas em sequência (1, 2, 3…): só nelas a posição "na rodada N" faz sentido para todo mundo.
export function rodadasSeguidas(state, div) { const c = rodadasCheias(state, div), o = []; for (const n of c) { if (n !== o.length + 1) break; o.push(n); } return o; }
export function posicoes(state, div) {
  const rds = rodadasSeguidas(state, div), linhas = new Map(state.players.filter((p) => p.division === div).map((p) => [p.id, []]));
  for (const n of rds) tabela(state, div, { ate: n }).forEach((r, i) => linhas.get(r.p.id).push(i + 1));
  return { rodadas: rds, linhas };
}

/* ---------- chances ---------- */
export function sorteador(texto) { // mesma tabela, mesmo resultado para todo mundo
  let h = 2166136261; for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => { h |= 0; h = (h + 0x6d2b79f5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
// Força = partidas vencidas, puxada para 50% enquanto há poucos jogos.
export function forca(state) {
  const f = new Map(state.players.map((p) => [p.id, [2.5, 5]]));
  for (const r of state.rounds) for (const m of r.matches) if (m.played) for (const [id, s] of [[m.p1, m.s1], [m.p2, m.s2]]) { const x = f.get(id); if (x) { x[0] += s; x[1] += 3; } }
  return new Map([...f].map(([k, [w, n]]) => [k, w / n]));
}
export function chancePartida(f, a, b) { const x = f.get(a) ?? .5, y = f.get(b) ?? .5; return (x * (1 - y)) / (x * (1 - y) + y * (1 - x)); }
export function chanceConfronto(f, a, b) { const p = chancePartida(f, a, b); return p * p * p + 3 * p * p * (1 - p); }
export function sortear(state, div, rnd, f = forca(state)) {
  const o = {};
  for (const r of state.rounds) if (r.division === div) for (const m of r.matches) if (!m.played) { const p = chancePartida(f, m.p1, m.p2); let s = 0; for (let i = 0; i < 3; i++) if (rnd() < p) s++; o[m.id] = [s, 3 - s]; }
  return o;
}
export function chances(state, div, n = 4000) {
  const f = forca(state), jg = new Map(state.players.map((p) => [p.id, 5 + 3 * jogosDe(state, p.id).filter((x) => x.m.played).length])), rnd = sorteador(state.updatedAt + "/" + div), base = tabela(state, div), idx = new Map(base.map((r, i) => [r.p.id, i]));
  const jogos = state.rounds.filter((r) => r.division === div).flatMap((r) => r.matches).filter((m) => !m.played && idx.has(m.p1) && idx.has(m.p2)).map((m) => [idx.get(m.p1), idx.get(m.p2)]);
  const N = base.length, cont = base.map(() => new Uint32Array(N));
  for (let k = 0; k < n; k++) {
    const t = base.map((r) => [r.v, r.pts, r.sc, r.cg]);
    // Poucos jogos = pouca certeza: a cada simulação a força de cada um varia em torno do que ele mostrou até aqui.
    const q = base.map(({ p }) => { const x = f.get(p.id), z = Math.sqrt(-2 * Math.log(1 - rnd())) * Math.cos(2 * Math.PI * rnd()); return Math.min(.93, Math.max(.07, x + z * Math.sqrt((x * (1 - x)) / jg.get(p.id)))); });
    for (const [a, b] of jogos) {
      const w = q[a] * (1 - q[b]), p = w / (w + q[b] * (1 - q[a]));
      let s = 0, ca = 0, cb = 0;
      for (let i = 0; i < 3; i++) { const c = rnd() < .75 ? 1 : 3; if (rnd() < p) { s++; ca += c; } else cb += c; }
      t[a][0] += s > 1 ? 1 : 0; t[b][0] += s > 1 ? 0 : 1; t[a][1] += s; t[b][1] += 3 - s; t[a][2] += ca - cb; t[b][2] += cb - ca; t[a][3] += ca; t[b][3] += cb;
    }
    t.map((x, i) => i).sort((i, j) => t[j][0] - t[i][0] || t[j][1] - t[i][1] || t[j][2] - t[i][2] || t[j][3] - t[i][3] || base[i].p.nick.localeCompare(base[j].p.nick)).forEach((i, pos) => cont[i][pos]++);
  }
  const soma = (c, a, b) => { let s = 0; for (let i = a; i < b; i++) s += c[i]; return s / n; };
  return base.map((r, i) => ({ p: r.p, titulo: soma(cont[i], 0, 1), acesso: soma(cont[i], 0, 3), copa: soma(cont[i], 0, 4), queda: soma(cont[i], 7, N), fim: !jogos.length }));
}

/* ---------- jogos e conquistas ---------- */
export function jogosDe(state, pid) {
  const out = [];
  for (const r of state.rounds) for (const m of r.matches) {
    if (m.p1 !== pid && m.p2 !== pid) continue;
    const um = m.p1 === pid;
    out.push({ r, m, opp: um ? m.p2 : m.p1, s: um ? m.s1 : m.s2, os: um ? m.s2 : m.s1, c: um ? m.c1 : m.c2, oc: um ? m.c2 : m.c1, won: m.played ? (um ? m.s1 > m.s2 : m.s2 > m.s1) : null });
  }
  return out.sort((a, b) => a.r.number - b.r.number);
}
export function maiorSequencia(state, pid) { let n = 0, max = 0; for (const x of jogosDe(state, pid)) if (x.m.played) { n = x.won ? n + 1 : 0; max = Math.max(max, n); } return max; }

export const SELOS = {
  invicto: ["invicto", "Invicto", "3 ou mais confrontos e nenhuma derrota."],
  chamas: ["chamas", "Em chamas", "3 ou mais vitórias seguidas em algum momento."],
  vassoura: ["vassoura", "Vassourada", "Venceu um confronto por 3 x 0."],
  lider: ["lider", "Matador de líder", "Venceu quem liderava a divisão antes da rodada."],
  coroas: ["coroas", "Rei das Coroas", "Quem mais ganhou coroas na divisão."],
  muralha: ["muralha", "Muralha", "Quem menos levou coroas na divisão, com 3 ou mais confrontos."],
  massacre: ["massacre", "Atropelo", "Venceu um confronto com 5 ou mais coroas de saldo."],
  camaleao: ["camaleao", "Camaleão", "Usou 8 ou mais decks diferentes."],
  topo: ["topo", "Foi líder", "Terminou uma rodada em 1º lugar."],
};
export function conquistas(state) {
  const out = new Map(state.players.map((p) => [p.id, []]));
  const da = (id, k, info = "") => out.get(id)?.push({ k, info });
  for (const div of [...new Set(state.players.map((p) => p.division))]) {
    const t = tabela(state, div), seg = posicoes(state, div);
    const cg = Math.max(...t.map((r) => r.cg)), aptos = t.filter((r) => r.pj >= 3), cp = Math.min(...aptos.map((r) => r.cp));
    for (const r of t) {
      const id = r.p.id, js = jogosDe(state, id).filter((x) => x.m.played), nome = (x) => state.players.find((p) => p.id === x)?.nick || "?";
      if (r.pj >= 3 && !r.d) da(id, "invicto", `${r.v} vitórias`);
      const seq = maiorSequencia(state, id); if (seq >= 3) da(id, "chamas", `${seq} seguidas`);
      const v = js.filter((x) => x.won && x.os === 0).length; if (v) da(id, "vassoura", v > 1 ? `${v} vezes` : "1 vez");
      const caca = js.filter((x) => { if (!x.won || x.r.number < 2 || !seg.rodadas.includes(x.r.number - 1)) return false; return tabela(state, div, { ate: x.r.number - 1 })[0].p.id === x.opp; });
      if (caca.length) da(id, "lider", `${nome(caca.at(-1).opp)}, rodada ${caca.at(-1).r.number}`);
      if (cg > 0 && r.cg === cg) da(id, "coroas", `${r.cg} coroas`);
      if (r.pj >= 3 && r.cp === cp) da(id, "muralha", `levou ${r.cp}`);
      const mx = js.filter((x) => x.won && x.c - x.oc >= 5).sort((a, b) => b.c - b.oc - a.c + a.oc)[0]; if (mx) da(id, "massacre", `${mx.c} a ${mx.oc} em ${nome(mx.opp)}`);
      const dk = new Set(); for (const x of js) for (const g of x.m.games || []) { const d = g?.[id]; if (d?.troops?.length === 8) dk.add([...d.troops].sort().join("|")); } if (dk.size >= 8) da(id, "camaleao", `${dk.size} decks`);
      const top = seg.linhas.get(id).filter((n) => n === 1).length; if (top) da(id, "topo", `${top} ${top > 1 ? "rodadas" : "rodada"}`);
    }
  }
  return out;
}

/* ---------- clássicos ---------- */
// Quanto mais perto na tabela, mais alto na classificação e mais equilibrado o jogo já feito, mais "clássico".
export function classicos(state, div) {
  const t = tabela(state, div), pos = new Map(t.map((r, i) => [r.p.id, i + 1])), pares = new Map();
  for (const r of state.rounds) if (r.division === div) for (const m of r.matches) { const k = [m.p1, m.p2].sort().join("|"); if (!pares.has(k)) pares.set(k, []); pares.get(k).push({ r, m }); }
  return [...pares].map(([k, js]) => {
    const [a, b] = k.split("|"), pa = pos.get(a), pb = pos.get(b), feitos = js.filter((x) => x.m.played);
    const eq = feitos.reduce((s, x) => s + (Math.abs(x.m.s1 - x.m.s2) === 1 ? 2 : 0), 0);
    return { a, b, js, pa, pb, nota: 20 - Math.abs(pa - pb) * 2 - (pa + pb) / 2 + eq };
  }).sort((x, y) => y.nota - x.nota);
}

/* ---------- bolão ---------- */
export const MARGEM_H = 2;
const inicio = (m) => (m.date && m.time ? Date.parse(`${m.date}T${m.time}:00-03:00`) : null);
// Até quando o palpite vale. Sem horário marcado: 2 h antes de o resultado entrar no site.
export function prazo(m) {
  const i = inicio(m);
  if (!m.played) return i ?? Infinity;
  const r = m.at ? Date.parse(m.at) - MARGEM_H * 36e5 : 0;
  return i === null ? r : m.at ? Math.min(i, Date.parse(m.at)) : i;
}
export const aberto = (m, agora = Date.now()) => !m.played && agora < prazo(m);
export const pontos = (m, s1) => (m.s1 === s1 ? 3 : (m.s1 > m.s2) === (s1 > 1) ? 1 : 0);
// lista: [{ a: apelido, j: confronto, s: partidas do 1º jogador, e: data }]. Vale o último palpite feito dentro do prazo.
export function validos(state, lista) {
  const jogos = new Map(state.rounds.flatMap((r) => r.matches.map((m) => [m.id, { r, m }]))), o = new Map();
  for (const x of [...lista].sort((a, b) => (a.e < b.e ? -1 : 1))) { const g = jogos.get(x.j); if (g && Date.parse(x.e) < prazo(g.m)) o.set(x.a + "\n" + x.j, { ...x, ...g }); }
  return [...o.values()];
}
export function ranking(state, lista) {
  const t = new Map();
  for (const x of validos(state, lista)) {
    if (!t.has(x.a)) t.set(x.a, { a: x.a, pts: 0, exatos: 0, certos: 0, feitos: 0, abertos: 0 });
    const r = t.get(x.a); if (!x.m.played) { r.abertos++; continue; }
    const p = pontos(x.m, x.s); r.pts += p; r.feitos++; if (p === 3) r.exatos++; if (p) r.certos++;
  }
  return [...t.values()].sort((a, b) => b.pts - a.pts || b.exatos - a.exatos || b.certos - a.certos || a.feitos - b.feitos || a.a.localeCompare(b.a));
}

/* ---------- Cartola da Liga ---------- */
export const CARTOLA = { inicial: 60, base: 10, folga: 2, teto: 9.5, ponto: .25 };
const um = (n) => Math.round(n * 10) / 10;
// Valor interno -> preço. Acima de 12 o preço sobe em dobro: craque custa caro de verdade.
const preco = (v) => um(Math.min(28, Math.max(3, v + Math.max(0, v - 12) * CARTOLA.luxo)));
CARTOLA.luxo = .8;  // quanto encarece quem passa de 12
CARTOLA.passo = 2;   // só para os resultados antigos, sem hora
// Pontos de um jogador no confronto: 2 por partida vencida, 3 pela vitória, 1 por coroa feita e -0,5 por coroa sofrida.
export const pontosCartola = (s, os, c, oc) => 2 * s + (s > os ? 3 : 0) + c - oc / 2;
// Meta: quantos pontos o jogador precisa passar para valorizar. Metade do preço, com teto para os caros.
export const metaCartola = (p) => Math.min(CARTOLA.teto, p / 2);
const interno = (p) => p > 12 ? (p + 12 * CARTOLA.luxo) / (1 + CARTOLA.luxo) : p;  // preço -> valor interno
// Passa por todos os resultados na ordem em que entraram no site. Só a pontuação do jogador conta, nunca o adversário:
// cada ponto acima ou abaixo da meta mexe CARTOLA.ponto no preço. A meta usa o preço congelado do mercado da rodada (ws).
// Resultados antigos (sem hora) seguem a primeira regra, para não mudar os preços com que a rodada 7 abriu.
export function mercado(state, ws = []) {
  const v = new Map(state.players.map((p) => [p.id, CARTOLA.base])), passos = [], abre = new Map(ws.map((w) => [w.r, Date.parse(w.abre)]));
  const js = state.rounds.flatMap((r) => r.matches.filter((m) => m.played).map((m) => ({ r, m, t: m.at ? Date.parse(m.at) : 0 }))).sort((a, b) => a.t - b.t || a.r.number - b.r.number || (a.m.id < b.m.id ? -1 : 1));
  for (const { r, m, t } of js) {
    if (!v.has(m.p1) || !v.has(m.p2)) continue;
    const var_ = {};
    if (t) {
      const cong = precos(state, passos, abre.get(r.number) ?? Infinity);
      for (const [id, s, os, c, oc] of [[m.p1, m.s1, m.s2, m.c1, m.c2], [m.p2, m.s2, m.s1, m.c2, m.c1]]) {
        const a = um(preco(v.get(id))), n = um(Math.min(28, Math.max(3, a + CARTOLA.ponto * (pontosCartola(s, os, c, oc) - metaCartola(cong.get(id).preco)))));
        v.set(id, interno(n)); var_[id] = um(n - a);
      }
    } else {
      const g = m.s1 > m.s2 ? [m.p1, m.p2] : [m.p2, m.p1], esperado = 1 / (1 + 10 ** ((v.get(g[1]) - v.get(g[0])) / 10));
      const d = Math.max(.3, (r.number > 5 ? CARTOLA.passo : 3.6) * (1 - esperado) * (Math.abs(m.s1 - m.s2) === 3 ? 1.25 : .9));
      for (const [id, x] of [[g[0], d], [g[1], -d]]) { const a = preco(v.get(id)); v.set(id, Math.max(3, v.get(id) + x)); var_[id] = um(preco(v.get(id)) - a); }
    }
    passos.push({ t, r, m, v: var_ });
  }
  return passos;
}
export function precos(state, passos, ate = Infinity) {
  const p = new Map(state.players.map((x) => [x.id, { preco: preco(CARTOLA.base), ultima: 0 }]));
  for (const x of passos) if (x.t <= ate) for (const [id, d] of Object.entries(x.v)) p.set(id, { preco: um(p.get(id).preco + d), ultima: d });
  return p;
}
// Quem dá para escalar na rodada: preço congelado na abertura do mercado, adversário e se o jogo já aconteceu.
export function elenco(state, passos, w) {
  const p = precos(state, passos, Date.parse(w.abre)), fecha = Date.parse(w.fecha), o = new Map();
  for (const x of state.players) o.set(x.id, { id: x.id, div: x.division, ...p.get(x.id), adv: null, jogou: false, m: null });
  for (const r of state.rounds) if (r.number === w.r) for (const m of r.matches) for (const [a, b] of [[m.p1, m.p2], [m.p2, m.p1]]) { const x = o.get(a); if (x) Object.assign(x, { adv: b, m, jogou: m.played && (!m.at || Date.parse(m.at) < fecha) }); }
  return o;
}
export function defeitoTime(state, el, js, cap, dinheiro, eu) {
  if (new Set(js).size !== 6 || js.some((i) => !el.has(i)) || [1, 2].some((d) => js.filter((i) => el.get(i).div === d).length !== 3)) return "Escolha 3 jogadores de cada divisão.";
  if (!js.includes(cap)) return "Escolha o capitão.";
  if (eu && js.some((i) => el.get(i).adv === eu)) return "Você não pode escalar o seu adversário da rodada.";
  if (um(js.reduce((s, i) => s + el.get(i).preco, 0)) > um(dinheiro)) return "O time passou do seu dinheiro.";
  return "";
}
// Refaz a história de todo mundo a partir dos times salvos. dados = { gente:[{a,j}], mercado:[{r,abre,fecha}], times:[{a,r,js,c}] }
export function cartola(state, dados, passos = mercado(state, dados.mercado)) {
  const ws = [...dados.mercado].sort((a, b) => a.r - b.r), el = new Map(ws.map((w) => [w.r, elenco(state, passos, w)])), porJogo = new Map(passos.map((x) => [x.m.id, x])), out = new Map();
  for (const g of dados.gente) {
    const ganhos = [], rod = {}, meus = new Map(dados.times.filter((t) => t.a === g.a).map((t) => [t.r, t]));
    const din = (ate) => um(CARTOLA.inicial + ganhos.filter((x) => x.t <= ate).reduce((s, x) => s + x.v, 0));
    for (const w of ws) {
      const t = meus.get(w.r); if (!t) continue;
      const e = el.get(w.r), dinheiro = din(Date.parse(w.abre));
      if (defeitoTime(state, e, t.js, t.c, dinheiro + CARTOLA.folga, g.j)) { rod[w.r] = { invalido: true, pts: 0, itens: [] }; continue; }
      const itens = t.js.map((id) => {
        const x = e.get(id), m = x.m, i = { id, cap: id === t.c, preco: x.preco, pts: null, v: 0, anulado: x.jogou };
        if (!m?.played || x.jogou) return i;
        const p1 = m.p1 === id; i.pts = pontosCartola(p1 ? m.s1 : m.s2, p1 ? m.s2 : m.s1, p1 ? m.c1 : m.c2, p1 ? m.c2 : m.c1) * (i.cap ? 2 : 1);
        const ps = porJogo.get(m.id); i.v = ps?.v[id] || 0; ganhos.push({ t: ps?.t || 0, v: i.v }); return i;
      });
      rod[w.r] = { itens, pts: itens.reduce((s, i) => s + (i.pts || 0), 0), feitos: itens.filter((i) => i.pts !== null).length, v: um(itens.reduce((s, i) => s + i.v, 0)) };
    }
    out.set(g.a, { ...g, rod, total: Object.values(rod).reduce((s, r) => s + r.pts, 0), dinheiro: din(Infinity), dinheiroEm: (w) => din(Date.parse(w.abre)) });
  }
  return { gente: out, elencos: el };
}

/* ---------- Ranking de Força, Seleção, recordes e prêmios ---------- */
const jogados = (state) => state.rounds.flatMap((r) => r.matches.filter((m) => m.played).map((m) => ({ r, m }))).sort((a, b) => a.r.number - b.r.number || (a.m.at || "").localeCompare(b.m.at || "") || (a.m.id < b.m.id ? -1 : 1));
export const FORCA = { d1: 1550, d2: 1450 }; // as divisões não se enfrentam: a 1ª começa 100 pontos na frente
// Elo das duas divisões. Vale vencer o confronto (metade) e cada partida (metade); rodadas do fim pesam mais.
export function elo(state, { ate = Infinity } = {}) {
  const e = new Map(state.players.map((p) => [p.id, p.division === 1 ? FORCA.d1 : FORCA.d2])), passos = [];
  for (const { r, m } of jogados(state)) {
    if (r.number > ate || !e.has(m.p1) || !e.has(m.p2)) continue;
    const a = e.get(m.p1), b = e.get(m.p2), esp = 1 / (1 + 10 ** ((b - a) / 400)), real = m.s1 / 6 + (m.s1 > m.s2 ? .5 : 0), d = (40 + 2 * r.number) * (real - esp);
    e.set(m.p1, a + d); e.set(m.p2, b - d); passos.push({ r, m, a, b });
  }
  return { e, passos };
}
export function rankingForca(state) {
  const cheias = [1, 2].map((d) => rodadasSeguidas(state, d).length), n = Math.min(...cheias), jog = new Set(jogados(state).flatMap(({ m }) => [m.p1, m.p2]));
  const lista = (o) => { const { e } = elo(state, o); return state.players.map((p) => ({ p, e: e.get(p.id) })).sort((x, y) => y.e - x.e || x.p.nick.localeCompare(y.p.nick)); };
  const antes = n > 1 ? new Map(lista({ ate: n - 1 }).map((x, i) => [x.p.id, i + 1])) : null;
  return { base: antes ? n - 1 : 0, linhas: lista({}).map((x, i) => ({ ...x, pos: i + 1, jogou: jog.has(x.p.id), mov: antes ? antes.get(x.p.id) - i - 1 : 0 })) };
}
// Confrontos mais fortes que faltam na rodada: jogadores fortes e equilibrados. Um por divisão.
export function jogoDaRodada(state, hoje) {
  const { e } = elo(state), faltam = state.rounds.filter((r) => r.end >= hoje && r.matches.some((m) => !m.played)), n = Math.min(...faltam.map((r) => r.number));
  return faltam.filter((r) => r.number === n).map((r) => r.matches.filter((m) => !m.played).map((m) => { const a = e.get(m.p1), b = e.get(m.p2); return { r, m, nota: (a + b) / 2 - Math.abs(a - b) * .6 }; }).sort((x, y) => y.nota - x.nota)[0]).sort((x, y) => y.nota - x.nota);
}
// Os 3 melhores de cada divisão na rodada, pela pontuação do Cartola.
export function selecao(state, n) {
  const l = state.rounds.filter((r) => r.number === n).flatMap((r) => r.matches.filter((m) => m.played).flatMap((m) => [[m.p1, m.p2, m.s1, m.s2, m.c1, m.c2], [m.p2, m.p1, m.s2, m.s1, m.c2, m.c1]].map(([id, opp, s, os, c, oc]) => ({ id, opp, s, os, c, oc, div: r.division, pts: pontosCartola(s, os, c, oc) }))));
  const o = (a, b) => b.pts - a.pts || b.c - b.oc - a.c + a.oc || (a.id < b.id ? -1 : 1);
  return [1, 2].flatMap((d) => l.filter((x) => x.div === d).sort(o).slice(0, 3)).sort(o);
}
export const rodadasSelecao = (state) => { const b = new Set(rodadasCheias(state, 2)); return rodadasCheias(state, 1).filter((n) => b.has(n)); };
export function vezesSelecao(state) { const t = new Map(); for (const n of rodadasSelecao(state)) for (const x of selecao(state, n)) t.set(x.id, (t.get(x.id) || 0) + 1); return t; }

// Cada recorde devolve { v, quem: [{ id, info }] }. Empates dividem o recorde.
export function recordes(state) {
  const js = jogados(state), lado = js.flatMap(({ r, m }) => [{ r, m, id: m.p1, opp: m.p2, s: m.s1, os: m.s2, c: m.c1, oc: m.c2 }, { r, m, id: m.p2, opp: m.p1, s: m.s2, os: m.s1, c: m.c2, oc: m.c1 }]);
  const max = (l, min = 1) => { const v = Math.max(0, ...l.map((x) => x.v)); return v >= min ? { v, quem: l.filter((x) => x.v === v) } : null; };
  const soma = (f) => state.players.map((p) => ({ id: p.id, v: lado.filter((x) => x.id === p.id).reduce((s, x) => s + f(x), 0) }));
  const seq = (f) => state.players.map((p) => { let n = 0, v = 0; for (const x of lado) if (x.id === p.id) { n = f(x) ? n + 1 : 0; v = Math.max(v, n); } return { id: p.id, v }; });
  const { passos } = elo(state), zebra = passos.filter((x) => x.r.number > 2).map(({ r, m, a, b }) => { const w = m.s1 > m.s2; return { r, m, id: w ? m.p1 : m.p2, opp: w ? m.p2 : m.p1, v: Math.round(w ? b - a : a - b) }; });
  return {
    seq: max(seq((x) => x.s > x.os), 2), coroas: max(lado.map((x) => ({ ...x, v: x.c }))), goleada: max(lado.filter((x) => x.s > x.os).map((x) => ({ ...x, v: x.c - x.oc }))),
    jogo: max(js.map(({ r, m }) => ({ r, m, id: m.p1, opp: m.p2, v: m.c1 + m.c2 }))), total: max(soma((x) => x.c)), vassoura: max(soma((x) => +(x.s === 3))),
    zerado: max(soma((x) => +(x.oc === 0))), zebra: max(zebra, 40),
  };
}
// Recordes superados nos últimos dias (compara com a liga sem esses resultados).
export function recordesNovos(state, agora = Date.now(), dias = 3) {
  const lim = agora - dias * 864e5, velho = { ...state, rounds: state.rounds.map((r) => ({ ...r, matches: r.matches.map((m) => (m.played && m.at && Date.parse(m.at) > lim ? { ...m, played: false } : m)) })) };
  const a = recordes(state), b = recordes(velho); return Object.keys(a).filter((k) => a[k] && b[k] && a[k].v > b[k].v);
}
// Prêmios da temporada. Top 10: Ranking de Força mais 15 pontos por vez na Seleção da Rodada.
export function premios(state) {
  const { e } = elo(state), sel = vezesSelecao(state), n = Math.max(...state.rounds.map((r) => r.number)), fim = state.rounds.every((r) => r.matches.every((m) => m.played));
  const top = state.players.map((p) => ({ p, nota: e.get(p.id) + 15 * (sel.get(p.id) || 0), sel: sel.get(p.id) || 0 })).sort((a, b) => b.nota - a.nota).slice(0, 10);
  const meio = elo(state, { ate: Math.floor(n / 2) }).e, feitas = Math.max(0, ...jogados(state).map((x) => x.r.number)), sobe = state.players.map((p) => ({ id: p.id, v: Math.round(e.get(p.id) - meio.get(p.id)) })).sort((a, b) => b.v - a.v);
  const ult = Math.max(0, ...jogados(state).map((x) => Date.parse(x.m.at || 0) || 0)), t = [1, 2].flatMap((d) => tabela(state, d)).filter((r) => r.pj);
  return { fim, ult, n, top, revelacao: feitas > n / 2 && sobe[0]?.v > 0 ? sobe[0] : null, zebra: recordes(state).zebra?.quem[0] || null, ataque: [...t].sort((a, b) => b.cg - a.cg)[0], defesa: [...t].sort((a, b) => a.cp / a.pj - b.cp / b.pj)[0] };
}

// Títulos do bolão: só contam palpites que já têm resultado.
export const TITULOS = { mestre: ["coroas", "Mestre dos Palpites", "1º lugar do ranking"], ouro: ["medalha", "Vidente de Ouro", "entre os 20% melhores"], vidente: ["olho", "Vidente", "na metade de cima do ranking"], perfeita: ["perfeita", "Rodada perfeita", "acertou os 5 vencedores da rodada numa divisão"], palpiteiro: ["bilhete", "Palpiteiro", "já tem palpite com resultado"] };
export function titulosBolao(state, lista) {
  const rk = ranking(state, lista).filter((r) => r.feitos), o = new Map(), v = validos(state, lista).filter((x) => x.m.played);
  rk.forEach((r, i) => { const p = i + 1, k = r.pts && p === 1 ? "mestre" : r.pts && p <= Math.ceil(rk.length * .2) ? "ouro" : r.pts && p <= Math.ceil(rk.length / 2) ? "vidente" : "palpiteiro"; o.set(r.a, [k]); });
  const g = new Map(); for (const x of v) { const k = x.a + "\n" + x.r.division + "/" + x.r.number; g.set(k, [...(g.get(k) || []), pontos(x.m, x.s)]); }
  for (const [k, l] of g) { const a = k.split("\n")[0]; if (l.length >= 5 && l.every(Boolean) && !o.get(a).includes("perfeita")) o.get(a).push("perfeita"); }
  return o;
}
