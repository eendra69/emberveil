import './styles.css';
import { Game } from './game/Game';

const base = import.meta.env.BASE_URL;
document.documentElement.style.setProperty('--parchment', `url('${new URL(base + 'art/parchment.jpg', location.href).href}')`);
document.documentElement.style.setProperty('--keyart', `url('${new URL(base + 'art/keyart.jpg', location.href).href}')`);

const game = new Game();
void game.boot();
