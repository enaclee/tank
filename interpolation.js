// Render-only snapshots: never modify authoritative simulation or collision results.
const lerp=(a,b,t)=>a+(b-a)*t;
const angle=(a,b,t)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
export function blend(a,b,t){if(!a||!b||a.round!==b.round||b.finished)return b;t=Math.max(0,Math.min(1,t));const tanks=b.tanks.map(v=>{const p=a.tanks.find(q=>q.id===v.id);return p&&p.alive&&v.alive?{...v,x:lerp(p.x,v.x,t),y:lerp(p.y,v.y,t),angle:angle(p.angle,v.angle,t)}:v;});const bullets=b.bullets.map(v=>{const p=a.bullets.find(q=>q.id===v.id);return p&&p.bounces===v.bounces?{...v,x:lerp(p.x,v.x,t),y:lerp(p.y,v.y,t)}:v;});return {...b,tanks,bullets,clock:lerp(a.clock,b.clock,t)};}
export class SnapshotBuffer{
 constructor(delay=100){this.delay=delay;this.frames=[];}
 clear(){this.frames=[];}
 push(state,frame,now){const last=this.frames.at(-1);if(last&&frame<=last.frame)return;if(last&&state.round!==last.state.round)this.clear();this.frames.push({state,frame,now});if(this.frames.length>12)this.frames.shift();}
 sample(now){const f=this.frames;if(!f.length)return null;const target=now-this.delay;while(f.length>2&&f[1].now<=target)f.shift();if(f.length===1||target<=f[0].now)return f[0].state;const a=f[0],b=f[1];return blend(a.state,b.state,(target-a.now)/Math.max(1,b.now-a.now));}
}
