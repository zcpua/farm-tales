import raw from '../../shared/farm-tales.json';
import { parseConfig, type GameConfig } from './schema';

const parsed = parseConfig(raw);
if (!parsed) throw new Error('shared/farm-tales.json 无法解析');
export const defaultConfig: GameConfig = parsed;
