# Abismo do Mapinguari

Jogo didático de autômato de pilha (PDA). Cada ação relevante vira um símbolo; o estado atual e o topo da mochila determinam se a jogada é permitida. O PDA tem **7 estados e 17 transições**.

## Jogar

[Abrir Abismo do Mapinguari no GitHub Pages](https://samuelcstp.github.io/jogo-pda/)

## Regras do jogo

- **Fase 1 · Raízes da Caipora:** pegue fogo e água; devolva sempre a relíquia do topo, no santuário correspondente. O Guardião só deixa passar com a mochila vazia.
- **Fase 2 · Rio das Tochas:** acenda tochas antes de atravessar. Cada passo no escuro gasta uma; a comporta só abre quando não sobra nenhuma.
- **Fase 3 · Coração do Mapinguari:** pegue relíquias, toque o coração e devolva tudo na ordem inversa.

**Regra de ouro:** a mochila manda: se a jogada não combina com o que está no topo, a caverna desaba.

`Z` é o fundo permanente da pilha; mochila vazia significa que só resta `Z`. Ao coletar, `f` empilha fogo (`F`) e `a` empilha água (`A`); `l` empilha uma tocha (`L`). O topo fica no fim da pilha. Uma regra com **retira `λ`** não olha nem remove o topo; o campo “empilha” diz se adiciona algo. Uma regra com **empilha `λ`** não põe nada de volta depois de retirar o topo correspondente.

## As 17 regras do PDA

Formato JFLAP: `lido, retira; empilha`. `λ` representa o campo vazio. A transição 17 lê `λ`, então acontece automaticamente.

| # | De → para | JFLAP | O que significa |
|---:|---|---|---|
| 1 | q0 → q1 | `*,Z;Z` | Pega a lanterna; começa a fase 1. |
| 2 | q1 → q1 | `f,λ;F` | Pega fogo, sem consultar o topo. |
| 3 | q1 → q1 | `a,λ;A` | Pega água, sem consultar o topo. |
| 4 | q1 → q1 | `F,F;λ` | Devolve fogo somente se `F` estiver no topo. |
| 5 | q1 → q1 | `A,A;λ` | Devolve água somente se `A` estiver no topo. |
| 6 | q1 → q2 | `g,Z;Z` | Passa pelo Guardião somente com a mochila vazia. |
| 7 | q2 → q2 | `l,λ;L` | Acende uma tocha, sem consultar o topo. |
| 8 | q2 → q3 | `p,L;λ` | Dá o primeiro passo escuro e gasta uma tocha. |
| 9 | q2 → q4 | `h,Z;Z` | Abre a comporta sem tochas/passos (`n = 0`). |
| 10 | q3 → q3 | `p,L;λ` | Dá um passo escuro e gasta uma tocha. |
| 11 | q3 → q4 | `h,Z;Z` | Abre a comporta depois de gastar todas as tochas. |
| 12 | q4 → q4 | `f,λ;F` | Pega fogo na fase 3, sem consultar o topo. |
| 13 | q4 → q4 | `a,λ;A` | Pega água na fase 3, sem consultar o topo. |
| 14 | q4 → q5 | `c,λ;λ` | Toca o coração e começa o retorno. |
| 15 | q5 → q5 | `F,F;λ` | Devolve fogo somente se `F` estiver no topo. |
| 16 | q5 → q5 | `A,A;λ` | Devolve água somente se `A` estiver no topo. |
| 17 | q5 → qf | `λ,Z;Z` | Com a mochila vazia, abre automaticamente a saída. |

Na fase 1, `D` representa coletas e devoluções balanceadas: por exemplo, `faAF` é válido; `faF` não, pois `A` ainda está no topo. Na fase 2, `lⁿpⁿ` exige o mesmo número de tochas e passos. Na fase 3, se `w = fa`, a volta correta é `AF`; `FA` é rejeitada pela regra LIFO. Uma palavra só é aceita se todos os símbolos forem lidos e o PDA terminar em `qf`.

## O que cada teste do roteiro significa

Cada exemplo representa uma sequência de ações dentro das três fases. As palavras são processadas em ordem, como se o personagem entrasse nos tiles correspondentes.

| Teste no roteiro | Resultado no jogo | O que a palavra representa |
|---|---|---|
| `*faAFgllllpppphfacAF` | **ACEITA** | Caminho completo. `*` pega a lanterna; `faAF` coleta fogo e água e devolve a água antes do fogo, deixando a mochila vazia; `g` passa pelo Guardião; `llllpppph` acende quatro tochas, atravessa os quatro tiles escuros e abre a comporta; `facAF` desce coletando fogo e água, toca o coração com `c` e devolve primeiro `A`, depois `F`. |
| `*ghc` | **ACEITA** | Caminho mínimo. Pega a lanterna, passa pelo Guardião sem coletar nada, atravessa a fase das tochas com `n = 0` e toca o coração sem empilhar relíquias. As partes vazias de todas as fases voltam a aceitar a pilha vazia. |
| `*fg` | **REJEITADA** | Pega a lanterna e coleta fogo (`f`, que empilha `F`), mas tenta passar pelo Guardião. Como `g` exige topo `Z`, a mochila não está vazia e o PDA trava. |
| `*gllph` | **REJEITADA** | Pega a lanterna, passa pelo Guardião e acende duas tochas (`ll`). Depois dá apenas um passo (`p`) e tenta abrir a comporta. Ainda resta uma `L` na pilha, portanto `h` é inválida. |
| `*gllpppph` | **REJEITADA** | Pega a lanterna, passa pelo Guardião e acende duas tochas (`ll`). Atravessa tentando dar quatro passos (`pppp`). A terceira tentativa tenta retirar uma tocha que já acabou, pois não existe mais `L` no topo. |
| `*ghfacFA` | **REJEITADA** | Pega a lanterna, passa vazio pelo Guardião, vai direto à fase 3, coleta fogo e água (`fa`) e toca o coração. A pilha ficou `ZFA`, com `A` no topo. Tentar devolver `F` primeiro é inválido pela regra LIFO; a devolução correta seria `AF`. |

Na aba Roteiro, “Executar” percorre toda a palavra com o intervalo escolhido em **Velocidade**. “Um passo” processa apenas um símbolo por vez. Os outros símbolos não são excluídos da palavra: um erro interrompe a simulação na primeira ação que não possui transição.

## Autômato no JFLAP

O arquivo `docs/mapinguari.jff` é gerado a partir das mesmas regras do jogo:

**Imagem do autômato montado no JFLAP:**
![Autômato de pilha desenvolvido no JFLAP](docs/automato-jflap.png)

## Executar localmente

```bash
python3 -m http.server 4173
```

Abra `http://localhost:4173`. Controles: **WASD/setas** para andar e **Espaço** para repetir o símbolo da fonte/braseiro atual.
