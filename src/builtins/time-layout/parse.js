// L091-time-layout: OPA's time.parse_ns: layout alias replacement, Go time.Parse's loop over nextStdChunk
// elements with its ParseError texts, and the int64 nanosecond window OPA checks after the parse.

import { num } from '../../core/number.js';
import { builtinError, operandTypeError } from '../../core/operands.js';
import { isString } from '../../core/value.js';
import { ALIASES, NONE, nextStdChunk } from './chunks.js';
import { FIELD_HANDLERS, finalize, newState } from './parse-fields.js';
import { ZONE_HANDLERS } from './parse-zone.js';
import { quoteTime, skip } from './scan.js';

const NAME = 'time.parse_ns';
const HANDLERS = new Map([...FIELD_HANDLERS, ...ZONE_HANDLERS]);

const cannotParse = (value, layout, layoutElem, valueElem) => `parsing time ${quoteTime(value)} as `
  + `${quoteTime(layout)}: cannot parse ${quoteTime(valueElem)} as ${quoteTime(layoutElem)}`;
const withMessage = (value, message) => `parsing time ${quoteTime(value)}: ${message}`;

/** Go time.Parse in UTC (OPA reads the operands first): {value: bigint} or {error: message}. */
export function parseTime(layout, value) {
  const mapped = ALIASES.get(layout);
  if (mapped !== undefined) layout = mapped;
  const originalValue = value;
  const state = newState();
  let rest = value;
  let text = layout;
  for (;;) {
    const chunk = nextStdChunk(text);
    const skipped = skip(rest, chunk.prefix);
    if (!skipped.ok) return { error: cannotParse(originalValue, layout, chunk.prefix, skipped.value) };
    rest = skipped.value;
    if (chunk.kind === NONE) {
      if (rest.length !== 0) return { error: withMessage(originalValue, `extra text: ${quoteTime(rest)}`) };
      break;
    }
    const hold = rest;
    text = chunk.suffix;
    const outcome = HANDLERS.get(chunk.kind)(state, rest, chunk, text);
    if (outcome.range !== undefined) {
      return { error: withMessage(originalValue, `${outcome.range} out of range`) };
    }
    if (outcome.bad) return { error: cannotParse(originalValue, layout, chunk.token, hold) };
    rest = outcome.rest;
  }
  const done = finalize(state);
  if (done.parseError !== undefined) return { error: withMessage(originalValue, done.parseError) };
  if (done.error !== undefined) return { error: done.error };
  return { value: done.value };
}

/** time.parse_ns(layout, value): Go's parse in UTC, then the int64 nanoseconds window. */
export function parseNs([layout, value]) {
  if (!isString(layout)) throw operandTypeError(NAME, 1, layout, 'string');
  if (!isString(value)) throw operandTypeError(NAME, 2, value, 'string');
  const parsed = parseTime(layout, value);
  if (parsed.error !== undefined) throw builtinError(NAME, parsed.error);
  return num(parsed.value);
}
