"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");

const html = fs.readFileSync("simulador/index.html", "utf8");
const match = html.match(/<script>\s*([\s\S]*?)<\/script>/);
assert.ok(match, "The simulator page must contain its control script.");

const elements = new Map();
function element(id = "") {
  return {
    id,
    style: {},
    className: "",
    textContent: "",
    width: id === "cv" ? 820 : 0,
    height: id === "cv" ? 545 : 0,
    appendChild() {},
    getContext() { return {}; },
    getBoundingClientRect() { return { left: 0, top: 0, width: 820, height: 545 }; },
  };
}

const document = {
  getElementById(id) {
    if (!elements.has(id)) elements.set(id, element(id));
    return elements.get(id);
  },
  createElement() { return element(); },
};

const context = vm.createContext({
  document,
  performance: { now: () => 0 },
  requestAnimationFrame() {},
  console,
});
vm.runInContext(match[1], context, { filename: "simulador/index.html" });
vm.runInContext("for (let i = 0; i < 5000; i++) step(); updatePanel();", context);

const result = vm.runInContext(
  "({cycles, simTime, robots, stats, allFinite: robots.every(r => [r.x,r.y,r.th,r.hEst,r.vL,r.vR].every(Number.isFinite))})",
  context,
);
assert.equal(result.cycles, 5000);
assert.ok(Math.abs(result.simTime - 50) < 1e-8);
assert.equal(result.robots.length, 4);
assert.ok(result.allFinite, "Robot state must stay finite during the smoke run.");

const play = elements.get("bPlay");
play.onclick({ target: play });
assert.equal(play.textContent, "Reanudar");

const approach = elements.get("bApp");
approach.onclick({ target: approach });
assert.equal(approach.textContent, "Aproximación: DIRECTA");

elements.get("bReset").onclick();
assert.equal(vm.runInContext("cycles", context), 0);
assert.equal(vm.runInContext("simTime", context), 0);

console.log("Simulator smoke test passed: 5,000 fixed steps, telemetry, controls, and reset verified.");
