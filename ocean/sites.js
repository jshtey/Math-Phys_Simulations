/* Places V1: where you can go, and what differs there. No drawing in here. Map data is loaded only when a place is chosen.
   at: [x east, y up, z south] in m from the middle of the map. yaw: compass direction, degrees. pitch: radians. over: m above the bottom. low: put it on the deepest spot within so many m.
   set: what the sliders start at there. chl: tiny plants, mg of chlorophyll in 1 m^3 */
(function (root, make) { if (typeof module === 'object' && module.exports) module.exports = make(); else root.Sites = make(); })(typeof self !== 'undefined' ? self : this, function () {
'use strict';
return {
  hawaii: { name: 'Kealakekua Bay, Hawaii', short: 'Kealakekua Bay', note: 'Coral reef, falling away to 4,000 m', data: 'data/', near: 2.2, band: [-3500, -480, 2200], area: { near: [-2250, 2250, -2250, 2250], far: [-54000, 46000, -50000, 50000] }, look: { rock: [.085, .078, .075], coral: 1 },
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
  challenger: { name: 'Challenger Deep, Mariana Trench', short: 'the Challenger Deep', note: 'The deepest place known: about 10,930 m', data: 'data/challenger/', near: 60, band: [13900, -560, -1500], area: { near: [-46000, 46000, -46000, 46000], far: [-50000, 50000, -50000, 50000] }, look: { rock: [.13, .115, .095], mud: [.44, .37, .27], steep: [.006, .11, .06], coral: 0 },
    set: { chl: .05, wind: 6, from: 70, swell: 1, period: 9, sun: 20, az: 235 }, swellTo: 160, chlNote: 'No value was found for this spot. The open Pacific around it is among the poorest water known, under 0.1; 0.05 is a choice.', hello: 'There are 11 km of water below you. Now make it clear.',
    missing: 'No count was found for most trench animals, so a few are shown and marked. Baited cameras can\'t give numbers per area. Tube anemones, jellies, tiny shrimps and bacteria are left out, and between 700 and 6,000 m the open water looks empty here, which it is not.',
    deep: 'A real BlueROV2 is not built for this: it is rated for a few hundred meters at most and would be crushed far above this bottom. Here it is let down anyway. Only the camera makes sense at depth. The water is also 4 to 5% denser at the bottom, which this drone does not feel.', spots: [
      { id: 'top', name: 'At the surface', note: '11 km of water under you. Make it clear from here', at: [13900, -14, -1500], yaw: 215, pitch: -.95 },
      { id: 'east', name: 'The bottom, eastern pool', note: 'About 10,925 m down', at: [14150, -10920, -2340], yaw: 80, pitch: -.16, over: 1.8, low: 900 },
      { id: 'west', name: 'The bottom, western pool', note: 'The deepest spot on this map: 10,930 m', at: [-26680, -10920, 2050], yaw: 75, pitch: -.16, over: 1.8, low: 900 },
      { id: 'axis', name: 'Along the trench', note: 'Hanging 3 km over the floor. Black until you make it clear', at: [-30000, -7900, 2500], yaw: 78, pitch: -.3 },
      { id: 'wall', name: 'The deepest fish, 7,500 m down', note: 'On the north wall, where the snailfish live', at: [6000, -7490, -26450], yaw: 165, pitch: -.12, over: 3 },
      { id: 'south', name: 'The Pacific plate, going under', note: 'Ridges cracked open as the plate bends down', at: [0, -5200, 26000], yaw: 340, pitch: -.35, over: 1200 }
    ] }
};
});
