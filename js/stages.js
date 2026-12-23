'use strict';
/* ---------- Etappen ----------
   route beschreibt die Strecke vom Start bis ins Ziel, Einheit Meter und Grad:
     G120      Gerade, 120 m lang
     G120!     Gerade mit Sprungkuppe in der Mitte
     L60/75    Linkskurve um 60 Grad mit 75 m Radius, R = rechts
     ^4        angehängt: steigt auf dem Abschnitt um 4 m, ^-4 fällt
     asphalt   Belag ab hier: schotter, asphalt, matsch, schnee oder eis
   Die ersten 60 m liegen vor der Startlinie, die letzten 260 m sind Auslauf hinter dem Ziel */
const HW = 5.5,
  LIM = HW + 2.6,
  STEP = 4;
const SURF = {
  schotter: { grip: 2.7, v: 0.95 },
  asphalt: { grip: 5.2, v: 1 },
  matsch: { grip: 1.9, v: 0.86 },
  schnee: { grip: 2.1, v: 0.92 },
  eis: { grip: 1.25, v: 0.92 },
  rand: { grip: 2.1, v: 0.62 },
};
const STAGES = [
  {
    id: 'duenental',
    name: 'Dünental',
    info: 'Schnell und weit',
    tune: 's0',
    seed: 11,
    route: `schotter G200 L35/140 G90 R70/90^3 G130! L60/75 G60 R45/60^3 G140 asphalt R40/180 L75/110 G200^-4 R60/100
      schotter G100 R50/55 L95/70^4 G150! R80/60 G40 L70/65^-4 G120 R35/130 L45/90 asphalt G240 R50/120
      schotter L80/50 G90 R95/75^3 L60/85 G160! R45/70^-3 G130 L40/150 G420`,
    sky: ['#2f7fc4', '#6fb6dc', '#f6dca4'],
    fog: '#f0d3a0',
    hills: ['#d9a066', '#b9703f'],
    ground: '#e0ae66',
    ground2: '#c98a4a',
    rock: '#b0623a',
    amp: 26,
    mesa: 1,
    bright: 1,
    dust: [0.93, 0.76, 0.52],
    trees: ['kaktus', 'kaktus', 'akazie', 'fels', 'busch', 'busch'],
    density: 1,
    animal: 'kamel',
  },
  {
    id: 'kueste',
    name: 'Küstenstraße',
    info: 'Meerblick',
    tune: 's3',
    seed: 58,
    route: `asphalt G200^4 R30/120^4 L55/70 R70/55^3 L80/45 G110 R60/60 schotter G130! L45/60^3 R50/50 L60/70 G90^-4
      asphalt R50/100 L85/38^-2 R95/34 L60/60 G220 R40/90^5 L70/55 schotter R55/45 G120 L60/40^4 R60/75 G140!
      asphalt L50/80^-5 R85/45 L75/50^-4 G180 R45/110 L40/90 G120 R35/60 L45/55 R25/150 L30/120 G160 L50/60 R55/60 G420`,
    sky: ['#1f78c8', '#5fb4e4', '#d6eef2'],
    fog: '#bfe0ea',
    hills: ['#8fb0c4', '#2f86b4'],
    ground: '#a9a85a',
    ground2: '#c9b477',
    rock: '#c4a27c',
    amp: 20,
    mesa: 0,
    sea: -3,
    dust: [0.86, 0.78, 0.62],
    trees: ['zypresse', 'zypresse', 'palme', 'akazie', 'busch', 'busch', 'fels'],
    density: 1.1,
    animal: 'ziege',
    houses: 'villa',
  },
  {
    id: 'bayerwald',
    name: 'Bayerwald',
    info: 'Eng und matschig',
    tune: 's1',
    seed: 23,
    route: `schotter G180^2 R40/70 L65/50^3 G60 R80/42 matsch L55/60^3 G110 R35/90 schotter L75/38 G50 R90/36^4 L40/80 G150!
      L70/45^-3 R60/55 matsch G90 R45/40 L85/35^-3 G40 R70/45 L50/70 schotter G130^4 R55/50 L95/40 R60/38^3 G70 L45/60
      matsch R80/48 L65/42^-4 G120 schotter R50/75 G140! L70/50 R85/36 L60/45^-3 G80 R45/90 L55/60 G400`,
    sky: ['#4a7fae', '#93b8c4', '#dfe6cf'],
    fog: '#c3d3c0',
    hills: ['#5f8a78', '#3f6a55'],
    ground: '#5f9440',
    ground2: '#47762f',
    rock: '#77705c',
    amp: 15,
    mesa: 0,
    dust: [0.68, 0.6, 0.48],
    trees: ['tanne', 'tanne', 'tanne', 'fichte', 'fichte', 'birke', 'busch'],
    density: 2.3,
    animal: 'hirsch',
  },
  {
    id: 'alpenpass',
    name: 'Alpenpass',
    info: 'Kehren und Asphalt',
    tune: 's2',
    seed: 37,
    route: `asphalt G200^4 R35/90^3 L60/60^3 G80^4 R105/40^3 G110^6 L165/17^1 G150^9 R165/17^1 G150^9 L165/17^1 G140^8 R80/45
      schotter G130! R40/60 L70/50 G90^-2 R60/45^-3 L55/70 G140^-6 asphalt L60/55^-3 G100^-5 R165/17^-1 G130^-7
      L160/18^-1 G130^-7 R70/50^-2 schotter G110^-3 L45/65 R50/55 G140! L60/75^-3 R45/90 asphalt G180^-4 L35/110 R40/80 G420`,
    sky: ['#2a62b8', '#6ea6e0', '#e8d8e0'],
    fog: '#cfd4e6',
    hills: ['#8fa0c8', '#6076a4'],
    ground: '#74a848',
    ground2: '#578a3a',
    rock: '#8d8a92',
    amp: 34,
    mesa: 0,
    snow: 1,
    dust: [0.68, 0.6, 0.48],
    trees: ['fichte', 'fichte', 'tanne', 'fels', 'busch'],
    density: 1.2,
    animal: 'kuh',
    houses: 'haus',
  },
  {
    id: 'polarnacht',
    name: 'Polarnacht',
    info: 'Schnee und Eis',
    tune: 's4',
    seed: 71,
    route: `schnee G200 R35/130^3 L60/90 G120 R75/70 eis G70 schnee L50/65^4 G140! R40/110 L80/60 G90^-3 R60/80 eis L35/100
      schnee R50/55 G160 L95/45^4 G60 R90/50 L45/120 G180! R35/90^-4 eis G90 schnee L70/60 R80/48 G110^3 L55/75 G70 R65/42
      L85/55^-3 eis G80 schnee R50/100 G200! L40/80 R35/120 L30/150 G420`,
    sky: ['#0c1436', '#1d2f66', '#5a5f9c'],
    fog: '#5c6ea6',
    hills: ['#46558c', '#2f3d70'],
    ground: '#b9c8ea',
    ground2: '#9fb0dc',
    rock: '#5a6488',
    amp: 24,
    mesa: 0,
    snow: 1,
    night: 1,
    dust: [0.85, 0.9, 1],
    trees: ['schneetanne', 'schneetanne', 'schneetanne', 'schneetanne', 'fels'],
    density: 1.7,
    animal: 'hirsch',
    houses: 'haus',
  },
];
