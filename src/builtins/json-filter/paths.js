// Shared by L062-json-filter and L063-json-remove (G03-json-paths): OPA's topdown/json.go path reading.
//
// getJSONPaths takes operand 2 (a set or an array of paths) and returns each path as a ref: an array of
// segment values. parsePath reads one path: a string is a JSON pointer without the leading slash (all leading
// slashes drop, segments split on "/", "~1" then "~0" unescape to "/" and "~"), an array is its segments
// literally, and anything else is the operand error OPA raises. The empty string is the empty ref. pathsToTree
// folds the refs into one tree: a Map node per object prefix, and `{ key, next: null }` at a leaf, where the
// first path to claim a key keeps its spelling and a leaf already on the way stops a deeper path.

import { operandError, operandTypeError } from '../../core/operands.js';
import { isArray, isSet, keyOf, typeName } from '../../core/value.js';

function unescapeSegment(text) {
  return text.split('~1').join('/').split('~0').join('~');
}

function stringPath(path) {
  if (path === '') return [];
  const body = path.replace(/^\/+/, '');
  return body.split('/').map(unescapeSegment);
}

/** One path as its segment list: a pointer string, or a literal array of segments. */
export function parsePath(name, path) {
  if (typeof path === 'string') return stringPath(path);
  if (isArray(path)) return [...path];
  throw operandError(
    name,
    2,
    `must be one of {set, array} containing string paths or array of path segments but got ${typeName(path)}`,
  );
}

/** Operand 2 as a list of refs: a set (in compare order) or an array, each element read by parsePath. */
export function getJSONPaths(name, operand) {
  if (isArray(operand)) return operand.map((path) => parsePath(name, path));
  if (isSet(operand)) return operand.values().map((path) => parsePath(name, path));
  throw operandTypeError(name, 2, operand, 'set', 'array');
}

/** The path tree: Map id -> {key, next}, `next` a Map or null at a leaf. Empty refs are skipped. */
export function pathsToTree(paths) {
  const root = new Map();
  for (const path of paths) insertPath(root, path);
  return root;
}

function insertPath(root, path) {
  if (path.length === 0) return;
  let node = root;
  let done = false;
  for (let i = 0; i < path.length - 1 && !done; i += 1) {
    const key = path[i];
    const child = node.get(keyOf(key));
    if (child === undefined) {
      const next = new Map();
      node.set(keyOf(key), { key, next });
      node = next;
    } else if (child.next === null) {
      done = true;
    } else {
      node = child.next;
    }
  }
  if (done) return;
  const last = path[path.length - 1];
  const id = keyOf(last);
  const old = node.get(id);
  node.set(id, { key: old === undefined ? last : old.key, next: null });
}
