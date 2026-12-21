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
  invicto: ["🛡️", "Invicto", "3 ou mais confrontos e nenhuma derrota."],
  chamas: ["🔥", "Em chamas", "3 ou mais vitórias seguidas em algum momento."],
  vassoura: ["🧹", "Vassourada", "Venceu um confronto por 3 x 0."],
  lider: ["🎯", "Matador de líder", "Venceu quem liderava a divisão antes da rodada."],
  coroas: ["👑", "Rei das Coroas", "Quem mais ganhou coroas na divisão."],
  muralha: ["🧱", "Muralha", "Quem menos levou coroas na divisão, com 3 ou mais confrontos."],
  massacre: ["💥", "Atropelo", "Venceu um confronto com 5 ou mais coroas de saldo."],
  camaleao: ["🦎", "Camaleão", "Usou 8 ou mais decks diferentes."],
  topo: ["🚀", "Foi líder", "Terminou uma rodada em 1º lugar."],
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
