// L061-sprintf: sprintf: Go's fmt verbs, flags, width and precision over Rego values. Its row is in DESIGN.md
// "Leaves". OPA's builtin (v1/topdown/strings.go builtinSprintf) turns each Rego argument into a Go value first:
// a number whose text has a fraction or an exponent becomes a float64, any other number an int64, a bigger integer
// a *big.Int, a string itself, and any other value its ast.Value text; then it hands the format and the arguments
// to Go's fmt.Sprintf. The Go value is ./sprintf/args.js, the format parser ./sprintf/format.js, and the verbs the
// printer classes of ./sprintf/strings.js, ./sprintf/integers.js, ./sprintf/floats.js and ./sprintf/runes.js. The
// float digits and the quoted forms are strconv's, in ./sprintf/float.js, ./sprintf/quote.js and ./sprintf/decimal.js.

import { operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { goArg } from './sprintf/args.js';
import { sprintfText } from './sprintf/format.js';

const NAME = 'sprintf';

/**
 * sprintf(format, args): the string of the format with each Rego argument formatted as Go's fmt formats the Go value
 * OPA turns it into. Operand checks and their words are OPA's builtin's.
 */
export function sprintf(format, values) {
  const text = operandOf(NAME, 1, format, 'string');
  const list = operandOf(NAME, 2, values, 'array');
  return sprintfText(text, list.map(goArg));
}

defineBuiltin(NAME, { fn: ([format, values]) => sprintf(format, values) });
