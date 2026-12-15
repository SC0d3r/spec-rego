# L063-json-remove: `json.remove`

`json.remove(object, paths)` as OPA v1.23.0's builtin (`v1/topdown/json.go` builtinJSONRemove). Operand 1
must be an object; operand 2 is a set or array of paths (`json.remove: operand 2 must be one of {set, array}`
is `eval_type_error`). Path reading and the shared path tree come from `./json-filter/paths.js` (with
L062-json-filter, group G03-json-paths): a string path is a JSON pointer without the leading slash (all
leading `/` drop, segments split on `/`, `~1` then `~0` unescape to `/` and `~`, the empty string is the empty
ref), an array path gives its segments literally, and any other path element is the operand error OPA raises.
`pathsToTree` folds the refs into object nodes with a null leaf at each end: the first path to claim a key
keeps its spelling, a shorter path overwrites a longer prefix, and a leaf already on the way stops a deeper
path.

`jsonRemove` walks the value against that tree: an absent node keeps the subtree unchanged, a null leaf
removes the value, an object keeps only the keys whose recursive result survives, a set keeps the elements
whose recursive result survives (matched by value equality), and an array walks stringified indices (`"0"`,
never a number) and shifts left when elements are removed, as the JSON patch spec says. A scalar under an
object node stays unchanged. Operand checks and errors are `eval_type_error`; without strict mode the
evaluator leaves a failed call undefined.

Files: `src/builtins/json-remove.js` registers the builtin with `defineBuiltin`; the path machinery is
`./json-filter/paths.js` (`parsePath`, `getJSONPaths`, `pathsToTree`).
