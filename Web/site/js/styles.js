// The looks the player can choose between. The rules, the maps and the balance stay the same in all of them.
import { REALMS } from './realm.js';

export const STYLES = {
  toy: { name: 'Мультяшный', short: 'Мульт', text: 'Яркие игрушечные бойцы и поляна', heroes: 'toy', shade: 'toy', pack: null },
  legends: { name: 'Легенды', short: 'Легенды', text: 'Взрослое фэнтези: люди, камень, закат', heroes: 'people', shade: 'legends', pack: 'legends.bin', places: REALMS.legends, tone: 1.05 },
  comic: { name: 'Комикс', short: 'Комикс', text: 'Рисованные тени и чёрный контур', heroes: 'people', shade: 'comic', pack: 'legends.bin', places: REALMS.comic, outline: true },
};
