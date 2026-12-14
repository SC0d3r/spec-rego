// L028-object-compr: Object comprehensions `{k: v | body}` and their key conflict, its row in DESIGN.md "Leaves".
// The parser reads the first entry's key and value before `|` (the composite parser hands them over with `|` already
// consumed), then the body as a rule body; the evaluator runs that body and, under every environment it holds under,
// evaluates the key and the value term, inserting the pair. One key may not map to two different values: OPA's
// eval_conflict_error "object keys must be unique". The body's bindings stay inside the comprehension; the object is
// the only thing it produces, yielded under the environment the comprehension was evaluated in. An undefined key or
// value contributes no pair. A builtin's error is not a comprehension failure: where the query is not strict it is
// set aside and only that body path ends, as OPA evaluates it; a strict query rethrows it.

import { CODES, RegoError, regoError } from '../core/errors.js';
import { evalLiteral, evaluate } from '../core/eval.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { equal, keyOf, objectOf } from '../core/value.js';
import { parseBodyImpl } from '../parser/body.js';

const CONFLICT_MESSAGE = 'object keys must be unique';

/** Reads `{k: v | body}`, `first` the `[key, value]` already read and the `|` already consumed; `}` is consumed here. */
function parseObjectCompr(p, first, open) {
  const [key, value] = first;
  const body = parseBodyImpl(p, '}');
  return { kind: 'ObjectCompr', text: p.text(open), key, value, body };
}

defineSyntax('comprehension', 'object', parseObjectCompr);

const isBuiltinEvalError = (err) => err instanceof RegoError
  && (err.code === CODES.evalType || err.code === CODES.evalBuiltin);

// A builtin's error at one body path: set aside unless the query is strict, and the path ends.
function setAside(err, env) {
  if (!isBuiltinEvalError(err)) throw err;
  env.ctx.builtinErrors.push(err);
  if (env.ctx.strict) throw err;
}

// The environments the body holds under, `at` its next literal: a literal's builtin error ends that literal only,
// the body going on with the other environments the literals before it gave.
function* bodyEnvironments(body, env, at) {
  if (at === body.length) {
    yield env;
    return;
  }
  const literals = evalLiteral(body[at], env);
  for (;;) {
    let step;
    try {
      step = literals.next();
    } catch (err) {
      setAside(err, env);
      return;
    }
    if (step.done) return;
    yield* bodyEnvironments(body, step.value, at + 1);
  }
}

/** The object of every [key, value] the body holds under, a key with two different values a conflict. */
function* evalObjectCompr(node, env) {
  const pairs = [];
  const seen = new Map();
  for (const entryEnv of bodyEnvironments(node.body, env, 0)) {
    for (const [key] of evaluate(node.key, entryEnv)) {
      for (const [value] of evaluate(node.value, entryEnv)) {
        const id = keyOf(key);
        const known = seen.get(id);
        if (known !== undefined) {
          if (!equal(known, value)) throw regoError(CODES.evalConflict, CONFLICT_MESSAGE);
          continue;
        }
        seen.set(id, value);
        pairs.push([key, value]);
      }
    }
  }
  yield [objectOf(pairs), env];
}

defineNode('ObjectCompr', evalObjectCompr);
