// Match Next's Node bootstrap before importing production-mode server modules.
/* eslint-disable @typescript-eslint/no-require-imports -- Node --require preloads are CommonJS. */
globalThis.AsyncLocalStorage = require('node:async_hooks').AsyncLocalStorage;
require('./register-test-assets.cjs');
