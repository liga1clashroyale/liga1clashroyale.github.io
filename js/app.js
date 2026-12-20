import { SUPABASE_URL, SUPABASE_KEY, EDITORS } from "./config.js";
import { CATALOG, findCard, cardImg, cardBaseImg, norm } from "./cards.js";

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

async function fetchRemote() {
  if (!sb) return null;
  try {
    const { data, error } = await sb.from("league_state").select("data").eq("id", 1).maybeSingle();
    if (error) throw error;
    return data?.data || null;
  } catch (e) { console.warn("Sem dados no Supabase ainda", e.message); return null; }
}

async function loadData() {
  const local = await fetch(`data/liga.json?v=${Date.now()}`).then((r) => r.json());
  const remote = await fetchRemote();
  state = remote && (remote.updatedAt || "") > (local.updatedAt || "") ? remote : local;
}

async function save(msg = "Salvo!") {
  if (!isEditor()) return toast("Entre com um e-mail autorizado para editar.");
  state.updatedAt = new Date().toISOString();
  const { error } = await sb.from("league_state").upsert({ id: 1, data: state, updated_at: state.updatedAt });
  if (error) { console.error(error); toast("Não consegui salvar: " + error.message); return false; }
  toast(msg); return true;
}

/* ============ Cálculos ============ */
const P = (id) => state.players.find((p) => p.id === id) || { id, nick: "?", name: "", city: "" };
const COLORS = ["#e3263b", "#2563ff", "#f59e0b", "#10b981", "#8b5cf6", "#ec4899", "#0ea5e9", "#ef4444", "#14b8a6", "#6366f1", "#d946ef", "#f97316"];
function avatar(p, cls = "ava") {
  const nick = (p.nick || "?").replace(/[^\p{L}\p{N} ]/gu, "").trim() || p.name || "?";
  const parts = nick.split(/\s+/);
  const ini = (parts.length > 1 ? parts[0][0] + parts[1][0] : nick.slice(0, 2)).toUpperCase();
  let h = 0; for (const ch of p.id || nick) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  if (p.photo) return `<span class="${cls}" style="background:#222 url('${esc(p.photo)}') center/cover"></span>`;
  return `<span class="${cls}" style="background:${COLORS[h % COLORS.length]}">${esc(ini)}</span>`;
}
const loc = (p) => [p.city, p.state].filter(Boolean).join("/");

function standings(div) {
  const rows = new Map(state.players.filter((p) => p.division === div).map((p) => [p.id, { p, pj: 0, v: 0, pts: 0, d: 0, cg: 0, cp: 0 }]));
  for (const r of state.rounds.filter((r) => r.division === div)) {
    for (const m of r.matches) {
      if (!m.played) continue;
      const a = rows.get(m.p1), b = rows.get(m.p2);
      if (!a || !b) continue;
      a.pj++; b.pj++; a.pts += m.s1; b.pts += m.s2; a.cg += m.c1; a.cp += m.c2; b.cg += m.c2; b.cp += m.c1;
      if (m.s1 > m.s2) { a.v++; b.d++; } else if (m.s2 > m.s1) { b.v++; a.d++; }
    }
  }
  return [...rows.values()].map((r) => ({ ...r, sc: r.cg - r.cp }))
    .sort((x, y) => y.v - x.v || y.pts - x.pts || y.sc - x.sc || y.cg - x.cg || x.p.nick.localeCompare(y.p.nick));
}
function zone(div, pos) {
  if (div === 1) return pos <= 4 ? "copa" : pos >= 8 ? "rebx" : "";
  return pos <= 3 ? "acesso" : pos === 4 ? "copa2" : "";
}

function cardUsage() {
  const troops = new Map(), towers = new Map();
  for (const r of state.rounds) for (const m of r.matches) for (const g of m.games || []) for (const d of Object.values(g)) {
    for (const t of d.troops || []) troops.set(t, (troops.get(t) || 0) + 1);
    if (d.tower) towers.set(d.tower, (towers.get(d.tower) || 0) + 1);
  }
  const sort = (mp) => [...mp.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  return { troops: sort(troops), towers: sort(towers) };
}
function currentRound(div) {
  const t = todayISO();
  return state.rounds.find((r) => r.division === div && r.start <= t && t <= r.end)?.number || 0;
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
  campeoes: '<path d="m2 7 5 4 5-7 5 7 5-4-2 12H4L2 7Z"/>',
};
const ROUTES = [["tabela", "Tabela"], ["duelo", "Duelo"], ["partidas", "Partidas"], ["cartas", "Cartas"], ["torneio", "Torneio"], ["campeoes", "Campeões"]];
const route = () => (location.hash.replace(/^#\/?/, "").split("?")[0] || "tabela");

function chrome(inner) {
  const r = route();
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
  <footer>Liga 1 de Clash Royale · Temporada ${state.season?.number || 1} · Atualizado em ${new Date(state.updatedAt).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}</footer>
  <nav class="nav-mob" aria-label="Seções">${mob}</nav>`;
}
function editorBar() {
  if (!user) return "";
  if (!isEditor()) return `<div class="bar" style="background:rgba(227,38,59,.12);border-color:rgba(227,38,59,.4)">Você entrou como ${esc(user.email)}, mas este e-mail não tem permissão para editar.</div>`;
  return `<div class="bar"><span>✏️ Modo edição ativo — ${esc(user.email)}. Toque em um confronto para lançar o resultado.</span></div>`;
}

/* ============ Telas ============ */
function viewTabela() {
  const total = state.rounds.reduce((n, r) => n + r.matches.filter((m) => m.played).length, 0);
  const all = state.rounds.reduce((n, r) => n + r.matches.length, 0);
  const rd = Math.max(currentRound(1), 1);
  const leaders = [1, 2].map((d) => standings(d)[0]);
  return `
  <section class="hero"><img src="assets/logo.webp" alt="">
    <div><h1>Liga 1 de Clash Royale</h1><p>Campeonato de Clash Royale em duas divisões, com confrontos semanais em melhor de 3 partidas. Acompanhe a classificação, os resultados, os decks e as cartas mais usadas.</p>
    <div class="chips"><span class="chip">Rodada <b>${rd}</b> de 18</span><span class="chip"><b>${total}</b>/${all} confrontos jogados</span>
    ${leaders.map((l, i) => l ? `<span class="chip">Líder ${i + 1}ª: <b>${esc(l.p.nick)}</b></span>` : "").join("")}</div></div>
  </section>
  <div class="grid2">${standingsPanel(1)}${standingsPanel(2)}</div>`;
}
function standingsPanel(div, live = true) {
  {
    const rows = standings(div).map((r, i) => `
      <tr><td><span class="pos ${zone(div, i + 1)}">${i + 1}</span></td>
      <td class="l"><span class="who">${avatar(r.p)}<b>${esc(r.p.nick)}</b></span></td>
      <td>${r.pj}</td><td class="v">${r.v}</td><td>${r.pts}</td><td class="dd">${r.d}</td><td class="cg">${r.cg}</td><td>${r.cp}</td><td class="sc">${r.sc > 0 ? "+" : ""}${r.sc}</td></tr>`).join("");
    const legend = div === 1
      ? `<span><i style="background:var(--green)"></i>Classificação para a Copa</span><span><i style="background:var(--red)"></i>Rebaixamento</span>`
      : `<span><i style="background:var(--green)"></i>Acesso à 1ª divisão e Copa</span><span><i style="background:var(--cyan)"></i>Classificação para a Copa</span>`;
    return `<section class="panel d${div}">
      <div class="panel-h"><h2 class="h2">${div}ª Divisão <span class="tag d${div}">Liga 1</span></h2>
        ${live ? `<a class="btn ghost sm" href="?overlay=tabela&div=${div}" target="_blank" rel="noopener">📡 Transmitir</a>` : ""}</div>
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
    return `<div class="pcard">${avatar(p)}<h4>${esc(p.name)}</h4><div class="nick">@${esc(p.nick)}</div><div class="city">${esc(loc(p) || "—")}</div>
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
    const rows = r.matches.map((m) => {
      const a = P(m.p1), b = P(m.p2);
      const w1 = m.played && m.s1 > m.s2, w2 = m.played && m.s2 > m.s1;
      const score = m.played ? `<span class="score">${m.s1} x ${m.s2}</span>` : `<span class="score pend">${m.date ? fmtDate(m.date) + (m.time ? " " + esc(m.time) : "") : "vs"}</span>`;
      const cr = m.played ? `<div class="crown-mini">👑 ${m.c1} · ${m.c2}</div>` : "";
      return `<button class="match" data-match="${m.id}">
        <span class="side ${w1 ? "win" : ""}"><span class="who">${avatar(a)}<b>${esc(a.nick)}</b></span></span>
        <span style="text-align:center">${score}${cr}</span>
        <span class="side r ${w2 ? "win" : ""}"><span class="who">${avatar(b)}<b>${esc(b.nick)}</b></span></span></button>`;
    }).join("");
    return `<section class="panel round d${partDiv}" id="r${partDiv}-${r.number}"><div class="round-h"><div>Rodada ${r.number}${r.number === cur ? '<span class="live">AGORA</span>' : ""}</div><span>${fmtDate(r.start)} – ${fmtDate(r.end)}</span></div>${rows}</section>`;
  }).join("");
  return `<div class="tabs" role="tablist">${[1, 2].map((x) => `<button data-pdiv="${x}" class="${partDiv === x ? "on" : ""}">${x}ª divisão</button>`).join("")}</div>${rounds}`;
}

let cardFilter = "all", cardQuery = "";
function viewCartas() {
  const { troops, towers } = cardUsage();
  const top = troops.slice(0, 8).map(([n, c], i) => `<div class="rank"><span class="n">${i + 1}</span>${cardTile(n)}<div class="uses">${c}x</div></div>`).join("");
  const tw = towers[0];
  const list = CATALOG.filter((c) => (cardFilter === "all" || (cardFilter === "tower" ? c.tower : !c.tower && c.variant === cardFilter)) && (!cardQuery || norm(c.name).includes(norm(cardQuery))));
  return `
  <section class="panel" style="padding:18px;margin-bottom:22px">
    <h2 class="h2" style="margin-bottom:16px">🏆 Top 8 cartas · ${esc(state.season?.name || "Temporada 1")}</h2>
    ${top ? `<div class="top8">${top}</div>` : `<div class="empty">Ainda não há decks cadastrados.</div>`}
    ${tw ? `<div style="display:flex;align-items:center;gap:16px;margin-top:22px;flex-wrap:wrap"><h3 class="h2" style="font-size:20px">👑 Torre mais usada</h3><div style="width:92px">${cardTile(tw[0])}</div><b style="color:var(--gold)">${tw[1]} usos</b></div>` : ""}
    <p class="mini" style="margin:14px 0 0">Contagem feita a partir dos decks cadastrados nos confrontos (cada partida conta).</p>
  </section>
  <section class="panel" style="padding:18px">
    <h2 class="h2">Catálogo Clash Royale</h2>
    <p class="mini" style="margin:6px 0 0">${CATALOG.length} cartas (${CATALOG.filter((c) => !c.tower).length} cartas · ${CATALOG.filter((c) => c.tower).length} torres)</p>
    <div class="toolbar"><input class="input" id="cq" placeholder="Buscar carta…" value="${esc(cardQuery)}" style="max-width:320px">
      <span class="filter" style="display:flex;gap:6px;flex-wrap:wrap">${[["all", "Todas"], ["normal", "Normal"], ["evolved", "Evoluída"], ["hero", "Heróico"], ["tower", "Torres"]].map(([k, l]) => `<button data-cf="${k}" class="${cardFilter === k ? "on" : ""}">${l}</button>`).join("")}</span></div>
    <div class="cards" id="catalog">${list.map((c) => cardTile(c.name)).join("") || `<div class="empty">Nenhuma carta encontrada.</div>`}</div>
  </section>`;
}

function viewTorneio() {
  const q1 = standings(1).slice(0, 4), q2 = standings(2).slice(0, 4);
  const t = state.tournament;
  const pairs = t?.quarters || [[q1[0], q2[3]], [q1[1], q2[2]], [q1[2], q2[1]], [q1[3], q2[0]]].map(([a, b]) => [a?.p.id, b?.p.id]);
  const seed = (id) => { const i1 = q1.findIndex((r) => r.p.id === id); if (i1 >= 0) return `${i1 + 1}º D1`; const i2 = q2.findIndex((r) => r.p.id === id); return i2 >= 0 ? `${i2 + 1}º D2` : ""; };
  const bm = ([a, b]) => `<div class="bm"><div><span><span class="seed">${seed(a)}</span>${esc(a ? P(a).nick : "A definir")}</span></div><div><span><span class="seed">${seed(b)}</span>${esc(b ? P(b).nick : "A definir")}</span></div></div>`;
  const tbd = `<div class="bm"><div><span>A definir</span></div><div><span>A definir</span></div></div>`;
  return `
  <section class="panel" style="padding:18px;margin-bottom:22px">
    <h2 class="h2">🏆 Copa Liga 1</h2>
    <p style="color:var(--muted);margin:8px 0 0">A Copa é formada ao fim da temporada: os 4 primeiros da 1ª divisão e os 4 primeiros da 2ª divisão (8 jogadores, mata-mata).</p>
  </section>
  <section class="panel" style="padding:18px">
    <div class="panel-h" style="padding:0 0 16px"><h2 class="h2">${t ? "Chaveamento" : "Projeção do chaveamento"}</h2>${t ? "" : '<span class="chip">Pela classificação atual</span>'}</div>
    <div class="bracket">
      <div><div class="stage">Quartas</div><div style="display:grid;gap:12px">${pairs.map(bm).join("")}</div></div>
      <div><div class="stage">Semifinal</div><div style="display:grid;gap:12px">${(t?.semis || [[], []]).map((p) => p.length ? bm(p) : tbd).join("")}</div></div>
      <div><div class="stage">Final</div>${t?.final?.length ? bm(t.final) : tbd}</div>
    </div>
  </section>`;
}

function viewCampeoes() {
  const ch = state.champions || [];
  return `
  <section class="panel" style="padding:18px;margin-bottom:22px"><h2 class="h2">👑 Campeões por temporada</h2>
    ${ch.length ? ch.map((c) => `<div class="match" style="cursor:default"><span><b>${esc(c.season)}</b></span><span class="chip">${esc(c.title)}</span><span class="side r"><b>${esc(c.nick)}</b></span></div>`).join("")
      : `<div class="empty">Nenhuma temporada encerrada ainda. A primeira termina na rodada 18 (abril).</div>`}
  </section>`;
}

/* ============ Modal do confronto ============ */
let gameTab = 0;
function openMatch(id) {
  const r = state.rounds.find((r) => r.matches.some((m) => m.id === id));
  const m = r.matches.find((m) => m.id === id);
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
        ${d.tower ? `<div class="tw">🏰 Torre: <b>${esc(d.tower)}</b></div>` : ""}</div>`;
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
        <div class="scoreline"><div>${avatar(a, "duel-ava")}<b>${esc(a.nick)}</b></div>
          <div><div class="big">${m.played ? `${m.s1} x ${m.s2}` : "VS"}</div>${m.played ? `<div class="mini">👑 coroas ${m.c1} · ${m.c2}</div>` : `<div class="mini">${fmtDate(r.start)} – ${fmtDate(r.end)}</div>`}</div>
          <div>${avatar(b, "duel-ava")}<b>${esc(b.nick)}</b></div></div>
        ${edit}
        <div class="tabs games-tabs">${[0, 1, 2].map((i) => `<button data-g="${i}" class="${gameTab === i ? "on" : ""}">Partida ${i + 1}</button>`).join("")}</div>
        <div class="grid2">${deckView(a)}${deckView(b)}</div>
        <datalist id="cardlist">${CATALOG.map((c) => `<option value="${esc(c.name)}">`).join("")}</datalist>
      </div></div>`;
    $(".x", modal).onclick = close;
    modal.querySelectorAll("[data-g]").forEach((bt) => bt.onclick = () => { collect(); gameTab = +bt.dataset.g; draw(); });
    const sv = $("#save-res", modal);
    if (sv) sv.onclick = async () => {
      collect();
      m.s1 = +$("#s1", modal).value || 0; m.s2 = +$("#s2", modal).value || 0;
      m.c1 = +$("#c1", modal).value || 0; m.c2 = +$("#c2", modal).value || 0;
      m.date = $("#dt", modal).value; m.time = $("#tm", modal).value; m.played = $("#pl", modal).checked;
      if (m.played && m.s1 + m.s2 !== 3) toast("Atenção: o placar não soma 3 partidas.");
      if (await save("Resultado salvo!")) { render(); draw(); }
    };
  };
  // guarda o que foi digitado nos decks da partida aberta
  const collect = () => {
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
  const view = { tabela: viewTabela, duelo: viewDuelo, partidas: viewPartidas, cartas: viewCartas, torneio: viewTorneio, campeoes: viewCampeoes }[r] || viewTabela;
  app.innerHTML = chrome(view());
  document.title = `${ROUTES.find(([k]) => k === r)?.[1] || "Tabela"} · Liga 1 de Clash Royale`;
}

app.addEventListener("click", async (e) => {
  const t = e.target.closest("button, a");
  if (!t) return;
  if (t.id === "login") return loginDialog();
  if (t.id === "logout") { await sb.auth.signOut(); user = null; toast("Você saiu."); return render(); }
  if (t.dataset.div) { duelDiv = +t.dataset.div; return render(); }
  if (t.dataset.pdiv) { partDiv = +t.dataset.pdiv; render(); const c = currentRound(partDiv); if (c) document.getElementById(`r${partDiv}-${c}`)?.scrollIntoView({ block: "start" }); return; }
  if (t.dataset.match) return openMatch(t.dataset.match);
  if (t.dataset.cf) { cardFilter = t.dataset.cf; return render(); }
  if (t.dataset.pick) {
    state.duel = { ...(state.duel || {}), [t.dataset.pick]: t.dataset.id, s1: 0, s2: 0 };
    render(); return save("Duelo atualizado!");
  }
  if (t.dataset.sc) {
    const [k, dlt] = t.dataset.sc.split(":");
    state.duel[k] = Math.max(0, (state.duel[k] || 0) + +dlt);
    render(); return save("Placar atualizado!");
  }
  if (t.id === "duel-clear") { state.duel = { p1: null, p2: null, s1: 0, s2: 0 }; render(); return save("Duelo limpo."); }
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

(async function start() {
  await loadSupabase();
  await loadData();
  render();
  // atualiza sozinho: a cada 5 s na transmissão, a cada 60 s no site
  setInterval(async () => {
    if (document.querySelector(".modal")) return;
    const remote = await fetchRemote();
    if (remote && (remote.updatedAt || "") > (state.updatedAt || "")) { state = remote; render(); }
  }, OVERLAY ? 5000 : 60000);
})();
