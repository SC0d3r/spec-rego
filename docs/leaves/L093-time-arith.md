# L093-time-arith: time.add_date and time.diff

`time.add_date` and `time.diff` as OPA v1.23.0's builtins (topdown/time.go).

`time.add_date(t, years, months, days)` is Go's `Time.AddDate`: the wall-clock civil fields of `t`
in its zone are read, years and months carried through the calendar month (overflowing into the
year), then days added, and any month or day overflow normalised as Go's `time.Date` normalises it
(January 31 plus one month is March 3 in 2023 and March 2 in 2024; February 29 plus one year is
March 1). The result is nanoseconds since the epoch; a result outside the int64 window is the
`eval_builtin_error` `time outside of valid range`. The three counts are Go's `IntOperand`: a
number that is an integer, with zeroes after a decimal point allowed (`1.0` is 1), is accepted,
and any other number is the `eval_type_error` `time.add_date: operand N must be integer number
but got floating-point number`; a non-number is `operand N must be number but got <type>`.

`time.diff(t1, t2)` reads both instants in `t1`'s zone, puts the earlier first, subtracts the civil
fields (year, month, day, hour, minute, second), and normalises negative seconds, minutes and hours
up the scale and a negative day by the length of the earlier month before carrying a negative month
into the year. It returns `[years, months, days, hours, minutes, seconds]`, all non-negative.

`src/builtins/time-arith.js` registers the two builtins and imports the tzTime, calendar and
Go-integer helpers from `src/builtins/time-parts/time.js`, the shared half of G04.

Files: `src/builtins/time-arith.js`, `test/L093-time-arith.js`, this note.
