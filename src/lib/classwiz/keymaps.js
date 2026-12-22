/*
 * What the keys of each keypad do: a name is a key or command of machine.js,
 * a list is typed as it is. `plain` only where the key isn't its own command.
 */
const LETTERS = { neg: 'A', dms: 'B', sin: 'D', cos: 'E', tan: 'F' }
const SECOND = {
  calc: 'solve', int: 'diff', frac: 'mixed', sqrt: 'cbrt', sq: 'cube', pow: 'root', ln: 'e^',
  sin: 'asin', cos: 'acos', tan: 'atan', eng: 'back-eng', sd: 'mixedform', mplus: 'mminus', ')': ',',
  7: 'const', 8: 'conv', 9: 'reset', del: 'ins', ac: 'off', mul: ['P'], div: ['𝐂'], add: ['Pol('], sub: ['Rec('],
  0: ['Rnd('], '.': ['Ran#'], exp: 'π', exe: 'approx',
}
const THIRD = { calc: '=', frac: ['÷R'], ...LETTERS, eng: 'i', mplus: 'M', del: 'undo', mul: ['GCD('], div: ['LCM('], add: ['Int('], sub: ['Intg('], '.': ['RanInt#('], exp: 'e', ans: ['PreAns'] }
/* In Base-N these keys choose the base. */
const BASE = { sq: 'base:10', pow: 'base:16', ln: 'base:8' }

/* The CW series: everything else is in its menus. */
const CW = { x: 'qr', del: 'ins', ac: 'off', frac: 'mixed', sqrt: 'root', pow: 'inverse', sq: 'log10', log: 'ln', sin: 'asin', cos: 'acos', tan: 'atan', '(': '=', ')': ',', 7: 'π', 8: 'e', 9: 'i', 4: 'A', 5: 'B', 6: 'C', 1: 'D', 2: 'E', 3: 'F', 0: 'x', '.': 'y', exp: 'z', sub: '(-)', add: 'dms', exe: 'approx' }

export const KEYMAPS = {
  // fx-85DE CW: π has a key of its own. It can do all the others can, so it gets the i of the bigger ones on 9
  de: { plain: { ans: 'π' }, shift: { ...CW, ans: 'ans', 7: null } },
  // fx-991CW
  cw: { shift: CW },
  // fx-991EX
  ex: {
    plain: { neg: '(-)', menu: 'home' },
    shift: { ...SECOND, menu: 'settings', optn: 'qr', x: 'sum', log: 'ten^', neg: 'log10', dms: 'fact', inverse: ['!'], sto: 'variable', '(': 'abs', ans: ['%'] },
    alpha: { ...THIRD, x: 'prod', inverse: 'C', '(': 'x', ')': 'y', sd: 'z' },
    base: { ...BASE, log: 'base:2' },
  },
  // fx-991ES PLUS
  es: {
    plain: { neg: '(-)', menu: 'home', rcl: 'variable' },
    shift: { ...SECOND, menu: 'settings', inverse: ['!'], log: 'sum', log10: 'ten^', neg: ['∠'], dms: 'sexa', hyp: 'abs', rcl: 'sto', '(': ['%'], 1: 'app:statistics', 2: 'app:complex', 3: 'app:basen', 4: 'app:matrix', 5: 'app:vector', ans: 'drg' },
    alpha: { ...THIRD, hyp: 'C', ')': 'x', sd: 'y' },
    base: { ...BASE, log10: 'base:2' },
  },
}
