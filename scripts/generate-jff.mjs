import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const { TABELA, ESTADOS } = require("../js/pda.js");

const positions = {
  q0: [50, 210],
  q1: [200, 210],
  q1H: [400, 130],
  q1R: [580, 210],
  q2: [800, 210],
  q3: [1010, 210],
  q4F: [1200, 115],
  q4A: [1200, 305],
  q4B: [1380, 210],
  qf: [1510, 210]
};
const names = {
  q0: "Entrada",
  q1: "Antes de devolver",
  q1H: "Uma relíquia",
  q1R: "Devolveu",
  q2: "Tochas",
  q3: "Corredor e comporta",
  q4F: "Fogo primeiro",
  q4A: "Agua primeiro",
  q4B: "Coracao e retorno",
  qf: "Saída"
};
const ids = Object.fromEntries(ESTADOS.map((state, index) => [state, index]));
const escape = (value) => String(value)
  .replaceAll("&", "&amp;")
  .replaceAll("<", "&lt;")
  .replaceAll(">", "&gt;");
const stateXml = Object.entries(positions).map(([state, [x, y]]) => {
  const initial = state === "q0" ? "<initial/>" : "";
  const final = state === "qf" ? "<final/>" : "";
  return `    <state id="${ids[state]}" name="${state} ${escape(names[state])}"><x>${x}</x><y>${y}</y>${initial}${final}</state>`;
}).join("\n");
const transitions = TABELA.map((rule) => {
  const read = escape(rule.lido);
  const push = escape(rule.empilha);
  return `    <transition><from>${ids[rule.de]}</from><to>${ids[rule.para]}</to><read>${read}</read><pop>${escape(rule.topo)}</pop><push>${push}</push></transition>`;
}).join("\n");
const xml = `<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<structure>
  <type>pda</type>
  <automaton>
${stateXml}
${transitions}
  </automaton>
</structure>
`;
await Promise.all([
  writeFile(new URL("../docs/mapinguari.jff", import.meta.url), xml),
  writeFile(new URL("../docs/pdaJFLAP.jff", import.meta.url), xml)
]);
console.log(`Generated JFLAP PDA with ${TABELA.length} transitions.`);
