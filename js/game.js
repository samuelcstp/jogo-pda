(function (root) {
  "use strict";

  const MAPS = {
    1: [
      "#################",
      "#P*...f.#...a...#",
      "#.......#.......#",
      "#...F.......A...#",
      "#.......#.......#",
      "#.......#.......#",
      "#.......#.......#",
      "#.......#.....G.#",
      "#################"
    ],
    2: [
      "#################",
      "#...L############",
      "#.....###########",
      "#P~~~~~~~~~~~~H.#",
      "#################",
      "#################",
      "#################"
    ],
    3: [
      "#################",
      "#P....#...#.....#",
      "#.f.a.#...#.F...#",
      "#.....#...#.....#",
      "#.......C.D.A...#",
      "#.....#...#.....#",
      "#.....#...#.....#",
      "#.....#...#...E.#",
      "#################"
    ]
  };

  const SPAWNS = {
    1: { x: 1, y: 1 },
    2: { x: 1, y: 3 },
    3: { x: 1, y: 1 }
  };

  const SPRITES = {
    "*": "lantern",
    f: "fire",
    a: "water",
    F: "fire",
    A: "water",
    L: "fire",
    c: "heart",
    g: "guardian",
    l: "fire",
    p: "dark",
    h: "gate"
  };

  class Game {
    constructor(onSymbol) {
      this.onSymbol = onSymbol;
      this.phase = 1;
      this.validSymbols = [];
      this.reset();
      this.bindKeys();
      this.bindTouchControls();
      window.addEventListener("resize", () => this.render());
      this.render();
    }

    reset() {
      this.phase = 1;
      this.player = { ...SPAWNS[1] };
      this.pickedLantern = false;
      this.heartUsed = false;
      this.locked = false;
      this.render();
    }

    setPda(pda) {
      this.pda = pda;
    }

    bindKeys() {
      window.addEventListener("keydown", (event) => {
        const target = event.target;
        if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
        const map = {
          w: [0, -1], arrowup: [0, -1],
          s: [0, 1], arrowdown: [0, 1],
          a: [-1, 0], arrowleft: [-1, 0],
          d: [1, 0], arrowright: [1, 0]
        };
        const key = event.key.toLowerCase();
        if (map[key]) {
          event.preventDefault();
          this.move(map[key][0], map[key][1]);
        } else if (event.code === "Space") {
          event.preventDefault();
          this.repeatTile();
        }
      });
    }

    bindTouchControls() {
      document.querySelectorAll("[data-move]").forEach((button) => {
        button.addEventListener("click", () => {
          const [dx, dy] = button.dataset.move.split(",").map(Number);
          this.move(dx, dy);
        });
      });
      document.getElementById("repeat-btn").addEventListener("click", () => this.repeatTile());
    }

    map() {
      return MAPS[this.phase];
    }

    setValidSymbols(symbols) {
      this.validSymbols = symbols;
      this.render();
    }

    isBlocked(x, y) {
      const map = this.map();
      if (this.locked || y < 0 || y >= map.length || x < 0 || x >= map[y].length) return true;
      const tile = map[y][x];
      if (tile === "#") return true;
      if (tile === "D" &&
        !(this.pda?.estado === "qf" ||
          (this.pda?.estado === "q4B" && this.pda.topo !== "B"))) return true;
      if (tile === "E" && this.pda?.estado !== "qf") return true;
      return false;
    }

    move(dx, dy) {
      const x = this.player.x + dx;
      const y = this.player.y + dy;
      if (this.isBlocked(x, y)) return false;
      this.player = { x, y };
      const tile = this.map()[y][x];
      const symbol = this.symbolForTile(tile);
      if (symbol && this.canEmitTile(tile)) this.emit(symbol);
      else if (tile === "E" && this.pda?.estado === "qf") this.onExit();
      this.render();
      return true;
    }

    symbolForTile(tile) {
      if (tile === "*" && !this.pickedLantern) return "*";
      if (["f", "a", "F", "A", "g", "G", "L", "~", "H", "C"].includes(tile)) {
        if (tile === "C" && this.heartUsed) return null;
        return ({ G: "g", L: "l", "~": "p", H: "h", C: "c" })[tile] || tile;
      }
      return null;
    }

    canEmitTile(tile) {
      return tile !== "*" || !this.pickedLantern;
    }

    emit(symbol) {
      if (symbol === "*") this.pickedLantern = true;
      if (symbol === "c") this.heartUsed = true;
      this.onSymbol(symbol, { via: "game" });
    }

    repeatTile() {
      if (this.locked) return;
      const tile = this.map()[this.player.y][this.player.x];
      const symbol = this.symbolForTile(tile);
      if (!symbol || ["*", "g", "h", "c"].includes(symbol)) return;
      this.emit(symbol);
    }

    setPhase(phase) {
      if (!MAPS[phase] || phase === this.phase) return;
      this.phase = phase;
      this.player = { ...SPAWNS[phase] };
      this.heartUsed = false;
      this.render();
    }

    restore(phase, position, flags) {
      this.phase = phase;
      this.player = { ...position };
      this.pickedLantern = Boolean(flags.pickedLantern);
      this.heartUsed = Boolean(flags.heartUsed);
      this.locked = false;
      this.render();
    }

    snapshot() {
      return {
        phase: this.phase,
        position: { ...this.player },
        pickedLantern: this.pickedLantern,
        heartUsed: this.heartUsed
      };
    }

    teleportToSymbol(symbol) {
      const wanted = ({ l: "L", p: "~", h: "H", c: "C", g: "G" })[symbol] || symbol;
      const map = this.map();
      if (symbol === "p") {
        for (let x = this.player.x + 1; x < map[this.player.y].length; x++) {
          if (map[this.player.y][x] === "~") {
            this.player = { x, y: this.player.y };
            this.render();
            return true;
          }
        }
      }
      for (let y = 0; y < map.length; y++) {
        const x = map[y].indexOf(wanted);
        if (x >= 0) {
          this.player = { x, y };
          if (symbol === "*") this.pickedLantern = true;
          if (symbol === "c") this.heartUsed = true;
          this.render();
          return true;
        }
      }
      return false;
    }

    onExit() {
      this.locked = true;
      this.render();
      this.onWin?.();
    }

    spriteFor(tile) {
      if (tile === "#") return "wall";
      if (tile === "~") return "floor";
      if (tile === "D") return "debris";
      if (tile === "G" || tile === "H") return "guardian";
      if (tile === "E") return "exit";
      return SPRITES[tile] || "floor";
    }

    render() {
      const mapEl = document.getElementById("map");
      if (!mapEl) return;
      mapEl.style.setProperty("--columns", this.map()[0].length);
      mapEl.style.setProperty("--rows", this.map().length);
      const availableWidth = document.getElementById("cave-window").clientWidth;
      const availableHeight = window.innerHeight * 0.58;
      const tileSize = Math.max(56, Math.floor(Math.min(
        availableWidth / this.map()[0].length,
        availableHeight / this.map().length,
        84
      )));
      mapEl.style.setProperty("--tile", `${tileSize}px`);
      document.documentElement.style.setProperty("--tile-size", `${tileSize}px`);
      mapEl.innerHTML = "";
      const valid = new Set(this.validSymbols);
      for (let y = 0; y < this.map().length; y++) {
        for (let x = 0; x < this.map()[y].length; x++) {
          const char = this.map()[y][x];
          const tile = document.createElement("div");
          tile.className = `tile ${char === "#" ? "wall" : "floor"}`;
          tile.style.setProperty("--sprite", `url("assets/sprites/${this.spriteFor(char)}.png")`);
          tile.setAttribute("role", "img");
          tile.setAttribute("aria-label", this.tileName(char));

          if (char === "~") {
            tile.classList.add("dark-tile", `dark-segment-${Math.floor((x - 2) / 3) + 1}`);
            if ((x - 2) % 3 === 0) tile.classList.add("dark-segment-start");
          }
          if (["F", "A"].includes(char)) tile.classList.add("relic-shrine");
          if (char === "E" && this.pda?.estado === "qf") tile.classList.add("lit-exit");
          if (char === "D" &&
            (this.pda?.estado === "qf" ||
              (this.pda?.estado === "q4B" && this.pda.topo !== "B"))) {
            tile.classList.add("opened-rubble");
          }

          const symbol = this.symbolForTile(char);
          if (symbol) {
            tile.dataset.symbol = symbol;
            tile.classList.toggle("valid-move", valid.has(symbol));
            tile.classList.toggle("invalid-move", this.validSymbols.length > 0 && !valid.has(symbol));
            const badge = document.createElement("span");
            badge.className = "tile-badge";
            badge.textContent = symbol;
            tile.appendChild(badge);
          }
          if (this.player.x === x && this.player.y === y) {
            tile.classList.add("player");
            const sprite = document.createElement("span");
            sprite.className = "player-sprite";
            tile.appendChild(sprite);
          }
          mapEl.appendChild(tile);
        }
      }
      document.getElementById("mapinguari").hidden = this.phase !== 3;
    }

    tileName(tile) {
      return ({
        "#": "parede", ".": "chão", P: "início", "*": "lanterna",
        f: "fogo", a: "água", F: "santuário do fogo",
        A: "santuário da água", G: "Guardião",
        L: "braseiro", "~": "passagem no escuro", H: "comporta",
        C: "coração do Mapinguari", D: "entulho", E: "saída"
      })[tile] || "chão";
    }
  }

  root.Game = Game;
  root.MAPAS_MAPINGUARI = MAPS;
})(window);
