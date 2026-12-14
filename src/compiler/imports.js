// L016-imports: Imports: `import data.…` and `import input.…`, with and without `as`, the no-op imports (`rego.v1`,
// `future.keywords.*`), their compile errors. Its row is in DESIGN.md "Leaves".
//
// The parser fixes the head and records the words `rego.v1`, `rego.v2` and `future.keywords.*` enable; this stage is
// the rest of OPA's import handling (v1.23.0 ast/parser.go's import checks and ast's CheckDuplicateImports):
//
// - every import path is checked the parser would refuse (ast/parser.go parseImport and the future/rego checks): a
//   non-string ref suffix, a `future` or `rego` alias, a `future` path that is not `future.keywords[.x]`, a `rego`
//   path that is not `rego.v1`/`rego.v2`, an alias reserved for a document root, a path tail that is a keyword;
// - two imports of one module that name the same local shadow each other (ast.Import.Name): the alias, else the
//   path's last segment, else the head, the message quoting the first import as ast.Import.String does; an alias `_`
//   binds no name;
// - each `input` alias is resolved into every rule of its module, the way L004-modules resolves a `data` alias in
//   the module stage: a var the alias names becomes the ref it names, unless a local of the rule shadows it.
//
// OPA compares parse errors by code alone (DESIGN.md "Errors"), so a path the parser would refuse is thrown here as
// the same rego_parse_error; a shadow error is rego_compile_error with OPA's message, letter for letter.
//
// DESIGN.md "Compile stages": the stage throws one RegoError holding every error it found. OPA parses every module
// before it compiles any, so all paths are checked before any shadow, and the modules are ordered by the file name
// the module stage gives them (module-<index>.rego), as OPA orders the files it is given.

import { CODES, compileErrors, regoError } from '../core/errors.js';
import { defineStage } from '../core/registry.js';
import { KEYWORDS } from '../core/syntax.js';
import { compareStrings } from '../core/value.js';
import { resolveRule } from './modules/resolve.js';

/** The words `import future.keywords.x` may single out, as OPA's parser lists them. */
const FUTURE_KEYWORDS = ['and', 'contains', 'every', 'if', 'in', 'not', 'or'];

const FUTURE_KEYWORD_SET = new Set(FUTURE_KEYWORDS);

/** The keywords of Rego v1 (core/syntax.js): a path may not end in one. */
const KEYWORD_SET = new Set(KEYWORDS);

/** A ref segment a shadow message prints bare: an identifier that is not a keyword (ast.Import.String). */
const IDENT = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** The names a document root already has; an import alias may not take one (ast/parser.go parseImport). */
const RESERVED_ALIASES = new Set(['data', 'input']);

function parseError(message) {
  return regoError(CODES.parse, message);
}

/** The modules in the order L004-modules sorts them: by the oracle's module-<index>.rego file name. */
function orderedModules(modules) {
  const order = modules.map((_, idx) => idx);
  order.sort((a, b) => compareStrings(`module-${a}.rego`, `module-${b}.rego`));
  return order.map((idx) => modules[idx]);
}

/** The message a non-string ref suffix gives: ast/parser.go's "unexpected <kind> token: expecting string". */
function suffixError(segment) {
  let kind = 'value';
  if (segment.kind === 'Var') kind = 'var';
  else if (typeof segment.value === 'number') kind = 'number';
  return parseError(`unexpected ${kind} token: expecting string`);
}

/** One ref segment as ast.Import.String prints it: bare for an identifier, quoted in brackets otherwise. */
function segmentText(value) {
  return IDENT.test(value) && !KEYWORD_SET.has(value) ? `.${value}` : `[${JSON.stringify(value)}]`;
}

/** The path of an import as ast.Ref.String prints it, no alias. */
function pathText(imp) {
  let out = imp.path.head.name;
  for (const segment of imp.path.path) out += segmentText(segment.value);
  return out;
}

/** An import as ast.Import.String prints it: `import <path>`, then ` as <alias>` when it has one. */
function importText(imp) {
  const path = imp.alias === null ? pathText(imp) : `${pathText(imp)} as ${imp.alias}`;
  return `import ${path}`;
}

/** The local name an import binds, as ast.Import.Name reads it: the alias, else the last path segment, else the head. */
function importName(imp) {
  if (imp.alias !== null) return imp.alias;
  const segments = imp.path.path;
  if (segments.length === 0) return imp.path.head.name;
  return segments[segments.length - 1].value;
}

/** The checks of ast/parser.go's parseImport and the future/rego import handlers; throws the first refusal. */
function checkPath(imp) {
  const head = imp.path.head.name;
  const segments = imp.path.path;
  for (const segment of segments) {
    if (segment.kind !== 'Scalar' || typeof segment.value !== 'string') throw suffixError(segment);
  }
  if (imp.alias !== null && RESERVED_ALIASES.has(imp.alias)) {
    throw parseError(`unexpected import alias, must not be a reserved name, got: ${imp.alias}`);
  }
  if (head === 'future') {
    if (imp.alias !== null) throw parseError('`future` imports cannot be aliased');
    if (segments.length === 0 || segments[0].value !== 'keywords') {
      throw parseError('invalid import, must be `future.keywords`');
    }
    // OPA checks exactly the one-keyword form; a deeper path is left alone, as its parser leaves it.
    if (segments.length === 2 && !FUTURE_KEYWORD_SET.has(segments[1].value)) {
      throw parseError(`unexpected keyword, must be one of [${FUTURE_KEYWORDS.join(' ')}]`);
    }
    return;
  }
  if (head === 'rego') {
    if (imp.alias !== null) throw parseError('`rego` imports cannot be aliased');
    if (segments.length !== 1 || (segments[0].value !== 'v1' && segments[0].value !== 'v2')) {
      throw parseError(`invalid import \`${pathText(imp)}\`, must be one of: \`rego.v1\`, \`rego.v2\``);
    }
    return;
  }
  // A path with an alias returns before OPA checks its tail; without one, the tail may not be a keyword.
  if (imp.alias === null && segments.length > 0) {
    const tail = segments[segments.length - 1].value;
    if (KEYWORD_SET.has(tail)) {
      throw parseError(`unexpected import path, must not end with a keyword, got: ${tail} (hint: import a different path or use an alias)`);
    }
  }
}

/**
 * The shadow check of ast's CheckDuplicateImports: in each module, in import order, a name already bound by an
 * earlier import is an error quoting that import. An explicit `as _` binds nothing; an import path ending in `_`
 * pieces a name as any other path does.
 */
function checkShadows(modules) {
  const errors = [];
  for (const mod of modules) {
    const bound = new Map();
    for (const imp of mod.imports ?? []) {
      if (imp.alias === '_') continue;
      const name = importName(imp);
      const first = bound.get(name);
      if (first !== undefined) {
        errors.push({ code: CODES.compile, message: `import must not shadow ${importText(first)}` });
        continue;
      }
      bound.set(name, imp);
    }
  }
  if (errors.length > 0) throw compileErrors(errors);
}

/**
 * Resolves each `input` alias into the rules of its module. A `data` alias stays for the modules stage, which reads
 * it from `mod.imports`; here only the input aliases would otherwise be unknown vars.
 */
function resolveInputAliases(program) {
  for (const mod of program.modules) {
    const aliases = new Map();
    for (const imp of mod.imports ?? []) {
      if (imp.path.head.name !== 'input' || imp.alias === '_') continue;
      aliases.set(importName(imp), { ref: imp.path, text: imp.text });
    }
    if (aliases.size === 0) continue;
    // No tree exists yet (the modules stage builds it), so a call through a data ref is left for that stage.
    const ctx = {
      tree: null,
      lookupNode: () => undefined,
      pkgScalars: [],
      pkgRules: new Set(),
      locals: new Set(),
      aliases,
    };
    for (const rule of mod.rules) resolveRule(rule, ctx);
  }
}

/**
 * An import `as _` binds no name (ast.Import.Name is `_`, and CheckDuplicateImports skips it), but the modules stage
 * reads every data import's alias as a name and would report two of them as a shadow. Give each such alias a name no
 * source can spell, so the modules stage binds something no var can name; the import keeps its no-op meaning.
 */
function retireWildcardAliases(modules) {
  let n = 0;
  for (const mod of modules) {
    for (const imp of mod.imports ?? []) {
      if (imp.alias !== '_' || imp.path.head.name !== 'data') continue;
      imp.alias = `_$l016$${n}`;
      n += 1;
    }
  }
}

// resolveImports(program): the `imports` stage: every alias resolved to its ref, the import errors.
export function resolveImports(program) {
  const modules = orderedModules(program.modules ?? []);
  for (const mod of modules) {
    for (const imp of mod.imports ?? []) checkPath(imp);
  }
  checkShadows(modules);
  resolveInputAliases(program);
  retireWildcardAliases(modules);
}

defineStage('imports', resolveImports);
