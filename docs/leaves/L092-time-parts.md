# L092-time-parts: time.date, time.clock and time.weekday

`time.date`, `time.clock` and `time.weekday` as OPA v1.23.0's builtins (topdown/time.go). Each takes
tzTime's operand: a number of nanoseconds since the Unix epoch, or `[nanoseconds, zone]` (a third
string element, the layout `time.format` uses, is type-checked and ignored here). The answer is
the civil field of that instant in the zone: `time.date` the `[year, month, day]` array,
`time.clock` the `[hour, minute, second]` of the wall clock, and `time.weekday` Go's
`time.Weekday.String()` (`"Sunday"` through `"Saturday"`, Sunday 0). A number's int64 reading is
Go's 64-bit `big.Float`: a value that is not an exact int64 integer, or lies outside the int64
window, is the `eval_builtin_error` `timestamp too big`.

`""` and `"UTC"` are UTC. Named zones use the zone offset at the instant, with the US summer-time
rule (second Sunday in March to first Sunday in November from 2007, older rules before) for
`America/New_York`, `America/Los_Angeles`, `America/Chicago` and `America/Denver`, the last-Sunday
rules for `Europe/London`, and fixed offsets for `Asia/Shanghai`, `Asia/Kolkata`, `Asia/Tokyo` and
`Asia/Singapore`. Any other name is the `eval_builtin_error` `unknown time zone <name>`. A wrong
operand type raises tzTime's `eval_type_error` texts (`operand 1 must be either number (ns) or
[number (ns), string (tz)] but got array` for an empty array, `operand 1 must be number but got
string` for a non-number first element, and so on).

`src/builtins/time-parts/time.js` holds the shared tzTime, zone and calendar helpers;
`src/builtins/time-parts.js` registers the three builtins. `civilOf(ns)` comes from L090's
`src/builtins/time-rfc3339.js`, the UTC civil calendar both parts of G04 convert with.

Files: `src/builtins/time-parts.js`, `src/builtins/time-parts/time.js`, `test/L092-time-parts.js`,
this note.
