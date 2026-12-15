// L062-json-filter: json.filter. Its row is in DESIGN.md "Leaves".
//
// OPA's topdown/json.go builtinJSONFilter: operand 1 is an object, operand 2 a set or array of paths read by
// getJSONPaths into one tree (paths.js). Object.Filter walks that tree against the object: a null filter leaf
// keeps its value whole, a scalar keeps itself, an array keeps only indices the tree names (by stringified
// index), a set keeps only elements the tree names, and an object keeps the keys both sides have, recursing
// on each. When the value object is smaller than the filter object the walk iterates the filter, so the
// filter key's spelling is the one inserted.

import { operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, isArray, isScalar, isSet, keyOf, objectOf, setOf } from '../core/value.js';
import { getJSONPaths, pathsToTree } from './json-filter/paths.js';

const NAME = 'json.filter';

function filterArray(value, filter) {
  const items = [];
  for (let i = 0; i < value.length; i += 1) {
    const child = filter.get(keyOf(String(i)));
    if (child !== undefined) items.push(filterValue(value[i], child.next));
  }
  return arrayOf(items);
}

function filterSet(value, filter) {
  const items = [];
  for (const item of value.values()) {
    const child = filter.get(keyOf(item));
    if (child !== undefined) items.push(filterValue(item, child.next));
  }
  return setOf(items);
}

function filterFromValue(value, filter, pairs) {
  for (const [key, item] of value.entries()) {
    const child = filter.get(keyOf(key));
    if (child !== undefined) pairs.push([key, filterValue(item, child.next)]);
  }
  return pairs;
}

function filterFromFilter(value, filter, pairs) {
  for (const child of filter.values()) {
    const key = child.key;
    if (value.has(key)) pairs.push([key, filterValue(value.get(key), child.next)]);
  }
  return pairs;
}

function filterObject(value, filter) {
  const pairs = value.size < filter.size
    ? filterFromFilter(value, filter, [])
    : filterFromValue(value, filter, []);
  return objectOf(pairs);
}

// The filter is a Map (an object node) or null (the null leaf, which keeps the value whole).
function filterValue(value, filter) {
  if (filter === null) return value;
  if (isScalar(value)) return value;
  if (isArray(value)) return filterArray(value, filter);
  if (isSet(value)) return filterSet(value, filter);
  return filterObject(value, filter);
}

defineBuiltin(NAME, {
  fn: ([object, paths]) => {
    operandOf(NAME, 1, object, 'object');
    const filters = getJSONPaths(NAME, paths);
    return filterValue(object, pathsToTree(filters));
  },
});
