# L021-not: `not expr`, undefined as true

`not` is the negation literal, as OPA v1.23.0 reads it: a plain `not expr` holds exactly
when `expr` has no value. The expression is read as one term, tighter than `and`/`or` and
looser than nothing else; `not input.missing`, `not (1 == 2)`, `not input.x` where `x` is
`false` all hold, and a value that is not `false` never does. What OPA's compiler takes
out of the negation before it runs it, so that it is evaluated outside the `not` (a call
nested in the expression, a ref in a composite, a ref that is a call's argument, and the
`=`/`==` sides), is the evaluation core's (L005-eval's `negation.js`/`negation-lift.js`);
this leaf only reads the form and hands the literal to the `Not` evaluator.

Where the module enables a body (`import future.keywords`, `future.keywords.not` or
`rego.v2`), the form after `not` may be a body: the literals in braces, a scope of their
own, or one grouped literal in parentheses. Both are L037-logic-ops' operands, handed
back through the `logic` table's `not` key; the literal is the operand with `negated` set.
A body under `not` is a scope of its own, as a comprehension's body is: `some` and `:=`
inside it declare locally (OPA's declarations stage takes the body's literals in a fresh
scope), while the variables of the enclosing body stay readable. Without an enabling
import `{ … }` after `not` is a set term, not a body, and `not ( … )` stays a negated
expression, as in OPA; a body in braces needs the import, so `not { a; b }` there is a set
whose literals are not terminated and the parse fails as OPA's does.
