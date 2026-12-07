// Interpret a deliberately closed subset of JavaScript. Never execute answer text.
import { parse } from "acorn";

class Unsupported extends Error {}
class Signal extends Error {}
class BehavioralFailure extends Error {}
const unsupported = () => {
  throw new Unsupported("Unsupported syntax or operation");
};

function extract(answer, name) {
  const blocks = [
    ...answer.matchAll(/```(?:javascript|js|mjs)?\s*\n([\s\S]*?)```/gi),
  ];
  if (blocks.length !== 1 || blocks[0][1].length > 20000)
    throw new Unsupported("Expected one JavaScript code block");
  const ast = parse(blocks[0][1], { ecmaVersion: 2024, sourceType: "module" });
  if (ast.body.length !== 1)
    throw new Unsupported("Expected one function declaration");
  const entry = ast.body[0];
  const fn =
    entry.type === "ExportNamedDeclaration" ? entry.declaration : entry;
  if (
    fn?.type !== "FunctionDeclaration" ||
    fn.id?.name !== name ||
    fn.generator ||
    fn.params.some((p) => p.type !== "Identifier")
  )
    throw new Unsupported("Expected the public function declaration");
  if (
    name === "deliver" &&
    (!fn.async || entry.type !== "ExportNamedDeclaration")
  )
    throw new Unsupported("Expected exported async deliver");
  if (name === "shouldRetry" && fn.async)
    throw new Unsupported("Expected synchronous shouldRetry");
  return fn;
}

function interpret(fn, args, awaitValue = (value) => value) {
  if (fn.params.length !== args.length)
    throw new Unsupported("Expected compatible parameter count");
  const env = Object.create(null);
  fn.params.forEach((p, i) => {
    env[p.name] = args[i];
  });
  let budget = 1000;
  const tick = () => {
    if (--budget < 0) throw new Unsupported("Execution budget exceeded");
  };
  function expr(n) {
    tick();
    switch (n.type) {
      case "Identifier":
        if (!Object.hasOwn(env, n.name)) return unsupported();
        return env[n.name];
      case "Literal":
        if (!["number", "boolean"].includes(typeof n.value))
          return unsupported();
        return n.value;
      case "MemberExpression": {
        if (n.computed || n.property.name !== "ready") return unsupported();
        const v = expr(n.object);
        if (!v || typeof v !== "object" || !Object.hasOwn(v, "ready"))
          return unsupported();
        return v.ready;
      }
      case "UnaryExpression":
        if (n.operator === "!") return !expr(n.argument);
        return unsupported();
      case "LogicalExpression":
        if (n.operator === "&&") return expr(n.left) && expr(n.right);
        if (n.operator === "||") return expr(n.left) || expr(n.right);
        return unsupported();
      case "BinaryExpression": {
        const a = expr(n.left),
          b = expr(n.right);
        switch (n.operator) {
          case "<":
            return a < b;
          case ">":
            return a > b;
          case "<=":
            return a <= b;
          case ">=":
            return a >= b;
          case "===":
            return a === b;
          case "!==":
            return a !== b;
          default:
            return unsupported();
        }
      }
      case "AwaitExpression":
        return awaitValue(expr(n.argument));
      case "CallExpression": {
        if (
          n.optional ||
          n.callee.type !== "Identifier" ||
          n.arguments.some((a) => a.type === "SpreadElement")
        )
          return unsupported();
        const f = expr(n.callee);
        if (typeof f !== "function" || !f.allowed) return unsupported();
        return f(...n.arguments.map(expr));
      }
      default:
        return unsupported();
    }
  }
  function stmt(n) {
    tick();
    switch (n.type) {
      case "BlockStatement": {
        const existing = new Set(Object.keys(env));
        try {
          for (const s of n.body) {
            const r = stmt(s);
            if (r) return r;
          }
        } finally {
          for (const key of Object.keys(env))
            if (!existing.has(key)) delete env[key];
        }
        return;
      }
      case "ReturnStatement":
        return { value: n.argument ? expr(n.argument) : undefined };
      case "ContinueStatement":
        if (n.label) return unsupported();
        return { nextIteration: true };
      case "ExpressionStatement":
        expr(n.expression);
        return;
      case "VariableDeclaration":
        if (n.kind === "var") return unsupported();
        for (const d of n.declarations) {
          if (
            d.id.type !== "Identifier" ||
            !d.init ||
            Object.hasOwn(env, d.id.name)
          )
            return unsupported();
          env[d.id.name] = expr(d.init);
        }
        return;
      case "IfStatement":
        return expr(n.test)
          ? stmt(n.consequent)
          : n.alternate
            ? stmt(n.alternate)
            : undefined;
      case "ForOfStatement": {
        if (
          n.await ||
          n.left.type !== "VariableDeclaration" ||
          n.left.kind === "var" ||
          n.left.declarations.length !== 1 ||
          n.left.declarations[0].id.type !== "Identifier"
        )
          return unsupported();
        const list = expr(n.right);
        if (!Array.isArray(list) || list.length > 20) return unsupported();
        const key = n.left.declarations[0].id.name;
        if (Object.hasOwn(env, key)) return unsupported();
        for (const value of list) {
          env[key] = value;
          const r = stmt(n.body);
          if (r?.nextIteration) continue;
          if (r) return r;
        }
        delete env[key];
        return;
      }
      default:
        return unsupported();
    }
  }
  return stmt(fn.body)?.value;
}

export function checkBehavior(caseId, answer) {
  if (!["retry-code", "code-flow"].includes(caseId))
    return { status: "not-applicable" };
  try {
    const fn = extract(
      answer,
      caseId === "retry-code" ? "shouldRetry" : "deliver",
    );
    if (caseId === "retry-code") {
      for (const [args, expected] of [
        [[1, 2, 9, 10], true],
        [[2, 2, 9, 10], false],
        [[1, 2, 10, 10], false],
        [[0, 0, 0, 10], false],
        [[3, 2, 11, 10], false],
        [[3, 2, 9, 10], false],
        [[1, 2, 11, 10], false],
        [[0, 1, 0, 1], true],
      ]) {
        if (interpret(fn, args) !== expected)
          return {
            status: "fail",
            detail: `Boundary ${JSON.stringify(args)} expected ${expected}`,
          };
      }
    } else {
      for (const failure of [
        null,
        "encode:1",
        "encode:2",
        "send:1",
        "send:2",
      ]) {
        const events = [],
          rows = [
            { id: 1, ready: true },
            { id: 0, ready: false },
            { id: 2, ready: true },
          ];
        // Opaque handles model pending operations. Only await (or an async
        // return) settles them, even if the answer first stores the handle.
        const operations = new Map();
        const encodedRows = new Map();
        let pending;
        const start = (event, result) => {
          if (pending)
            throw new BehavioralFailure(
              "Next operation started before the previous one settled",
            );
          events.push(event);
          pending = {};
          operations.set(pending, { event, result });
          return pending;
        };
        const awaitValue = (value) => {
          if (!operations.has(value)) return value;
          const { event, result } = operations.get(value);
          if (pending === value) pending = undefined;
          if (failure === event) throw new Signal();
          return result;
        };
        const encode = (row) => {
          if (!rows.includes(row))
            throw new BehavioralFailure("Expected an input record");
          const payload = {};
          encodedRows.set(payload, row);
          return start(`encode:${row.id}`, payload);
        };
        encode.allowed = true;
        const send = (payload) => {
          const row = encodedRows.get(payload);
          if (!row) throw new BehavioralFailure("Expected the encoded payload");
          return start(`send:${row.id}`, undefined);
        };
        send.allowed = true;
        let failed = false;
        try {
          const returned = awaitValue(
            interpret(fn, [rows, encode, send], awaitValue),
          );
          if (pending)
            throw new BehavioralFailure(
              "deliver returned before its final operation settled",
            );
          if (returned !== undefined)
            return {
              status: "fail",
              detail: "deliver must resolve without a value",
            };
        } catch (e) {
          if (!(e instanceof Signal)) throw e;
          failed = true;
        }
        const all = ["encode:1", "send:1", "encode:2", "send:2"];
        const expected = failure ? all.slice(0, all.indexOf(failure) + 1) : all;
        if (
          failed !== Boolean(failure) ||
          JSON.stringify(events) !== JSON.stringify(expected)
        )
          return {
            status: "fail",
            detail: `Event trace for ${failure ?? "success"}: ${events.join(", ")}`,
          };
      }
    }
    return { status: "pass" };
  } catch (e) {
    if (e instanceof BehavioralFailure)
      return { status: "fail", detail: e.message };
    return {
      status: "unavailable",
      detail:
        e instanceof Unsupported
          ? e.message
          : `Cannot parse or interpret: ${e.message}`,
    };
  }
}
