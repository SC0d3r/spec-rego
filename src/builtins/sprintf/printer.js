// L061-sprintf: print.go printArg and badVerb, the argument dispatch every printer class below shares.
import { typeNameOf } from './args.js';
import { RunePrinter } from './runes.js';

export class Printer extends RunePrinter {
  // fmt/print.go badVerb: `%!<verb>(<type>=<value>)`, the value printed as %v under the same flags.
  badVerb(arg, verb) {
    this.out.push(`%!${verb}(${typeNameOf(arg)}=`);
    this.printArg(arg, 'v');
    this.out.push(')');
  }

  // printArg: the verb's form of one argument.
  printArg(arg, verb) {
    if (verb === 'T') {
      this.padString(this.truncateString(typeNameOf(arg)));
      return;
    }
    if (verb === 'p') {
      this.badVerb(arg, verb);
      return;
    }
    switch (arg.kind) {
      case 'int64':
        this.printInt64(arg.value, verb);
        break;
      case 'bigint':
        this.printBigInt(arg.value, verb);
        break;
      case 'float64':
        this.printFloat64(arg.value, verb);
        break;
      default:
        this.printString(arg.value, verb);
    }
  }
}
