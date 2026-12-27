/* Places V1: where you can go, and what differs there. No drawing in here. Map data is loaded only when a place is chosen.
   at: [x east, y up, z south] in m from the middle of the map. yaw: compass direction, degrees. pitch: radians. over: m above the bottom. low: put it on the deepest spot within so many m.
   set: what the sliders start at there. chl: tiny plants, mg of chlorophyll in 1 m^3 */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Sites = make(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
return {
  hawaii: { name: 'Kealakekua Bay, Hawaii', mapNote: 'Measured coast map almost everywhere; the southwest corner comes from a world map in 1.8 km cells.', short: 'Kealakekua Bay', note: 'Coral reef, falling away to 4,000 m', data: 'data/', near: 2.2, band: [-3500, -480, 2200], area: { near: [-2250, 2250, -2250, 2250], far: [-54000, 46000, -50000, 50000] }, look: { rock: [.085, .078, .075], coral: 1 },
    set: { chl: .08, wind: 4, from: 60, swell: .5, period: 11, sun: 52, az: 215 }, swellTo: 20, chlNote: '0.08 is the usual surface value at Station ALOHA, north of Oahu. No value was found for this coast.', hello: 'This is the sea as it really is. Now make it clear.',
    missing: 'Butterflyfish, parrotfish, eels, seagrass and most of the 145 fish per 100 m² counted in this bay: about a third are here. Hawaii has no kelp forest.', spots: [
      { id: 'reef', name: 'The reef', note: 'Kealakekua Bay, 8 m down: coral, yellow tangs, moving light', at: [66, -9.5, -309], yaw: 238, pitch: -.16 },
      { id: 'above', name: 'Above the bay', note: '170 m up: the moment the sea goes clear is best from here', at: [-700, 170, -50], yaw: 100, pitch: -.4 },
      { id: 'window', name: 'Under the surface, looking up', note: 'The sky squeezed into a circle, with a mirror round it', at: [70, -9, -265], yaw: 215, pitch: 1.05 },
      { id: 'edge', name: 'The drop-off', note: 'Where the bay falls away into the deep', at: [-480, -45, 420], yaw: 262, pitch: -.35 },
      { id: 'slope', name: '800 m down', note: 'In real water this is black: the lamp comes on by itself', at: [-2600, -985, 900], yaw: 80, pitch: -.1, over: 12 },
      { id: 'plain', name: 'The deep plain', note: 'About 4,000 m down, 29 km from shore', at: [-29000, -3900, 6000], yaw: 95, pitch: -.12, over: 10 },
      { id: 'high', name: 'High over the coast', note: '2.5 km up: Mauna Loa\'s slope, above and below the sea', at: [-7000, 2500, 5200], yaw: 60, pitch: -.42 }
    ] },
  challenger: { name: 'Challenger Deep, Mariana Trench', mapNote: 'Ship sonar inside the dashed square; its southern corner and all outside it come from a world map in 1.8 km cells.', short: 'the Challenger Deep', note: 'The deepest place known: about 10,930 m', data: 'data/challenger/', near: 60, band: [13900, -560, -1500], area: { near: [-46000, 46000, -46000, 46000], far: [-50000, 50000, -50000, 50000] }, look: { rock: [.13, .115, .095], mud: [.44, .37, .27], steep: [.006, .11, .06], coral: 0 },
    set: { chl: .05, wind: 6, from: 70, swell: 1, period: 9, sun: 20, az: 235 }, swellTo: 160, chlNote: 'No value was found for this spot. The open Pacific around it is among the poorest water known, under 0.1; 0.05 is a choice.', hello: 'There are 11 km of water below you. Now make it clear.',
    missing: 'No count was found for most trench animals, so a few are shown and marked. Baited cameras can\'t give numbers per area. Tube anemones, jellies, tiny shrimps and bacteria are left out, and between 700 and 6,000 m the open water looks empty here, which it is not.',
    deep: 'A real BlueROV2 is not built for this: it is rated for a few hundred meters at most and would be crushed far above this bottom. Here it is let down anyway. Only the camera makes sense at depth. The water is also 4 to 5% denser at the bottom, which this drone does not feel.', spots: [
      { id: 'top', name: 'At the surface', note: '11 km of water under you. Make it clear from here', at: [13900, -14, -1500], yaw: 215, pitch: -.95 },
      { id: 'east', name: 'The bottom, eastern pool', note: 'About 10,925 m down', at: [14150, -10920, -2340], yaw: 80, pitch: -.16, over: 1.8, low: 900 },
      { id: 'west', name: 'The bottom, western pool', note: 'The deepest spot on this map: 10,930 m', at: [-26680, -10920, 2050], yaw: 75, pitch: -.16, over: 1.8, low: 900 },
      { id: 'axis', name: 'Along the trench', note: 'Hanging 3 km over the floor. Black until you make it clear', at: [-30000, -7900, 2500], yaw: 78, pitch: -.3 },
      { id: 'wall', name: 'The deepest fish, 7,500 m down', note: 'On the north wall, where the snailfish live', at: [6000, -7490, -26450], yaw: 165, pitch: -.12, over: 3 },
      { id: 'south', name: 'The Pacific plate, going under', note: 'Ridges cracked open as the plate bends down', at: [0, -5200, 26000], yaw: 340, pitch: -.35, over: 1200 }
    ] },
  monterey: { name: 'Monterey Bay, California', mapNote: 'Coast map and ship sonar; a tenth, far out, comes from a world map in 1.8 km cells.', short: 'Monterey Bay', note: 'Kelp forest at the shore, a canyon 2 km deep outside', data: 'data/monterey/', near: 32, band: [-10300, -560, -8340], area: { near: [-2250, 2250, -2250, 2250], far: [-68000, 34000, -57000, 45000] }, look: { rock: [.12, .095, .085], mud: [.27, .25, .2], coral: 0, sand: [.5, .46, .37] },
    set: { chl: 1.5, wind: 5, from: 310, swell: 1, period: 12, sun: 48, az: 200 }, swellTo: 120, chlNote: 'Here it changes a lot: about 0.2 in winter, 1 to 3 and more when deep water wells up in spring and summer. 1.5 is a choice.', hello: 'Cold, green water, full of life. Now make it clear.',
    missing: 'Red urchins, anemones, sea lions, krill, sardines, grown squid and most of the hundreds of fish and seaweeds. Sunflower stars are left out on purpose: a disease wiped them out here after 2013. Only the 4.6 km wide map has kelp; farther along the coast it is missing.', spots: [
      { id: 'kelp', name: 'Kelp forest', note: 'Off Lovers Point, 12 m deep. Kelp from the bottom to the surface', at: [40, -8, -320], yaw: 300, pitch: .1, over: 3.5 },
      { id: 'point', name: 'Outer kelp forest', note: 'At Point Pinos, on the open coast', at: [-1240, -5, -1840], yaw: 250, pitch: .02 },
      { id: 'float', name: 'Between the otters', note: 'At the surface, half in, half out', at: [-60, .35, -260], yaw: 200, pitch: -.12 },
      { id: 'sand', name: 'Sand, 35 m deep', note: 'Where squid lay their eggs', at: [750, -33, -700], yaw: 60, pitch: -.3, over: 1.2 },
      { id: 'edge', name: 'Edge of the canyon', note: 'The bottom drops from 100 m to over 1,000 m', at: [-4200, -100, -15200], yaw: 340, pitch: -.3, over: 60 },
      { id: 'canyon', name: 'On the canyon floor', note: 'About 1,570 m down. Canyon walls on both sides', at: [-10300, -1560, -8340], yaw: 60, pitch: .05, over: 4, low: 400 },
      { id: 'over', name: 'Over the canyon', note: 'Near the surface. Make it clear and look down', at: [-7600, -25, -9500], yaw: 280, pitch: -.6 }
    ] },
  davidson: { name: 'Octopus Garden, Davidson Seamount', mapNote: 'Ship sonar over the mountain; the flat floor to the south and most of the area outside the dashed square come from a world map in 1.8 km cells.', short: 'Davidson Seamount', note: 'An old volcano under the sea, and thousands of octopuses on their eggs', data: 'data/davidson/', near: 30, band: [-2870, -560, 7500], area: { near: [-20000, 20000, -20000, 20000], far: [-50000, 50000, -50000, 50000] }, look: { rock: [.07, .062, .06], mud: [.36, .33, .27], steep: [.01, .12, .02], coral: 0 },
    set: { chl: .3, wind: 7, from: 320, swell: 2, period: 12, sun: 40, az: 215 }, swellTo: 130, chlNote: 'No value was found for this spot. Water off this coast is given as 0.5 to 2 near the bay and less farther out; 0.3 is a choice.', hello: 'A mountain 2,400 m tall stands below you, and its top is still 1,270 m down. Now make it clear.',
    missing: 'Where the octopuses sit is a guess: no source that could be opened gives the position. They are put on the only small, separate hill beside the mountain that fits the published depth (3,175 to 3,300 m; this one is 3,176 to 3,290 m). The warm springs, anemones, shrimps and snails among them are left out.', spots: [
      { id: 'top', name: 'Over the mountain', note: 'Near the surface. Make it clear and look down', at: [5200, -20, -15500], yaw: 235, pitch: -.32 },
      { id: 'garden', name: 'Octopus Garden', note: 'About 3,180 m down: 23 octopuses in every 100 m²', at: [-2895, -3170, 7535], yaw: 40, pitch: -.35, over: 1.3 },
      { id: 'hill', name: 'The hill from outside', note: 'Hanging 200 m over it', at: [-2300, -3000, 8600], yaw: 335, pitch: -.2 },
      { id: 'crest', name: 'Corals at the top', note: '1,270 m down, with bubblegum corals as tall as a person', at: [-320, -1274, -12280], yaw: 215, pitch: -.12, over: 2.2 },
      { id: 'side', name: 'The mountain from the side', note: '2,400 m down, looking along its flank', at: [9000, -2400, -2500], yaw: 296, pitch: .02 }
    ] }
};
});
