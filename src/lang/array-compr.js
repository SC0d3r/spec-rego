// L026-array-compr: Array comprehensions `[t | body]`. Its row is in DESIGN.md "Leaves".
//
// The parser reads the head term before `|` (parseArrayTerm hands it over with `|` already consumed), then this leaf
// reads the body as a rule body and consumes the `]`. The evaluator runs that body and, under every environment it
// holds under, evaluates the head term, collecting the values into an array in the order the body produced them
// (OPA's array comprehensions keep that order, unlike sets). The body's bindings stay inside the comprehension: the
// array is the only thing it produces, yielded under the environment the comprehension was evaluated in.
//
// A comprehension body is a scope of its own: `x := e` and `some x` there declare a local even when the enclosing
// body bound the same name, so `x := 7; [x | x := data.a[_]]` keeps the outer x 7 while the head reads the inner x
// (OPA's compiler resolves the assignment to the inner scope). Plain unification (`x = e`) does not declare: it
// reads the enclosing binding and compares. The declarations are collected before the body runs (scoping is static)
// and the names they declare are unbound in the env the body starts from.

import { evalBody, evaluate } from '../core/eval.js';
import { Env } from '../core/env.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { arrayOf } from '../core/value.js';
import { parseBodyImpl } from '../parser/body.js';

/** Reads `[t | body]`; `first` the head term already read, the `|` already consumed; the `]` is consumed here. */
function parseArrayCompr(p, first, open) {
  const body = parseBodyImpl(p, ']');
  if (body.length === 0) p.fail('found empty body');
  return { kind: 'ArrayCompr', text: p.text(open), term: first, body };
}

defineSyntax('comprehension', 'array', parseArrayCompr);

// The names a `:=` target declares: a variable, or every variable of an array/object pattern.
function collectVars(term, out) {
  if (term === null || term === undefined) return;
  if (term.kind === 'Var') out.add(term.name);
  else if (term.kind === 'ArrayTerm') for (const item of term.items) collectVars(item, out);
  else if (term.kind === 'ObjectTerm') for (const [key, value] of term.entries) { collectVars(key, out); collectVars(value, out); }
}

const isAssign = (literal) => literal.kind === 'Expr' && literal.term?.kind === 'Call'
  && literal.term.target?.kind === 'builtin' && literal.term.target.name === 'assign';

// Every name the body declares, over its `And`/`Or` structure but never inside a nested comprehension's body.
function declaredIn(body, out) {
  for (const literal of body) {
    if (literal === null || literal === undefined) continue;
    if (literal.kind === 'And' || literal.kind === 'Or') {
      declaredIn(literal.left ?? [], out);
      declaredIn(literal.right ?? [], out);
    } else if (literal.kind === 'Some') {
      for (const term of literal.vars) collectVars(term, out);
    } else if (literal.kind === 'SomeIn') {
      collectVars(literal.key, out);
      collectVars(literal.value, out);
    } else if (isAssign(literal)) {
      collectVars(literal.term.args[0], out);
    }
  }
  return out;
}

// The env without the declarations: same context and bindings, outermost first so inner precedence stays.
function withoutDeclarations(env, declared) {
  if (declared.size === 0) return env;
  let out = Env.of(env.ctx);
  const names = env.names();
  for (let i = names.length - 1; i >= 0; i -= 1) {
    const name = names[i];
    if (!declared.has(name)) out = out.bind(name, env.lookup(name));
  }
  return out;
}

/** The array of every value the head term takes under an environment the body holds under, body order kept. */
function* evalArrayCompr(node, env) {
  const declared = declaredIn(node.body, new Set());
  const scope = withoutDeclarations(env, declared);
  const values = [];
  for (const e of evalBody(node.body, scope)) {
    for (const [value] of evaluate(node.term, e)) values.push(value);
  }
  yield [arrayOf(values), env];
}

defineNode('ArrayCompr', evalArrayCompr);
