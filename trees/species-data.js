/* Published measurements of real species, for species-search.js and the page. No genes and no growth rules in here.
   wants: name of a measurement in species.js -> [low, high, note]. Sizes in m, areas in m2, shares 0 to 1, angles in degrees from straight up, wood in kg/m3, times in years.
   wide can also be a curve: { curve: [a, b, c, p], spread, note }: crown width = a + b D^p + c D^2 (D: trunk across at 1.3 m, in m), judged at the trunk the grown tree has.
   Where a page gives words and not numbers ("cone"), the number is CHOSEN, and the note says so. Leaf areas are worked out from published length and width. */
(function (root) {
  'use strict';
  const IN = 39.3701, FT = 0.3048, feet = (a, b, c = 0, p = 1) => [a * FT, b * FT * Math.pow(IN, p), c * FT * IN * IN, p];      // from feet of crown and inches of trunk
  const FVS = ['US Forest Service, Forest Vegetation Simulator, source code', 'https://github.com/USDAForestService/ForestVegetationSimulator'], TALLO = ['Tallo, 500,000 measured trees (Jucker and others 2022)', 'https://github.com/selva-lab-repo/TALLO'], WOODS = ['Global Wood Density Database (Zanne and others 2009), copy in the BIOMASS package', 'https://github.com/cran/BIOMASS'];
  const wiki = (t, n) => ['Wikipedia, ' + t.replace(/_/g, ' '), 'https://en.wikipedia.org/wiki/' + t, n], cone = { widest: [0, 0.35, '“Cone”; the number is mine'], top: [0, 0.4, '“Cone”; the number is mine'] };
  const DATA = [
    { name: 'Douglas fir', latin: 'Pseudotsuga menziesii', years: 30, wants: {
      height: [16, 30, 'Forest trees; in the open they are shorter'], trunk: [0.25, 0.5, 'Of trees this tall; no age known'], wide: { curve: feet(4.6366, 1.6078, -0.009625), spread: 0.2, note: 'In the open, for this trunk' }, base: [0, 0.2, 'Young trees in the open have branches near the ground'], ...cone, wood: [400, 453], leaf: [2e-5, 5e-5, 'Needle 20 to 35 mm long'], life: [4, 9, 'Needles over 4 years old are common'], area: [75, 260, 'Trunks of 20 to 38 cm'] },
      sources: [['Paine and Hann 1982, crown width of open-grown trees, equations in the allometric/models collection', 'https://github.com/allometric/models', 'crown width'], [...FVS, 'height at 30 years (King’s site curves)'], [...TALLO, 'height for trunk'], ['BAAD, biomass and allometry of 6,000 plants (Roeh and Maguire 1997)', 'https://github.com/dfalster/baad', 'leaf area'], [...WOODS, 'wood'], wiki('Pseudotsuga_menziesii_var._menziesii', 'needles, shape'), ['Needle age: PMC6516500', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC6516500/', 'seen only in search results']] },
    { name: 'Western red cedar', latin: 'Thuja plicata', years: 30, wants: {
      height: [12, 20, 'Nine measured trees with trunks of 20 to 30 cm; age not known'], trunk: [0.2, 0.3, 'The same trees'], wide: { curve: feet(5.2911 + 4.69, 1.0612, -0.0153), spread: 0.2, note: 'Forest trees with leaves to the ground, for this trunk' }, base: [0, 0.15, '“May reach the ground”'], ...cone, wood: [295, 325], leaf: [1e-6, 8e-6, 'Scales 1 to 4 mm long'] },
      sources: [[...FVS, 'crown width (Bechtold 2004)'], [...TALLO, 'height for trunk'], [...WOODS, 'wood'], wiki('Thuja_plicata', 'leaves, crown')] },
    { name: 'Mountain hemlock', latin: 'Tsuga mertensiana', years: 30, wants: {
      height: [3.5, 8.2, 'Poor to good mountain sites'], wide: { curve: feet(-0.3362 + 4.14, 0.7142), spread: 0.25, note: 'Forest trees with leaves to the ground, for this trunk' }, ...cone, wood: [400, 440], leaf: [7e-6, 3.75e-5, 'Needle 7 to 25 mm long'] },
      sources: [[...FVS, 'height at 30 years (Means), crown width (Bechtold 2004)'], [...WOODS, 'wood'], wiki('Tsuga_mertensiana', 'needles, “slender cone”')] },
    { name: 'Red oak', latin: 'Quercus rubra', years: 30, wants: {
      height: [10, 16, 'Forest trees 13 to 15 m; in the open they are shorter'], trunk: [0.2, 0.4, 'No age known; my range from forest trees'], wide: { curve: feet(2.85, 3.782, 0, 0.7968), spread: 0.2, note: 'In the open, for this trunk' }, widest: [0.25, 0.75, '“Round”; the number is mine'], top: [0.35, 0.9, '“Round-topped”; the number is mine'], angle: [70, 100, '“At right angles to the stem”'], wood: [530, 590], leaf: [0.006, 0.019, '13 to 25 cm long, lobed'], life: [0.4, 0.7, 'One summer'] },
      sources: [[...FVS, 'crown width in the open (Ek 1974), height at 30 years (Carmean)'], [...TALLO, 'trunk'], [...WOODS, 'wood'], wiki('Quercus_rubra', 'leaves, branches, crown')] },
    { name: 'Silver birch', latin: 'Betula pendula', years: 30, wants: {
      height: [17, 19.5, 'Three trees in a sparse stand, 28 years old'], trunk: [0.17, 0.24, 'The same trees'], wide: { curve: feet(3.639, 1.953), spread: 0.2, note: 'Paper birch in the open, for this trunk' }, base: [0, 0.32, 'The same trees; lower in the open'], wood: [500, 550], leaf: [5e-4, 2e-3, '3 to 7 cm long'], life: [0.4, 0.7, 'One summer'], area: [55, 105, 'The same trees'] },
      sources: [['BAAD, biomass and allometry of 6,000 plants (Ilomäki and others 2003)', 'https://github.com/dfalster/baad', 'height, trunk, bare trunk, leaf area'], [...FVS, 'crown width of paper birch (Ek 1974)'], [...WOODS, 'wood'], wiki('Betula_pendula', 'leaves')] },
    { name: 'Weeping willow', latin: 'Salix babylonica', years: 30, wants: {
      height: [9, 14, 'Usual size in parks'], trunk: [0.28, 0.4, 'Mixed city trees of 25 to 35 years'], wide: [9, 16, 'As wide as tall, or wider'], hang: [0.5, 1, '“Strongly hanging”; the number is mine'], wood: [400, 440], leaf: [1.5e-4, 2.2e-3, '4 to 16 cm long, narrow'], life: [0.4, 0.7, 'One summer'] },
      sources: [['University of Florida, IFAS, fact sheet ST576', 'https://edis.ifas.ufl.edu/publication/ST576', 'size; seen only in search results'], ['ProQuest 3211981751, city trees', '', 'trunk; seen only in search results, not willow alone'], [...WOODS, 'wood'], wiki('Salix_babylonica', 'leaves, hanging twigs')] },
    { name: 'Coconut palm', latin: 'Cocos nucifera', years: 30, wants: {
      height: [9, 16, '30 to 50 cm a year'], trunk: [0.3, 0.4], wide: [8, 10, 'My estimate from fronds of 4 to 6 m'], base: [0.55, 1, '“Rosette at the top”; the number is mine'], leaf: [2, 6, 'Frond of 4 to 6 m; area is my estimate'], life: [1.5, 3, 'From fronds made each year'] },
      sources: [wiki('Coconut', 'fronds, greatest height'), ['Kew, Plants of the World Online, and grower pages', 'https://powo.science.kew.org/', 'growth, trunk; seen only in search results']] }
  ];
  if (typeof module !== 'undefined' && module.exports) module.exports = DATA; else root.TREE_SPECIES_DATA = DATA;
})(typeof self !== 'undefined' ? self : globalThis);
