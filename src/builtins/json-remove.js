// L063-json-remove: json.remove. Its row is in DESIGN.md "Leaves".
//
// OPA's topdown/json.go: builtinJSONRemove takes operand 1 as an object and operand 2 as a set or an array of
// paths; getJSONPaths reads every path with parsePath, pathsToObject folds them into one tree (a null leaf
// removes the value at that key, an object leaf keeps walking), and jsonRemove walks the object against that
// tree. A string path is a JSON pointer without the leading slash: leading slashes are dropped, segments split
// on "/", and "~1"/"~0" unescape to "/"/"~" in that order. An array path gives its segments literally. The
// empty string is the empty ref, which removes nothing. Objects and sets are matched key by key (any Rego
// value), arrays by stringified index; removed array elements shift left, and a path the tree never reaches
// keeps its subtree unchanged.

import { operandError, operandOf } from '../core/operands.js';
import { defineBuiltin } from '../core/registry.js';
import { arrayOf, isArray, isObject, isSet, keyOf, objectOf, setOf, typeName } from '../core/value.js';

const NAME = 'json.remove';

// parsePath: the segments of a path, or null for the empty ref (the empty string), which removes nothing.
function parsePath(path) {
  if (typeof path === 'string') {
    if (path === '') return null;
    const s = path.replace(/^\/+/, '');
    return s.split('/').map((segment) => segment.split('~1').join('/').split('~0').join('~'));
  }
  if (isArray(path)) return [...path];
  throw operandError(NAME, 2, `must be one of {set, array} containing string paths or array of path segments but got ${typeName(path)}`);
}

// pathsToObject: one tree of Maps; a null `next` is the leaf that removes, a Map continues deeper.
function pathTree(paths) {
  const root = new Map();
  for (const path of paths) {
    if (path === null || path.length === 0) continue;
    let node = root;
    let done = false;
    for (let i = 0; i < path.length - 1 && !done; i++) {
      const key = path[i];
      const id = keyOf(key);
      const child = node.get(id);
      if (child === undefined) {
        const next = new Map();
        node.set(id, { key, next });
        node = next;
      } else if (child.next === null) done = true;
      else node = child.next;
    }
    if (!done) {
      const last = path[path.length - 1];
      node.set(keyOf(last), { key: last, next: null });
    }
  }
  return root;
}

const REMOVED = Symbol('removed');

// The tree node under `key` in `node`: undefined when no path reaches it, null at a removing leaf, else a Map.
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
  for (let i = 0; i < value.length; i++) {
    const next = prune(value[i], step(node, String(i)));
    if (next !== REMOVED) items.push(next);
  }
  return arrayOf(items);
}

// jsonRemove: walk `value` against the tree; an absent node keeps the whole subtree, a null leaf removes it.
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
    operandOf(NAME, 2, paths, 'set', 'array');
    const list = isSet(paths) ? paths.values() : paths;
    const tree = pathTree(Array.from(list, (path) => parsePath(path)));
    return prune(object, tree);
  },
});
