// Stable pseudo-random colors from event UUIDs; no green hues or monthly cycle.
export function eventColors(events) {
  const used=new Set(), result=new Map();
  for(const event of [...events].sort((a,b)=>a.id.localeCompare(b.id))){
    let hash=2166136261;
    for(const c of event.id)hash=Math.imul(hash^c.charCodeAt(0),16777619)>>>0;
    let slot=hash%240;
    while(used.has(slot))slot++;
    used.add(slot);
    // Warm peach/yellow and cool blue/violet/rose, skipping green entirely.
    const position=slot%240;
    const hue=position<60?position:position+120;
    const light=88-Math.floor(slot/240)%5;
    result.set(event.id,`hsl(${hue} 65% ${light}%)`);
  }
  return result;
}
