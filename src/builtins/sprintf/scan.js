// L061-sprintf: fmt/print.go's parsers, parsenum, parseArgNumber and intFromArg, the numbers in a verb's header.

// fmt/print.go parsenum: the number at the start of format[start:end], whether there was one, and the index after it.
export function parseNum(format, start, end) {
  if (start >= end) return { num: 0, isNum: false, next: end };
  let num = 0;
  let isNum = false;
  let next = start;
  for (; next < end && format[next] >= '0' && format[next] <= '9'; next += 1) {
    if (num > 1000000) return { num: 0, isNum: false, next: end };
    num = num * 10 + (format.charCodeAt(next) - 48);
    isNum = true;
  }
  return { num, isNum, next };
}

// fmt/print.go parseArgNumber: the index in `[n]` (one-indexed) and how many characters it spans.
export function parseArgNumber(format) {
  if (format.length < 3) return { index: 0, width: 1, ok: false };
  for (let i = 1; i < format.length; i += 1) {
    if (format[i] === ']') {
      const parsed = parseNum(format, 1, i);
      if (!parsed.isNum || parsed.next !== i) return { index: 0, width: i + 1, ok: false };
      return { index: parsed.num - 1, width: i + 1, ok: true };
    }
  }
  return { index: 0, width: 1, ok: false };
}

// fmt/print.go intFromArg: whether the argument at `argNum` is an integer and its value, the width or precision
// of a `*`; a width or precision over a million is not one.
export function intFromArg(args, argNum) {
  let num = 0;
  let isInt = false;
  let next = argNum;
  if (argNum < args.length) {
    const arg = args[argNum];
    if (arg.kind === 'int64') {
      num = Number(arg.value);
      isInt = true;
    }
    next = argNum + 1;
    if (num > 1000000 || num < -1000000) {
      num = 0;
      isInt = false;
    }
  }
  return { num, isInt, next };
}
