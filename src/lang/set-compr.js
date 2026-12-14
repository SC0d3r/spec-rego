// L027-set-compr: Set comprehensions `{t | body}`, its row in DESIGN.md "Leaves". The parser reads the head term
// before `|` (the composite parser hands it over with `|` already consumed), then the body as a rule body; the
// evaluator runs that body and, under every environment it holds under, evaluates the head term, collecting the
// values into a set. The body's bindings stay inside the comprehension: the set is the only thing it produces, and
// it is yielded under the environment the comprehension was evaluated in. Values are held by value, so equal outputs
// collapse, and the set iterates in OPA's compare order whatever order the body produced them in.

import { evalBody, evaluate } from '../core/eval.js';
import { defineNode, defineSyntax } from '../core/registry.js';
import { setOf } from '../core/value.js';
import { parseBodyImpl } from '../parser/body.js';

/** Reads `{t | body}`, `first` the head term already read and the `|` already consumed; the `}` is consumed here. */
function parseSetCompr(p, first, open) {
  const body = parseBodyImpl(p, '}');
  return { kind: 'SetCompr', text: p.text(open), term: first, body };
}

defineSyntax('comprehension', 'set', parseSetCompr);

/** The set of every value the head term takes under an environment the body holds under. */
function* evalSetCompr(node, env) {
  const values = [];
  for (const e of evalBody(node.body, env)) {
    for (const [value] of evaluate(node.term, e)) values.push(value);
  }
  yield [setOf(values), env];
}

defineNode('SetCompr', evalSetCompr);
