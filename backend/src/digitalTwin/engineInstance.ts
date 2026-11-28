import { config } from '../config/env';
import { broadcast } from '../websocket/socket';
import { PrismaTwinStore } from './prismaTwinStore';
import { TwinEngine } from './twinEngine';

export const twinEngine = new TwinEngine({
  store: new PrismaTwinStore(),
  emitter: { emit: broadcast },
  tickIntervalMs: config.simulatorTickMs,
  persistEveryTicks: config.simulatorPersistEveryTicks
});
