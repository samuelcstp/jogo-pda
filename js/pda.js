(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.PDAMotor = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const ESTADOS = ["q0", "q1", "q1H", "q1R", "q2", "q3", "q4F", "q4A", "q4B", "qf"];
  const ALFABETO = ["*", "f", "a", "F", "A", "g", "l", "p", "h", "c"];
  const PILHA = ["Z", "F", "A", "L", "N", "X", "Y", "B"];
  const TABELA = [];
  const NOMES = {
    "*": "pegou a lanterna",
    f: "coletou fogo",
    a: "coletou água",
    F: "devolveu fogo",
    A: "devolveu água",
    g: "passou pelo Guardião",
    l: "acendeu uma tocha",
    p: "deu um passo no escuro",
    h: "abriu a comporta",
    c: "tocou o coração"
  };

  function add(de, para, lido, topo, empilha, texto) {
    TABELA.push({
      id: TABELA.length + 1,
      de,
      para,
      lido,
      topo,
      empilha,
      texto,
      jflap: `${lido || "λ"},${topo || "λ"};${empilha || "λ"}`
    });
  }

  add("q0", "q1", "*", "Z", "Z", "Pega a lanterna; começa a Fase 1.");
  add("q1", "q1H", "f", "Z", "FZ", "Pega fogo; só carrega uma relíquia por vez.");
  add("q1", "q1H", "a", "Z", "AZ", "Pega água; só carrega uma relíquia por vez.");
  add("q1H", "q1R", "F", "F", "", "Devolve fogo; marca uma devolução válida.");
  add("q1H", "q1R", "A", "A", "", "Devolve água; marca uma devolução válida.");
  add("q1R", "q1H", "f", "Z", "FZ", "Pega fogo para outra devolução individual.");
  add("q1R", "q1H", "a", "Z", "AZ", "Pega água para outra devolução individual.");
  add("q1R", "q2", "g", "Z", "Z", "O Guardião exige mochila vazia e ao menos uma devolução.");

  add("q2", "q2", "l", "", "LLL", "Acende uma tocha e acrescenta três unidades de luz.");
  add("q2", "q3", "p", "L", "", "Dá o primeiro passo e consome uma unidade de luz.");
  add("q3", "q3", "p", "L", "", "Dá outro passo e consome uma unidade de luz.");
  add("q3", "q3", "h", "Z", "NZ", "Abre a comporta quando toda a luz foi consumida.");

  add("q3", "q4F", "f", "N", "XF", "Pega fogo; o marcador registra a coleta.");
  add("q3", "q4A", "a", "N", "YA", "Pega água; o marcador registra a coleta.");
  add("q4F", "q4B", "a", "X", "BA", "Pega água depois do fogo; ambas estão na mochila.");
  add("q4A", "q4B", "f", "Y", "BF", "Pega fogo depois da água; ambas estão na mochila.");
  add("q4B", "q4B", "c", "B", "", "Toca o coração somente com fogo e água na mochila.");
  add("q4B", "q4B", "F", "F", "", "Devolve fogo apenas se estiver no topo.");
  add("q4B", "q4B", "A", "A", "", "Devolve água apenas se estiver no topo.");
  add("q4B", "qf", "", "Z", "Z", "Mochila vazia; a saída se abre automaticamente.");

  function faseDoEstado(estado, topo = "") {
    if (estado === "q2") return 2;
    if (estado === "q3") return topo === "N" ? 3 : 2;
    if (["q4F", "q4A", "q4B", "qf"].includes(estado)) return 3;
    return 1;
  }

  class PDA {
    constructor() {
      this.reset();
    }

    reset() {
      this.estado = "q0";
      this.pilha = ["Z"];
      this.consumidos = 0;
      this.rejeitada = false;
      this.motivo = "";
      this.ultimaRegra = null;
      this.ultimoPasso = null;
    }

    get topo() {
      return this.pilha[this.pilha.length - 1];
    }

    fase() {
      return faseDoEstado(this.estado, this.topo);
    }

    aceita() {
      return this.estado === "qf" && !this.rejeitada;
    }

    jogadasValidas() {
      if (this.rejeitada || this.estado === "qf") return [];
      return [...new Set(TABELA
        .filter((regra) => regra.de === this.estado && regra.lido !== "" &&
          (regra.topo === "" || regra.topo === this.topo))
        .map((regra) => regra.lido))];
    }

    buscar(de, lido, topo) {
      return TABELA.find((regra) => regra.de === de && regra.lido === lido &&
        (regra.topo === "" || regra.topo === topo));
    }

    aplicar(regra) {
      const topoAntes = this.topo;
      const de = this.estado;
      if (regra.topo !== "") this.pilha.pop();
      for (let i = regra.empilha.length - 1; i >= 0; i--) {
        this.pilha.push(regra.empilha[i]);
      }
      this.estado = regra.para;
      this.ultimaRegra = regra;
      return {
        ok: true,
        de,
        para: this.estado,
        lido: regra.lido || "λ",
        topoAntes,
        pilha: [...this.pilha],
        regraId: regra.id,
        regra,
        motivo: ""
      };
    }

    fechoLambda() {
      const passos = [];
      let regra = this.buscar(this.estado, "", this.topo);
      while (regra && passos.length < 16) {
        passos.push(this.aplicar(regra));
        regra = this.buscar(this.estado, "", this.topo);
      }
      return passos;
    }

    motivoRejeicao(simbolo, topo) {
      if (simbolo === "g" && this.estado === "q1") {
        return "O Guardião só deixa passar depois de você devolver ao menos uma relíquia.";
      }
      if (simbolo === "g" && topo !== "Z") return "O Guardião só deixa passar de mochila vazia.";
      if (simbolo === "p" && this.estado === "q2" && topo !== "L") {
        return "Acenda ao menos uma tocha antes de entrar no corredor.";
      }
      if (simbolo === "p" && this.estado === "q3" && topo === "Z") {
        return "A luz acabou. Siga até a comporta.";
      }
      if (simbolo === "h" && this.estado === "q2") {
        return "Atravesse o corredor; a comporta só abre quando toda a luz acabar.";
      }
      if (simbolo === "h" && this.estado === "q3" && topo === "L") {
        return "Ainda há luz na mochila; atravesse mais passos antes da comporta.";
      }
      if (simbolo === "h" && this.estado === "q3" && topo === "N") {
        return "Você já atravessou a comporta.";
      }
      if (simbolo === "l" && this.estado === "q3") {
        return "Depois de entrar no corredor, não dá para acender mais tochas.";
      }
      if (["f", "a"].includes(simbolo) && this.estado === "q1H") {
        return "Devolva a relíquia que está na mochila antes de pegar outra.";
      }
      if (simbolo === "c" && (this.estado === "q3" && topo === "N" ||
        ["q4F", "q4A"].includes(this.estado))) {
        return "Antes do coração, pegue fogo e água.";
      }
      if ((this.estado === "q4F" && simbolo === "f") ||
        (this.estado === "q4A" && simbolo === "a")) {
        return "Essa relíquia já foi coletada nesta fase.";
      }
      if (["F", "A"].includes(simbolo) && this.estado === "q4B" && topo !== simbolo) {
        return `Ordem incorreta: o topo da mochila é ${topo === "Z" ? "vazio" : topo}.`;
      }
      if (["F", "A"].includes(simbolo) && topo !== simbolo) {
        return `O santuário recusa: o topo da mochila é ${topo === "Z" ? "vazio" : topo}.`;
      }
      return "Essa ação não faz sentido agora.";
    }

    step(simbolo) {
      if (this.rejeitada) return this.rejeitar(simbolo, this.motivo);
      if (!ALFABETO.includes(simbolo)) {
        return this.rejeitar(simbolo, `Símbolo inválido: “${simbolo}”.`);
      }
      const topoAntes = this.topo;
      const regra = this.buscar(this.estado, simbolo, topoAntes);
      if (!regra) return this.rejeitar(simbolo, this.motivoRejeicao(simbolo, topoAntes));

      this.consumidos += 1;
      const passo = this.aplicar(regra);
      passo.lambdas = this.fechoLambda();
      passo.para = this.estado;
      passo.pilha = [...this.pilha];
      this.ultimoPasso = passo;
      return passo;
    }

    rejeitar(simbolo, motivo) {
      this.rejeitada = true;
      this.motivo = motivo;
      const passo = {
        ok: false,
        de: this.estado,
        para: this.estado,
        lido: simbolo,
        topoAntes: this.topo,
        pilha: [...this.pilha],
        regraId: null,
        regra: null,
        lambdas: [],
        motivo
      };
      this.ultimoPasso = passo;
      return passo;
    }

    saveCheckpoint() {
      return {
        estado: this.estado,
        pilha: [...this.pilha],
        consumidos: this.consumidos,
        rejeitada: false,
        motivo: ""
      };
    }

    restoreCheckpoint(checkpoint) {
      this.estado = checkpoint.estado;
      this.pilha = [...checkpoint.pilha];
      this.consumidos = checkpoint.consumidos;
      this.rejeitada = false;
      this.motivo = "";
      this.ultimaRegra = null;
      this.ultimoPasso = null;
    }
  }

  function executar(texto) {
    const pda = new PDA();
    const passos = [];
    for (const símbolo of texto) {
      const passo = pda.step(símbolo);
      passos.push(passo);
      if (!passo.ok) break;
    }
    return { aceita: pda.aceita(), estado: pda.estado, pilha: [...pda.pilha], passos };
  }

  return { PDA, TABELA, ESTADOS, ALFABETO, PILHA, NOMES, executar, faseDoEstado };
});
