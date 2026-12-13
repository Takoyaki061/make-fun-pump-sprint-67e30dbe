// Pump.fun Paper Sprint entry: confirmed-flow momentum, paper SOL only.
// The grader runs `node /bot/main.ts`; hello, batch and slot messages arrive
// on stdin and orders go back per batch (see strategy.ts for the trading
// rules and vendor/makefun-bot.ts for the wire protocol).

import { runBot } from './vendor/makefun-bot.ts';
import { createStrategy, DEFAULT_PARAMS } from './strategy.ts';

const onBatch = createStrategy(DEFAULT_PARAMS);

await runBot({ onBatch });
