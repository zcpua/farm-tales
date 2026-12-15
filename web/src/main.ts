import './game.css';
import { defaultConfig } from './default-config';
import { loadActiveConfig } from './schema';
import { createGame } from './view';

const canvas = document.getElementById('game');
if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('找不到游戏画布');
}
const fresh = new URLSearchParams(location.search).has('fresh');
createGame(canvas, loadActiveConfig(defaultConfig), { fresh });
