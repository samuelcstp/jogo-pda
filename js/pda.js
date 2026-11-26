(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.PDAMotor = api;
})(typeof window !== "undefined" ? window : globalThis, function () {
  "use strict";

  const ESTADOS = ["q0", "q1", "q2", "q3", "q4", "q5", "qf"];
  const ALFABETO = ["*", "f", "a", "F", "A", "g", "l", "p", "h", "c"];
  const PILHA = ["Z", "F", "A", "L"];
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
  add("q1", "q1", "f", "", "F", "Pega fogo; empilha F.");
  add("q1", "q1", "a", "", "A", "Pega água; empilha A.");
  add("q1", "q1", "F", "F", "", "Devolve fogo do topo.");
  add("q1", "q1", "A", "A", "", "Devolve água do topo.");
  add("q1", "q2", "g", "Z", "Z", "O Guardião deixa passar com a mochila vazia.");
  add("q2", "q2", "l", "", "L", "Acende uma tocha.");
  add("q2", "q3", "p", "L", "", "Dá o primeiro passo e gasta uma tocha.");
  add("q2", "q4", "h", "Z", "Z", "Abre a comporta sem tochas; n = 0.");
  add("q3", "q3", "p", "L", "", "Dá um passo e gasta uma tocha.");
  add("q3", "q4", "h", "Z", "Z", "Abre a comporta com todas as tochas gastas.");
  add("q4", "q4", "f", "", "F", "Pega fogo; empilha F.");
  add("q4", "q4", "a", "", "A", "Pega água; empilha A.");
  add("q4", "q5", "c", "", "", "Toca o coração; começa o desabamento.");
  add("q5", "q5", "F", "F", "", "Devolve fogo do topo.");
  add("q5", "q5", "A", "A", "", "Devolve água do topo.");
  add("q5", "qf", "", "Z", "Z", "Mochila vazia; a saída se abre.");

  function faseDoEstado(estado) {
    if (estado === "q2" || estado === "q3") return 2;
    if (estado === "q4" || estado === "q5" || estado === "qf") return 3;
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
      return faseDoEstado(this.estado);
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
      if (simbolo === "g" && topo !== "Z") return "O Guardião só deixa passar de mãos vazias.";
      if (simbolo === "h" && topo === "L") return "Sobrou tocha: a comporta não abre.";
      if (simbolo === "p" && topo !== "L") return "Sem tocha! Você andou no escuro sem luz.";
      if (["F", "A"].includes(simbolo) && topo !== simbolo) {
        return `O santuário recusa: o topo da mochila é ${topo === "Z" ? "vazio" : topo}.`;
      }
      if (simbolo === "l" && this.estado === "q3") {
        return "Tarde demais: não dá para acender tocha no meio do escuro.";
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
