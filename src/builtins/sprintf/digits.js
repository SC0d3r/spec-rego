// L061-sprintf: the digits of a non-negative big integer in a base, upper case where the verb asks for %X.
export function integerDigits(value, base, upper) {
  const text = value.toString(base);
  return upper ? text.toUpperCase() : text;
}
