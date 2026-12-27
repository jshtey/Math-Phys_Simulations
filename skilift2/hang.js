/* Worker: hangs a moved lift's rope until it is at rest, so the page does not stop for it. In: {id, o: lift options, y: ground heights every step m along the line, step}. Out: {id, rest} for FixedLift. */
importScripts('rope.js', 'lift.js', 'chairs.js');
onmessage = e => { const { id, o, y, step } = e.data; try { o.ground = Baker.sampled(y, step); const l = new Baker.FixedLift(o); postMessage({ id, rest: l.save() }); } catch (x) { postMessage({ id, why: x.message }); } };
