(function (root) {
  "use strict";

  const STATE_INFO = {
    q0: ["Entrada", "Pegue a lanterna para abrir a trilha."],
    q1: ["Raízes", "Equilibre a mochila antes de atravessar o Guardião."],
    q2: ["Braseiros", "Acenda quantas tochas quiser; cada uma vira um passo de luz."],
    q3: ["Escuridão", "Gaste uma tocha por passo para atravessar o rio."],
    q4: ["Descida", "Colete relíquias e memorize a ordem na mochila."],
    q5: ["Desabamento", "Devolva as relíquias na ordem inversa."],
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
      rule: "Pegue fogo e água; devolva sempre a relíquia do topo. O Guardião exige a mochila vazia.",
      theory: "A mochila funciona como uma pilha: o último item coletado é o primeiro devolvido."
    },
    2: {
      kicker: "FASE 2 · RIO DAS TOCHAS",
      title: "Conte passos com fogo",
      card: "Rio das Tochas",
      rule: "Acenda tochas antes de atravessar; cada passo no escuro gasta uma. A comporta exige nenhuma sobrando.",
      theory: "aⁿbⁿ: a pilha conta sem usar um contador."
    },
    3: {
      kicker: "FASE 3 · CORAÇÃO DO MAPINGUARI",
      title: "Encontre a saída",
      card: "Coração do Mapinguari",
      rule: "Pegue relíquias, toque o coração e devolva todas na ordem inversa.",
      theory: "w c wᴿ: a pilha guarda a ordem para voltar."
    }
  };
  const SOLUCAO = "*faAFgllllpppphfacAF";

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
      const [stateName, stateDescription] = STATE_INFO[this.pda.estado];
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
      const waking = this.pda.estado === "q5" ||
        this.pda.ultimoPasso?.lambdas?.some((lambda) => lambda.de === "q5");
      mapinguari.className = waking ? "mapinguari awake" : "mapinguari sleeping";
      if (waking && this.pda.estado !== "q5") {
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
        1: ["Coletar", "Devolver", "Passar"],
        2: ["Acender", "Atravessar", "Comporta"],
        3: ["Descer", "Despertar", "Subir"]
      };
      let active = 0;
      if (phase === 1 && this.pda.estado === "q1") {
        active = this.pda.topo !== "Z" ? 1 : this.roteiro.length <= 1 ? 0 : 2;
      }
      if (phase === 2 && this.pda.estado === "q3") active = 1;
      if (phase === 2 && this.pda.estado === "q3" && this.pda.topo === "Z") active = 2;
      if (phase === 3 && this.pda.estado === "q5") active = 2;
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
      const items = this.pda.pilha.filter((item) => item !== "Z").reverse();
      document.getElementById("stack-count").textContent = `${items.length} ${items.length === 1 ? "item" : "itens"}`;
      stack.innerHTML = "";
      if (!items.length) {
        const empty = document.createElement("div");
        empty.className = "stack-empty";
        empty.textContent = "mochila vazia";
        stack.appendChild(empty);
      } else {
        items.forEach((item, index) => {
          const row = document.createElement("div");
          row.className = `stack-item${index === 0 ? " top" : ""}`;
          const img = document.createElement("img");
          img.src = `assets/sprites/${({ F: "fire", A: "water", L: "lantern" })[item]}.png`;
          img.alt = "";
          const label = document.createElement("strong");
          label.textContent = ({ F: "Fogo · F", A: "Água · A", L: "Tocha · L" })[item];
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
          hint = top === "Z"
            ? "Mochila vazia: colete fogo (f), água (a) ou atravesse o Guardião (g)."
            : `Topo da mochila: ${top}. Colete f/a ou devolva ${top} no santuário certo.`;
          break;
        case "q2":
          hint = top === "Z" ? "Pode acender tochas (l) ou abrir a comporta (h) com n = 0."
            : "Pressione ESPAÇO no braseiro para acender outra tocha, ou dê um passo p no escuro.";
          break;
        case "q3":
          hint = top === "L" ? "Cada p consome uma tocha. Não tente avançar sem luz."
            : "Todas as tochas foram gastas: procure a comporta h.";
          break;
        case "q4": hint = top === "Z" ? "Colete fogo (f), água (a) ou toque o coração (c)."
          : `O topo é ${top}. O coração c inicia a volta; depois, devolva exatamente essa ordem invertida.`;
          break;
        case "q5": hint = top === "Z" ? "Mochila vazia: o fecho λ abre a saída."
          : `Vá ao altar ${top}. Só a relíquia do topo pode ser devolvida.`; break;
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
        q0: { x: 65, y: 215, name: "Entrada", phase: 0 },
        q1: { x: 280, y: 215, name: "Raízes", phase: 1 },
        q2: { x: 510, y: 125, name: "Braseiros", phase: 2 },
        q3: { x: 510, y: 315, name: "Escuridão", phase: 2 },
        q4: { x: 750, y: 215, name: "Descida", phase: 3 },
        q5: { x: 980, y: 215, name: "Desabamento", phase: 3 },
        qf: { x: 1200, y: 215, name: "Luz", phase: 0 }
      };
      const routes = {
        "q0-q1": { d: "M 90 215 L 250 215", lx: 170, ly: 200 },
        "q1-q1": { d: "M 258 198 C 220 132 340 132 302 198", lx: 280, ly: 137, loop: true },
        "q1-q2": { d: "M 301 197 Q 395 105 483 120", lx: 395, ly: 145 },
        "q2-q2": { d: "M 487 105 C 455 48 565 48 533 105", lx: 510, ly: 55, loop: true },
        "q2-q3": { d: "M 510 150 L 510 288", lx: 565, ly: 224 },
        "q2-q4": { d: "M 536 126 Q 635 125 724 198", lx: 635, ly: 145 },
        "q3-q3": { d: "M 487 295 C 455 238 565 238 533 295", lx: 510, ly: 250, loop: true },
        "q3-q4": { d: "M 536 310 Q 635 305 724 232", lx: 635, ly: 292 },
        "q4-q4": { d: "M 727 198 C 690 132 810 132 773 198", lx: 750, ly: 137, loop: true },
        "q4-q5": { d: "M 777 215 L 950 215", lx: 864, ly: 198 },
        "q5-q5": { d: "M 958 198 C 920 132 1040 132 1002 198", lx: 980, ly: 137, loop: true },
        "q5-qf": { d: "M 1007 215 L 1170 215", lx: 1088, ly: 198 }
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
        <rect class="phase-band phase1" x="175" y="14" width="190" height="370" rx="8"></rect>
        <rect class="phase-band phase2" x="400" y="14" width="220" height="370" rx="8"></rect>
        <rect class="phase-band phase3" x="665" y="14" width="445" height="370" rx="8"></rect>
        <text class="phase-label" x="190" y="370">FASE 1 · RELÍQUIAS</text>
        <text class="phase-label" x="415" y="370">FASE 2 · TOCHAS</text>
        <text class="phase-label" x="680" y="370">FASE 3 · DEVOLUÇÃO</text>
        <path class="start-arrow" d="M 12 215 L 39 215" marker-end="url(#arrowhead)"></path>`;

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
      if (rules[0].de === "q1" && rules[0].para === "q1") return ["f,λ;F · a,λ;A", "F,F;λ · A,A;λ"];
      if (rules[0].de === "q4" && rules[0].para === "q4") return ["f,λ;F · a,λ;A"];
      if (rules[0].de === "q5" && rules[0].para === "q5") return ["F,F;λ · A,A;λ"];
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
