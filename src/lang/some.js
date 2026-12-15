// L022-some: `some x, y`: declared locals and their scope. Its row is in DESIGN.md "Leaves".
//
// The parser's keyword fallback builds the `Some` node, the `locals` stage of L012 declares its variables apart,
// refuses an unused one, and evaluating the literal holds. What the core leaves out is the reading OPA's planner
// gives a comparison whose left side is a bare variable the right side's ref can bind: in
// `some foo; foo == input.foos[foo]` the ref is read first, once per key, and the key is compared with the value
// at it, so `[2, 1, 0]` answers 1 and `["foo"]` answers nothing. This leaf adds that reading in front of the
// evaluator's Expr literal; it decides only that shape and every other literal goes on to the evaluator.

import { CODES, notImplemented, regoError } from '../core/errors.js';
import { evaluate, intercept } from '../core/eval.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { compare, equal } from '../core/value.js';

const LEAF = 'L022-some';
const stub = () => notImplemented(LEAF);

// The parser's `some` fallback and the AST node are the seed's; this leaf does not move the parse.
defineSyntax('literal', 'some', stub);
defineNode('Some', stub);

// A plain `some _` declares the wildcard, which no term can then use: OPA refuses it at compile time. The `locals`
// stage leaves `_` alone (it is no named local), so this leaf refuses the literal when evaluation reaches it.
intercept('literal', 'Some', (literal, env, next) => {
  if (literal.vars.some((v) => v.text === '_')) throw regoError(CODES.compile, 'declared var _ unused');
  return next();
});

const COMPARISONS = new Set(['equal', 'neq', 'lt', 'lte', 'gt', 'gte']);

/** Whether comparing `left` with `right` under the builtin `name` holds, in OPA's total order. */
function holds(name, left, right) {
  if (name === 'equal') return equal(left, right);
  if (name === 'neq') return !equal(left, right);
  const order = compare(left, right);
  if (name === 'lt') return order < 0;
  if (name === 'lte') return order <= 0;
  if (name === 'gt') return order > 0;
  return order >= 0;
}

/** Whether the term reads `name` in a ref of its own, directly or inside a call's arguments. */
function reads(term, name) {
  if (term === null || typeof term !== 'object') return false;
  if (term.kind === 'Ref') return term.path.some((part) => part.kind === 'Var' && part.name === name);
  if (term.kind === 'Call') return term.args.some((arg) => reads(arg, name));
  return false;
}

/** The envs under which `call` holds with its left side read after the right side bound it. */
function* deferred(call, env) {
  const [left, right] = call.args;
  for (const [value, bound] of evaluate(right, env)) {
    for (const [key, e] of evaluate(left, bound)) {
      if (holds(call.target.name, key, value)) yield e;
    }
  }
}

intercept('literal', 'Expr', (literal, env, next) => {
  const term = literal.term;
  if (term === null || term.kind !== 'Call' || term.target?.kind !== 'builtin') return next();
  if (term.args.length !== 2 || !COMPARISONS.has(term.target.name)) return next();
  const [left, right] = term.args;
  if (left.kind !== 'Var' || env.isBound(left.name) || !reads(right, left.name)) return next();
  return deferred(term, env);
});
