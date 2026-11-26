(function (root) {
  "use strict";

  const STATE_INFO = {
    q0: ["Entrada", "Pegue a lanterna para abrir a trilha."],
    q1: ["Raízes", "Devolva ao menos uma relíquia para liberar o Guardião."],
    q1H: ["Raízes · mochila ocupada", "Devolva a relíquia carregada antes de pegar outra."],
    q1R: ["Raízes · devolução", "Você já devolveu uma relíquia; a mochila está vazia."],
    q2: ["Tochas", "Cada tocha guarda luz para três passos. Acenda antes de entrar."],
    q3: ["Corredor", "Cada passo consome uma unidade de luz; a comporta só abre com a pilha vazia."],
    q4F: ["Descida · fogo", "Fogo coletado. Falta a água."],
    q4A: ["Descida · água", "Água coletada. Falta o fogo."],
    q4B: ["Coração / retorno", "Toque o coração e devolva as relíquias na ordem inversa."],
    qf: ["Luz", "Pilha vazia. A saída está aberta."]
  };
  const SYMBOL_INFO = {
    "*": ["Lanterna", "lantern"],
    f: ["Relíquia de fogo", "fire"],
    a: ["Relíquia de água", "water"],
    F: ["Devolver fogo", "fire"],
    A: ["Devolver água", "water"],
    g: ["Portão do Guardião", "guardian"],
    l: ["Acender tocha", "fire"],
    p: ["Passo no escuro", "dark"],
    h: ["Comporta do rio", "gate"],
    c: ["Coração do Mapinguari", "heart"]
  };
  const PHASE_INFO = {
    1: {
      kicker: "FASE 1 · RAÍZES DA CAIPORA",
      title: "Equilibre a mochila",
      card: "Raízes da Caipora",
      rule: "Leve uma relíquia por vez e devolva-a. Só então o Guardião permite a passagem.",
      theory: "A mochila aceita um item por vez; é preciso devolver ao menos um antes do Guardião."
    },
    2: {
      kicker: "FASE 2 · RIO DAS TOCHAS",
      title: "Conte passos com fogo",
      card: "Rio das Tochas",
      rule: "Cada tocha ilumina três passos. Acenda luz antes de entrar e gaste tudo antes da comporta.",
      theory: "O mapa tem doze tiles, então esta travessia usa quatro tochas; o PDA generaliza para qualquer n."
    },
    3: {
      kicker: "FASE 3 · CORAÇÃO DO MAPINGUARI",
      title: "Encontre a saída",
      card: "Coração do Mapinguari",
      rule: "Pegue fogo e água, toque o coração e devolva as duas na ordem inversa.",
      theory: "w c wᴿ: a pilha guarda a ordem para voltar."
    }
  };
  const SOLUCAO = "*fFgllllpppppppppppphfacAF";

  class UI {
    constructor(pda, game) {
      this.pda = pda;
      this.game = game;
      this.roteiro = [];
      this.logItems = [];
      this.stepSession = null;
      this.running = false;
      this.runToken = 0;
      this.routeStep = 0;
      this.retries = 0;
      this.lastInputSymbol = null;
      this.lastRuleId = null;
      this.checkpoints = {};
      this.phaseTimer = null;
      this.buildTable();
      this.buildDiagram();
      this.bind();
      this.saveCheckpoint(1);
      this.update();
      this.showTutorialIfNeeded();
    }

    buildTable() {
      const tbody = document.getElementById("transition-table");
      tbody.innerHTML = "";
      PDAMotor.TABELA.forEach((rule) => {
        const row = document.createElement("tr");
        row.dataset.rule = rule.id;
        row.innerHTML = `<td>${rule.id}</td><td>${rule.de}</td><td>${rule.lido || "λ"}</td><td>${rule.topo || "λ"}</td><td>${rule.para}</td><td>${rule.empilha || "λ"}</td><td>${rule.jflap}</td><td>${rule.texto}</td>`;
        tbody.appendChild(row);
      });
      document.getElementById("rule-count").textContent = String(PDAMotor.TABELA.length);
    }

    bind() {
      document.querySelectorAll(".tab").forEach((tab) => tab.addEventListener("click", () => this.openTab(tab.id)));
      document.getElementById("help-btn").addEventListener("click", () => this.openTutorial());
      document.getElementById("tutorial-skip").addEventListener("click", () => this.closeTutorial());
      document.getElementById("tutorial-next").addEventListener("click", () => this.nextTutorial());
      document.getElementById("retry-phase-btn").addEventListener("click", () => this.retryPhase());
      document.getElementById("restart-btn").addEventListener("click", () => this.restartAll());
      document.getElementById("clear-log-btn").addEventListener("click", () => {
        this.logItems = [];
        this.renderLog();
      });
      document.getElementById("execute-btn").addEventListener("click", () => this.executeRoute());
      document.getElementById("step-btn").addEventListener("click", () => this.stepRoute());
      document.getElementById("stop-btn").addEventListener("click", () => this.stopRoute());
      document.getElementById("speed-range").addEventListener("input", (event) => {
        document.getElementById("speed-label").textContent = `${event.target.value} ms`;
      });
      document.querySelectorAll("[data-example]").forEach((button) => {
        button.addEventListener("click", () => {
          document.getElementById("script-input").value = button.dataset.example;
          this.openTab("tab-route");
        });
      });
      document.getElementById("show-solution-btn")?.addEventListener("click", () => this.showSolution());
      this.game.onWin = () => this.win();
    }

    openTab(tabId) {
      document.querySelectorAll(".tab").forEach((tab) => {
        const selected = tab.id === tabId;
        tab.classList.toggle("active", selected);
        tab.setAttribute("aria-selected", String(selected));
      });
      document.querySelectorAll(".tab-panel").forEach((panel) => {
        const selected = panel.getAttribute("aria-labelledby") === tabId;
        panel.hidden = !selected;
        panel.classList.toggle("active", selected);
      });
    }

    showTutorialIfNeeded() {
      if (!sessionStorage.getItem("mapinguari-tutorial-seen")) this.openTutorial();
    }

    openTutorial() {
      this.tutorialStep = 0;
      this.renderTutorial();
      document.getElementById("tutorial").hidden = false;
    }

    renderTutorial() {
      const screens = [
        {
          title: "A caverna tem três camadas",
          copy: "Raízes, rio e coração ensinam linguagens diferentes. Cada portão leva a uma nova regra.",
          art: "01"
        },
        {
          title: "Ande e interaja",
          copy: "Use WASD ou setas. Entre nos símbolos para ativá-los; ESPAÇO repete fontes e braseiros.",
          art: "W A S D"
        },
        {
          title: "A mochila decide",
          copy: "A pilha guarda relíquias e tochas. Um símbolo errado trava a fase; os brilhos verdes mostram jogadas válidas.",
          art: "PILHA"
        }
      ];
      const screen = screens[this.tutorialStep];
      document.getElementById("tutorial-progress").textContent = `${String(this.tutorialStep + 1).padStart(2, "0")} / 03`;
      document.getElementById("tutorial-title").textContent = screen.title;
      document.getElementById("tutorial-copy").textContent = screen.copy;
      document.getElementById("tutorial-art").textContent = screen.art;
      document.getElementById("tutorial-next").textContent = this.tutorialStep === 2 ? "Começar a expedição →" : "Continuar →";
    }

    nextTutorial() {
      if (this.tutorialStep < 2) {
        this.tutorialStep += 1;
        this.renderTutorial();
      } else {
        this.closeTutorial();
      }
    }

    closeTutorial() {
      document.getElementById("tutorial").hidden = true;
      sessionStorage.setItem("mapinguari-tutorial-seen", "1");
    }

    saveCheckpoint(phase) {
      this.checkpoints[phase] = {
        pda: this.pda.saveCheckpoint(),
        game: this.game.snapshot(),
        routeLength: this.roteiro.length,
        logLength: this.logItems.length
      };
    }

    retryPhase() {
      this.stopRoute();
      const phase = this.pda.fase();
      const checkpoint = this.checkpoints[phase];
      if (!checkpoint) return;
      this.retries += 1;
      this.pda.restoreCheckpoint(checkpoint.pda);
      this.game.restore(checkpoint.game.phase, checkpoint.game.position, checkpoint.game);
      this.game.setValidSymbols(this.pda.jogadasValidas());
      this.roteiro = this.roteiro.slice(0, checkpoint.routeLength);
      this.routeStep = this.roteiro.length;
      this.logItems = this.logItems.slice(0, checkpoint.logLength);
      this.lastInputSymbol = null;
      this.lastRuleId = null;
      this.lastFiredEdge = null;
      this.hideBanner();
      this.update();
    }

    restartAll({ preserveInput = false } = {}) {
      this.stopRoute();
      const input = document.getElementById("script-input");
      const value = input.value;
      this.pda.reset();
      this.game.reset();
      this.roteiro = [];
      this.logItems = [];
      this.checkpoints = {};
      this.stepSession = null;
      this.routeStep = 0;
      this.retries = 0;
      this.lastInputSymbol = null;
      this.lastRuleId = null;
      this.lastFiredEdge = null;
      this.game.setValidSymbols(this.pda.jogadasValidas());
      if (!preserveInput) input.value = "";
      else input.value = value;
      this.hideBanner();
      this.saveCheckpoint(1);
      this.renderLog();
      this.update();
    }

    stopRoute() {
      this.running = false;
      this.runToken += 1;
    }

    processSymbol(symbol, { viaRoute = false } = {}) {
      if (this.pda.rejeitada || (this.pda.aceita() && !viaRoute)) return false;
      if (!viaRoute) this.hideBanner();
      if (viaRoute) this.game.teleportToSymbol(symbol);
      const oldPhase = this.pda.fase();
      const step = this.pda.step(symbol);
      this.roteiro.push(symbol);
      this.routeStep += 1;
      this.lastInputSymbol = symbol;
      if (step.ok) {
        this.lastRuleId = step.regraId;
        this.addLogStep(step, false);
        step.lambdas.forEach((lambdaStep) => {
          this.lastRuleId = lambdaStep.regraId;
          this.addLogStep(lambdaStep, true);
        });
        const nextPhase = this.pda.fase();
        if (nextPhase !== oldPhase) {
          this.game.setPhase(nextPhase);
          this.saveCheckpoint(nextPhase);
          this.showPhaseCard(nextPhase);
        }
        this.update();
        this.flashDiagram(step);
        if (this.pda.aceita()) this.accept();
        return true;
      }

      this.lastRuleId = null;
      this.addLogFailure(step);
      this.game.locked = true;
      this.update();
      this.reject(step.motivo);
      return false;
    }

    addLogStep(step, automatic) {
      const label = automatic
        ? `λ: ${step.de} → ${step.para} · ${step.regra.texto}`
        : `δ(${step.de}, ${step.lido}, ${step.topoAntes}) → ${step.para} · ${step.regra.texto}`;
      this.logItems.push({ label, automatic, ruleId: step.regraId, de: step.de, para: step.para });
      this.renderLog();
    }

    addLogFailure(step) {
      this.logItems.push({
        label: `δ(${step.de}, ${step.lido}, ${step.topoAntes}) indefinida · ${step.motivo}`,
        error: true,
        de: step.de
      });
      this.renderLog();
    }

    renderLog() {
      const list = document.getElementById("transition-log");
      list.innerHTML = "";
      for (const item of this.logItems.slice(-60)) {
        const li = document.createElement("li");
        li.textContent = item.label;
        if (item.error) li.classList.add("error");
        if (item.automatic) li.classList.add("automatic");
        list.appendChild(li);
      }
      list.scrollTop = list.scrollHeight;
    }

    update() {
      const phase = this.pda.fase();
      let [stateName, stateDescription] = STATE_INFO[this.pda.estado];
      if (this.pda.estado === "q2") {
        const torches = this.pda.pilha.filter((item) => item === "L").length / 3;
        stateName = `Tochas · ${torches} acesa${torches === 1 ? "" : "s"}`;
        stateDescription = "Cada tocha fornece três passos de luz. Entre no corredor quando estiver pronto.";
      }
      if (this.pda.estado === "q3") {
        const remaining = this.pda.pilha.filter((item) => item === "L").length;
        if (this.pda.topo === "N") {
          stateName = "Escolha uma relíquia";
          stateDescription = "A comporta abriu. Você pode começar por fogo ou água.";
        } else if (remaining) {
          stateName = `Corredor · ${remaining} ${remaining === 1 ? "luz" : "luzes"}`;
          stateDescription = "Cada passo consome uma luz. Ao gastar todas, siga até a comporta.";
        } else {
          stateName = "Comporta · luz esgotada";
          stateDescription = "Siga até a comporta para continuar.";
        }
      }
      if (this.pda.estado === "q4B") {
        const phaseMarker = {
          B: ["Coração à vista", "As duas relíquias estão na mochila. Toque o coração."],
          F: ["Retorno · fogo", "Devolva fogo primeiro, seguindo a ordem inversa."],
          A: ["Retorno · água", "Devolva água primeiro, seguindo a ordem inversa."]
        }[this.pda.topo];
        [stateName, stateDescription] = phaseMarker;
      }
      document.getElementById("state-code").textContent = this.pda.estado;
      document.getElementById("state-name").textContent = stateName;
      document.getElementById("state-description").textContent = stateDescription;
      document.getElementById("live-phase").textContent = `FASE ${phase} / 3`;
      document.querySelectorAll("[data-phase]").forEach((stepper) => {
        const value = Number(stepper.dataset.phase);
        stepper.classList.toggle("active", value === phase);
        stepper.classList.toggle("done", value < phase);
      });
      this.renderMission(phase);
      const mapinguari = document.getElementById("mapinguari");
      const waking = (this.pda.estado === "q4B" && this.pda.topo !== "B") ||
        this.pda.ultimoPasso?.lambdas?.some((lambda) => lambda.de === "q4B");
      mapinguari.className = waking ? "mapinguari awake" : "mapinguari sleeping";
      if (waking && this.pda.estado === "qf") {
        clearTimeout(this.monsterTimer);
        this.monsterTimer = setTimeout(() => {
          mapinguari.className = "mapinguari sleeping";
        }, 1200);
      }
      this.renderEvent();
      this.renderStack();
      this.renderHint();
      this.renderValidActions();
      this.renderRule();
      this.game.setValidSymbols(this.pda.jogadasValidas());
      this.renderDiagramState();
      this.highlightRuleRows();
    }

    renderMission(phase) {
      const info = PHASE_INFO[phase];
      document.getElementById("phase-kicker").textContent = info.kicker;
      document.getElementById("mission-title").textContent = info.title;
      document.getElementById("mission-copy").textContent = info.rule;
      const stepsByPhase = {
        1: ["Uma relíquia", "Devolver", "Passar"],
        2: ["Acender tochas", "Cruzar o escuro", "Comporta"],
        3: ["Fogo + água", "Coração", "Devolver"]
      };
      let active = 0;
      if (phase === 1) {
        active = this.pda.estado === "q1H" ? 1
          : this.pda.estado === "q1R" ? 2 : 0;
      }
      if (phase === 2) {
        active = this.pda.estado === "q2" ? 0
          : this.pda.topo === "L" ? 1 : 2;
      }
      if (phase === 3 && this.pda.estado === "q3") active = 0;
      if (phase === 3 && ["q4F", "q4A"].includes(this.pda.estado)) active = 0;
      if (phase === 3 && this.pda.estado === "q4B") active = this.pda.topo === "B" ? 1 : 2;
      if (phase === 3 && this.pda.estado === "qf") active = 3;
      document.getElementById("mission-steps").innerHTML = stepsByPhase[phase].map((label, index) => {
        const state = index < active ? "done" : index === active ? "current" : "";
        return `<span class="mission-step ${state}">${String(index + 1).padStart(2, "0")} ${label}</span>`;
      }).join("");
    }

    renderEvent() {
      const symbol = this.lastInputSymbol;
      document.getElementById("symbol-glyph").textContent = symbol || "—";
      document.getElementById("symbol-name").textContent = symbol
        ? (SYMBOL_INFO[symbol]?.[0] || symbol)
        : "Aguardando a lanterna";
    }

    renderStack() {
      const stack = document.getElementById("stack");
      const items = this.pda.pilha.filter((item) => ["F", "A", "L"].includes(item)).reverse();
      const lightUnits = items.filter((item) => item === "L").length;
      const relics = items.filter((item) => ["F", "A"].includes(item)).length;
      document.getElementById("stack-count").textContent = lightUnits
        ? `${lightUnits} ${lightUnits === 1 ? "passo de luz" : "passos de luz"}${relics ? ` · ${relics} relíquia(s)` : ""}`
        : `${items.length} ${items.length === 1 ? "item" : "itens"}`;
      stack.innerHTML = "";
      if (!items.length) {
        const empty = document.createElement("div");
        empty.className = "stack-empty";
        empty.textContent = "mochila vazia";
        stack.appendChild(empty);
      } else {
        const displayItems = [];
        for (const item of items) {
          const previous = displayItems[displayItems.length - 1];
          if (item === "L" && previous?.item === "L") previous.count += 1;
          else displayItems.push({ item, count: 1 });
        }
        displayItems.forEach(({ item, count }, index) => {
          const row = document.createElement("div");
          row.className = `stack-item${index === 0 ? " top" : ""}`;
          const img = document.createElement("img");
          img.src = `assets/sprites/${({ F: "fire", A: "water", L: "lantern" })[item]}.png`;
          img.alt = "";
          const label = document.createElement("strong");
          label.textContent = item === "L" ? `Luz · ${count} passo${count === 1 ? "" : "s"} (L)` : ({ F: "Fogo · F", A: "Água · A" })[item];
          row.append(img, label);
          stack.appendChild(row);
        });
      }
    }

    renderHint() {
      let hint;
      const top = this.pda.topo;
      switch (this.pda.estado) {
        case "q0": hint = "Procure o tile com * para pegar a lanterna e iniciar a expedição."; break;
        case "q1":
          hint = "Colete fogo (f) ou água (a), uma relíquia por vez. Depois de devolver uma, o Guardião (g) aceita.";
          break;
        case "q1H":
          hint = `Você carrega ${top}. Devolva essa relíquia no santuário correspondente antes de pegar outra.`;
          break;
        case "q1R":
          hint = "A mochila está vazia e uma relíquia já foi devolvida. Pode repetir uma coleta individual ou passar pelo Guardião.";
          break;
        case "q2":
          hint = `Acenda uma tocha (l) por vez. Cada uma guarda três passos de luz; você pode acender quantas forem necessárias.`;
          break;
        case "q3":
          if (top === "N") {
            hint = "Escolha fogo (f) ou água (a) para começar a descida.";
          } else if (top === "Z") {
            hint = "A luz acabou. Siga até a comporta (h).";
          } else {
            hint = `Cada passo (p) consome uma luz. Restam ${this.pda.pilha.filter((item) => item === "L").length}.`;
          }
          break;
        case "q4F": hint = "Fogo coletado. Encontre a relíquia de água (a) antes do coração."; break;
        case "q4A": hint = "Água coletada. Encontre a relíquia de fogo (f) antes do coração."; break;
        case "q4B":
          hint = top === "B" ? "As duas relíquias estão na mochila. Toque o coração (c)."
            : top === "Z" ? "Mochila vazia: o fecho λ abre a saída."
              : `Devolva ${top === "F" ? "fogo" : "água"} primeiro. Só a relíquia do topo pode ser devolvida.`;
          break;
        default: hint = "Saída aberta. A jornada foi aceita.";
      }
      document.getElementById("context-hint").textContent = hint;
    }

    renderValidActions() {
      const container = document.getElementById("valid-actions-list");
      container.innerHTML = "";
      const moves = this.pda.jogadasValidas();
      if (!moves.length) {
        const chip = document.createElement("span");
        chip.className = this.pda.aceita() ? "action-chip" : "action-chip stuck";
        chip.textContent = this.pda.aceita()
          ? "ACEITA"
          : this.pda.rejeitada
            ? "TRAVADO"
            : "Você está preso: toda jogada desaba.";
        container.appendChild(chip);
        if (!this.pda.aceita() && !this.pda.rejeitada) {
          const retry = document.createElement("button");
          retry.type = "button";
          retry.className = "inline-retry";
          retry.textContent = "Tentar a fase de novo";
          retry.addEventListener("click", () => this.retryPhase());
          container.appendChild(retry);
        }
        return;
      }
      moves.forEach((symbol) => {
        const chip = document.createElement("span");
        chip.className = "action-chip";
        chip.innerHTML = `<span class="action-symbol">${symbol}</span> ${SYMBOL_INFO[symbol]?.[0] || symbol}`;
        container.appendChild(chip);
      });
    }

    renderRule() {
      if (!this.lastInputSymbol) {
        document.getElementById("rule-name").textContent = "δ(q0, λ, Z) — início";
        return;
      }
      const base = this.pda.ultimoPasso;
      if (base?.ok && base.regra) {
        const lambda = base.lambdas?.length ? ` · λ ${base.lambdas.map((step) => `${step.de}→${step.para}`).join(", ")}` : "";
        document.getElementById("rule-name").textContent =
          `δ(${base.de}, ${base.lido}, ${base.topoAntes}) = (${base.para}, ${base.regra.empilha || "λ"})${lambda}`;
      } else if (base) {
        document.getElementById("rule-name").textContent = base.motivo;
      }
    }

    highlightRuleRows() {
      document.querySelectorAll("#transition-table tr").forEach((row) => {
        row.classList.toggle("highlight", Number(row.dataset.rule) === this.lastRuleId);
      });
    }

    buildDiagram() {
      const svg = document.getElementById("automaton");
      const nodes = {
        q0: { x: 50, y: 210, name: "Início", phase: 0 },
        q1: { x: 200, y: 210, name: "Antes de devolver", phase: 1 },
        q1H: { x: 400, y: 130, name: "Uma relíquia", phase: 1 },
        q1R: { x: 580, y: 210, name: "Já devolveu", phase: 1 },
        q2: { x: 800, y: 210, name: "Tochas", phase: 2 },
        q3: { x: 1010, y: 210, name: "Corredor / comporta", phase: 2 },
        q4F: { x: 1200, y: 115, name: "Fogo primeiro", phase: 3 },
        q4A: { x: 1200, y: 305, name: "Água primeiro", phase: 3 },
        q4B: { x: 1380, y: 210, name: "Coração + retorno", phase: 3 },
        qf: { x: 1510, y: 210, name: "Saída", phase: 0 }
      };
      const routes = {
        "q0-q1": { d: "M 75 210 L 175 210", lx: 125, ly: 192 },
        "q1-q1H": { d: "M 221 194 Q 300 128 375 130", lx: 300, ly: 153 },
        "q1H-q1R": { d: "M 423 139 Q 500 151 556 192", lx: 493, ly: 155 },
        "q1R-q1H": { d: "M 563 188 Q 485 67 410 102", lx: 489, ly: 82 },
        "q1R-q2": { d: "M 605 210 L 765 210", lx: 685, ly: 192 },
        "q2-q2": { d: "M 785 185 C 760 118 840 118 815 185", lx: 800, ly: 116, loop: true },
        "q2-q3": { d: "M 825 210 L 985 210", lx: 905, ly: 192 },
        "q3-q3": { d: "M 995 185 C 970 118 1050 118 1025 185", lx: 1010, ly: 105, loop: true },
        "q3-q4F": { d: "M 1038 194 Q 1110 115 1175 115", lx: 1100, ly: 140 },
        "q3-q4A": { d: "M 1038 226 Q 1110 305 1175 305", lx: 1100, ly: 280 },
        "q4F-q4B": { d: "M 1225 126 Q 1300 155 1358 194", lx: 1295, ly: 151 },
        "q4A-q4B": { d: "M 1225 294 Q 1300 265 1358 226", lx: 1295, ly: 265 },
        "q4B-q4B": { d: "M 1360 185 C 1335 118 1425 118 1400 185", lx: 1380, ly: 105, loop: true },
        "q4B-qf": { d: "M 1403 210 L 1485 210", lx: 1444, ly: 192 }
      };
      const grouped = new Map();
      PDAMotor.TABELA.forEach((rule) => {
        const key = `${rule.de}-${rule.para}`;
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push(rule);
      });

      let content = `
        <defs>
          <marker id="arrowhead" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto"><path d="M0,0 L0,6 L7,3 z" fill="#9ba58d"/></marker>
        </defs>
        <rect class="phase-band phase1" x="160" y="14" width="490" height="370" rx="8"></rect>
        <rect class="phase-band phase2" x="745" y="14" width="330" height="370" rx="8"></rect>
        <rect class="phase-band phase3" x="1060" y="14" width="380" height="370" rx="8"></rect>
        <text class="phase-label" x="175" y="370">FASE 1 · UMA RELÍQUIA POR VEZ</text>
        <text class="phase-label" x="760" y="370">FASE 2 · LUZ PARA ATRAVESSAR</text>
        <text class="phase-label" x="1075" y="370">FASE 3 · ESCOLHA E CONVERGÊNCIA</text>
        <path class="start-arrow" d="M 7 210 L 25 210" marker-end="url(#arrowhead)"></path>`;

      for (const [key, rules] of grouped.entries()) {
        const route = routes[key];
        if (!route) continue;
        const [from, to] = key.split("-");
        const isLoop = from === to;
        const lines = this.edgeLabels(rules);
        content += `<g class="edge" data-edge="${key}" tabindex="0" role="button" aria-label="${from} para ${to}">`;
        content += `<path class="${isLoop ? "edge-loop" : "edge-path"}" d="${route.d}"></path>`;
        const top = route.ly - Math.max(0, lines.length - 1) * 7;
        lines.forEach((line, index) => {
          content += `<text class="edge-label" x="${route.lx}" y="${top + index * 14}">${line}</text>`;
        });
        content += `</g>`;
      }

      for (const [state, node] of Object.entries(nodes)) {
        content += `<g class="state-node phase${node.phase}-node" data-state-node="${state}" transform="translate(${node.x} ${node.y})">`;
        if (state === "qf") content += `<circle class="final-ring" r="29"></circle>`;
        content += `<circle class="node-circle" r="23"></circle>`;
        content += `<text y="-2">${state}</text><text class="node-name" y="39">${node.name}</text></g>`;
      }
      svg.innerHTML = content;
      svg.querySelectorAll(".edge").forEach((edge) => {
        edge.addEventListener("click", () => this.showEdgeInLog(edge.dataset.edge));
        edge.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            this.showEdgeInLog(edge.dataset.edge);
          }
        });
      });
      this.renderDiagramState();
    }

    edgeLabels(rules) {
      const format = (rule) => `${rule.lido || "λ"},${rule.topo || "λ"};${rule.empilha || "λ"}`;
      if (rules[0].de === "q2" && rules[0].para === "q2") {
        return ["l,λ;LLL"];
      }
      if (rules[0].de === "q3" && rules[0].para === "q3") {
        return ["p,L;λ", "h,Z;NZ"];
      }
      if (rules[0].de === "q4B" && rules[0].para === "q4B") {
        return ["c,B;λ", "F,F;λ", "A,A;λ"];
      }
      return rules.map(format);
    }

    renderDiagramState() {
      const current = this.pda.estado;
      document.querySelectorAll("[data-state-node]").forEach((node) => {
        node.classList.toggle("active", node.dataset.stateNode === current);
        node.classList.toggle("shake", this.pda.rejeitada && node.dataset.stateNode === current);
      });
      document.querySelectorAll(".edge").forEach((edge) => {
        edge.classList.toggle("fired", edge.dataset.edge === this.lastFiredEdge);
        edge.classList.toggle("missing", this.pda.rejeitada && edge.dataset.edge === `${current}-${current}`);
      });
    }

    flashDiagram(step) {
      const transitions = [step, ...(step.lambdas || [])];
      transitions.forEach((transition, index) => {
        const edge = `${transition.de}-${transition.para}`;
        this.lastFiredEdge = edge;
        this.renderDiagramState();
        const element = document.querySelector(`.edge[data-edge="${edge}"]`);
        if (element) {
          element.classList.remove("fired");
          void element.getBoundingClientRect();
          element.classList.add("fired");
        }
        if (index < transitions.length - 1) {
          setTimeout(() => {
            if (this.lastFiredEdge === edge) this.lastFiredEdge = `${transitions[index + 1].de}-${transitions[index + 1].para}`;
            this.renderDiagramState();
          }, 260);
        }
      });
    }

    showEdgeInLog(edgeId) {
      const rules = PDAMotor.TABELA.filter((rule) => `${rule.de}-${rule.para}` === edgeId);
      if (!rules.length) return;
      const li = document.createElement("li");
      li.textContent = rules.map((rule) => rule.jflap).join(" · ");
      li.className = "automatic";
      document.getElementById("transition-log").prepend(li);
    }

    showPhaseCard(phase) {
      const info = PHASE_INFO[phase];
      const card = document.getElementById("phase-card");
      document.getElementById("phase-card-title").textContent = info.card;
      document.getElementById("phase-card-copy").textContent = info.theory;
      card.hidden = false;
      document.getElementById("phase-flash").hidden = false;
      clearTimeout(this.phaseTimer);
      this.phaseTimer = setTimeout(() => {
        card.hidden = true;
        document.getElementById("phase-flash").hidden = true;
      }, 2300);
    }

    hideBanner() {
      document.getElementById("result-banner").hidden = true;
      document.getElementById("result-overlay").hidden = true;
      document.getElementById("falling-stones").innerHTML = "";
      document.body.classList.remove("shake-screen");
    }

    reject(reason) {
      const banner = document.getElementById("result-banner");
      banner.hidden = false;
      banner.className = "result-banner rejected";
      banner.textContent = `FASE TRAVADA · ${reason}`;
      const overlay = document.getElementById("result-overlay");
      overlay.hidden = false;
      overlay.innerHTML = `<div><strong>O PDA rejeitou esta jogada</strong><p>${reason}</p><small>Use “Tentar fase de novo” para voltar ao checkpoint.</small></div>`;
      document.body.classList.remove("shake-screen");
      void document.body.offsetWidth;
      document.body.classList.add("shake-screen");
      const stones = document.getElementById("falling-stones");
      stones.innerHTML = "";
      for (let i = 0; i < 16; i++) {
        const stone = document.createElement("span");
        stone.className = "stone-particle";
        stone.style.left = `${(i * 43) % 100}%`;
        stone.style.animationDelay = `${(i % 7) * 70}ms`;
        stones.appendChild(stone);
      }
      this.renderDiagramState();
    }

    accept() {
      const banner = document.getElementById("result-banner");
      banner.hidden = false;
      banner.className = "result-banner";
      banner.textContent = "ACEITA · A pilha voltou ao marcador Z.";
      this.showPhaseCard(3);
    }

    win() {
      const banner = document.getElementById("result-banner");
      banner.hidden = false;
      banner.className = "result-banner";
      banner.textContent = `EXPEDIÇÃO CONCLUÍDA · ${this.roteiro.length} símbolos processados.`;
      document.getElementById("result-overlay").hidden = false;
      const summary = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = "A saída se abriu";
      const route = document.createElement("p");
      route.textContent = `Roteiro: ${this.roteiro.join("")}`;
      const stats = document.createElement("p");
      stats.textContent = `${this.roteiro.length} símbolos · ${this.retries} tentativas de fase`;
      const lore = document.createElement("small");
      lore.textContent = "O Mapinguari adormeceu. Você completou as três linguagens.";
      summary.append(title, route, stats, lore);
      document.getElementById("result-overlay").replaceChildren(summary);
    }

    async executeRoute() {
      const text = document.getElementById("script-input").value.trim();
      if (!text) return;
      this.restartAll({ preserveInput: true });
      this.openTab("tab-route");
      this.running = true;
      const token = ++this.runToken;
      const delay = Number(document.getElementById("speed-range").value);
      const symbols = [...text];
      for (const [index, symbol] of symbols.entries()) {
        if (!this.running || token !== this.runToken) return;
        const success = this.processSymbol(symbol, { viaRoute: true });
        if (!success) {
          this.running = false;
          return;
        }
        if (this.pda.aceita() && index === symbols.length - 1) {
          this.running = false;
          return;
        }
        if (index < symbols.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, delay));
        }
      }
      this.running = false;
      if (!this.pda.aceita()) {
        const banner = document.getElementById("result-banner");
        banner.hidden = false;
        banner.className = "result-banner rejected";
        banner.textContent = `ENTRADA INCOMPLETA · terminou em ${this.pda.estado}, pilha ${this.pda.pilha.join("")}.`;
      }
    }

    stepRoute() {
      if (!this.stepSession) {
        const text = document.getElementById("script-input").value.trim();
        if (!text) return;
        this.restartAll({ preserveInput: true });
        this.stepSession = [...text];
        this.openTab("tab-route");
      }
      if (!this.stepSession.length || this.pda.rejeitada) {
        this.stepSession = null;
        return;
      }
      const symbol = this.stepSession.shift();
      const success = this.processSymbol(symbol, { viaRoute: true });
      if (!success || (this.pda.aceita() && this.stepSession.length === 0)) {
        this.stepSession = null;
      }
    }

    showSolution() {
      document.getElementById("script-input").value = SOLUCAO;
      this.openTab("tab-route");
    }
  }

  root.UI = UI;
})(window);
