/* Tests of climate.js against 20 real places. Their temperature and rain are typed in from memory. node terrain/tests/climate.js */
'use strict';
const { check, note } = require('./tools.js');
const K=require('../engine/climate.js');
// real places: name, lat, yearly mean, coldest, warmest, rain m, summer-rain share, known biome
const P=[['Manaus',-3,27,26,28,2.3,-.3,'1'],['Quinault WA',47.5,10,4.5,17,3.3,-.6,'7'],['Boston',42,10.9,-1.5,23,1.1,0,'5 6'],['Yakutsk',62,-8.8,-38,20,.24,.7,'9 10'],['Fairbanks',64.8,-2.3,-22,17,.29,.5,'9 10'],['Utqiagvik',71,-11,-25,5,.12,.4,'14'],['Cairo',30,22,14,28,.02,-.5,'15 0'],['Timbuktu',16.8,29,22,34,.18,.9,'15 12'],['Nairobi',-1.3,19,17,21,.9,0,'3 12 11 2'],['Darwin',-12.4,27.6,25,29.5,1.7,.8,'2 3'],['Athens',38,18.5,10,29,.4,-.7,'11'],['Omaha',41,11,-5,25.5,.78,.5,'13 12'],['Ulaanbaatar',48,-.4,-21,18,.27,.9,'13 14 16'],['Hilo',19.7,23.3,22,24.7,3.2,-.1,'1'],['Kyoto',35,16,4.6,28,1.5,.3,'4 5'],['Reno',39.5,12.6,2,25,.19,-.4,'16 15 12 13'],['Stockholm',59,7.5,-1.5,18.5,.55,.2,'5 6 8'],['London',51.5,11.3,5.5,19,.6,0,'5'],['Las Vegas',36,20.7,9,34,.106,-.2,'15'],['Kinshasa',-4,25.6,22.8,27,1.4,-.5,'2 1 3']];
let ok=0;for(const [n,lat,T,a,b,r,s,w] of P){const c=new K({latitude:lat,rain:r,rainSeason:s});c.sea=T;c.swing=(b-a)/2;const o=c.at(0,r,1.2),g=w.split(' ').includes(''+o.biome);ok+=g;check(`${n}: ${K.BIOMES[o.biome]}, frozen ${o.frozen}, thaw ${o.thaw.toFixed(1)} m`,g);const f=new K({latitude:lat});if(0)console.log(g?'ok ':'NO ',n.padEnd(12),K.BIOMES[o.biome].padEnd(30),'pet',o.pet.toFixed(2),'aet',o.aet.toFixed(2),'al',o.alpha.toFixed(2),'ai',o.dry.toFixed(2),'gdd5',o.gdd5|0,'frozen',o.frozen,'top',o.top.toFixed(1),'thaw',o.thaw.toFixed(2),'snow',o.snow.toFixed(2),K.region(o),'| latfit',f.sea.toFixed(1),'gap',o.gap.toExponential(0))}
let t=Date.now();new K({latitude:47}).table();note('table '+(Date.now()-t)+' ms')

// Rain = what evaporates + what runs off, and the seasons of ice melt
{ const k = new K({ latitude: 47 }), o = k.at(500, 1.1, 1); check('water balance off by ' + o.gap.toExponential(1), Math.abs(o.gap) < 1e-9); }
