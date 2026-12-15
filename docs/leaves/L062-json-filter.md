# L062-json-filter: `json.filter`

`json.filter(object, paths)` as OPA v1.23.0's builtin (`v1/topdown/json.go` builtinJSONFilter). Operand 1
must be an object; operand 2 is a set or array of paths (`json.filter: operand 2 must be one of {set, array}`
is `eval_type_error`). Path reading and the shared path tree live in `./json-filter/paths.js` (with
L063-json-remove, group G03-json-paths): a string path is a JSON pointer without the leading slash (all
leading `/` drop, segments split on `/`, `~1` then `~0` unescape to `/` and `~`, the empty string is the empty
ref), an array path gives its segments literally, and any other path element is the operand error OPA raises.
`pathsToTree` folds the refs into object nodes with a null leaf at each end: the first path to claim a key
keeps its spelling, a shorter path overwrites a longer prefix, and a leaf already on the way stops a deeper
path.

`Object.Filter` walks the tree against the value: a null leaf keeps its value whole, a scalar keeps itself
even under an object filter, an array keeps only indices the tree names by stringified index (`"0"`, never a
number), a set keeps only elements the tree names by value equality, and an object keeps the keys both sides
have, recursing on each. When the value object is smaller than the filter object the walk iterates the filter
side, so the filter key's spelling is the one inserted. Operand checks and errors are `eval_type_error`;
without strict mode the evaluator leaves a failed call undefined.

Files: `src/builtins/json-filter.js` registers the builtin with `defineBuiltin`; `./json-filter/paths.js`
exports `parsePath`, `getJSONPaths` and `pathsToTree`.
