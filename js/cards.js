// Catálogo de cartas do Clash Royale (nomes em português).
// Formato: [slug da imagem, nome, variantes extras]  — "e" = Evoluída, "h" = Heróico
// Imagens: RoyaleAPI (cr-api-assets). Se a imagem da variante não existir, usa a da carta normal.
const CARD_BASE = [
  ["archer-queen","Rainha Arqueira","e"],["archers","Arqueiras","e"],["arrows","Flechas",""],
  ["baby-dragon","Bebê Dragão","e"],["balloon","Balão","h"],["bandit","Bandida",""],
  ["barbarian-king","Rei Bárbaro",""],["barbarian-barrel","Barril de Bárbaro","h"],["barbarian-hut","Cabana de Bárbaros",""],
  ["barbarian-launcher","Lança-Bárbaros",""],["barbarians","Bárbaros","e"],["bats","Morcegos","e"],
  ["battle-healer","Curadora Guerreira",""],["battle-ram","Aríete de Batalha","e"],["berserker","Berserker","h"],
  ["bomb-tower","Torre de Bombas",""],["bomber","Bombardeiro","e"],["boss-bandit","Bandida Líder",""],
  ["bowler","Lançador","h"],["cannon-cart","Carrinho de Canhão",""],["cannon","Canhão","e"],["clone","Clone",""],
  ["dark-prince","Príncipe das Trevas","h"],["dart-goblin","Goblin com Dardo","e"],["earthquake","Terremoto",""],
  ["electro-dragon","Dragão Elétrico","e"],["electro-giant","Gigante Elétrico","e"],["electro-spirit","Espírito Elétrico",""],
  ["electro-wizard","Mago Elétrico","h"],["elite-barbarians","Bárbaros de Elite","e"],["elixir-collector","Coletor de Elixir",""],
  ["elixir-golem","Golem de Elixir",""],["executioner","Executor","e"],["fire-spirit","Espírito de Fogo",""],
  ["fireball","Bola de Fogo",""],["firecracker","Pirotécnica","e"],["fisherman","Pescador",""],
  ["flying-machine","Máquina Voadora",""],["freeze","Gelo",""],["furnace","Fornalha","e"],["giant","Gigante","eh"],
  ["giant-skeleton","Esqueleto Gigante",""],["giant-snowball","Bola de Neve","e"],["goblin-barrel","Barril de Goblins","e"],
  ["goblin-cage","Jaula de Goblin","e"],["goblin-curse","Maldição Goblin",""],["goblin-demolisher","Goblin Demolidor",""],
  ["goblin-drill","Escavadeira de Goblins","e"],["goblin-gang","Gangue de Goblins",""],["goblin-giant","Goblin Gigante","e"],
  ["goblin-hut","Cabana de Goblins",""],["goblin-machine","Máquina Goblin",""],["goblins","Goblins","h"],
  ["goblinstein","Goblinstein",""],["golden-knight","Cavaleiro Dourado",""],["golem","Golem",""],["graveyard","Cemitério",""],
  ["guards","Guardas",""],["heal-spirit","Espírito Curador",""],["hog-rider","Corredor",""],["hunter","Caçador","e"],
  ["ice-golem","Golem de Gelo","h"],["ice-spirit","Espírito de Gelo","e"],["ice-wizard","Mago de Gelo","h"],
  ["inferno-dragon","Dragão Infernal","e"],["inferno-tower","Torre Inferno",""],["knight","Cavaleiro","eh"],
  ["lava-hound","Lava Hound",""],["lightning","Relâmpago",""],["little-prince","Pequeno Príncipe",""],
  ["lumberjack","Lenhador","e"],["magic-archer","Arqueiro Mágico","h"],["mega-knight","Megacavaleiro","e"],
  ["mega-minion","Megasservo","h"],["mighty-miner","Mineiro Bombado",""],["miner","Mineiro",""],
  ["mini-pekka","Mini P.E.K.K.A","h"],["minion-horde","Horda de Servos","e"],["minions","Servos",""],["mirror","Espelho","e"],
  ["monk","Monge",""],["mortar","Morteiro","e"],["mother-witch","Bruxa Mãe",""],["musketeer","Mosqueteira","eh"],
  ["night-witch","Bruxa Sombria",""],["pekka","P.E.K.K.A","e"],["phoenix","Fênix",""],["poison","Veneno",""],
  ["prince","Príncipe",""],["princess","Princesa","e"],["rage","Fúria",""],["minion-giant","Gigante Servo",""],
  ["ram-rider","Domadora de Carneiro",""],["rascals","Patifes",""],["ronin","Ronin",""],["rocket","Foguete",""],
  ["royal-delivery","Encomenda Real",""],["royal-ghost","Fantasma Real","e"],["royal-giant","Gigante Real","e"],
  ["royal-hogs","Porcos Reais","e"],["royal-recruits","Recrutas Reais","e"],["rune-giant","Gigante das Runas",""],
  ["skeleton-army","Exército de Esqueletos","e"],["skeleton-barrel","Barril de Esqueletos","e"],
  ["skeleton-dragons","Dragões Esqueleto",""],["skeleton-king","Rei Esqueleto",""],["skeletons","Esqueletos","e"],
  ["sparky","Sparky",""],["spear-goblins","Goblins Lanceiros",""],["spirit-empress","Imperatriz Espiritual",""],
  ["suspicious-bush","Arbusto Traiçoeiro",""],["tesla","Tesla","e"],["the-log","Tronco",""],
  ["three-musketeers","Três Mosqueteiras",""],["tombstone","Lápide","h"],["tornado","Tornado",""],
  ["valkyrie","Valquíria","eh"],["vines","Vinhas",""],["void","Vácuo",""],["wall-breakers","Destruidores de Muros","e"],
  ["witch","Bruxa","e"],["wizard","Mago","eh"],["x-bow","X-Besta",""],["zap","Zap","e"],["zappies","Eletrocutadores",""],
];
const TOWER_BASE = [
  ["tower-princess","Princesa da Torre"],["cannoneer","Canhoneiro"],["dagger-duchess","Duquesa das Adagas"],["royal-chef","Chef Real"],
];

const IMG = (slug) => `https://raw.githubusercontent.com/RoyaleAPI/cr-api-assets/master/cards-150/${slug}.png`;
const VARIANT_LABEL = { normal: "", evolved: "Evoluída", hero: "Heróico" };

function buildCatalog() {
  const list = [];
  for (const [slug, name, extra] of CARD_BASE) {
    list.push({ name, slug, base: slug, variant: "normal", tower: false });
    if (extra.includes("e")) list.push({ name: `${name} · Evoluída`, slug: `${slug}-ev1`, base: slug, variant: "evolved", tower: false });
    if (extra.includes("h")) list.push({ name: `${name} · Heróico`, slug: `${slug}-hero`, base: slug, variant: "hero", tower: false });
  }
  for (const [slug, name] of TOWER_BASE) list.push({ name, slug, base: slug, variant: "normal", tower: true });
  return list;
}

export const CATALOG = buildCatalog();
const norm = (s) => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const BY_NAME = new Map(CATALOG.map((c) => [norm(c.name), c]));
// Nomes alternativos que aparecem nos dados antigos
BY_NAME.set(norm("Barbarian Launcher"), BY_NAME.get(norm("Lança-Bárbaros")));

export function findCard(name) {
  const key = norm(name);
  if (BY_NAME.has(key)) return BY_NAME.get(key);
  // tenta a carta-base + variante
  const [base, variant] = key.split(" · ");
  const b = BY_NAME.get(base);
  if (b) return { ...b, name, variant: variant?.startsWith("evol") ? "evolved" : variant?.startsWith("her") ? "hero" : "normal" };
  return { name, slug: null, base: null, variant: "normal", tower: false };
}

export function cardImg(card) {
  return card && card.slug ? IMG(card.slug) : "";
}
export function cardBaseImg(card) {
  return card && card.base ? IMG(card.base) : "";
}
export { VARIANT_LABEL, norm };
