// L061-sprintf: the Go value OPA's sprintf hands to fmt. OPA's builtin (v1/topdown/strings.go builtinSprintf) turns
// each Rego argument into a Go value first: a number whose text has a fraction or an exponent becomes a float64, any
// other number an int64, a bigger integer a *big.Int, a string itself, and any other value its ast.Value text; then it
// hands the format and the arguments to Go's fmt.Sprintf.

import { RegoNumber } from '../../core/number.js';
import { textOf } from '../../core/text.js';

const MAX_INT64 = (1n << 63n) - 1n;
const MIN_INT64 = -(1n << 63n);

// A Go value as sprintf builds one: int64, *big.Int, float64 or string, with the type name fmt prints in a bad
// verb. `value` is a bigint for int64 and *big.Int, a number for float64, a string for string.
export function goArg(value) {
  if (typeof value === 'string') return { kind: 'string', value };
  if (value instanceof RegoNumber) {
    const text = value.text;
    if (/[.eE]/.test(text)) {
      const parsed = Number(text);
      // OPA's ast.Number.Float64 reports success only when strconv.ParseFloat does, and ParseFloat refuses a
      // value out of range (2e308), which stays its own text; an underflow to zero is still a success.
      if (Number.isFinite(parsed)) return { kind: 'float64', value: parsed };
      return { kind: 'string', value: text };
    }
    const integer = BigInt(text);
    if (integer >= MIN_INT64 && integer <= MAX_INT64) return { kind: 'int64', value: integer };
    return { kind: 'bigint', value: integer };
  }
  return { kind: 'string', value: textOf(value) };
}

// The Go type name fmt prints in `%!<verb>(<type>=<value>)`.
export function typeNameOf(arg) {
  switch (arg.kind) {
    case 'int64': return 'int64';
    case 'bigint': return '*big.Int';
    case 'float64': return 'float64';
    default: return 'string';
  }
}

// The uint64 go Rune and go Unicode take: an int64's two's-complement bits, as Go's uint64(int64) conversion does.
export function uint64(value) {
  return BigInt.asUintN(64, value);
}
