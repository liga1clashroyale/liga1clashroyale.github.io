import { SUPABASE_URL, SUPABASE_KEY, EDITORS } from "./config.js?v=7";
import { CATALOG, findCard, cardImg, cardBaseImg, norm } from "./cards.js?v=7";
import { DECK_IDS } from "./deckids.js?v=7";
import { tabela } from "./calc.js?v=7";
import { criarNovidades } from "./novidades.js?v=7";

/* ============ Estado ============ */
let state = null;          // dados da liga
let sb = null;             // cliente Supabase
let user = null;           // usuário logado
const isEditor = () => !!user && EDITORS.includes((user.email || "").toLowerCase());
const app = document.getElementById("app");
const params = new URLSearchParams(location.search);
const OVERLAY = params.get("overlay");

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = (sel, el = document) => el.querySelector(sel);
const fmtDate = (iso) => { if (!iso) return ""; const [y, m, d] = iso.split("-"); return `${d}/${m}`; };
const todayISO = () => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

/* ============ Dados ============ */
async function loadSupabase() {
  try {
    const mod = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
    sb = mod.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: true, detectSessionInUrl: true } });
    const { data } = await sb.auth.getSession();
    user = data.session?.user || null;
    sb.auth.onAuthStateChange((_e, session) => { user = session?.user || null; render(); });
  } catch (e) { console.warn("Supabase indisponível", e); }
}

// Linha principal do banco. "ok: false" = falha de conexão (diferente de "ainda não existe").
async function fetchRow() {
  if (!sb) return { ok: false, row: null, msg: "sem conexão com o servidor" };
  try {
    const { data, error } = await sb.from("league_state").select("data,updated_at").eq("id", 1).maybeSingle();
    if (error) throw error;
    return { ok: true, row: data || null };
  } catch (e) { console.warn("Supabase:", e.message); return { ok: false, row: null, msg: e.message }; }
}
let fileData = null;       // data/liga.json (publicado junto com o site)
const newer = (a, b) => (a && (!b || (a.updatedAt || "") > (b.updatedAt || "")) ? a : b);

async function loadData() {
  fileData = await fetch(`data/liga.json?v=${Date.now()}`).then((r) => r.json());
  state = newer((await fetchRow()).row?.data, fileData);
}

/* Salvar com segurança: busca a versão mais nova do banco, aplica SÓ a mudança feita e grava apenas se
   ninguém salvou nesse meio-tempo. Se alguém salvou antes, repete em cima da versão nova. */
const HIST_BASE = 1000, HIST_SIZE = 200;   // linhas 1000–1199 da tabela guardam as últimas 200 versões
let queue = Promise.resolve(true);
function commit(change, msg, note) {
  queue = queue.then(() => doCommit(change, msg, note)).catch((e) => { console.error(e); toast("Não consegui salvar. Tente de novo."); return false; });
  return queue;
}
async function doCommit(change, msg, note) {
  if (!isEditor()) { toast("Entre com um e-mail autorizado para editar."); return false; }
  for (let i = 0; i < 6; i++) {
    const { ok, row, msg: err } = await fetchRow();
    if (!ok) { toast("Não consegui salvar: " + err); return false; }
    const base = newer(row?.data, fileData);
    const next = structuredClone(base);
    if (change(next) === false) return false;
    next.updatedAt = new Date(Math.max(Date.now(), Date.parse(base.updatedAt || 0) + 1)).toISOString();
    if (note) next.histSeq = (base.histSeq || 0) + 1;
    const t = sb.from("league_state");
    const { data, error } = row
      ? await t.update({ data: next, updated_at: next.updatedAt }).eq("id", 1).eq("updated_at", row.updated_at).select("id")
      : await t.insert({ id: 1, data: next, updated_at: next.updatedAt }).select("id");
    if (error && error.code !== "23505") { console.error(error); toast("Não consegui salvar: " + error.message); return false; }
    if (!error && data?.length) {
      state = next;
      let histOk = true;
      if (note) {
        const h = await sb.from("league_state").upsert({ id: HIST_BASE + (next.histSeq % HIST_SIZE), updated_at: next.updatedAt,
          data: { note, by: (user?.email || "").split("@")[0], at: next.updatedAt, before: base } });
        if (h.error) { console.warn(h.error); histOk = false; }
      }
      toast(histOk ? msg : msg + " (mas sem cópia no histórico)");
      render();
      return true;
    }
    await new Promise((r) => setTimeout(r, 150 + Math.random() * 300));
  }
  toast("Não consegui salvar agora. Recarregue a página e tente de novo.");
  return false;
}
// texto igual para conteúdo igual, mesmo que o banco troque a ordem dos campos
const canon = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));

/* ============ Cálculos ============ */
const P = (id) => state.players.find((p) => p.id === id) || { id, nick: "?", name: "", city: "" };
const COLORS = ["#e3263b", "#2563ff", "#f59e0b", "#10b981", "#8b5cf6", "#ec4899", "#0ea5e9", "#ef4444", "#14b8a6", "#6366f1", "#d946ef", "#f97316"];
function avatar(p, cls = "ava") {
  let h = 0; for (const ch of p.id || p.nick || "?") h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  // Sem foto cadastrada, mostra o rei da logo da liga (a borda muda de cor por jogador)
  return `<span class="${cls} king" style="--c:${COLORS[h % COLORS.length]};background-image:url('${esc(p.photo || "assets/rei.webp")}')"></span>`;
}
const loc = (p) => [p.city, p.state].filter(Boolean).join("/");

const standings = (div) => tabela(state, div);
function zone(div, pos) {
  if (div === 1) return pos <= 4 ? "copa" : pos >= 8 ? "rebx" : "";
  return pos <= 3 ? "acesso" : pos === 4 ? "copa2" : "";
}

/* Quem venceu a partida i (0 a 2): o que foi marcado, ou deduzido quando o confronto foi 3 x 0 */
function gameWinner(m, i) {
  if (!m.played) return null;
  if (m.s1 === 3) return m.p1;
  if (m.s2 === 3) return m.p2;
  return m.w?.[i] || null;
}
function eachDeck(fn) {
  for (const r of state.rounds) for (const m of r.matches) (m.games || []).forEach((g, i) => {
    const w = gameWinner(m, i);
    for (const [pid, d] of Object.entries(g || {})) if (d?.troops?.length) fn({ r, m, i, pid, d, won: w ? w === pid : null });
  });
}
function cardUsage(pid = null) {
  const troops = new Map(), towers = new Map();
  const add = (mp, k, won) => { const o = mp.get(k) || { uses: 0, w: 0, n: 0 }; o.uses++; if (won !== null) { o.n++; if (won) o.w++; } mp.set(k, o); };
  eachDeck(({ pid: id, d, won }) => {
    if (pid && id !== pid) return;
    for (const t of d.troops) add(troops, t, won);
    if (d.tower) add(towers, d.tower, won);
  });
  const sort = (mp) => [...mp.entries()].sort((a, b) => b[1].uses - a[1].uses || a[0].localeCompare(b[0]));
  return { troops: sort(troops), towers: sort(towers) };
}
const deckKey = (d) => [...d.troops].sort().join("|") + "#" + (d.tower || "");
function decksOf(pid) {
  const mp = new Map();
  eachDeck(({ r, pid: id, d, won }) => {
    if (id !== pid) return;
    const k = deckKey(d), o = mp.get(k) || { d, uses: 0, w: 0, n: 0, last: 0 };
    o.uses++; o.last = Math.max(o.last, r.number); if (won !== null) { o.n++; if (won) o.w++; }
    mp.set(k, o);
  });
  return [...mp.values()].sort((a, b) => b.uses - a.uses || b.last - a.last);
}
function matchesOf(pid) {
  const out = [];
  for (const r of state.rounds) for (const m of r.matches) {
    if (m.p1 !== pid && m.p2 !== pid) continue;
    const me = m.p1 === pid ? 1 : 2, op = 3 - me;
    out.push({ r, m, opp: m["p" + op], won: m.played ? m["s" + me] > m["s" + op] : null });
  }
  return out.sort((a, b) => a.r.number - b.r.number);
}
function streak(pid) {
  let n = 0;
  for (const x of matchesOf(pid).filter((x) => x.m.played).reverse()) { if (!x.won) break; n++; }
  return n;
}
const allMatches = () => state.rounds.flatMap((r) => r.matches.map((m) => ({ r, m })));
const upcoming = (div) => allMatches().filter(({ r, m }) => r.division === div && !m.played)
  .sort((a, b) => a.r.number - b.r.number || (a.m.date || "9").localeCompare(b.m.date || "9"));
const latest = () => allMatches().filter(({ m }) => m.played)
  .sort((a, b) => (b.m.at || "").localeCompare(a.m.at || "") || b.r.number - a.r.number);
/* Última rodada com todos os confrontos jogados */
const lastFullRound = (div) => state.rounds.filter((r) => r.division === div && r.matches.every((m) => m.played)).sort((a, b) => b.number - a.number)[0];
function roundStar(div) {
  const r = lastFullRound(div);
  if (!r) return null;
  const best = r.matches.map((m) => { const one = m.s1 > m.s2; return { p: P(one ? m.p1 : m.p2), o: P(one ? m.p2 : m.p1), s: Math.max(m.s1, m.s2), os: Math.min(m.s1, m.s2), c: one ? m.c1 : m.c2, oc: one ? m.c2 : m.c1 }; })
    .sort((a, b) => (b.s - b.os) - (a.s - a.os) || (b.c - b.oc) - (a.c - a.oc) || b.c - a.c)[0];
  return { r, ...best };
}
function weekDeck() {
  const rounds = [...new Set(state.rounds.map((r) => r.number))].sort((a, b) => b - a);
  for (const n of rounds) {
    const mp = new Map();
    eachDeck(({ r, m, pid, d, won }) => {
      if (r.number !== n || !won || d.troops.length !== 8) return;
      const k = pid + deckKey(d), o = mp.get(k) || { d, pid, w: 0, bal: 0, n };
      o.w++; o.bal = pid === m.p1 ? m.c1 - m.c2 : m.c2 - m.c1; mp.set(k, o);
    });
    const top = [...mp.values()].sort((a, b) => b.w - a.w || b.bal - a.bal)[0];
    if (top) return top;
  }
  return null;
}
/* Link que abre o deck no jogo; vazio se faltar o código de alguma carta */
function deckLink(d) {
  const ids = (d?.troops || []).map((n) => DECK_IDS[findCard(n).base]);
  return ids.length === 8 && ids.every(Boolean) ? `https://link.clashroyale.com/deck/en?deck=${ids.join(";")}` : "";
}
const copyBtn = (d) => { const l = deckLink(d); return l ? `<a class="btn sm" href="${l}" target="_blank" rel="noopener">⚔️ Abrir deck no jogo</a>` : ""; };
const pct = (o) => Math.round((100 * o.w) / o.n) + "%";
function currentRound(div) {
  const t = todayISO();
  // se as datas se cruzarem, vale a rodada mais nova
  return state.rounds.filter((r) => r.division === div && r.start <= t && t <= r.end).at(-1)?.number || 0;
}

/* ============ Componentes ============ */
function cardTile(name, extra = "") {
  const c = findCard(name);
  const src = cardImg(c), base = cardBaseImg(c);
  const badge = c.variant === "evolved" ? `<span class="badge ev">EVO</span>` : c.variant === "hero" ? `<span class="badge hero">HERÓI</span>` : "";
  const img = src ? `<img loading="lazy" alt="${esc(name)}" src="${src}" onerror="if(this.dataset.f){this.replaceWith(Object.assign(document.createElement('span'),{className:'fallback',textContent:this.alt}))}else{this.dataset.f=1;this.src='${base}'}">`
    : `<span class="fallback">${esc(name)}</span>`;
  return `<div class="card"><div class="img">${img}${badge}</div>${esc(name.replace(/ · (Evoluída|Heróico)$/, ""))}${extra}</div>`;
}

const ICONS = {
  tabela: '<path d="M7 4h10v3a5 5 0 0 1-10 0V4Z"/><path d="M7 5H4v1a3 3 0 0 0 3 3M17 5h3v1a3 3 0 0 1-3 3M12 12v4M8 20h8M9 16h6v4H9z"/>',
  duelo: '<path d="m14.5 17.5 6-6V4h-7.5l-6 6M13 19l6-6M16 16l4 4M19 21l2-2M4 4l6 6M3 9l4 4M6 13l-3 3 5 5 3-3"/>',
  partidas: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/>',
  cartas: '<path d="m12 2 9 5-9 5-9-5 9-5Z"/><path d="m3 12 9 5 9-5M3 17l9 5 9-5"/>',
  torneio: '<circle cx="12" cy="8" r="6"/><path d="M8.2 13 7 22l5-3 5 3-1.2-9"/>',
  mais: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><path d="M17.5 14v7M14 17.5h7"/>',
  campeoes: '<path d="m2 7 5 4 5-7 5 7 5-4-2 12H4L2 7Z"/>',
};
const ROUTES = [["tabela", "Tabela"], ["duelo", "Duelo"], ["partidas", "Partidas"], ["cartas", "Cartas"], ["torneio", "Torneio"], ["mais", "Mais"]];
const route = () => (location.hash.replace(/^#\/?/, "").split("?")[0] || "tabela");
const query = () => new URLSearchParams(location.hash.split("?")[1] || "");
const pid2q = (id) => encodeURIComponent(String(id).replace("#", ""));
const purl = (id) => `#/jogador?id=${pid2q(id)}`;
const byQ = (v) => state.players.find((p) => p.id.replace("#", "") === v);
const TITLES = { campeoes: "Campeões", jogador: "Jogador", comparar: "Comparar jogadores", regulamento: "Regulamento" };

function chrome(inner) {
  const r = ROUTES.some(([k]) => k === route()) ? route() : TITLES[route()] && !["jogador"].includes(route()) || nov.views[route()] ? "mais" : "tabela";
  const nav = ROUTES.map(([k, l]) => `<a href="#/${k}" class="${r === k ? "on" : ""}">${l}</a>`).join("");
  const mob = ROUTES.map(([k, l]) => `<a href="#/${k}" class="${r === k ? "on" : ""}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[k]}</svg>${l}</a>`).join("");
  const acct = user
    ? `<button class="btn ghost sm" id="logout" title="${esc(user.email)}">Sair</button>`
    : `<button class="btn sm" id="login">Entrar</button>`;
  return `
  <header class="top"><div class="top-in">
    <a class="brand" href="#/tabela"><img src="assets/logo.webp" alt="Logo da Liga 1 de Clash Royale"><span><b>LIGA 1</b><small>Rei das Coroas</small></span></a>
    <span class="spacer"></span><nav class="nav-desk" aria-label="Seções">${nav}</nav>${acct}
  </div></header>
  <main>${editorBar()}${inner}</main>
  <footer><p><a href="#/regulamento">Regulamento</a> · <a href="#/comparar">Comparar jogadores</a></p>Liga 1 de Clash Royale · Temporada ${state.season?.number || 1} · Atualizado em ${new Date(state.updatedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</footer>
  <nav class="nav-mob" aria-label="Seções">${mob}</nav>`;
}
function editorBar() {
  if (!user) return "";
  if (!isEditor()) return `<div class="bar" style="background:rgba(227,38,59,.12);border-color:rgba(227,38,59,.4)">Você entrou como ${esc(user.email)}, mas este e-mail não tem permissão para editar.</div>`;
  return `<div class="bar"><span>✏️ Modo edição ativo — ${esc(user.email)}. Toque em um confronto para lançar o resultado.</span><button class="btn ghost sm" id="history">🕘 Histórico</button></div>`;
}

/* ============ Telas ============ */
function viewTabela() {
  const total = state.rounds.reduce((n, r) => n + r.matches.filter((m) => m.played).length, 0);
  const all = state.rounds.reduce((n, r) => n + r.matches.length, 0);
  const rd = Math.max(currentRound(1), 1);
  const leaders = [1, 2].map((d) => standings(d)[0]);
  return `
  <section class="hero"><img src="assets/logo.webp" alt="">
    <div><h1>Liga 1 de Clash Royale</h1><p>Campeonato de Clash Royale em duas divisões, com duas rodadas por semana e 3 partidas por confronto. Acompanhe a classificação, os resultados, os decks e as cartas mais usadas.</p>
    <div class="chips"><span class="chip">Rodada <b>${rd}</b> de 18</span><span class="chip"><b>${total}</b>/${all} confrontos jogados</span>
    ${leaders.map((l, i) => l ? `<span class="chip">Líder ${i + 1}ª: <b>${esc(l.p.nick)}</b></span>` : "").join("")}</div>
    <div class="chips"><a class="btn ghost sm" href="#/regulamento">📜 Regulamento</a><a class="btn ghost sm" href="#/comparar">⚔️ Comparar jogadores</a></div></div>
  </section>
  ${nov.destaque()}
  ${nov.inicio()}
  ${nextStrip()}
  <div class="grid2">${standingsPanel(1)}${standingsPanel(2)}</div>
  ${highlights()}
  ${latestPanel()}`;
}
function matchRow({ r, m }, tag = true) {
  const a = P(m.p1), b = P(m.p2), w1 = m.played && m.s1 > m.s2, w2 = m.played && m.s2 > m.s1;
  const score = m.played ? `<span class="score">${m.s1} x ${m.s2}</span>` : `<span class="score pend">${m.date ? fmtDate(m.date) + (m.time ? " " + esc(m.time) : "") : "vs"}</span>`;
  const sub = [tag ? `R${r.number} · ${r.division}ª div` : "", m.played ? `👑 ${m.c1} · ${m.c2}` : ""].filter(Boolean).map((t) => `<span class="crown-mini">${t}</span>`).join("");
  return `<button class="match" data-match="${m.id}">
    <span class="side ${w1 ? "win" : ""}"><span class="who">${avatar(a)}<b>${esc(a.nick)}</b></span></span>
    <span style="text-align:center">${score}${sub}</span>
    <span class="side r ${w2 ? "win" : ""}"><span class="who">${avatar(b)}<b>${esc(b.nick)}</b></span></span></button>`;
}
function whenText({ r, m }) {
  if (m.date) return fmtDate(m.date) + (m.time ? " às " + esc(m.time) : "");
  return r.end < todayISO() ? `<span class="late">Atrasado</span>` : `${fmtDate(r.start)} a ${fmtDate(r.end)}`;
}
function nextStrip() {
  const list = [...upcoming(1).slice(0, 5), ...upcoming(2).slice(0, 5)].sort((a, b) => a.r.number - b.r.number || a.r.division - b.r.division);
  if (!list.length) return "";
  return `<section class="sec"><div class="sec-h"><h2 class="h2">Próximos confrontos</h2><a href="#/partidas">Ver todos</a></div>
    <div class="strip">${list.map((x) => `<button class="next d${x.r.division}" data-match="${x.m.id}">
      <small>Rodada ${x.r.number} · ${x.r.division}ª divisão</small>
      <span class="who">${avatar(P(x.m.p1))}<b>${esc(P(x.m.p1).nick)}</b></span><i>vs</i>
      <span class="who">${avatar(P(x.m.p2))}<b>${esc(P(x.m.p2).nick)}</b></span>
      <em>${whenText(x)}</em></button>`).join("")}</div></section>`;
}
function latestPanel() {
  const l = latest().slice(0, 6);
  return l.length ? `<section class="panel sec"><div class="panel-h"><h2 class="h2">Últimos resultados</h2></div>${l.map((x) => matchRow(x)).join("")}</section>` : "";
}
function highlights() {
  const stars = [1, 2].map((d) => { const s = roundStar(d); return s && `<div class="hl"><small>⭐ Destaque da rodada ${s.r.number} · ${d}ª divisão</small>
    <a class="who" href="${purl(s.p.id)}">${avatar(s.p)}<b>${esc(s.p.nick)}</b></a><p>${s.s} x ${s.os} contra ${esc(s.o.nick)}, com ${s.c} coroas a ${s.oc}.</p></div>`; });
  const streaks = [1, 2].map((d) => {
    const ps = state.players.filter((p) => p.division === d).map((p) => [p, streak(p.id)]), max = Math.max(0, ...ps.map((x) => x[1]));
    if (max < 2) return "";
    return `<div class="hl"><small>🔥 Maior sequência atual · ${d}ª divisão</small>${ps.filter((x) => x[1] === max).map(([p]) => `<a class="who" href="${purl(p.id)}">${avatar(p)}<b>${esc(p.nick)}</b></a>`).join("")}<p>${max} vitórias seguidas.</p></div>`;
  });
  const wd = weekDeck();
  const deck = wd ? `<div class="hl wide"><small>🃏 Deck da semana · rodada ${wd.n}</small><a class="who" href="${purl(wd.pid)}">${avatar(P(wd.pid))}<b>${esc(P(wd.pid).nick)}</b></a>
    <p>${wd.w} ${wd.w === 1 ? "partida vencida" : "partidas vencidas"} na rodada.</p><div class="deck eight">${wd.d.troops.map((n) => cardTile(n)).join("")}</div><div style="margin-top:12px">${copyBtn(wd.d)}</div></div>` : "";
  const all = [...stars, ...nov.craques(), ...streaks, deck].filter(Boolean).join("");
  return all ? `<section class="sec"><div class="sec-h"><h2 class="h2">Destaques</h2></div><div class="hls">${all}</div></section>` : "";
}
function standingsPanel(div, live = true) {
  {
    const rows = standings(div).map((r, i) => `
      <tr><td><span class="pos ${zone(div, i + 1)}">${i + 1}</span></td>
      <td class="l">${live ? `<a class="who" href="${purl(r.p.id)}">` : `<span class="who">`}${avatar(r.p)}<b>${esc(r.p.nick)}</b>${live ? "</a>" : "</span>"}</td>
      <td>${r.pj}</td><td class="v">${r.v}</td><td>${r.pts}</td><td class="dd">${r.d}</td><td class="cg">${r.cg}</td><td>${r.cp}</td><td class="sc">${r.sc > 0 ? "+" : ""}${r.sc}</td></tr>`).join("");
    const legend = div === 1
      ? `<span><i style="background:var(--green)"></i>Classificação para a Copa</span><span><i style="background:var(--red)"></i>Rebaixamento</span>`
      : `<span><i style="background:var(--green)"></i>Acesso à 1ª divisão e Copa</span><span><i style="background:var(--cyan)"></i>Classificação para a Copa</span>`;
    return `<section class="panel d${div}">
      <div class="panel-h"><h2 class="h2">${div}ª Divisão <span class="tag d${div}">Liga 1</span></h2>
        ${live ? `<span class="acts"><button class="btn sm" data-share="t:${div}">Compartilhar</button><a class="btn ghost sm" href="?overlay=tabela&div=${div}" target="_blank" rel="noopener" title="Abrir tela para a live" aria-label="Transmitir na live">📡</a></span>` : ""}</div>
      <div style="overflow-x:auto"><table class="table"><thead><tr><th>#</th><th class="l">Jogador</th><th title="Partidas jogadas">PJ</th><th title="Vitórias">V</th><th title="Pontos">P</th><th title="Derrotas">D</th><th title="Coroas ganhas">CG</th><th title="Coroas perdidas">CP</th><th title="Saldo de coroas">SC</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="legend">${legend}<span class="mini" style="flex-basis:100%">V = confrontos vencidos · P = partidas vencidas (de 3 por confronto) · Ordem: vitórias, pontos, saldo de coroas, coroas ganhas.</span></div>
    </section>`;
  }
}

let duelDiv = 1;
function duelBoard(d) {
  const p1 = d.p1 ? P(d.p1) : null, p2 = d.p2 ? P(d.p2) : null;
  const side = (p) => p
    ? `<div class="duel-p">${avatar(p, "duel-ava")}<div class="duel-name">${esc(p.nick)}</div><div class="duel-sub">${esc(p.name)}${loc(p) ? " · " + esc(loc(p)) : ""}</div></div>`
    : `<div class="duel-p"><span class="duel-ava empty">?</span><div class="duel-name" style="color:var(--muted)">AGUARDE</div></div>`;
  const sc = (d.p1 && d.p2) ? `<div class="duel-score">${d.s1 ?? 0} × ${d.s2 ?? 0}</div>` : "";
  return `<div class="duel">${side(p1)}<div style="text-align:center"><div class="duel-vs">VS</div>${sc}</div>${side(p2)}</div>`;
}
function viewDuelo() {
  const d = state.duel || {};
  const st = new Map(standings(duelDiv).map((r, i) => [r.p.id, { ...r, pos: i + 1 }]));
  const ed = isEditor();
  const cards = state.players.filter((p) => p.division === duelDiv).map((p) => {
    const s = st.get(p.id);
    return `<div class="pcard"><a class="plink" href="${purl(p.id)}">${avatar(p)}<h4>${esc(p.name)}</h4><div class="nick">@${esc(p.nick)}</div></a><div class="city">${esc(loc(p) || "—")}</div>
      <div class="stat"><span><b>${s.pos}º</b> lugar</span><span><b>${s.v}</b> V</span><span><b>${s.sc > 0 ? "+" : ""}${s.sc}</b> SC</span></div>
      ${ed ? `<div class="pick"><button class="btn red sm" data-pick="p1" data-id="${p.id}">J1</button><button class="btn blue sm" data-pick="p2" data-id="${p.id}">J2</button></div>` : ""}</div>`;
  }).join("");
  const ctrl = ed && d.p1 && d.p2 ? `<div class="toolbar" style="justify-content:center">
      <button class="btn ghost sm" data-sc="s1:-1">− J1</button><button class="btn red sm" data-sc="s1:1">+ J1</button>
      <button class="btn blue sm" data-sc="s2:1">+ J2</button><button class="btn ghost sm" data-sc="s2:-1">− J2</button>
      <button class="btn ghost sm" id="duel-clear">Limpar duelo</button></div>` : "";
  return `
  <div class="tabs" role="tablist">${[1, 2].map((x) => `<button data-div="${x}" class="${duelDiv === x ? "on" : ""}">${x}ª divisão</button>`).join("")}</div>
  <section class="panel" style="padding:18px">
    <div class="panel-h" style="padding:0 0 14px"><h2 class="h2">Duelo em destaque</h2>
      <span style="display:flex;gap:6px;flex-wrap:wrap"><a class="btn sm" target="_blank" rel="noopener" href="?overlay=vs">📡 VS</a><a class="btn red sm" target="_blank" rel="noopener" href="?overlay=j1">📡 J1</a><a class="btn blue sm" target="_blank" rel="noopener" href="?overlay=j2">📡 J2</a></span></div>
    ${duelBoard(d)}${ctrl}
    ${ed ? "" : `<p class="mini" style="text-align:center;margin:12px 0 0">Os botões 📡 abrem a tela limpa para colocar na live (OBS / Streamlabs). Ela atualiza sozinha.</p>`}
  </section>
  <h2 class="h2" style="margin:26px 0 4px">Jogadores da ${duelDiv}ª divisão</h2>
  <div class="players">${cards}</div>`;
}

let partDiv = 1;
function viewPartidas() {
  const cur = currentRound(partDiv);
  const rounds = state.rounds.filter((r) => r.division === partDiv).map((r) => {
    const rows = r.matches.map((m) => matchRow({ r, m }, false)).join("");
    const some = r.matches.some((m) => m.played);
    return `<section class="panel round d${partDiv}" id="r${partDiv}-${r.number}"><div class="round-h"><div>Rodada ${r.number}${r.number === cur ? '<span class="live">AGORA</span>' : ""}</div><span class="acts"><span>${r.matches.every((m) => m.played) ? "Encerrada" : `${fmtDate(r.start)} – ${fmtDate(r.end)}`}</span>${some ? `<button class="btn ghost sm" data-share="r:${partDiv}:${r.number}">Compartilhar</button>` : ""}</span></div>${rows}</section>`;
  }).join("");
  return `<div class="tabs" role="tablist">${[1, 2].map((x) => `<button data-pdiv="${x}" class="${partDiv === x ? "on" : ""}">${x}ª divisão</button>`).join("")}</div>${rounds}`;
}

const MIN_GAMES = 4;
function winPanel(troops) {
  const l = troops.filter(([, c]) => c.n >= MIN_GAMES).sort((a, b) => b[1].w / b[1].n - a[1].w / a[1].n || b[1].n - a[1].n).slice(0, 10);
  if (!l.length) return "";
  return `<section class="panel" style="padding:18px;margin-bottom:22px"><h2 class="h2" style="margin-bottom:12px">📈 Maior taxa de vitória</h2>
    ${l.map(([n, c]) => `<div class="wr"><div class="wr-c">${cardTile(n)}</div><div><b>${esc(n)}</b><div class="wr-bar"><i style="width:${(100 * c.w) / c.n}%"></i></div><small>${c.w} vitórias em ${c.n} partidas</small></div><strong>${pct(c)}</strong></div>`).join("")}
    <p class="mini" style="margin:12px 0 0">Só entram cartas com pelo menos ${MIN_GAMES} partidas de vencedor conhecido. Nos confrontos 2 x 1, o vencedor de cada partida precisa ser marcado pelos organizadores.</p></section>`;
}

let cardFilter = "all", cardQuery = "";
function viewCartas() {
  const { troops, towers } = cardUsage();
  const top = troops.slice(0, 8).map(([n, c], i) => `<div class="rank"><span class="n">${i + 1}</span>${cardTile(n)}<div class="uses">${c.uses}x</div>${c.n ? `<div class="mini">${pct(c)} vit.</div>` : ""}</div>`).join("");
  const tw = towers[0];
  const list = CATALOG.filter((c) => (cardFilter === "all" || (cardFilter === "tower" ? c.tower : !c.tower && c.variant === cardFilter)) && (!cardQuery || norm(c.name).includes(norm(cardQuery))));
  return `
  <section class="panel" style="padding:18px;margin-bottom:22px">
    <h2 class="h2" style="margin-bottom:16px">🏆 Top 8 cartas · ${esc(state.season?.name || "Temporada 1")}</h2>
    ${top ? `<div class="top8">${top}</div>` : `<div class="empty">Ainda não há decks cadastrados.</div>`}
    ${tw ? `<div style="display:flex;align-items:center;gap:16px;margin-top:22px;flex-wrap:wrap"><h3 class="h2" style="font-size:20px">👑 Torre mais usada</h3><div style="width:92px">${cardTile(tw[0])}</div><b style="color:var(--gold)">${tw[1].uses} usos</b></div>` : ""}
    <p class="mini" style="margin:14px 0 0">Contagem feita a partir dos decks cadastrados nos confrontos (cada partida conta).</p>
  </section>
  ${winPanel(troops)}
  <section class="panel" style="padding:18px">
    <h2 class="h2">Catálogo Clash Royale</h2>
    <p class="mini" style="margin:6px 0 0">${CATALOG.length} cartas (${CATALOG.filter((c) => !c.tower).length} cartas · ${CATALOG.filter((c) => c.tower).length} torres)</p>
    <div class="toolbar"><input class="input" id="cq" placeholder="Buscar carta…" value="${esc(cardQuery)}" style="max-width:320px">
      <span class="filter" style="display:flex;gap:6px;flex-wrap:wrap">${[["all", "Todas"], ["normal", "Normal"], ["evolved", "Evoluída"], ["hero", "Heróico"], ["tower", "Torres"]].map(([k, l]) => `<button data-cf="${k}" class="${cardFilter === k ? "on" : ""}">${l}</button>`).join("")}</span></div>
    <div class="cards" id="catalog">${list.map((c) => cardTile(c.name)).join("") || `<div class="empty">Nenhuma carta encontrada.</div>`}</div>
  </section>`;
}

function viewTorneio() {
  return `
  <section class="copa">
    <div class="copa-in">
      <div class="copa-txt">
        <span class="copa-kicker">Torneio oficial da Liga 1</span>
        <h2 class="copa-title">Copa<br>Arena Real</h2>
        <p class="copa-lead">Em breve novas informações.</p>
        <p class="copa-sub">Formato, classificados e chaveamento serão divulgados aqui. Fique de olho!</p>
      </div>
      <img class="copa-logo" src="assets/copa-arena-real.webp" alt="Logo da Copa Arena Real" width="520" height="569">
    </div>
    <div class="copa-bar"></div>
  </section>`;
}

function viewCampeoes() {
  const ch = state.champions || [];
  return `
  <section class="panel" style="padding:18px;margin-bottom:22px"><h2 class="h2">👑 Campeões por temporada</h2>
    ${ch.length ? ch.map((c) => `<div class="match" style="cursor:default"><span><b>${esc(c.season)}</b></span><span class="chip">${esc(c.title)}</span><span class="side r"><b>${esc(c.nick)}</b></span></div>`).join("")
      : `<div class="empty">Nenhuma temporada encerrada ainda. A primeira termina na rodada 18, em ${fmtDate(state.rounds.reduce((e, r) => (r.end > e ? r.end : e), ""))}.</div>`}
  </section>`;
}

function deckCard(o) {
  return `<div class="dk"><div class="deck eight">${o.d.troops.map((n) => cardTile(n)).join("")}</div>
    <div class="dk-f"><span class="mini">${o.uses} ${o.uses === 1 ? "partida" : "partidas"}${o.n ? ` · ${o.w} de ${o.n} vencidas` : ""}${o.d.tower ? ` · ${esc(o.d.tower)}` : ""}</span>${copyBtn(o.d)}</div></div>`;
}
function pstats(p) {
  const st = standings(p.division), i = st.findIndex((r) => r.p.id === p.id);
  return { ...st[i], pos: i + 1 };
}
function formDots(pid) {
  return matchesOf(pid).filter((x) => x.m.played).slice(-5).map((x) => `<i class="fd ${x.won ? "w" : "l"}">${x.won ? "V" : "D"}</i>`).join("");
}
function viewJogador() {
  const p = byQ(query().get("id"));
  if (!p) return `<section class="panel"><div class="empty">Jogador não encontrado. <a href="#/tabela">Voltar para a tabela</a></div></section>`;
  const s = pstats(p), ms = matchesOf(p.id), done = ms.filter((x) => x.m.played).reverse(), next = ms.filter((x) => !x.m.played).slice(0, 3);
  const { troops } = cardUsage(p.id), decks = decksOf(p.id);
  const box = (v, l) => `<div class="sbox"><b>${v}</b><span>${l}</span></div>`;
  return `
  <section class="panel prof d${p.division}">
    ${avatar(p, "duel-ava")}
    <div><h1>${esc(p.nick)}</h1><p>${esc(p.name)}${loc(p) ? " · " + esc(loc(p)) : ""} · ${p.division}ª divisão</p>
    <div class="form5">${formDots(p.id)}</div>
    <div class="acts wrap"><a class="btn sm" href="#/comparar?a=${pid2q(p.id)}">⚔️ Comparar</a><a class="btn ghost sm" href="#/figurinhas?id=${pid2q(p.id)}">🎴 Figurinha</a><a class="btn ghost sm" href="#/retro?id=${pid2q(p.id)}">🎬 Retrospectiva</a></div></div>
  </section>
  ${nov.selosDe(p.id)}
  <div class="sboxes">${box(s.pos + "º", "Posição")}${box(s.v, "Vitórias")}${box(s.d, "Derrotas")}${box(s.pts, "Pontos")}${box((s.sc > 0 ? "+" : "") + s.sc, "Saldo de coroas")}${box(s.pj ? Math.round((100 * s.v) / s.pj) + "%" : "–", "Aproveitamento")}</div>
  <div class="grid2">
    <section class="panel"><div class="panel-h"><h2 class="h2">Próximos</h2></div>${next.map((x) => matchRow(x)).join("") || `<div class="empty">Sem confrontos pendentes.</div>`}</section>
    <section class="panel"><div class="panel-h"><h2 class="h2">Resultados</h2></div>${done.map((x) => matchRow(x)).join("") || `<div class="empty">Ainda não jogou.</div>`}</section>
  </div>
  <section class="panel sec" style="padding:18px"><h2 class="h2" style="margin-bottom:14px">Cartas favoritas</h2>
    ${troops.length ? `<div class="deck eight">${troops.slice(0, 8).map(([n, c]) => cardTile(n, `<div class="uses">${c.uses}x</div>`)).join("")}</div>` : `<div class="empty">Nenhum deck cadastrado ainda.</div>`}</section>
  ${decks.length ? `<section class="panel sec" style="padding:18px"><h2 class="h2" style="margin-bottom:14px">Decks usados</h2>${decks.slice(0, 6).map(deckCard).join("")}</section>` : ""}`;
}
function viewComparar() {
  const q = query(), a = byQ(q.get("a")), b = byQ(q.get("b"));
  const sel = (k, cur) => `<select class="input" data-cmp="${k}" aria-label="Jogador ${k === "a" ? 1 : 2}"><option value="">Escolha…</option>${[1, 2].map((d) => `<optgroup label="${d}ª divisão">${state.players.filter((p) => p.division === d).map((p) => `<option value="${pid2q(p.id)}" ${cur === p ? "selected" : ""}>${esc(p.nick)}</option>`).join("")}</optgroup>`).join("")}</select>`;
  let body = `<div class="empty">Escolha dois jogadores para comparar.</div>`;
  if (a && b && a === b) body = `<div class="empty">Escolha dois jogadores diferentes.</div>`;
  else if (a && b) {
    const x = pstats(a), y = pstats(b), sg = (n) => (n > 0 ? "+" : "") + n;
    const line = (l, v, w, low = false, f = (n) => n) => { const c = v === w ? 0 : (v > w) !== low ? 1 : 2; return `<div class="cmp"><b class="${c === 1 ? "best" : ""}">${f(v)}</b><span>${l}</span><b class="${c === 2 ? "best" : ""}">${f(w)}</b></div>`; };
    const h2h = matchesOf(a.id).filter((m) => m.opp === b.id);
    const fav = (p) => { const t = cardUsage(p.id).troops.slice(0, 4); return `<div><h3><a href="${purl(p.id)}">${esc(p.nick)}</a></h3>${t.length ? `<div class="deck">${t.map(([n, c]) => cardTile(n, `<div class="uses">${c.uses}x</div>`)).join("")}</div>` : `<p class="mini">Sem decks cadastrados.</p>`}</div>`; };
    body = `<div class="cmp-top">${avatar(a, "duel-ava")}<span class="duel-vs">VS</span>${avatar(b, "duel-ava")}</div>
      ${a.division === b.division ? line("Posição", x.pos, y.pos, true, (n) => n + "º") : `<div class="cmp"><b>${x.pos}º<small> ${a.division}ª div</small></b><span>Posição</span><b>${y.pos}º<small> ${b.division}ª div</small></b></div>`}
      ${line("Vitórias", x.v, y.v)}${line("Derrotas", x.d, y.d, true)}${line("Pontos", x.pts, y.pts)}${line("Coroas ganhas", x.cg, y.cg)}${line("Saldo de coroas", x.sc, y.sc, false, sg)}${line("Sequência de vitórias", streak(a.id), streak(b.id))}
      <h2 class="h2" style="margin:24px 0 10px">Confronto direto</h2>${h2h.length ? h2h.map((m) => matchRow(m)).join("") + `<p><a href="#/rivalidade?a=${pid2q(a.id)}&b=${pid2q(b.id)}">Ver a página deste clássico</a></p>` : `<p class="mini">Eles estão em divisões diferentes e não se enfrentam nesta temporada.</p>`}
      <h2 class="h2" style="margin:24px 0 10px">Cartas preferidas</h2><div class="cmp-fav">${fav(a)}${fav(b)}</div>`;
  }
  return `<section class="panel" style="padding:18px"><h2 class="h2" style="margin-bottom:14px">⚔️ Comparar jogadores</h2><div class="cmp-sel">${sel("a", a)}${sel("b", b)}</div>${body}</section>`;
}
function viewRegulamento() {
  const last = state.rounds.reduce((e, r) => (r.end > e ? r.end : e), ""), n = Math.max(...state.rounds.map((r) => r.number));
  const li = (a) => `<ul>${a.map((t) => `<li>${t}</li>`).join("")}</ul>`;
  return `<section class="panel rules">
    <h2 class="h2">📜 Regulamento</h2>
    <h3>Formato</h3>${li([`Duas divisões com ${state.players.filter((p) => p.division === 1).length} jogadores cada.`, `${n} rodadas, duas por semana: uma de domingo a quarta, até 23:59, e outra de quinta a sábado, até 23:59. A temporada termina em ${fmtDate(last)}.`, "Todos se enfrentam duas vezes dentro da divisão.", "Cada confronto tem 3 partidas, e as 3 contam para a pontuação."])}
    <h3>Pontuação e desempate</h3>${li(["Vence o confronto quem ganhar mais partidas.", "Cada partida vencida vale 1 ponto.", "A classificação segue esta ordem: vitórias em confrontos, pontos, saldo de coroas e coroas ganhas."])}
    <h3>Fim da temporada</h3>${li(["<b>1ª divisão:</b> do 1º ao 4º, vaga na Copa. Do 8º ao 10º, rebaixamento.", "<b>2ª divisão:</b> do 1º ao 3º, acesso à 1ª divisão e vaga na Copa. O 4º também vai para a Copa."])}
    ${state.rules ? `<h3>Outras regras</h3><div class="rules-x">${esc(state.rules)}</div>` : ""}
    ${isEditor() ? `<p class="mini">${state.rules ? "" : "Ainda não há regras de W.O., atraso ou remarcação. Só os organizadores veem este aviso."}</p><button class="btn sm" id="edit-rules">✏️ Editar outras regras</button>` : ""}
  </section>`;
}
function dialog(title, inner, w = 560) {
  const modal = document.createElement("div");
  modal.className = "modal"; modal.setAttribute("role", "dialog");
  modal.innerHTML = `<div class="modal-box" style="width:min(${w}px,100%)"><div class="modal-h"><h3>${title}</h3><button class="x" aria-label="Fechar">×</button></div><div class="modal-b">${inner}</div></div>`;
  document.body.appendChild(modal);
  $(".x", modal).onclick = () => modal.remove();
  modal.addEventListener("click", (e) => { if (e.target === modal) modal.remove(); });
  return modal;
}
function rulesDialog() {
  const md = dialog("Outras regras", `<label class="f" for="rx">W.O., atrasos, remarcação, cartas proibidas…</label><textarea id="rx" rows="10">${esc(state.rules || "")}</textarea><button class="btn" id="rs" style="margin-top:14px">Salvar regras</button>`);
  const was = state.rules || "";
  $("#rs", md).onclick = async () => {
    const txt = $("#rx", md).value.trim();
    if (await commit((s) => { if ((s.rules || "") !== was && !confirm("Outro organizador mudou as regras agora há pouco. Trocar pelo seu texto?")) return false; s.rules = txt; }, "Regras salvas!", "Editou as regras")) md.remove();
  };
}
async function historyDialog() {
  const md = dialog("Histórico de alterações", `<div class="empty">Carregando…</div>`);
  const { data, error } = await sb.from("league_state").select("id,note:data->>note,by:data->>by,at:data->>at").gte("id", HIST_BASE).order("updated_at", { ascending: false }).limit(50);
  const b = $(".modal-b", md);
  if (error) { b.innerHTML = `<div class="empty">Não consegui abrir o histórico: ${esc(error.message)}</div>`; return; }
  b.innerHTML = `<p class="mini" style="margin-top:0">"Desfazer até aqui" volta o site para como estava antes daquela alteração. Tudo o que foi salvo depois dela também é desfeito.</p>` + (data.length ? data.map((h) => `<div class="hrow"><div><b>${esc(h.note)}</b><small>${esc(h.by)} · ${new Date(h.at).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</small></div><button class="btn ghost sm" data-h="${h.id}" data-at="${esc(h.at)}">Desfazer até aqui</button></div>`).join("") : `<div class="empty">Nada salvo ainda. As próximas alterações aparecem aqui.</div>`);
  b.querySelectorAll("[data-h]").forEach((bt) => bt.onclick = async () => {
    if (!confirm("Voltar o site para como estava antes desta alteração?")) return;
    const { data: row, error: e2 } = await sb.from("league_state").select("data").eq("id", +bt.dataset.h).maybeSingle();
    if (e2 || !row?.data?.before || row.data.at !== bt.dataset.at) return toast("Não encontrei essa versão.");
    const old = row.data.before;
    if (await commit((s) => { for (const k of Object.keys(s)) if (k !== "histSeq") delete s[k]; const { histSeq, ...rest } = old; Object.assign(s, structuredClone(rest)); }, "Versão restaurada!", "Voltou para antes de: " + row.data.note)) md.remove();
  });
}

/* ============ Imagem para compartilhar ============ */
const loadImg = (src) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });
async function shareImage(kind, div, num) {
  const W = 1080, rows = kind === "t" ? standings(div) : state.rounds.find((r) => r.division === div && r.number === num).matches;
  const RH = kind === "t" ? 78 : 128, top = kind === "t" ? 330 : 280, H = top + rows.length * RH + 90;
  const [logo, king] = await Promise.all([loadImg("assets/logo.webp"), loadImg("assets/rei.webp"), document.fonts.load("60px 'Lilita One'"), document.fonts.load("800 30px Inter")]);
  const c = document.createElement("canvas"); c.width = W; c.height = H;
  const x = c.getContext("2d"), F = "'Lilita One',sans-serif", I = "Inter,sans-serif";
  const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, "#4a0d1c"); g.addColorStop(.5, "#0d1230"); g.addColorStop(1, "#10307a");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.fillStyle = div === 1 ? "#e3263b" : "#2563ff"; x.fillRect(0, 0, W, 12);
  const rr = (X, Y, w, h, r, f) => { x.beginPath(); x.roundRect(X, Y, w, h, r); x.fillStyle = f; x.fill(); };
  const txt = (t, X, Y, font, color, al = "left", max) => {
    x.font = font; x.fillStyle = color; x.textAlign = al; x.textBaseline = "middle"; t = String(t);
    if (max && x.measureText(t).width > max) { const ch = [...t]; while (ch.length && x.measureText(ch.join("") + "…").width > max) ch.pop(); t = ch.join("") + "…"; }
    x.fillText(t, X, Y);
  };
  const face = (X, Y, z) => { x.save(); x.beginPath(); x.roundRect(X, Y, z, z, z * .28); x.clip(); x.drawImage(king, X, Y, z, z); x.restore(); };
  x.save(); x.beginPath(); x.roundRect(48, 44, 160, 190, 24); x.clip(); x.drawImage(logo, 48, 44, 160, 190); x.restore();
  txt(kind === "t" ? "Classificação" : `Rodada ${num}`, 240, 112, `72px ${F}`, "#f8c537");
  txt(`${div}ª divisão · Liga 1 de Clash Royale`, 240, 180, `700 32px ${I}`, "#f6f2e7");
  if (kind === "t") {
    const cols = [["PJ", 640], ["V", 724], ["P", 808], ["D", 892], ["SC", 990]];
    cols.forEach(([l, X]) => txt(l, X, 296, `800 26px ${I}`, "#a3acd6", "center"));
    rows.forEach((r, i) => {
      const y = top + i * RH, m = y + RH / 2 - 4, z = zone(div, i + 1), col = { copa: "#22c55e", acesso: "#22c55e", copa2: "#38bdf8", rebx: "#e3263b" }[z] || "#2a3468";
      rr(40, y, W - 80, RH - 8, 18, "rgba(255,255,255,.06)"); rr(54, m - 25, 50, 50, 14, col);
      txt(i + 1, 79, m + 1, `800 28px ${I}`, z && z !== "rebx" ? "#03240f" : "#fff", "center");
      face(120, m - 27, 54); txt(r.p.nick, 192, m, `700 32px ${I}`, "#fff", "left", 395);
      [[r.pj, "#fff"], [r.v, "#f8c537"], [r.pts, "#fff"], [r.d, "#ff7a7f"], [(r.sc > 0 ? "+" : "") + r.sc, "#fff"]].forEach(([v, k], j) => txt(v, cols[j][1], m, `800 32px ${I}`, k, "center"));
    });
  } else rows.forEach((m, i) => {
    const y = top + i * RH, c0 = y + RH / 2 - 7, a = P(m.p1), b = P(m.p2);
    rr(40, y, W - 80, RH - 14, 22, "rgba(255,255,255,.06)"); face(60, c0 - 36, 72); face(W - 132, c0 - 36, 72);
    txt(a.nick, 150, c0, `700 32px ${I}`, m.played && m.s1 > m.s2 ? "#ffe58a" : "#fff", "left", 270);
    txt(b.nick, W - 150, c0, `700 32px ${I}`, m.played && m.s2 > m.s1 ? "#ffe58a" : "#fff", "right", 270);
    rr(W / 2 - 80, c0 - 36, 160, 72, 18, m.played ? "#f8c537" : "#2a3468");
    txt(m.played ? `${m.s1} x ${m.s2}` : "vs", W / 2, c0 + 2, `46px ${F}`, m.played ? "#231600" : "#a3acd6", "center");
  });
  txt("liga1clashroyale.github.io", W / 2, H - 42, `700 28px ${I}`, "#ffe58a", "center");
  await saveCanvas(c, kind === "t" ? `tabela-${div}a-divisao.png` : `rodada-${num}-${div}a-divisao.png`);
}
async function saveCanvas(c, name) {
  const blob = await new Promise((ok) => c.toBlob(ok, "image/png"));
  const file = new File([blob], name, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const u = URL.createObjectURL(blob), l = document.createElement("a"); l.href = u; l.download = name; l.click();
  setTimeout(() => URL.revokeObjectURL(u), 5000); toast("Imagem baixada! É só mandar no grupo.");
}

/* ============ Modal do confronto ============ */
let gameTab = 0;
function openMatch(id) {
  const r = state.rounds.find((r) => r.matches.some((m) => m.id === id));
  let orig = structuredClone(r.matches.find((m) => m.id === id));
  const m = structuredClone(orig);   // rascunho: só vira resultado quando salvar
  gameTab = 0;
  const modal = document.createElement("div");
  modal.className = "modal"; modal.setAttribute("role", "dialog");
  document.body.appendChild(modal);
  const close = () => { modal.remove(); document.removeEventListener("keydown", onKey); };
  const onKey = (e) => e.key === "Escape" && close();
  document.addEventListener("keydown", onKey);
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });

  const draw = () => {
    const a = P(m.p1), b = P(m.p2), ed = isEditor();
    const games = m.games || [{}, {}, {}];
    const g = games[gameTab] || {};
    const deckView = (p) => {
      const d = g[p.id];
      if (ed) {
        const txt = d ? [...(d.troops || []), ...(d.tower ? [d.tower] : [])].join(", ") : "";
        return `<div class="deck-side"><h5>${esc(p.nick)}</h5><label class="f">Cartas em ordem (8 cartas + torre), separadas por vírgula</label>
          <textarea rows="3" data-deck="${p.id}" list="cardlist" placeholder="Corredor, Tronco, Bola de Fogo, …, Princesa da Torre">${esc(txt)}</textarea>
          ${d ? `<div class="deck" style="margin-top:10px">${(d.troops || []).map((n) => cardTile(n)).join("")}</div>` : ""}</div>`;
      }
      if (!d) return `<div class="deck-side"><h5>${esc(p.nick)}</h5><div class="empty" style="padding:16px">Deck não cadastrado</div></div>`;
      return `<div class="deck-side"><h5>${esc(p.nick)}</h5><div class="deck">${(d.troops || []).map((n) => cardTile(n)).join("")}</div>
        ${d.tower ? `<div class="tw">🏰 Torre: <b>${esc(d.tower)}</b></div>` : ""}<div style="margin-top:10px">${copyBtn(d)}</div></div>`;
    };
    const edit = ed ? `
      <section class="panel" style="padding:14px;margin-bottom:12px">
        <div class="form-row"><div><label class="f">Partidas vencidas · ${esc(a.nick)}</label><input class="input" type="number" min="0" max="3" id="s1" value="${m.s1}"></div>
        <div><label class="f">Partidas vencidas · ${esc(b.nick)}</label><input class="input" type="number" min="0" max="3" id="s2" value="${m.s2}"></div></div>
        <div class="form-row"><div><label class="f">Coroas · ${esc(a.nick)}</label><input class="input" type="number" min="0" max="9" id="c1" value="${m.c1}"></div>
        <div><label class="f">Coroas · ${esc(b.nick)}</label><input class="input" type="number" min="0" max="9" id="c2" value="${m.c2}"></div></div>
        <div class="form-row"><div><label class="f">Data</label><input class="input" type="date" id="dt" value="${esc(m.date)}"></div>
        <div><label class="f">Horário</label><input class="input" type="time" id="tm" value="${esc(m.time)}"></div></div>
        <label style="display:flex;gap:8px;align-items:center;font-size:14px;margin:4px 0 12px"><input type="checkbox" id="pl" ${m.played ? "checked" : ""}> Confronto realizado (conta na tabela)</label>
        <button class="btn" id="save-res">💾 Salvar resultado e decks</button>
      </section>` : "";
    modal.innerHTML = `<div class="modal-box">
      <div class="modal-h"><h3>Rodada ${r.number} · ${r.division}ª divisão</h3><button class="x" aria-label="Fechar">×</button></div>
      <div class="modal-b">
        <div class="scoreline"><a href="${purl(a.id)}">${avatar(a, "duel-ava")}<b>${esc(a.nick)}</b></a>
          <div><div class="big">${m.played ? `${m.s1} x ${m.s2}` : "VS"}</div>${m.played ? `<div class="mini">👑 coroas ${m.c1} · ${m.c2}</div>` : `<div class="mini">${fmtDate(r.start)} – ${fmtDate(r.end)}</div>`}</div>
          <a href="${purl(b.id)}">${avatar(b, "duel-ava")}<b>${esc(b.nick)}</b></a></div>
        <p class="vs-lk"><a class="btn ghost sm" href="#/rivalidade?a=${pid2q(a.id)}&b=${pid2q(b.id)}">🥊 Tela de confronto</a></p>
        ${edit}
        <div class="tabs games-tabs">${[0, 1, 2].map((i) => `<button data-g="${i}" class="${gameTab === i ? "on" : ""}">Partida ${i + 1}</button>`).join("")}</div>
        ${ed ? `<div class="winpick"><span>Quem venceu a partida ${gameTab + 1}?</span>${[a, b].map((p) => `<button class="${m.w?.[gameTab] === p.id ? "on" : ""}" data-w="${p.id}">${esc(p.nick)}</button>`).join("")}</div>`
          : (() => { const w = gameWinner(m, gameTab); return w ? `<p class="gwin">🏆 Vitória de <b>${esc(P(w).nick)}</b></p>` : ""; })()}
        <div class="grid2">${deckView(a)}${deckView(b)}</div>
        <datalist id="cardlist">${CATALOG.map((c) => `<option value="${esc(c.name)}">`).join("")}</datalist>
      </div></div>`;
    $(".x", modal).onclick = close;
    modal.querySelectorAll("[data-g]").forEach((bt) => bt.onclick = () => { collect(); gameTab = +bt.dataset.g; draw(); });
    modal.querySelectorAll(".scoreline a, .vs-lk a").forEach((l) => l.addEventListener("click", close));
    modal.querySelectorAll("[data-w]").forEach((bt) => bt.onclick = () => {
      collect();
      const w = [0, 1, 2].map((i) => m.w?.[i] || null);
      w[gameTab] = w[gameTab] === bt.dataset.w ? null : bt.dataset.w; m.w = w;
      if (w.every(Boolean)) { m.s1 = w.filter((v) => v === m.p1).length; m.s2 = 3 - m.s1; }
      draw();
    });
    const sv = $("#save-res", modal);
    if (sv) sv.onclick = async () => {
      collect();
      if (m.played && m.s1 + m.s2 !== 3) return toast("O placar precisa somar 3 partidas.");
      const won = (p) => (m.w || []).filter((v) => v === p).length;
      if (m.played && (won(m.p1) > m.s1 || won(m.p2) > m.s2)) return toast("O placar não bate com os vencedores marcados nas partidas.");
      if (m.played && !m.at) m.at = new Date().toISOString();
      sv.disabled = true;
      const before = canon(orig), draft = structuredClone(m); let sure = false;
      const ok = await commit((s) => {
        const rd = s.rounds.find((q) => q.matches.some((k) => k.id === id));
        if (!rd) { toast("Este confronto não existe mais."); return false; }
        const i = rd.matches.findIndex((k) => k.id === id);
        if (!sure && canon(rd.matches[i]) !== before) {
          if (!confirm("Outro organizador mudou este mesmo confronto enquanto você editava. Trocar pelo que você preencheu?")) return false;
          sure = true;
        }
        rd.matches[i] = structuredClone(draft);
      }, "Resultado salvo!", `Rodada ${r.number}, ${r.division}ª div: ${P(m.p1).nick} ${m.s1} x ${m.s2} ${P(m.p2).nick}`);
      if (ok) orig = structuredClone(draft);
      draw();
    };
  };
  // guarda o que foi digitado nos decks da partida aberta
  const collect = () => {
    if ($("#s1", modal)) {
      for (const k of ["s1", "s2", "c1", "c2"]) m[k] = Math.max(0, +$("#" + k, modal).value || 0);
      m.date = $("#dt", modal).value; m.time = $("#tm", modal).value; m.played = $("#pl", modal).checked;
    }
    modal.querySelectorAll("[data-deck]").forEach((ta) => {
      const names = ta.value.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
      m.games = m.games || [{}, {}, {}];
      m.games[gameTab] = m.games[gameTab] || {};
      if (!names.length) { delete m.games[gameTab][ta.dataset.deck]; return; }
      const fixed = names.map((n) => { const c = findCard(n); return c.slug ? c.name : n; });
      const tower = fixed.find((n) => findCard(n).tower) || "";
      m.games[gameTab][ta.dataset.deck] = { tower, troops: fixed.filter((n) => n !== tower).slice(0, 8) };
    });
  };
  draw();
}

/* ============ Overlay (transmissão) ============ */
function renderOverlay() {
  document.body.className = "overlay";
  const d = state.duel || {};
  if (OVERLAY === "vs") app.innerHTML = `<div class="ov">${duelBoard(d)}</div>`;
  else if (OVERLAY === "j1" || OVERLAY === "j2") {
    const id = OVERLAY === "j1" ? d.p1 : d.p2;
    const p = id ? P(id) : null;
    app.innerHTML = `<div class="ov"><div class="ov-single">${p ? avatar(p, "duel-ava") : '<span class="duel-ava empty">?</span>'}<div class="duel-name">${esc(p ? p.nick : "AGUARDE")}</div>${p ? `<div class="duel-sub" style="font-size:22px">${esc(p.name)}</div>` : ""}</div></div>`;
  } else if (OVERLAY === "tabela") {
    const div = +(params.get("div") || 1);
    app.innerHTML = `<div class="ov"><div style="width:min(760px,100%)">${standingsPanel(div, false)}</div></div>`;
  }
}

/* ============ Render + eventos ============ */
function render() {
  if (!state) return;
  if (OVERLAY) return renderOverlay();
  const r = route();
  const view = { tabela: viewTabela, duelo: viewDuelo, partidas: viewPartidas, cartas: viewCartas, torneio: viewTorneio, campeoes: viewCampeoes, jogador: viewJogador, comparar: viewComparar, regulamento: viewRegulamento, ...nov.views }[r] || viewTabela;
  app.innerHTML = chrome(view());
  document.title = `${(r === "jogador" && byQ(query().get("id"))?.nick) || TITLES[r] || nov.titulos[r] || ROUTES.find(([k]) => k === r)?.[1] || "Tabela"} · Liga 1 de Clash Royale`;
}

app.addEventListener("click", async (e) => {
  const t = e.target.closest("button, a");
  if (!t) return;
  if (t.dataset.n) return nov.clique(t);
  if (t.id === "login") return loginDialog();
  if (t.id === "logout") { await sb.auth.signOut(); user = null; toast("Você saiu."); return render(); }
  if (t.dataset.div) { duelDiv = +t.dataset.div; return render(); }
  if (t.dataset.pdiv) { partDiv = +t.dataset.pdiv; render(); const c = currentRound(partDiv); if (c) document.getElementById(`r${partDiv}-${c}`)?.scrollIntoView({ block: "start" }); return; }
  if (t.dataset.match) return openMatch(t.dataset.match);
  if (t.dataset.cf) { cardFilter = t.dataset.cf; return render(); }
  if (t.id === "history") return historyDialog();
  if (t.id === "edit-rules") return rulesDialog();
  if (t.dataset.share) {
    const [k, d, n] = t.dataset.share.split(":"); t.disabled = true;
    try { await shareImage(k, +d, +n); } catch (e) { console.error(e); toast("Não consegui gerar a imagem."); }
    t.disabled = false; return;
  }
  if (t.dataset.pick) return commit((s) => { s.duel = { ...(s.duel || {}), [t.dataset.pick]: t.dataset.id, s1: 0, s2: 0 }; }, "Duelo atualizado!");
  if (t.dataset.sc) {
    const [k, dlt] = t.dataset.sc.split(":");
    return commit((s) => { s.duel[k] = Math.max(0, (s.duel[k] || 0) + +dlt); }, "Placar atualizado!");
  }
  if (t.id === "duel-clear") return commit((s) => { s.duel = { p1: null, p2: null, s1: 0, s2: 0 }; }, "Duelo limpo.");
});
app.addEventListener("change", (e) => {
  if (e.target.dataset.nc) return nov.mudou(e.target);
  if (!e.target.dataset.cmp) return;
  const v = (k) => $(`[data-cmp="${k}"]`).value;
  location.hash = `#/comparar?a=${v("a")}&b=${v("b")}`;
});
app.addEventListener("input", (e) => {
  if (e.target.id === "cq") {
    cardQuery = e.target.value;
    const list = CATALOG.filter((c) => (cardFilter === "all" || (cardFilter === "tower" ? c.tower : !c.tower && c.variant === cardFilter)) && (!cardQuery || norm(c.name).includes(norm(cardQuery))));
    $("#catalog").innerHTML = list.map((c) => cardTile(c.name)).join("") || `<div class="empty">Nenhuma carta encontrada.</div>`;
  }
});

function loginDialog() {
  const modal = document.createElement("div");
  modal.className = "modal";
  modal.innerHTML = `<div class="modal-box" style="width:min(440px,100%)"><div class="modal-h"><h3>Entrar para editar</h3><button class="x" aria-label="Fechar">×</button></div>
    <form class="modal-b" id="lf"><p class="mini" style="margin-top:0">Digite o seu e-mail de organizador. Você vai receber um link de acesso — é só tocar nele para entrar. Sem senha.</p>
    <label class="f" for="em">E-mail</label><input class="input" id="em" type="email" required autocomplete="email" placeholder="seuemail@gmail.com">
    <button class="btn" style="width:100%;margin-top:14px">Enviar link de acesso</button><p class="mini" id="lmsg"></p></form></div>`;
  document.body.appendChild(modal);
  const close = () => modal.remove();
  $(".x", modal).onclick = close;
  modal.addEventListener("click", (e) => { if (e.target === modal) close(); });
  $("#lf", modal).onsubmit = async (e) => {
    e.preventDefault();
    const email = $("#em", modal).value.trim().toLowerCase();
    if (!EDITORS.includes(email)) { $("#lmsg", modal).textContent = "Esse e-mail não está na lista de organizadores."; return; }
    if (!sb) { $("#lmsg", modal).textContent = "Sem conexão com o servidor. Tente de novo."; return; }
    const { error } = await sb.auth.signInWithOtp({ email, options: { emailRedirectTo: location.origin + location.pathname } });
    $("#lmsg", modal).textContent = error ? "Erro: " + error.message : "Pronto! Abra o seu e-mail e toque no link para entrar.";
  };
}

window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });

const nov = criarNovidades({ S: () => state, sb: () => sb, isEditor, esc, $, avatar, P, purl, pid2q, byQ, query, route, matchRow, cardTile, cardUsage, commit, toast, dialog, render: () => render(), fmtDate, todayISO, saveCanvas, streak, zone, eachDeck, deckKey, copyBtn });

(async function start() {
  await loadSupabase();
  await loadData();
  render();
  if (!OVERLAY) nov.carregar();
  // atualiza sozinho: a cada 5 s na transmissão, a cada 60 s no site
  setInterval(async () => {
    if (document.querySelector(".modal")) return;
    if (!OVERLAY) nov.carregar();
    const remote = (await fetchRow()).row?.data;
    if (document.querySelector(".modal") || document.activeElement?.matches?.("select, input")) return;
    if (remote && (remote.updatedAt || "") > (state.updatedAt || "")) { state = remote; render(); }
  }, OVERLAY ? 5000 : 60000);
})();
