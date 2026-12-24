# Liga 1 de Clash Royale · Rei das Coroas

Site oficial da Liga 1: classificação das duas divisões, rodadas e resultados, decks de cada partida,
cartas mais usadas, duelo para transmissão (OBS) e Copa Liga 1.

- Site: https://liga1clashroyale.github.io/
- Dados iniciais: `data/liga.json`
- Edição pelo site: login via Supabase com e-mail e senha ou Google, só para os organizadores. O link por e-mail serve para o primeiro acesso e para quem esqueceu a senha
- O botão "Entrar com o Google" aparece sozinho quando o provedor Google está ligado no Supabase (Authentication > Sign In / Providers)
- Banco: `supabase/setup.sql`

## Transmissão (OBS / Streamlabs)
A escolha dos dois jogadores da live fica em `#/duelo` ("Telas da live"), só para organizadores logados. Resultados são lançados em `#/partidas`.
Adicione uma fonte "Navegador" com um destes endereços (fundo transparente, atualiza sozinho):
- Duelo: `https://liga1clashroyale.github.io/?overlay=vs`
- Jogador 1 / 2: `?overlay=j1` / `?overlay=j2`
- Tabela: `?overlay=tabela&div=1` ou `&div=2`

## Como os dados são salvos
- O site mostra a versão mais nova entre `data/liga.json` e o banco (linha `id = 1`), comparando `updatedAt`.
- **Antes de mudar `data/liga.json` à mão**, copie primeiro a versão atual do banco. Senão, um `updatedAt` mais novo no arquivo esconde o que foi salvo pelo site.
- Cada alteração feita pelo site guarda a versão anterior nas linhas 1000 a 1199 (últimas 200). O botão "Histórico" restaura.
- `w` em cada confronto guarda quem venceu cada uma das 3 partidas (usado na taxa de vitória das cartas).
- Códigos do botão "Abrir deck no jogo": `js/deckids.js`.

## Bolão, craque, inscrições e mural
- Bolão, craque da rodada e inscrições usam o banco: rode `supabase/novidades.sql` uma vez no SQL Editor (passo a passo em `#/ativar`). Sem isso, as telas mostram "abre em breve".
- Participantes entram com apelido + PIN. O contato das inscrições só é visível para os organizadores, em `#/inscricao`, depois do login.
- **Ao lançar um resultado à mão em `data/liga.json`, preencha também `at`** (data e hora em UTC, ex.: `2027-01-05T22:30:00Z`). O bolão só conta palpites feitos até 2 horas antes desse momento, ou até o horário marcado do confronto (`date` e `time`). Sem `at` nem horário, o confronto não dá pontos.
- Mural: campo `wall` dos dados, lista de `{id, texto, quem, alvo, data, st}`; `st` é `aberta`, `cumpriu`, `pipocou` ou `resenha`.
- Contas (tabela, chances, conquistas, bolão): `js/calc.js`. Telas: `js/novidades.js`.
- Ao mudar arquivos `.js` ou `.css`, aumente o número `?v=` em `index.html` e nos `import`.

## Cartola da Liga
- Ativar: rodar `supabase/cartola.sql` (depois de `novidades.sql`). O mercado de cada rodada fica na tabela `liga_mercado`; o fechamento pode ser mudado na própria tela, com login de organizador.
- Calendário: rodadas pares de domingo a quarta, ímpares de quinta a sábado. O mercado abre às 12h do 1º dia da rodada anterior e fecha às 23:59 da véspera da rodada.
- Preços, pontos e dinheiro são recalculados a partir dos resultados em `js/calc.js` (`mercado`, `elenco`, `cartola`). O preço de um mercado usa só resultados com `at` anterior à abertura dele.
- **Todo resultado novo precisa de `at` com a hora real em que foi lançado. Nunca use hora retroativa nem apague o `at` de um resultado: isso muda preços já usados.**
- Nova temporada: inserir as rodadas em `liga_mercado` com o número da temporada.
- Coroas: valem 1 ponto cada (sofrida, -0,5) e entram na pontuação. Preço: meta = metade do preço da abertura do mercado (teto 9,5); cada ponto acima ou abaixo mexe C$ 0,25 (`metaCartola`, `mercado`). Resultados sem `at` usam a conta antiga, sem coroas, para manter os preços de abertura da rodada 7.

## Telas de esporte (`js/esporte.js`)
- Tela de confronto (`#/rivalidade?a=&b=`), jogo da rodada, Ranking de Força, Seleção da Rodada, recordes, prêmios e meta. O meta do Clash Royale fica em `data/meta.json` e é atualizado à mão. Contas no fim de `js/calc.js`.
- Tudo é recalculado a partir dos resultados; nada novo no banco. As cartas só aparecem no confronto quando os dois jogadores têm decks cadastrados.
- Aviso de recorde novo e a revelação do top 10 (um nome por dia) usam a hora `at` dos resultados.

## Visual (dezembro de 2026)
- A página inicial (`#/tabela`) mostra a tabela resumida; a completa, com coroas e critérios, fica em `#/classificacao` (`viewClassificacao`, em `js/app.js`).
- `css/visual.css` vem depois do `style.css` e define o estilo sóbrio. Página inicial em `js/inicio.js`, ícones em `js/icones.js`.
- O visual anterior está no ramo `backup-visual-antigo`. Para voltar só o desenho sem perder resultados, publique os arquivos desse ramo: os resultados ficam no Supabase. Confira antes se `data/liga.json` tem algum resultado mais novo e mantenha o mais novo.
