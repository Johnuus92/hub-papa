// Prove della sincronizzazione tra dispositivi: npm test
import assert from "node:assert/strict";
import test from "node:test";
import { mergeStates } from "./sync-merge.ts";
import { addMissing, describeAdded } from "./versions.ts";

const st = (ids, updatedAt, extra = {}) => ({ updatedAt, budget: { transactions: ids.map((id) => ({ id, amount: 1 })), categories: [] }, ...extra });
const ids = (s) => s.budget.transactions.map((t) => t.id).sort().join();

test("aggiunte fatte su due dispositivi restano entrambe", () => {
  assert.equal(ids(mergeStates(st(["a"], 1), st(["a", "b"], 2), st(["a", "c"], 3))), "a,b,c");
});
test("un'eliminazione vera vale anche altrove", () => {
  assert.equal(ids(mergeStates(st(["a", "b"], 1), st(["a"], 2), st(["a", "b", "c"], 3))), "a,c");
});
test("una modifica vince su un'eliminazione", () => {
  const edited = st(["a"], 3);
  edited.budget.transactions[0].amount = 9;
  assert.equal(mergeStates(st(["a"], 1), st([], 2), edited).budget.transactions[0].amount, 9);
});
test("senza copia di riferimento non si perde nulla e valgono le impostazioni del server", () => {
  const m = mergeStates(null, st(["a"], 9, { settings: { tema: "chiaro" } }), st(["b"], 3, { settings: { tema: "scuro" } }));
  assert.equal(ids(m), "a,b");
  assert.equal(m.settings.tema, "scuro");
});
test("una copia vecchia non elimina in massa (perdita del 23 dicembre)", () => {
  const server = st(Array.from({ length: 70 }, (_, i) => `t${i}`), 5);
  const old = addMissing(server, st([], 9), 3).state;
  assert.equal(mergeStates(server, old, server).budget.transactions.length, 70);
});
test("una o due eliminazioni in sospeso restano valide", () => {
  assert.equal(ids(addMissing(st(["a", "b", "c"], 1), st(["a"], 2), 3).state), "a");
});
test("recuperare una versione rimette ciò che manca senza toccare il resto", () => {
  const now = st(["b", "n"], 9);
  now.budget.transactions[0].amount = 7;
  const r = addMissing(st(["a", "b"], 1), now);
  assert.equal(ids(r.state), "a,b,n");
  assert.equal(r.state.budget.transactions.find((t) => t.id === "b").amount, 7);
  assert.equal(describeAdded(r.added), "1 movimento");
});
