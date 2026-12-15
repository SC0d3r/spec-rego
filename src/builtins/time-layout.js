// L091-time-layout: time.parse_ns and time.format with Go's reference layouts, in UTC. Its row is in DESIGN.md
// "Leaves". The parsing loop lives in time-layout/parse.js and the formatting loop in time-layout/format.js.

import { defineBuiltin } from '../core/registry.js';
import { formatTime } from './time-layout/format.js';
import { parseNs } from './time-layout/parse.js';

defineBuiltin('time.parse_ns', { fn: parseNs });
defineBuiltin('time.format', { fn: formatTime });
