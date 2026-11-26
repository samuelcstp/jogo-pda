# Abismo do Mapinguari

Jogo didático de autômato de pilha (PDA). Cada ação relevante vira um símbolo; o estado atual e o topo da mochila determinam se a jogada é permitida. A versão atual tem **10 estados e 20 transições**.

## Jogar

[Abrir Abismo do Mapinguari no GitHub Pages](https://samuelcstp.github.io/jogo-pda/)

## Regras do jogo

- **Fase 1 · Raízes da Caipora:** carregue uma relíquia por vez e devolva-a antes de pegar outra. O Guardião só deixa passar com a mochila vazia e depois de ao menos uma devolução.
- **Fase 2 · Rio das Tochas:** cada tocha fornece luz para três passos. O mapa tem doze tiles escuros, então a partida física exige quatro tochas antes da comporta.
- **Fase 3 · Coração do Mapinguari:** recolha fogo e água antes de tocar o coração. Depois, devolva as duas relíquias na ordem inversa em que foram recolhidas.

**Regra de ouro:** a mochila manda: se a jogada não combina com o que está no topo, a caverna desaba.

`Z` é o fundo permanente da pilha; mochila vazia significa que só resta `Z`. `f` empilha fogo (`F`), `a` empilha água (`A`) e cada `l` acrescenta três unidades de luz (`L`). Cada `p` consome uma unidade. A comporta só abre quando toda a luz foi gasta. Na fase final, `N`, `X`, `Y` e `B` registram se nenhuma, fogo, água ou ambas as relíquias foram coletadas. Esses marcadores controlam o PDA, mas não são itens da mochila.

## As 20 regras do PDA

Formato JFLAP: `lido, retira; empilha`. `λ` representa o campo vazio.

| # | De → para | JFLAP | O que significa |
|---:|---|---|---|
| 1 | q0 → q1 | `*,Z;Z` | Pega a lanterna e começa a fase 1. |
| 2 | q1 → q1H | `f,Z;FZ` | Pega fogo; só carrega uma relíquia por vez. |
| 3 | q1 → q1H | `a,Z;AZ` | Pega água; só carrega uma relíquia por vez. |
| 4 | q1H → q1R | `F,F;λ` | Devolve fogo e registra uma devolução. |
| 5 | q1H → q1R | `A,A;λ` | Devolve água e registra uma devolução. |
| 6 | q1R → q1H | `f,Z;FZ` | Inicia outra coleta individual de fogo. |
| 7 | q1R → q1H | `a,Z;AZ` | Inicia outra coleta individual de água. |
| 8 | q1R → q2 | `g,Z;Z` | Passa pelo Guardião com mochila vazia, após uma devolução. |
| 9 | q2 → q2 | `l,λ;LLL` | Acende uma tocha e empilha três unidades de luz. |
| 10 | q2 → q3 | `p,L;λ` | Dá o primeiro passo e consome uma unidade de luz. |
| 11 | q3 → q3 | `p,L;λ` | Dá outro passo e consome uma unidade de luz. |
| 12 | q3 → q3 | `h,Z;NZ` | Abre a comporta quando toda a luz foi consumida. |
| 13 | q3 → q4F | `f,N;XF` | Escolhe fogo como primeira relíquia. |
| 14 | q3 → q4A | `a,N;YA` | Escolhe água como primeira relíquia. |
| 15 | q4F → q4B | `a,X;BA` | Coleta água depois do fogo; ambas estão na mochila. |
| 16 | q4A → q4B | `f,Y;BF` | Coleta fogo depois da água; ambas estão na mochila. |
| 17 | q4B → q4B | `c,B;λ` | Toca o coração somente com as duas relíquias. |
| 18 | q4B → q4B | `F,F;λ` | Devolve fogo somente se `F` estiver no topo. |
| 19 | q4B → q4B | `A,A;λ` | Devolve água somente se `A` estiver no topo. |
| 20 | q4B → qf | `λ,Z;Z` | Com a mochila vazia, abre automaticamente a saída. |

Na fase 2, cada `l` empilha três `L`; cada `p` remove um. O primeiro `p` muda de `q2` para `q3`, e só `q3` permite abrir a comporta quando o topo volta a ser `Z`. Portanto, o autômato reconhece `lⁿp³ⁿh`, com `n ≥ 1`: a quantidade de passos precisa ser exatamente o triplo das tochas, sem limite fixo. Essa relação é não regular, então a pilha é necessária. O mapa físico é uma instância concreta com doze tiles: nele, a travessia completa usa quatro tochas e doze passos. Na fase final, as escolhas se bifurcam em `q4F` ou `q4A` e convergem em `q4B`; `N` muda para `X` ou `Y` na primeira coleta e para `B` ao coletar a outra. Somente `B` permite tocar o coração.

## O que cada teste do roteiro significa

Cada caractere representa uma ação do personagem. O roteiro percorre o mesmo autômato que controla a partida.

| Teste | Resultado | O que demonstra |
|---|---|---|
| `*fFaAgllllpppppppppppphfacAF` | **ACEITA** | Caminho completo: devolve fogo e água individualmente; passa pelo Guardião; acende quatro tochas, cruza doze passos; coleta fogo e água, toca o coração e devolve `A` antes de `F`. |
| `*fFgllllpppppppppppphfacAF` | **ACEITA** | Caminho completo com uma única relíquia devolvida na fase 1. |
| `*fFgllllpppppppppppphafcFA` | **ACEITA** | Escolhe água antes de fogo na fase final; devolve `F` antes de `A`. |
| `*g` | **REJEITADA** | Tenta passar pelo Guardião sem ter devolvido uma relíquia. |
| `*fa` | **REJEITADA** | Tenta carregar água enquanto ainda está com fogo na mochila. |
| `*fFgllpppppppppppph` | **REJEITADA** | Duas tochas dão só seis passos de luz; a sétima tentativa de atravessar fica sem luz. |
| `*fFglllllpppppppppppph` | **REJEITADA** | Sobram três unidades de luz; é preciso gastar todas antes da comporta. |
| `*fFgllllpppppppppppphfacFA` | **REJEITADA** | Com `A` no topo depois de coletar `fa`, tenta devolver fogo primeiro. A ordem correta é `AF`. |

Na aba Roteiro, “Executar” percorre a palavra com o intervalo escolhido em **Velocidade**; “Um passo” processa um símbolo. Uma palavra incompleta não é aceita: é preciso consumir todos os símbolos e terminar em `qf`.

## Autômato no JFLAP

O arquivo `docs/mapinguari.jff` é gerado a partir das mesmas regras do jogo:

**Imagem do autômato montado no JFLAP:**
![Autômato de pilha desenvolvido no JFLAP](docs/automato-jflap.png)

## Executar localmente

```bash
python3 -m http.server 4173
```

Abra `http://localhost:4173`. Controles: **WASD/setas** para andar e **Espaço** para repetir o símbolo do braseiro.
