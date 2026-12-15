# L090-time-rfc3339: RFC 3339 timestamps as Unix nanoseconds

`time.parse_rfc3339_ns` as OPA v1.23.0's builtin (Go's `time.Parse` with the layout
`2006-01-02T15:04:05Z07:00`). Operand 1 must be a string; a wrong type is the `eval_type_error`
`time.parse_rfc3339_ns: operand 1 must be string but got number`, which without strict mode the
evaluator turns into an undefined call.

The layout is read as Go reads it: a four-digit year, two-digit month and day, a literal `T`, a
one- or two-digit hour, two-digit minute and second, an optional fractional second after the
seconds (`'.'` or `','`, any number of digits, truncated to nine), and a zone of `Z` or a signed
`+-hh:mm` offset (Go allows 24 offset hours and 60 offset minutes). The calendar is the
proleptic Gregorian one in UTC. The answer is the instant as nanoseconds since the Unix epoch; an
instant outside Go's int64 nanosecond window (`1677-09-21T00:12:43.145224192Z` through
`2262-04-11T23:47:16.854775807Z`) is the `eval_builtin_error` `time outside of valid range`.

Failures that Go's parser reports keep Go's `ParseError` texts letter for letter: a field out of
range is `parsing time "<text>": <what> out of range` (month, day, hour, minute, second,
time zone offset hour, time zone offset minute), a field that does not read as the layout is
`parsing time "<text>" as "<layout>": cannot parse "<rest>" as "<element>"`, and leftover text
after the timestamp is `parsing time "<text>": extra text: "<rest>"`. The quoted strings use Go's
`time` quoting: printable ASCII as itself, `"` and `\` escaped, any other code point as `\xNN`
for each of its UTF-8 bytes.

`src/builtins/time-rfc3339.js` registers the builtin with `defineBuiltin` and exports
`civilOf(ns)`: the UTC civil time of the nanoseconds `ns` (a bigint) as `{year, month, day, hour,
minute, second, nanos, weekday, yday}`, weekday 0 = Sunday, yday 1 = January 1st. Later time and
calendar leaves share it.

Files: `src/builtins/time-rfc3339.js`, `test/L090-time-rfc3339.js`, this note.
