# L061-sprintf: `sprintf`

`sprintf(format, args)` as OPA v1.23.0's builtin (`v1/topdown/strings.go` builtinSprintf). Each Rego
argument is first turned into the Go value OPA passes to `fmt.Sprintf`: a number whose text has a fraction
or an exponent is a float64, any other number an int64 while it fits and a `*big.Int` past that, a string is
itself, and any other value (array, object, set, boolean, null) is its Rego text (`textOf`). Operand checks
are the builtin's own: a non-string format or non-array argument list is `rego_type_error` with
`sprintf: invalid argument(s)` (or the runtime `eval_type_error` naming the operand and type).

The format is Go's `fmt/print.go` `doPrintf`: literal text, then `%`, flags (`#`, `0`, `+`, `-`, space),
width (digits, `*`, or an `[n]` index), precision (`.` and digits, `*`, or empty), an argument index `[n]`,
and the verb (`v`, `s`, `q`, `x`, `X`, `o`, `O`, `b`, `d`, `c`, `U`, `T`, `p`, `e`, `E`, `f`, `F`, `g`, `G`,
`t`, `%`). A bad verb, missing argument, bad index, bad width or precision, and extra arguments print fmt's
own markers (`%!d(string=a)`, `%!v(MISSING)`, `%!d(BADINDEX)`, `%!(EXTRA int64=1)`, `%!(NOVERB)`).
`#` and `+` before `v` move to `sharpV`/`plusV` for that verb. Precision counts runes for strings and
bytes for `%x`/`%X` of a string; `%c` reads the int64's two's-complement bits as a rune and prints U+FFFD
outside Unicode; `%U` prints `U+XXXX` (precision pads the hex digits, `#` appends the quoted character
when printable); `%q` is `strconv.Quote`/`QuoteRune` (`#` backquotes when `CanBackquote` allows, `+`
ASCII-only escapes). Floats follow `strconv.FormatFloat` exactly: the exact decimal in
`./sprintf/decimal.js`, shortest rounding and `fmtE`/`fmtF`/`fmtX` in `./sprintf/float.js`. The `*big.Int`
verbs follow `math/big`'s `Int.Format`, including prefixes, precision and signs.

Files: `src/builtins/sprintf.js` registers the builtin with `defineBuiltin`; `./sprintf/args.js` builds the
Go values; `./sprintf/format.js` and `./sprintf/scan.js` walk and parse the format; `./sprintf/printer.js`
dispatches verbs; `./sprintf/{base,strings,integers,floats,runes}.js` are the fmt state and the verb
classes; `./sprintf/{float,decimal,quote,digits}.js` are strconv's float digits, exact decimal, quoting and
rune helpers.
