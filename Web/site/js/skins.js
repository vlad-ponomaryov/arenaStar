// How the flat parts (menu, signs, buttons) look in each style: colours, corners, letters and words.
const NAVY = 'rgba(9,14,26,0.86)';

export const SKINS = {
  toy: { font: null, radius: 1, corner: 'round', colors: {}, words: { goal: 'Жёлуди', beast: 'Последний зверь', beastText: 'Десять бойцов, победит один', gather: (n) => `Соберите ${n} жёлудей и удержите их`, hold: 'Держим жёлуди!', lost: 'Враги держат жёлуди!', goalText: 'Три на три: соберите 12 и удержите', column: 'Жёлуди' } },
  legends: {
    font: 'Philosopher', radius: 0.62, corner: 'cut', line: '#c9a35a', soft: 'rgba(201,163,90,0.55)', title: ['#fff1c4', '#c98f3a'],
    sheet: ['#1b2a45', '#101a2e', '#070c17'], play: ['#ffe9a8', '#d99a34', '#8f5716'], panel: ['#22324f', '#121c31'], chosen: ['#3c5f96', '#1b2f57'],
    colors: { '#1b1530': '#080c16', '#fff8e8': '#d8deea', '#ffcf33': '#f2c869', '#f09a16': '#8f5716', '#4b3f78': '#1d2b45', '#2c2350': '#0a1120', '#3b3166': '#17233b', '#231b42': '#0a1120', '#6b52c8': '#2d4d84', '#33295c': '#101a2e', '#6b5bb0': '#c9a35a', '#4b4660': '#2a3344', '#57e389': '#5fe08a', '#4a2500': '#2a1704', '#4b3b57': '#1a2130', '#8a3f5c': '#5a1f2c', '#5a2540': '#2a0c14', '#7a4358': '#5a1f2c',
      'rgba(27,21,48,0.78)': NAVY, 'rgba(27,21,48,0.8)': NAVY, 'rgba(27,21,48,0.62)': 'rgba(9,14,26,0.7)', 'rgba(59,49,102,0.85)': 'rgba(20,30,50,0.9)', 'rgba(27,21,48,0.85)': 'rgba(6,10,18,0.9)', '#5b8cff': '#3f78c8', '#ff5a4a': '#c23a2e', '#2fb37a': '#1f8a6a', '#ffbe1a': '#d99a34', '#ffd94a': '#ffd98a' },
    words: { goal: 'Кристаллы', beast: 'Последний герой', beastText: 'Десять бойцов, победит один', gather: (n) => `Соберите ${n} кристаллов и удержите их`, hold: 'Кристаллы у нас!', lost: 'Кристаллы у врага!', goalText: 'Три на три: соберите 12 и удержите', column: 'Кристаллы' },
  },
  comic: {
    font: 'Russo One', radius: 0.35, corner: 'ink', line: '#0d0a14', soft: '#0d0a14', title: ['#fff24a', '#ffb000'],
    sheet: ['#ffd21e', '#ffc400', '#ff9d00'], play: ['#ff4b3e', '#ff3328', '#e01f1a'], panel: ['#ffffff', '#f0f4ff'], chosen: ['#35c8ff', '#12a8f0'],
    colors: { '#1b1530': '#0d0a14', '#fff8e8': '#14101f', '#4b3f78': '#ffffff', '#2c2350': '#0d0a14', '#3b3166': '#ffffff', '#231b42': '#0d0a14', '#6b52c8': '#35c8ff', '#33295c': '#ffd21e', '#6b5bb0': '#0d0a14', '#ffcf33': '#fff24a', '#f09a16': '#0d0a14', '#4a2500': '#ffffff', '#8a3f5c': '#ff5a4a', '#5a2540': '#0d0a14', '#7a4358': '#ff8a7a', 'rgba(59,49,102,0.85)': '#ffffff', 'rgba(27,21,48,0.85)': '#0d0a14', '#5b8cff': '#35c8ff', '#2fb37a': '#3ddc84', '#ffbe1a': '#fff24a' },
    dark: '#14101f', words: { goal: 'Кристаллы', beast: 'Последний герой', beastText: 'Десять бойцов, победит один', gather: (n) => `Соберите ${n} кристаллов и удержите их`, hold: 'Кристаллы у нас!', lost: 'Кристаллы у врага!', goalText: 'Три на три: соберите 12 и удержите', column: 'Кристаллы' },
  },
};
