import { createRequire } from "node:module";
import { writeFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const { TABELA, ESTADOS } = require("../js/pda.js");

const positions = {
  q0: [70, 215],
  q1: [280, 215],
  q2: [510, 125],
  q3: [510, 315],
  q4: [750, 215],
  q5: [980, 215],
  qf: [1200, 215]
};
const names = {
  q0: "Entrada",
  q1: "Raízes",
  q2: "Braseiros",
  q3: "Escuridão",
  q4: "Descida",
  q5: "Desabamento",
  qf: "Luz"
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
await writeFile(new URL("../docs/mapinguari.jff", import.meta.url), xml);
console.log(`Generated JFLAP PDA with ${TABELA.length} transitions.`);
