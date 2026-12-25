/* Real animals, ready to release from the lab. Each one is a point in the same space of genes as every other creature, and lives by the same rules at the same prices.
   So a "lion" here is the creature of this model that is most like a lion, not a copy of one.
   PUBLISHED: kg, litter, gap and life, where the last column does not name them. They were read in extracts of the pages named, not in the papers themselves. Where a page gives a range or both sexes, the middle was taken.
   CHOSEN: everything the last column names, and all the traits after it, from how the animals are known to live. No published number was found for them in the units of this model. */
(function (root) {
  'use strict';
  const Eco = root.Eco || require('./world.js'), { GENES, NG } = Eco, YEAR = 365;
  // Moose and giraffes live mostly on leaves and twigs of trees. In forests and mixed worlds that feeds them here too. CHOSEN: 0.85 and 0.9 on the scale from grass to leaves
  // Hunters see 11 to 16 squares of 5 m. Real ones see much further, but looking has a price here. With the 6 or 7 squares of an ordinary creature they starved next to their prey.
  // name, group, kg, young in a litter, days between litters, longest life in years, [best temperature °C, ± °C], where the numbers come from, which of the four are chosen, other traits
  const ROWS = [
    ['Rabbit', 'Plant eaters', 1.6, 5, 60, 9.5, [12, 11], 'weight: Wikipedia; life: record of a wild one, Australian Mammalogy 2024', 'litter, gap', { speed: 1.1, leaves: 0.25, herd: 0.4, wary: 0.3, sight: 5, mark: 1 }],
    ['White-tailed deer', 'Plant eaters', 97, 2, 365, 20, [10, 14], 'BioKIDS; Animal Diversity Web', 'gap', { speed: 1.2, leaves: 0.65, herd: 0.4, wary: 0.8, sight: 6, mark: 1 }],
    ['Elk', 'Plant eaters', 275, 1, 365, 20, [4, 14], 'Wikipedia; BioKIDS', 'gap', { speed: 1.1, leaves: 0.4, herd: 0.7, wary: 0.6, sight: 6, fur: 0.5, mark: 2 }],
    ['Moose', 'Plant eaters', 370, 1, 365, 27, [-1, 14], 'worldspecies.org, from de Magalhães and Costa 2009', '', { speed: 1, leaves: 0.85, wary: 0.4, sight: 5, fur: 0.6, mark: 3 }],
    ['Bison', 'Plant eaters', 630, 1, 365, 33.5, [6, 16], 'worldspecies.org, from de Magalhães and Costa 2009', 'gap', { speed: 1, leaves: 0.05, herd: 0.9, wary: 0.3, sight: 5, fur: 0.6, mark: 6 }],
    ['Zebra', 'Plant eaters', 280, 1, 556, 38, [23, 11], 'AnAge, through eol.org', '', { speed: 1.2, leaves: 0.05, herd: 0.8, wary: 0.7, sight: 6, fur: 0.15, mark: 6 }],
    ['Giraffe', 'Plant eaters', 1555, 1, 750, 38, [24, 11], 'Animal Diversity Web; a 2011 paper on giraffe age', 'gap', { speed: 1, leaves: 0.9, herd: 0.5, wary: 0.5, sight: 9, fur: 0.1, mark: 4 }],
    ['African elephant', 'Plant eaters', 4800, 1, 1640, 65, [24, 12], 'AnAge, through eol.org and Add-my-Pet; Frontiers in Aging 2021', '', { speed: 1, leaves: 0.5, herd: 0.8, wary: 0.1, sight: 5, fur: 0, mark: 0 }],
    ['Camel', 'Plant eaters', 500, 1, 730, 28.4, [27, 15], 'San Diego Zoo; AnAge, through Add-my-Pet', '', { speed: 1, leaves: 0.7, herd: 0.6, wary: 0.4, sight: 6, saver: 0.8, fat: 0.9, mark: 2 }],
    ['Mountain goat', 'Plant eaters', 100, 1, 365, 21, [-2, 14], 'worldspecies.org, from de Magalhães and Costa 2009', 'gap', { speed: 0.9, leaves: 0.45, herd: 0.5, wary: 0.6, sight: 7, fur: 0.8, mark: 0 }],
    ['Kangaroo', 'Plant eaters', 60, 1, 243, 25, [22, 13], 'Animal Diversity Web; AnAge, through eol.org', 'weight', { speed: 1.4, leaves: 0.1, herd: 0.5, wary: 0.7, sight: 6, mark: 5 }],
    ['Lion', 'Big cats', 175, 2.75, 610, 27, [24, 11], 'Toronto Zoo; San Diego Zoo; AnAge, through Add-my-Pet', '', { diet: 0.5, speed: 1.3, herd: 0.6, wary: 0.1, sight: 12, fur: 0.15, mark: 0 }],
    ['Tiger', 'Big cats', 153, 2.65, 730, 26, [15, 16], 'San Diego Zoo; Animal Diversity Web', '', { diet: 0.5, speed: 1.3, wary: 0.1, sight: 12, fur: 0.35, mark: 6 }],
    ['Cheetah', 'Big cats', 52, 3.5, 517, 20.5, [24, 11], 'San Diego Zoo; AnAge, through Add-my-Pet', '', { diet: 0.5, speed: 2.8, wary: 0.5, sight: 16, fur: 0.15, mark: 1 }],
    ['Leopard', 'Big cats', 54, 2, 760, 27.3, [20, 15], 'San Diego Zoo; AnAge, through eol.org', '', { diet: 0.5, speed: 2, wary: 0.6, sight: 12, fur: 0.25, mark: 4 }],
    ['Jaguar', 'Big cats', 73, 2, 730, 26, [25, 11], 'Add-my-Pet; San Diego Zoo; IUCN Cat Specialist Group', 'gap', { diet: 0.5, speed: 1.1, wary: 0.2, sight: 11, fur: 0.15, mark: 4 }],
    ['Snow leopard', 'Big cats', 40, 2.5, 730, 22, [-2, 14], 'ZooAmnéville and other zoo pages', 'gap', { diet: 0.5, speed: 1.3, wary: 0.6, sight: 14, fur: 0.85, mark: 4 }],
    ['Cougar', 'Big cats', 62, 2.7, 730, 0, [11, 17], 'Animal Diversity Web', 'gap, life', { diet: 0.5, speed: 2, wary: 0.6, sight: 13, fur: 0.35, mark: 0 }],
    ['Wolf', 'Other hunters', 36, 6, 365, 13, [2, 17], 'San Diego Zoo; Animal Diversity Web (life in the wild)', 'gap', { diet: 0.48, speed: 2, herd: 0.7, wary: 0.4, sight: 14, fur: 0.65, mark: 3 }],
    ['Red fox', 'Other hunters', 6.5, 4.6, 365, 21.3, [8, 16], 'Animal Diversity Web; AnAge, through eol.org', 'gap', { diet: 0.46, speed: 2, wary: 0.8, sight: 11, fur: 0.5, mark: 1 }],
    ['Polar bear', 'Other hunters', 440, 2, 1095, 0, [-13, 16], 'San Diego Zoo; Nuremberg Zoo', 'life', { diet: 0.52, speed: 1.2, wary: 0.1, sight: 14, fur: 1, fat: 1.2, saver: 0.4, mark: 0 }],
    ['Grizzly bear', 'Eat both', 300, 2, 1095, 40, [5, 15], 'Animal Diversity Web; BioKIDS; AnAge, through eol.org', '', { diet: 0.25, speed: 1.1, wary: 0.1, sight: 5, fur: 0.6, fat: 1.1, saver: 0.6, leaves: 0.4, mark: 2 }],
    ['Wild boar', 'Eat both', 100, 5.5, 365, 27, [13, 14], 'BioKIDS; National Geographic; Wildlife Online', '', { diet: 0.18, speed: 1, herd: 0.6, wary: 0.5, sight: 4, fur: 0.4, leaves: 0.3, mark: 5 }],
    ['Raccoon', 'Eat both', 6, 4, 365, 20, [13, 13], 'BioKIDS; Animal Diversity Web', '', { diet: 0.24, speed: 0.9, wary: 0.6, sight: 5, fur: 0.45, leaves: 0.4, mark: 2 }]
  ];
  // CHOSEN: how much each one cares for its young, migrates, how pale its coat is (0 dark, 1 white), how deep it sleeps in winter, and its brain (0 is 2% of its resting energy, 1 is 12%). After how the animals are known to live, with no published number in the units of this model.
  const LIVES = { Rabbit: [.3, 0, .4, 0, .25], 'White-tailed deer': [.5, .15, .4, 0, .35], Elk: [.5, .6, .4, 0, .35], Moose: [.6, .2, .2, 0, .35], Bison: [.5, .7, .2, 0, .35], Zebra: [.5, .8, .5, 0, .35], Giraffe: [.5, .3, .6, 0, .35], 'African elephant': [.9, .6, .4, 0, .6], Camel: [.6, .5, .65, 0, .35], 'Mountain goat': [.5, .4, .95, 0, .35], Kangaroo: [.8, .2, .5, 0, .3], Lion: [.8, .1, .6, 0, .45], Tiger: [.8, .05, .45, 0, .45], Cheetah: [.7, .15, .6, 0, .4], Leopard: [.7, .05, .45, 0, .45], Jaguar: [.7, 0, .4, 0, .45], 'Snow leopard': [.7, .1, .85, 0, .45], Cougar: [.7, .1, .55, 0, .45], Wolf: [.8, .3, .5, 0, .5], 'Red fox': [.6, .05, .45, 0, .45], 'Polar bear': [.8, .4, 1, 0, .45], 'Grizzly bear': [.8, .1, .25, 1, .45], 'Wild boar': [.5, .05, .2, 0, .45], Raccoon: [.6, 0, .4, .35, .5] };
  /* MADE UP: how hostile each one is to people, from 0 to 1, after how it is known to behave. No published scale was found. That bison are dangerous is known: they have injured more people in Yellowstone than any other animal (US National Park Service).
     Real attacks are far rarer than here. */
  const HOSTILE = { Rabbit: 0.02, 'White-tailed deer': 0.06, Elk: 0.25, Moose: 0.4, Bison: 0.45, Zebra: 0.2, Giraffe: 0.12, 'African elephant': 0.45, Camel: 0.12, 'Mountain goat': 0.12, Kangaroo: 0.18, Lion: 0.55, Tiger: 0.6, Cheetah: 0.12, Leopard: 0.4, Jaguar: 0.35, 'Snow leopard': 0.08, Cougar: 0.25, Wolf: 0.3, 'Red fox': 0.03, 'Polar bear': 0.65, 'Grizzly bear': 0.55, 'Wild boar': 0.35, Raccoon: 0.06 };
  const at = k => GENES.findIndex(g => g.key === k), G = (lo, ratio, v) => Math.log(v / lo) / Math.log(ratio);
  function genesOf([, , kg, litter, gap, life, [best, half], , , t]) {
    const g = Eco.PLAIN.slice(), set = (k, v) => { const [a, b] = GENES[at(k)].reach; g[at(k)] = Math.round(1000 * Math.max(a, Math.min(b, v))) / 1000; };
    set('size', G(5, 60, kg)); set('speed', G(0.25, 16, t.speed)); set('sight', (t.sight - 1) / 9); set('diet', t.diet || 0.04); set('temp', (best + 15) / 45); set('range', (half - 4) / 12);
    /* CHOSEN: young here find their own food from the first day, so size at birth stands for the size when real young stop drinking milk. It is set so that a mother in good shape can afford a litter of the real size.
       A real newborn is much smaller: a lion's weighs about 1.3 kg. */
    set('young', G(0.02, 15, 0.25 / litter));
    set('gap', G(0.5, 4, gap / Eco.broodOf(kg))); set('life', life ? G(0.4, 6.25, life * YEAR / Eco.longest(kg)) : 0.5);
    set('wary', t.wary); set('herd', t.herd || 0); set('leaves', t.leaves === undefined ? 0.5 : t.leaves); set('fur', t.fur === undefined ? 0.252 : t.fur); set('fat', t.fat === undefined ? 0.5 : t.fat); set('saver', t.saver || 0); set('marker', (t.mark + 0.5) / 7);
    return g.concat(LIVES[arguments[0][0]]);
  }
  const LIST = ROWS.map(r => ({ name: r[0], group: r[1], kg: r[2], litter: r[3], gap: r[4], life: r[5], from: r[7], chosen: r[8], swims: r[0] === 'Polar bear' ? 687 : 0, hostile: HOSTILE[r[0]], genes: genesOf(r) }));
  const same = g => LIST.find(a => a.genes.every((v, k) => k >= g.length || v === g[k])) || null;
  // Puts them into the world under their own name. If that kind still lives here unchanged, the new ones join it.
  function release(w, a, n, x, y) {
    const s = w.release(a.genes, n, x, y, a.name); s.real = a.name; return s;
  }
  root.EcoAnimals = { LIST, GROUPS: ['Plant eaters', 'Big cats', 'Other hunters', 'Eat both'], same, release };
  if (typeof module !== 'undefined') module.exports = root.EcoAnimals;
})(typeof window !== 'undefined' ? window : globalThis);
