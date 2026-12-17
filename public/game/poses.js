// Pose coordinates are (x,height). Angles in degrees rotate clockwise.
// pelvis, spine tilt, rear ankle, lead ankle, grip, blade, free wrist,
// rear & lead shoe pitch, head pitch, shoulder twist.
const clamp = x => Math.min(1, Math.max(0, x))
const smooth = x => clamp(x) ** 2 * (3 - 2 * clamp(x))
const sin = Math.sin
export const rad = Math.PI / 180

function blend(a, b, t) {
  const out = Array(16)
  for (let i=0; i<16; i++) out[i] = (a[i] || 0)*(1-t) + (b[i] || 0)*t
  return out
}
function approach(a,b,t) {
  const out=blend(a,b,smooth(t))
  let r=(b[9]-a[9])%360
  if (r>180) r-=360
  if (r< -180) r+=360
  out[9]=a[9]+r*smooth(t)
  return out
}
const low  = [-9,44,37, -49,8,47,8, 58,68,-31, 24,94, 24,0,9,10]
const dead = [0,20,0, -10,-68,-9,-81, -6,-28,91, 9,5, 68,16,-7,4]
const fall = [-8,70,-24, -23,23,48,30, 21,71,16, 5,140, -8,-31,-32,-5]
const turn = [-4,51,70, -5,66,21,79, 45,63,143, 50,57, 48,78,56,4]
const squat= [-10,47,43, -47,8,46,8, 55,81,-20, 42,83, 24,0,25]
const drop = [-9,70,29, -51,8,49,8, 60,98,-16, 56,110, 14,0,14]

function ready(f, n) {
  const h=f.hero, breath=sin(n * .061 + h), drift=sin(n * .033 + h)
  const base=[
    [-7,90,12, -55,8,46,8, 48,118,-39, 68,141, 0,0,8],
    [-8,84,20, -64,8,53,8, 41,113,-32, 73,128, 9,0,5],
    [-6,88,16, -58,8,57,8, 49,129,-46, 70,141, 0,0,10],
    [-11,95,9, -49,8,37,8, 41,124,-58, 60,156, 0,0,6]
  ][h]
  if (f.weapon===1) base.splice(7,5,-27,86,158, 69,137)
  if (f.weapon===2) base.splice(7,5,32,115,-17, 66,126)
  if (f.weapon===3) base.splice(7,5,33,157,-158, 24,125)
  base[0]+=drift*2
  base[1]+=breath*1.7
  base[2]+=drift*1.5
  base[7]+=drift*2
  base[8]+=breath*2.7
  base[9]+=sin(n*.045)*2
  base[11]+=breath*2.5
  return base
}

// Each strike travels through wind-up, contact and follow-through. The
// active frame comes from combat, including weapon speed and combo changes.
const strikes={
  heavy:[
    [-23,91,-12,-59,8,38,12,-31,206,-154,5,192,0,-7,-13,-4],
    [26,74,42,-42,10,78,8,108,119,6,77,122,21,0,16,17],
    [29,59,48,-34,11,80,8,95,63,28,76,76,27,0,24,17],1],
  slash:[
    [-21,85,2,-63,8,41,8,-25,163,-132,37,149,3,0,-2,-18],
    [20,83,34,-47,10,73,8,108,122,4,80,128,18,0,9,18],
    [23,73,38,-41,10,76,8,75,84,43,60,110,23,0,17,18],1],
  backswing:[
    [-12,63,26,-64,8,56,8,21,66,45,54,102,12,0,10,5],
    [21,84,30,-45,10,71,8,107,114,-8,80,119,19,0,9,16],
    [14,94,17,-44,11,60,8,64,186,-106,56,163,19,0,-3,19],-1],
  thrust:[
    [-29,74,10,-71,8,36,8,-29,117,6,47,131,0,0,1,-17],
    [36,72,48,-35,12,86,8,130,128,0,91,122,29,0,6,17],
    [38,71,47,-31,12,83,8,127,126,-3,91,120,31,0,9,17],2],
  dive:[
    [-5,83,17,-43,43,58,76,-14,195,-133,41,160,29,0,1,1],
    [12,81,39,-53,33,56,55,101,103,23,83,122,34,13,16,16],
    [9,84,40,-47,32,56,39,72,72,52,61,98,34,18,18,15],1],
  kick:[
    [-5,97,-16,-34,8,34,81,-44,103,144,32,152,0,19,-9,-8],
    [19,105,-39,-18,8,130,144,-72,112,159,12,148,0,-9,-11,-16],
    [10,101,-30,-24,8,94,138,-60,111,153,16,153,0,5,-10,-15],3],
  fly:[
    [-11,90,-18,-47,52,44,83,-43,105,143,38,142,36,17,-6,-10],
    [20,89,-40,-49,48,135,70,-73,102,165,12,143,38,9,-9,-16],
    [13,88,-35,-49,35,111,61,-56,111,164,18,140,39,23,-6,-12],3],
  sweep:[
    [-14,50,28,-51,8,34,10,-19,63,163,48,85,13,0,17,-4],
    [18,35,-57,-36,8,134,25,-86,26,184,-4,91,26,4,-21,-16],
    [17,36,-44,-46,8,112,17,-83,30,184,9,89,19,14,-17,-16],3],
  throw:[
    [-15,90,-7,-51,8,45,8,-55,111,153,-8,187,0,0,1,-10],
    [16,86,26,-47,9,63,8,-26,97,163,114,139,15,0,10,12],
    [19,83,29,-43,11,66,8,-15,93,163,99,114,24,0,17,10],0],
  cast:[
    [-28,69,9,-70,8,30,8,-56,108,149,20,132,4,0,-5,-16],
    [22,74,32,-45,11,72,8,-12,84,164,118,136,21,0,8,15],
    [22,76,30,-43,11,71,8,-12,85,165,105,129,20,0,7,13],0]
}

export function pose(f, frame) {
  const a=f.action, w=f.weapon, n=f.t || 0
  const p=clamp(n/Math.max(1,f.duration-1))
  const forward=(f.vx*f.dir<0 ? -1 : 1)
  const idle=ready(f,frame)
  let pose=idle, spin=0, tuck=0, single=w===1
  let edge=0, trace=0
  const active=f.active || 1
  const anticipation=n/active
  const after=(n-active)/Math.max(1,f.duration-1-active)
  const second=a==='slash' && f.chain===2
  const strike=strikes[second?'backswing':a]
  switch(a) {
    case 'walk': {
      const t=n * .27 * forward, q=sin(t), lift=sin(t*2)
      const gait=idle.slice()
      gait[0]+=q*3
      gait[1]-=5 + lift*3
      gait[2]+=forward*7 + q*2
      gait[3]+=q*18 + 5; gait[4]+=Math.max(0,Math.cos(t))*15
      gait[5]-=q*18 + 3; gait[6]+=Math.max(0,-Math.cos(t))*16
      gait[7]+=forward*6-q*5; gait[8]-=5+lift*3
      gait[9]+=q*6; gait[10]+=q*6; gait[11]-=5+lift*4
      gait[12]+=Math.max(0,Math.cos(t))*21
      gait[13]=Math.max(0,-Math.cos(t))*17
      gait[15]=q*10
      pose=blend(idle,gait,smooth((n+1)/4))
      break
    }
    case 'crouch':
      pose=approach(idle,low,(n+1)/5)
      pose[1]+=sin(frame*.08); break
    case 'block': {
      single=false
      const high=[-17,78,19, -60,8,43,8, 46,110,-75, 38,136, 8,0,14,9]
      const guard=f.low ? [-14,42,38,-56,8,50,8,57,68,-77,44,92,16,0,20,11]:high
      pose=approach(f.low?low:idle,guard,(n+2)/4)
      pose[0]-=sin(frame*.14); break
    }
    case 'roll': {
      tuck=smooth(Math.min(p,1-p)*4.2)
      const fold=approach(squat,turn,tuck)
      pose=approach(idle,fold,Math.min(p,1-p)*8)
      spin=forward*360*smooth((p-.07)/.86)
      break
    }
    case 'jump':
    case 'flip': {
      tuck=a==='flip'?smooth(Math.min(p,1-p)*3):0
      const leap=[-4,83,17,-56,43,60,78,-16,111,149,58,139,49,9,12,13]
      const curl=[1,83,51,-25,93,15,111,45,104,144,61,97,48,42,32,3]
      pose=approach(drop,blend(leap,curl,tuck),Math.min(1,p*6,(1-p)*7))
      if (a==='flip') spin=forward*360*smooth((p-.04)/.92)
      single=true
      break
    }
    case 'land': pose=approach(drop,idle,p); break
    case 'frozen': pose=approach(idle,[-7,86,-1,-50,8,48,8,23,98,25,48,148,4,0,-12],.8); break
    case 'hit':
      single=true
      pose=approach([-11,82,-23,-58,8,50,14,-37,73,137,28,139,3,-8,-21,-8],idle,p)
      pose[0]-=Math.exp(-p*9)*7
      break
    case 'ko':
    case 'down': {
      const q=clamp(n/25)
      single=true
      spin=-90*smooth(q)
      pose=approach(fall,dead,q)
      pose[1]+=Math.sin(Math.PI*q)*8+Math.sin(clamp((n-25)/9)*Math.PI)*6
      break
    }
    case 'rise': {
      single=true
      const seat=[0,39,44, -30,3,47,25, 45,38,-20, 56,61, 13,7,16]
      spin=-90*(1-smooth(p*1.65))
      pose=p<.59?approach(dead,seat,p/.59):approach(seat,idle,(p-.59)/.41)
      break
    }
    case 'win': {
      single=true
      const salute=[-8,99,1,-45,8,32,8,22,208,-72, 26,130, 0,0,-10]
      const bow=[-7,97,6,-41,8,34,8,-23,102,144, 33,126, 0,0,24]
      pose=n<25 ? approach(idle,salute,n/25) : approach(salute,bow,(n-54)/28)
      pose[1]+=sin(frame*.061)*1.6
      break
    }
    default:
      if (strike) {
        const [pull,target,finish,trail]=strike
        edge=trail
        if(trail===0||trail===3||(a==='thrust'&&w!==2))single=true
        const wind=['cast','heavy'].includes(a) ? .73 : .51
        if (anticipation<wind) pose=approach(idle,pull,anticipation/wind)
        else if (after<0) pose=approach(pull,target,(anticipation-wind)/(1-wind))
        else if (after<.29) pose=approach(target,finish,after/.29)
        else pose=approach(finish,idle,(after-.29)/.71)
        trace=smooth((anticipation-wind)/(1-wind))*(1-smooth((after-.07)/.35))
      }
  }
  return {pose,spin,tuck,single,edge,trace,knee:edge===3,second}
}
