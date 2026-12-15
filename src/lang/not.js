// L021-not: Negation: `not expr`, undefined as true. Its row is in DESIGN.md "Leaves". A negated literal holds
// exactly when the expression under it has no solution; the evaluation core answers that, with the lifts OPA's
// compiler takes out of a negation (src/core/negation.js). This leaf reads the form, as OPA's parser does: the
// expression of a plain `not expr`, and a body where the module enables one (`import future.keywords`,
// `future.keywords.not` or `rego.v2`), whose `{...}` explicit body or `(...)` group is L037-logic-ops' operand.

import { defineSyntax, syntaxOf } from '../core/registry.js';
import { enableBareFuture, notBodyEnabled, parsePlainLiteral } from './logic-ops/parse.js';

/**
 * Marks every explicit body in `node` as a scope of its own: the declarations stage reads `group` on a body's
 * wrapper and walks the body's literals in a fresh scope, as OPA does for a body in braces. The parser marks no
 * body so, and the bodies of bodies (an operand of an `and`/`or`, or a `not { … }` under another) are reached here.
 */
function bodyScopes(node) {
  if (Array.isArray(node)) {
    for (const item of node) bodyScopes(item);
    return;
  }
  if (node === null || typeof node !== 'object') return;
  if ((node.kind === 'And' || node.kind === 'Or') && node.explicitBody === true) node.group = true;
  for (const value of Object.values(node)) if (typeof value === 'object') bodyScopes(value);
}

/** The `not` literal whose token `token` was read: a negated body where the module enables one, an expression else. */
function parseNot(p, token) {
  // `import future.keywords` alone turns on `and`/`or` for the whole module; the parser core reads the words'
  // imports, not the bare one, so a `not … and …` chain after this literal needs it recorded before the handoff.
  enableBareFuture(p);
  if ((p.at('(') || p.at('{')) && notBodyEnabled(p)) {
    const node = syntaxOf('logic', 'not')(p, null, token);
    bodyScopes(node);
    return node;
  }
  return { ...parsePlainLiteral(p, token), negated: true };
}

defineSyntax('literal', 'not', parseNot);
