// L063-json-remove: json.remove. Its row is in DESIGN.md "Leaves".
//
// OPA's topdown/json.go builtinJSONRemove: operand 1 is an object, operand 2 a set or array of paths read by
// getJSONPaths into one tree (json-filter/paths.js). jsonRemove walks the object against that tree: a path
// the tree never reaches keeps its subtree unchanged, a null leaf removes the value, an object keeps the keys
// both sides reach, a set keeps the elements the tree names, and an array walks stringified indices, shifting
// removed elements left as the JSON patch spec says. A scalar under an object filter leaf stays unchanged.

import { operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, isArray, isObject, isSet, keyOf, objectOf, setOf } from '../core/value.js';
import { getJSONPaths, pathsToTree } from './json-filter/paths.js';

const NAME = 'json.remove';
const REMOVED = Symbol('json.remove removed');

// The tree node under key: undefined when no path reaches it, null at a removing leaf, else a Map.
function step(node, key) {
  const entry = node.get(keyOf(key));
  return entry === undefined ? undefined : entry.next;
}

function pruneObject(value, node) {
  const pairs = [];
  for (const [key, item] of value.entries()) {
    const next = prune(item, step(node, key));
    if (next !== REMOVED) pairs.push([key, next]);
  }
  return objectOf(pairs);
}

function pruneSet(value, node) {
  const items = [];
  for (const item of value.values()) {
    const next = prune(item, step(node, item));
    if (next !== REMOVED) items.push(next);
  }
  return setOf(items);
}

function pruneArray(value, node) {
  const items = [];
  for (let i = 0; i < value.length; i += 1) {
    const next = prune(value[i], step(node, String(i)));
    if (next !== REMOVED) items.push(next);
  }
  return arrayOf(items);
}

// Walk value against node: absent node keeps value, null leaf removes it, Map recurses into composites.
function prune(value, node) {
  if (node === undefined) return value;
  if (node === null) return REMOVED;
  if (isObject(value)) return pruneObject(value, node);
  if (isSet(value)) return pruneSet(value, node);
  if (isArray(value)) return pruneArray(value, node);
  return value;
}

defineBuiltin(NAME, {
  fn: ([object, paths]) => {
    operandOf(NAME, 1, object, 'object');
    const tree = pathsToTree(getJSONPaths(NAME, paths));
    return prune(object, tree);
  },
});
