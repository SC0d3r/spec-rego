# L091-time-layout: Go reference layouts for parsing and formatting

`time.parse_ns` and `time.format` as OPA v1.23.0's builtins over Go's reference layouts, in UTC. Both
read the layout with Go's `nextStdChunk` scanner: the named aliases (`ANSIC`, `UnixDate`, `RubyDate`,
`RFC822`, `RFC822Z`, `RFC850`, `RFC1123`, `RFC1123Z`, `RFC3339`, `RFC3339Nano`) expand first, and
every other layout is the literal text around its elements (`2006`, `01`, `02`, `_2`, `002`, `15`,
`03`, `04`, `05`, `PM`, `MST`, `-0700`, `Z07:00`, `.000`, `.999` and so on).

`time.parse_ns(layout, value)` parses in UTC with Go's `time.Parse` rules and returns the instant as
nanoseconds. Operands must be strings (operand 1 and 2 `eval_type_error` otherwise). Missing fields
default to year 0, January, day 1 and midnight; two-digit years map 69..99 to 1900..1999 and 00..68
to 2000..2068; weekdays are checked for spelling only; day-of-year must agree with any month or day
given; a fractional part after seconds is accepted even without a layout fraction (truncated to nine
digits), while a fixed `.000`/`,000` layout requires that exact width. Failures keep Go's
`ParseError` texts: a field out of range is `parsing time "<value>": <field> out of range` (month,
day, hour, minute, second, day-of-year, time zone offset hour/minute/second, fractional second),
a parse mismatch is `parsing time "<value>" as "<layout>": cannot parse "<rest>" as "<element>"`,
and leftover text is `parsing time "<value>": extra text: "<rest>"`, with Go's quoting (`\xNN`
bytes for non-ASCII and control characters). A named zone other than UTC (`MST`, `EST`, `GMT+5`,
`+05`) only labels a fabricated fixed zone: the wall fields are read as UTC and the instant does not
shift. An instant outside Go's int64 nanosecond window
(`1677-09-21T00:12:43.145224192Z` through `2262-04-11T23:47:16.854775807Z`) is the builtin error
`time outside of valid range`.

`time.format(operand)` accepts a number of nanoseconds or an array `[ns]`, `[ns, tz]`, or
`[ns, tz, layout]` (further array elements are ignored). The number goes through Go's
`big.Float` prec 64 parse and `Int64()` exactness check, else `timestamp too big`. A time zone must
be a string; `""`, `"UTC"` and `"Local"` mean UTC, `"GMT"` is the GMT zone, a missing or invalid
zone name gives Go's `time.LoadLocation` errors (`is a directory`, `time: invalid location name`,
`unknown time zone <name>`). An omitted or empty layout defaults to `RFC3339Nano`, an alias expands,
and any other layout is formatted literally. In UTC, `Z` offsets print `Z` and numeric offsets print
`+0000` (or `+00`, `+00:00`, `+000000`, `+00:00:00` by kind), and `MST` prints the zone name.
Fractional seconds: `.0`/`.00` include trailing zeros to the layout width (capped at nine digits),
`.9`/`.99` trim trailing zeros and omit the separator when empty.

Files: `src/builtins/time-layout.js`, `src/builtins/time-layout/**`, `test/L091-time-layout.js`, this note.
