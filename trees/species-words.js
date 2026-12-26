/* What the page says about each species: how it came out, and what the space or the numbers cannot do. Written by hand after looking at the grown trees. */
'use strict';
const SAP = 'Water moves through all wood here as in broadleaf wood. Conifer wood carries about a fifth as much (Maherali and others 2004), so this tree has water too easily. ';
module.exports = {
  'Douglas fir': { verdict: 'One of the best: size, cone, needles and wood all fit.', gap: SAP + 'Its needles sit in tufts at the branch ends, because side twigs are few. A real one is much fuller.' },
  'Western red cedar': { verdict: 'A good cone with leafy sprays, a little small and narrow.', gap: 'The smallest leaf in this space is 0.2 cm². A cedar scale is 3 to 20 times smaller, so its leaf cannot fit. ' + SAP + 'Sprays stay round here, not flat, and the nodding top is missing.' },
  'Mountain hemlock': { verdict: 'A slender small cone that fits.', gap: 'There is no snow, frost or short summer here, so nothing in this world makes it slow. Its genes do. ' + SAP + 'Its branch ends turn up; real ones droop a little.' },
  'Red oak': { verdict: 'The numbers fit, the look only partly: a round crown on spreading branches, but with long upright twigs an oak does not have.', gap: 'Oak branches fork and bend as they age. An earlier oak met every number and hung like a willow, so measurements alone do not make an oak. Lobed leaves cannot grow here.' },
  'Silver birch': { verdict: 'Right size, trunk, leaves and wood. The crown is too much like a cone, and a bit tall.', gap: 'Its fine hanging twigs are missing. The measured trees stood in a sparse stand, not alone.' },
  'Weeping willow': { verdict: 'It weeps, on a trunk of the right size. The crown is a bit narrow and the wood a bit heavy.', gap: 'Real willows spread wider on light wood. The search did not find light wood that holds such wide branches. The long hanging curtains are thinner than real ones.' },
  'Coconut palm': { verdict: 'Fits every number: one bare trunk, and fronds that arch over and later fall whole.', gap: 'A real palm trunk never thickens after it has risen; this one adds rings like any tree. It has fewer fronds than the 20 to 40 of a real one, and no coconuts. Its wood density was not found, so it is not compared.' }
};
