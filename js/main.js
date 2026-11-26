(function () {
  "use strict";
  const pda = new PDAMotor.PDA();
  const game = new Game((simbolo, options) => ui.processSymbol(simbolo, options));
  game.setPda(pda);
  const ui = new UI(pda, game);
  game.onSymbol = (simbolo, options) => ui.processSymbol(simbolo, options);
})();
