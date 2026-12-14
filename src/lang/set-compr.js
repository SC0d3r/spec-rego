// L027-set-compr: Set comprehensions `{t | body}`, its row in DESIGN.md "Leaves". The parser reads the head term
// before `|` (the composite parser hands it over with `|` already consumed), then the body as a rule body; the
// evaluator runs that body and, under every environment it holds under, evaluates the head term, collecting the
// values into a set. The body's bindings stay inside the comprehension: the set is the only thing it produces, and
// it is yielded under the environment the comprehension was evaluated in. Values are held by value, so equal outputs
// collapse, and the set iterates in OPA's compare order whatever order the body produced them in.

import { evalBody, evaluate } from '../core/eval.js';
import { Env } from '../core/env.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { setOf } from '../core/value.js';
import { parseBodyImpl } from '../parser/body.js';

/** Reads `{t | body}`, `first` the head term already read and the `|` already consumed; the `}` is consumed here. */
function parseSetCompr(p, first, open) {
  const body = parseBodyImpl(p, '}');
  if (body.length === 0) p.fail('found empty body');
  return { kind: 'SetCompr', text: p.text(open), term: first, body };
}

defineSyntax('comprehension', 'set', parseSetCompr);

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

/** The set of every value the head term takes under an environment the body holds under. */
function* evalSetCompr(node, env) {
  const declared = declaredIn(node.body, new Set());
  const scope = withoutDeclarations(env, declared);
  const values = [];
  for (const e of evalBody(node.body, scope)) {
    for (const [value] of evaluate(node.term, e)) values.push(value);
  }
  yield [setOf(values), env];
}

defineNode('SetCompr', evalSetCompr);
