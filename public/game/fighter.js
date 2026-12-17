import { pose, rad } from './poses.js'
import { ink, iron, ridge, gilt, edge, colors, fill, stroke, line, dot, glow } from './ink.js'
import { drawEffects, drawCharge, drawFreeze, drawTrail } from './ink-effects.js'
export { drawEffects }

const { sin, cos, hypot, atan2, max, min, sqrt } = Math
const muted='#46525b', alloy='#b9ccce', bone='#cfc8ad', black='#04060a'

// Inverse kinematics with a pole for the direction of the elbow or knee.
// Collapse the bend at full reach instead of snapping through extension.
function hinge(a,b,upper,lower,pole) {
  const x=b[0]-a[0],y=b[1]-a[1]
  const len=max(.01,hypot(x,y))
  const run=min(len,max(0,(upper*upper-lower*lower+len*len)/(2*len)))
  const height=sqrt(max(0,upper*upper-run*run))*pole
  return [a[0]+(x*run-y*height)/len, a[1]+(y*run+x*height)/len]
}
function link(c,a,b,width) {
  c.save()
  c.translate(...a)
  const dx=b[0]-a[0],dy=b[1]-a[1]
  c.rotate(atan2(dy,dx))
  c.scale(max(.1,hypot(dx,dy)/50),width)
}

// Draped hakama, tied shin guards and split-toed boots.
function leg(c,hero,team,hip,ankle,pitch,lead,extended,grounded) {
  const scale=[1,.82,1.19,.95][hero]
  const lit=lead?ridge:iron
  const joint=hinge(hip,ankle,53,51,extended?-.86:lead?-1:-.76)
  if(grounded)joint[1]=Math.min(joint[1],-11)
  link(c,hip,joint,scale)
  fill(c,ink,'M-11 -7 L-4 -16 Q14 -20 31 -15 L42 -16 L39 -13 L53 -10 L58 -4 L56 6 L47 9 L45 14 L34 13 L22 18 L23 15 Q8 21 -10 14 Z')
  fill(c,lit,'M-7 -4 L5 -15 L31 -12 L17 -11 L36 -4 Q16 -9 -7 -4 M3 13 L35 0 L19 10 L24 9 L16 14 M31 11 L47 2 L41 10')
  fill(c,iron,'M2 -14 L29 -15 L39 -12 L25 -12 L11 -13 M11 7 L45 -12 L37 -4 L30 -3')
  if (lead) {
    fill(c,muted,'M10 -17 L28 -16 L39 -13 L28 -14 M37 -12 L50 -10 L53 -7 L45 -9')
    stroke(c,gilt,.65,'M39 -12 Q43 -4 40 7')
  }
  c.restore()
  link(c,joint,ankle,scale)
  fill(c,black,'M-8 -3 L-1 -11 L11 -10 Q24 -8 35 -7 L48 -7 L55 -3 L55 5 L47 7 L37 7 L20 11 L6 11 L-5 7 Z')
  fill(c,lit,'M4 -9 L15 -8 L42 -6 L30 -4 L18 -2 L13 -5 L8 0 M15 5 L32 1 L22 6')
  stroke(c,hero===1?team.lo:lit,1.6,'M12 -8 L19 8 M21 -8 L15 8 M24 -7 L31 6 M33 -7 L27 7 M6 -9 L7 9 M39 -7 L40 6')
  if (hero===0 || hero===2) {
    fill(c,iron,'M-7 5 L-10 -5 L-2 -13 L8 -11 L11 -3 L4 6 Z M12 -11 L39 -7 L15 -1 Z')
    fill(c,lead?muted:ridge,'M-9 -4 L-3 -13 L8 -11 L1 -9 L0 -3 M13 -10 L37 -7 L20 -6')
    if (lead) dot(c,gilt,-2,-6,1.4)
  }
  if (lead) stroke(c,edge,.7,'M7 -10 L13 -10 M16 -9 L31 -7 M38 -7 L43 -7')
  c.restore()
  c.save()
  c.translate(...ankle)
  c.rotate(pitch*rad)
  c.scale(scale,1)
  fill(c,black,'M-7 -5 L6 -8 L11 -3 L19 0 Q24 2 21 6 L17 8 L6 8 L0 7 L-6 8 L-10 6 L-9 0 Z')
  if (lead) {
    fill(c,iron,'M-6 -3 L6 -7 L13 -2 L5 2 L1 5 L-6 5 M12 2 L18 1 L21 3 L19 5')
    stroke(c,muted,1,'M7 -6 L3 2 M12 -2 L9 3 M16 0 L20 1')
    line(c,gilt,.8,-7,4,0,5,12,5)
  }
  c.restore()
}

function arm(c,h,team,shoulder,wrist,near,reach) {
  const width=[1,.81,1.26,.94][h]
  const bend=hinge(shoulder,wrist,36,33,1)
  const shade=near?ridge:iron
  link(c,shoulder,bend,width)
  fill(c,black,'M-9 -5 L-3 -13 Q13 -16 29 -12 L34 -11 L38 -8 L49 -8 L56 -2 L54 6 L47 8 L35 9 L26 13 L21 11 L8 14 L-6 11 Z')
  fill(c,shade,'M12 -12 Q31 -13 38 -7 L27 -7 L13 -3 L22 -9 M17 9 L35 2 L29 7 L28 9')
  if (near) {
    stroke(c,muted,1,'M31 -11 L41 -6 M40 -7 L38 3')
    stroke(c,team.lo,2.4,'M32 -10 L36 8 M38 -8 L30 8')
  }
  c.restore()
  link(c,bend,wrist,width)
  fill(c,ink,'M-6 3 Q-7 -7 0 -8 L9 -10 L26 -9 L48 -6 L51 -4 L51 6 L38 6 L22 9 L6 9 Z')
  fill(c,shade,'M9 -9 L29 -7 L44 -5 L12 1 M13 5 L26 4 L16 8')
  stroke(c,shade,2,'M2 -8 L3 7 M9 -8 L8 7 M39 -6 L39 6')
  if (near) {
    fill(c,iron,'M12 -9 L42 -6 L32 3 L14 5 Z')
    fill(c,muted,'M12 -9 L41 -6 L22 -5 L16 0 M15 4 L32 2 L23 4')
    stroke(c,gilt,.95,'M14 -8 L17 4 L32 1 M36 -6 L33 -1')
    stroke(c,edge,.8,'M16 -8 L30 -8 M42 -5 L46 -5')
    dot(c,gilt,20,-2,1.25)
  }
  c.restore()
  if (reach) {
    c.save()
    c.translate(...wrist)
    fill(c,iron,'M-8 -6 L-2 -8 L0 -16 L3 -16 L4 -10 L9 -20 L11 -18 L9 -10 L13 -16 L15 -14 L13 -7 L17 -10 L17 -7 L12 2 L5 7 L-2 7 L-7 5 Z')
    stroke(c,edge,.78,'M-1 -8 L1 -15 M6 -14 L10 -19 M8 -4 L13 -10')
    c.restore()
  }
}
function fist(c,xy,rotation,team) {
  c.save()
  c.translate(...xy)
  c.rotate(rotation)
  fill(c,black,'M-8 -2 L-5 -7 L1 -9 L7 -6 L8 1 L6 7 L0 9 L-7 6 Z')
  fill(c,ridge,'M-6 -3 L-3 -6 L2 -7 L6 -4 L4 3 L-3 5 L-6 3 Z')
  stroke(c,muted,1,'M-5 -3 L-3 -6 L2 -6 L6 -4 M0 -5 L-1 0 M4 -4 L3 0')
  line(c,team.lo,1.7,-6,1,-1,3,5,1)
  c.restore()
}

function torso(c,h,team) {
  const scale=[1,.83,1.23,.95][h]
  c.save()
  c.scale(scale,1)
  fill(c,ink,'M-13 9 L-21 -10 L-19 -22 L-27 -47 Q-30 -64 -10 -67 L-1 -72 L16 -67 L27 -59 L32 -48 L27 -35 L22 -30 L19 -11 L23 -3 L13 11 Z')
  fill(c,iron,'M-19 -53 L-6 -66 L13 -64 L26 -56 L29 -48 L23 -43 L19 -34 L11 -36 L18 -24 L6 -15 L-11 -19 L3 -22 L-13 -32 Z')
  fill(c,ridge,'M13 -64 L25 -56 L29 -48 L21 -51 L15 -45 L-3 -44 L7 -48 M-12 -27 L-2 -18 L10 -18 L-2 -13')
  stroke(c,muted,1.3,'M15 -65 L25 -58 L30 -49 L26 -44')
  fill(c,black,'M-19 -47 L0 -22 L23 -16 L-12 -56 M-24 -57 L20 -33 L15 -42')
  if (h===1) {
    fill(c,team.lo,'M18 -61 L15 -42 L-6 -16 L-13 -18 L11 -46 Z M-10 -61 L6 -38 L4 -31 L-15 -54 Z')
    stroke(c,gilt,1.1,'M17 -59 L14 -45 L-8 -15 M-9 -60 L5 -38')
  } else {
    stroke(c,black,4,'M-16 -42 Q10 -35 24 -41 M-19 -34 Q7 -28 21 -33 M-17 -26 Q4 -21 19 -25')
    stroke(c,ridge,1,'M-15 -40 Q4 -32 23 -39 M-13 -31 Q5 -26 21 -31 M-16 -23 Q2 -19 19 -23')
    stroke(c,gilt,.82,'M13 -45 L10 -39 L14 -30 L11 -22 M18 -44 L22 -40 L16 -32 L19 -24')
  }
  fill(c,ink,'M-21 -9 L-30 4 L-43 27 L-28 23 L-32 31 L-8 22 L4 24 L16 16 L29 20 L36 15 L20 -10 Z')
  fill(c,iron,'M-10 -4 L-31 22 L-22 19 L-25 23 L-5 13 L-11 20 L8 14 L11 -1 L24 12 L15 0 Z')
  if (h!==1) {
    fill(c,iron,'M-21 -7 L0 -2 L-5 13 L-14 28 L-39 21 L-28 5 Z M8 -4 L20 -8 L35 11 L20 20 Z')
    stroke(c,black,2.4,'M-25 0 L-4 5 M-31 8 L-8 15 M-34 15 L-11 22 M12 2 L25 -4 M17 8 L29 3')
    stroke(c,ridge,1.15,'M-25 2 L-4 7 M-31 10 L-8 17 M-34 17 L-11 24 M12 4 L25 -2 M17 10 L29 5')
    stroke(c,gilt,.8,'M-37 20 L-17 26 L-12 21 M20 17 L32 11')
  }
  fill(c,team.lo,'M-23 -17 Q-4 -12 22 -17 L24 -7 L15 0 L-14 -1 L-23 -8 Z')
  fill(c,team.main,'M-22 -15 L-11 -11 L19 -16 L-4 -9 L-16 -8 M-11 -5 L10 -8 L22 -14 L20 -7 L4 -4 Z')
  fill(c,black,'M3 -15 L16 -15 L17 -4 L10 0 L2 -4 Z')
  fill(c,gilt,'M5 -12 L11 -14 L15 -9 L11 -3 L5 -5 L12 -8 L9 -11 Z')
  c.restore()
}

function shoulder(c,hero,team,anchor,twist) {
  c.save()
  c.translate(...anchor)
  c.rotate(twist*.008)
  const width=[1,.75,1.28,1][hero]
  c.scale(width,width)
  if (hero===3) {
    fill(c,ink,'M-22 -7 L-7 -16 L9 -11 L20 -7 L9 10 L-3 19 L-1 12 L-19 24 L-12 15 L-28 18 L-20 8 L-34 10 Z')
    fill(c,ridge,'M-19 -8 L-1 -15 L9 -9 L-1 -4 L-22 6 L-11 -3 M1 -2 L13 -6 L-3 12 L4 3 M-6 3 L-24 15 L-15 5')
    stroke(c,gilt,1,'M-14 -7 L3 -10 L13 -6')
  } else {
    fill(c,black,'M-22 -7 L-11 -15 L1 -17 L12 -13 L18 -6 L14 3 L16 13 L5 18 L-13 18 L-26 13 L-22 7 L-25 3 Z')
    fill(c,ridge,'M-21 -7 L-10 -13 L2 -15 L12 -10 L15 -6 L1 -8 L-18 -3')
    fill(c,iron,'M-20 -2 L5 -7 L14 -3 L13 6 L15 11 L4 15 L-15 15 L-23 11 Z')
    stroke(c,black,2.4,'M-23 0 L-6 -4 L12 -4 M-23 6 L-9 3 L13 3 M-22 11 L-7 10 L13 8')
    stroke(c,muted,1,'M-22 2 L-7 -2 L13 -2 M-21 8 L-7 5 L13 5 M-23 13 L-8 12 L13 10')
    stroke(c,edge,.9,'M-19 -7 L-10 -12 L0 -14 L7 -12')
    stroke(c,gilt,.85,'M-22 -6 L-6 -10 L10 -9 M-20 14 L-5 16 L10 14')
    stroke(c,team.lo,2.3,'M-12 -7 L-13 13 M5 -9 L6 12')
    for(let i=0;i<3;i++) {
      dot(c,gilt,-12-i*.4,i*6-3,.9)
      dot(c,gilt,5+i*.4,i*6-5,.9)
    }
    if(hero===2) {
      fill(c,iron,'M-14 -11 L-24 -27 L-2 -14 L6 -29 L11 -9 Z')
      fill(c,muted,'M-24 -27 L-6 -15 L-14 -18 M6 -29 L9 -13 L5 -17')
    }
  }
  c.restore()
}
function ronin(c,t,n) {
  c.save()
  c.translate(-9,-16)
  c.rotate(sin(n*.09)*.09)
  fill(c,ink,'M-1 6 C-2 -2 -12 -3 -12 -9 C-18 -6 -16 2 -12 7 Q-22 0 -18 -8 Q-24 -2 -21 3 Q-28 -7 -16 -12 Q-9 -16 -6 -10 L0 -5 L8 -3 Z')
  fill(c,ridge,'M-16 -7 Q-11 -15 -3 -5 Q-11 -10 -16 -7 M-17 -2 L-12 5 L-17 1')
  stroke(c,gilt,1.3,'M-4 -1 L0 -5 M-3 1 L2 -4')
  c.restore()
  fill(c,ink,'M-11 17 L-16 5 L-19 10 L-17 0 L-23 4 L-17 -4 L-24 -2 L-14 -14 Q-11 -19 0 -19 L15 -18 L10 -15 Q20 -12 22 -6 L15 -10 L16 -4 L14 -3 L19 2 L17 7 L14 8 L14 16 L7 20 Z')
  fill(c,iron,'M-16 2 L-12 -11 L-5 -16 L9 -16 L1 -12 L-5 -13 L-10 -5 L-16 6 M-10 -3 L4 -13 L16 -9 L8 -10 L-3 -6')
  fill(c,muted,'M0 -17 Q12 -17 18 -10 L8 -14 L4 -13 M-5 -4 L3 -11 L10 -11 L0 -7')
  fill(c,iron,'M-6 3 L6 5 L16 0 L20 5 L16 10 L13 17 L6 18 L-2 12 Z')
  fill(c,ridge,'M-4 4 L6 7 L11 4 L6 10 L1 9 L4 14 L12 16 L6 17 L0 14 M11 5 L17 2 L20 5 L14 5')
  fill(c,gilt,'M4 8 L7 9 L9 14 M10 10 L13 10 L14 15 M14 7 L17 7 L15 12')
  stroke(c,edge,.85,'M4 6 L17 1 L19 4 M7 17 L12 16')
  dot(c,gilt,-3,7,1.15)
  fill(c,black,'M-14 -10 L5 -15 Q16 -13 21 -3 L12 -8 L4 -7 L-3 -2 L2 -9 M8 -12 Q1 -6 0 2 L-4 6 Q-5 -3 8 -12')
  stroke(c,iron,1.3,'M2 -17 Q16 -15 20 -3 M-1 -15 Q11 -11 9 -3 M8 -15 Q19 -9 16 2')
  eye(c,t,10,-2)
}
function eye(c,t,x,y){
  c.save()
  c.translate(x,y)
  glow(c,t.glow,0,0,7)
  fill(c,t.main,'M-7 -3 L5 -1 L3 1 L-1 2 Z')
  fill(c,'#fff5ce','M-4 -1.5 L4 -1 L1 1 Z')
  c.restore()
}
function kitsune(c,t) {
  fill(c,black,'M-11 16 Q-22 2 -15 -11 Q-9 -22 5 -19 L13 -14 L16 -1 L15 12 L7 18 Z M-13 0 L-20 8 L-16 -5 L-24 -3 L-15 -12 Z')
  fill(c,ridge,'M-17 1 Q-16 -13 -6 -16 L3 -15 L-7 -12 M-17 -5 L-6 -9 L-14 -4')
  fill(c,ink,'M-6 -10 L-8 -32 L5 -18 L12 -30 L15 -12 L18 -6 L17 -1 L23 6 L14 10 L11 17 L4 18 L-4 11 Z')
  fill(c,bone,'M-4 -9 L-7 -29 L5 -15 L11 -26 L13 -12 Q19 -5 16 -1 L21 6 L12 9 L10 16 L5 16 L-3 9 Z')
  fill(c,'#8e8773','M-6 -27 L-3 -10 L6 -5 L3 1 L6 15 L0 11 L-4 5 L-3 -10 M11 -24 L11 -15 L7 -13')
  fill(c,'#fff4d5','M4 -13 L11 -13 L16 -5 L11 -7 L7 -4 M15 0 L20 5 L13 5 L8 2')
  fill(c,t.lo,'M-5 -24 L3 -15 L-2 -12 Z M7 -12 L11 -8 L10 -4 M0 3 L7 6 L11 12 L6 9 Z')
  fill(c,black,'M-2 -7 L12 -2 L14 -5 L14 0 L9 2 L5 0 Z M17 5 L22 5 L20 7 L17 7 M8 10 L16 8 L11 12')
  fill(c,t.main,'M-3 -8 L6 -6 L10 -2 L6 -3 M-2 5 L3 9 L6 14 M9 -13 L13 -11 L12 -8')
  stroke(c,gilt,1.25,'M-8 -5 Q-14 -2 -13 4 Q-12 9 -6 8')
  dot(c,t.main,-8,8,2)
  eye(c,t,9,-1)
}
function oni(c,t) {
  fill(c,black,'M-15 17 L-18 6 L-24 8 L-21 0 L-27 -3 L-16 -10 L-17 -19 L-9 -16 L-5 -25 L0 -21 L8 -25 L10 -19 L19 -19 L15 -15 L21 -9 L18 -4 L23 2 L19 6 L19 17 L10 23 L-5 17 L-13 21 Z')
  fill(c,iron,'M-20 4 L-14 -12 L-4 -20 L7 -18 L16 -12 L16 -8 L3 -11 L-6 -1 L-12 -3 L-10 4 L-4 10 L-13 9 L-9 15 Z')
  fill(c,ridge,'M-12 -8 L-4 -17 L8 -17 L16 -12 L8 -13 L3 -8 M-13 2 L-7 6 L-8 9 L-15 8 M-5 9 L4 8 L4 16 L14 19 L6 21 L-4 16')
  fill(c,muted,'M2 -18 L12 -17 L15 -12 L8 -15 M2 -2 L13 1 L20 -3 L22 3 L13 5 L6 2 L8 5 L2 4')
  fill(c,ink,'M-6 -9 Q-27 -15 -32 -37 Q-18 -19 -3 -21 L9 -17 L8 -10 Z M11 -12 Q22 -19 24 -34 Q31 -22 20 -8 Z')
  fill(c,ridge,'M-7 -11 Q-25 -18 -30 -33 Q-18 -19 -5 -19 L6 -15 L5 -12 Z M13 -12 Q24 -20 24 -32 Q27 -19 19 -10 Z')
  fill(c,gilt,'M-8 -16 Q-21 -20 -30 -33 Q-20 -20 -7 -19 M15 -14 Q23 -20 24 -31 L23 -22 L20 -16 M-9 -20 L-4 -12 L0 -12 L-6 -19')
  fill(c,bone,'M-1 5 L5 7 L9 15 M11 5 L15 6 L16 10 M17 5 L20 5 L19 11 M6 16 L10 11 L11 17 M13 16 L15 11 L17 16')
  eye(c,t,11,-4)
}
function raven(c,t,n) {
  fill(c,ink,'M-16 11 L-14 -10 L14 -13 L16 -1 L29 14 L13 9 L10 17 L-1 20 Z')
  fill(c,ridge,'M2 4 L17 0 L29 14 L17 7 L11 8 M-7 2 L1 7 L-6 13 L-9 9')
  fill(c,gilt,'M9 3 L16 1 L27 12 L16 4 M5 5 L17 8 L12 10')
  eye(c,t,12,-2)
  c.save()
  c.translate(-2,-8)
  c.rotate(.06+sin(n*.045)*.022)
  fill(c,black,'M-45 0 L-34 -4 L-6 -19 L-5 -22 L4 -22 L7 -19 L38 -3 L44 -2 L41 1 L1 3 L-37 4 Z')
  fill(c,iron,'M-37 -2 L-5 -18 L5 -18 L38 -2 L19 0 L-10 0 Z')
  fill(c,ridge,'M-36 -2 L-9 -16 L-21 -5 L-23 -2 M-9 -2 L-4 -17 L-2 -2 Z M4 -17 L34 -3 L22 -2 L10 -11 L15 -3 L10 -3')
  stroke(c,gilt,.9,'M-39 0 L-16 1 L10 0 L41 -2 M-7 -18 L5 -18')
  stroke(c,muted,.9,'M-24 -3 L-8 -16 M-15 -2 L-5 -16 M3 -16 L7 -2 M5 -17 L27 -4')
  stroke(c,t.main,1.6,'M-16 -13 L-1 -11 L14 -14')
  c.restore()
  c.save()
  c.translate(-26,-6)
  c.rotate(.2+sin(n*.08)*.13)
  line(c,ink,1.7,0,0,1,18,0,27)
  dot(c,gilt,1,16,2)
  fill(c,t.main,'M0 19 L3 25 L-1 36 L-2 26 Z')
  c.restore()
}
function head(c,hero,team,center,pitch,n) {
  c.save()
  c.translate(...center)
  c.rotate(pitch*rad)
  if(hero===0)ronin(c,team,n)
  if(hero===1)kitsune(c,team)
  if(hero===2)oni(c,team)
  if(hero===3)raven(c,team,n)
  c.restore()
}

// Tapered fabric with its own travelling wave. The root is fixed to the
// anatomical anchor. Velocity lifts the tail without stretching the joint.
function streamer(c,root,len,width,drop,phase,speed,base,shade,rips) {
  const count=11
  const dx=[],dy=[],dw=[]
  for(let i=0;i<=count;i++) {
    const t=i/count
    dx[i]=root[0]-len*t
    dy[i]=root[1]+drop*t - sin(t*3.1)*(6+speed*.45)
      + (sin(phase-t*7)*9+sin(phase*1.41-t*11)*4)*t
    dw[i]=width*(1-.83*t)*(1+sin(phase-t*13)*.11)
  }
  c.beginPath()
  c.moveTo(dx[0],dy[0]-width)
  for(let i=1;i<=count;i++) c.lineTo(dx[i],dy[i]-dw[i])
  for(let i=count;i>=0;i--) {
    if(rips && i>=8)c.lineTo(dx[i]+6,dy[i]+dw[i]*.32)
    c.lineTo(dx[i],dy[i]+dw[i])
  }
  c.closePath()
  c.fillStyle=base; c.fill()
  c.beginPath()
  c.moveTo(dx[0],dy[0])
  for(let i=1;i<count;i++)c.lineTo(dx[i],dy[i]+dw[i]*cos(i*.9)*.58)
  for(let i=count-2;i>=0;i--)c.lineTo(dx[i],dy[i]-dw[i]*.78)
  c.fillStyle=shade; c.fill()
}
function mantle(c,h,t,neck,hip,n,speed,tuck) {
  const r=1-.78*tuck, v=min(14,speed)
  if(h===3) {
    c.save()
    c.translate(...neck)
    c.rotate(.12+sin(n*.075)*.043+v*.025)
    c.scale(r,r)
    fill(c,ink,'M-4 0 L-41 4 L-59 28 L-47 21 L-74 47 L-57 43 L-82 61 L-66 59 L-86 73 L-54 66 L-74 85 L-42 71 L-59 92 L-29 77 L-48 103 L-18 88 L-8 41 Z')
    fill(c,iron,'M-24 12 L-49 14 L-38 17 L-58 37 L-39 29 L-65 53 L-36 37 L-48 54 L-29 42 L-50 71 L-29 57 L-38 80 L-20 62 L-4 35 Z')
    fill(c,ridge,'M-43 16 L-37 14 L-54 29 M-34 25 L-52 36 L-40 25 M-54 50 L-39 38 L-44 46 M-37 61 L-30 47 L-43 60 M-20 55 L-26 60 L-29 71')
    stroke(c,muted,.8,'M-44 9 L-58 28 M-56 34 L-65 41 M-69 52 L-77 57 M-66 64 L-78 70')
    c.restore()
  }
  streamer(c,hip,(64+v*1.5)*r,5,(31-v)*r,n*.105+2,v,ink,iron,true)
  streamer(c,hip,(50+v)*r,3,(22-v)*r,n*.115+3,v,t.lo,t.main,true)
  const l=([103,58,74,89][h]+v*1.2)*r
  streamer(c,neck,l*.87,5,(22-v*1.2)*r,n*.12+1.6,v,t.lo,t.main,true)
  streamer(c,neck,l,8,(5-v*1.1)*r,n*.12,v,t.lo,t.main,true)
  streamer(c,neck,l*1.07,1.1,(4-v*.9)*r,n*.12+.18,v,t.main,t.bright,false)
}
function collar(c,team,neck,pitch,h) {
  c.save()
  c.translate(...neck); c.rotate(pitch)
  if(h===2)c.scale(1.22,1.1)
  fill(c,team.lo,'M-24 -6 L-15 -10 L-8 -8 L10 -2 L19 -4 L18 2 L20 5 L12 9 L-6 6 L-21 0 L-27 4 L-30 -3 Z')
  fill(c,team.main,'M-25 -6 L-14 -9 L-2 -4 L11 -1 L18 -3 L14 1 L4 1 L-6 -1 L-16 -5 L-11 0 L5 5 L-12 2 L-18 -2 L-25 -1 Z')
  fill(c,team.bright,'M-17 -9 L-9 -8 L-4 -5 L4 -3 L-5 -4 L-14 -7 M9 1 L18 -3 L17 0')
  c.restore()
}
const lengths=[98,53,142,111]
function weapon(c,w,t,origin,angle,scale=1) {
  c.save()
  c.translate(...origin); c.rotate(angle); c.scale(scale,1)
  if(w===2) {
    fill(c,black,'M-79 -1 L-74 -4 L102 -4 L116 -8 L142 0 L116 8 L102 4 L-74 4 Z')
    fill(c,ridge,'M-73 -2 L91 -2 L103 0 L-73 1 Z')
    fill(c,alloy,'M98 0 L114 -7 L141 0 L115 2 Z')
    fill(c,muted,'M100 0 L140 0 L115 6 Z')
    stroke(c,gilt,1.35,'M-68 -3 L-68 3 M-63 -3 L-63 3 M89 -4 L89 4 M92 -4 L92 4 M101 -4 L101 4')
    fill(c,t.lo,'M89 -4 L96 -3 L96 4 L90 4 L78 14 L82 8 L67 10 L83 1 Z')
    fill(c,t.main,'M87 3 L72 9 L82 3 L86 -3 L95 -4 L92 1 L82 7 Z')
  } else if (w===3) {
    fill(c,black,'M-36 -4 L7 -5 L8 -14 L13 -16 L18 -10 L106 -10 L112 -6 L97 12 L21 12 L14 16 L9 14 L8 5 L-36 4 Z')
    fill(c,iron,'M17 -8 L107 -8 L92 7 L17 7 Z')
    fill(c,muted,'M18 -9 L102 -9 L98 -6 L23 -6 L36 -4 L26 -3 L18 0 M22 3 L96 3 L93 10 L24 10')
    fill(c,alloy,'M20 6 L94 6 L111 -7 L96 10 L19 10 Z')
    fill(c,gilt,'M10 -12 L13 -13 L18 -5 L15 0 L19 5 L13 13 L10 12 L12 0 Z M19 0 L30 -3 L35 0 L30 3 Z M44 0 L49 -2 L55 0 L49 2 Z')
    stroke(c,t.main,1.6,'M23 0 L30 0 M58 0 L83 0')
    stroke(c,gilt,2,'M-32 -4 L-32 4 M-29 -4 L-29 4 M7 -4 L7 4')
  } else {
    c.save()
    if(w===1)c.scale(.54,.91)
    fill(c,black,'M-31 -4 L8 -4 L9 -10 L13 -11 L16 -5 Q64 -4 99 -12 Q96 -7 90 -4 Q52 5 16 4 L14 11 L9 10 L8 4 L-31 4 Z')
    fill(c,ridge,'M14 -3 Q59 -3 97 -11 Q80 -1 15 2 Z')
    fill(c,alloy,'M15 0 Q64 0 98 -11 Q95 -6 89 -5 Q60 2 15 3 Z')
    stroke(c,'#f1ffff',.95,'M24 2 Q64 0 85 -5')
    fill(c,gilt,'M9 -9 L12 -10 L16 -4 L20 -3 L20 2 L16 4 L13 10 L9 9 L12 2 L12 -3 Z M-31 -4 L-26 -4 L-26 4 L-31 4 Z')
    fill(c,t.lo,'M-26 -3 L8 -3 L8 3 L-26 3 Z')
    c.restore()
  }
  stroke(c,gilt,1.25,w===1?'M-14 -3 L-11 3 M-10 -3 L-7 3 M2 -3 L5 3':'M-25 -3 L-22 3 M-20 -3 L-17 3 M-15 -3 L-12 3 M-10 -3 L-7 3 M-5 -3 L-2 3 M0 -3 L3 3')
  c.restore()
}

export function drawFighter(c,f,side,frame,opts={}) {
  const h=f.hero, w=f.weapon, n=frame+side*35
  const team=colors[side]
  const anim=pose(f,n)
  const {pose:v,spin,tuck,single,edge:slash,trace}=anim
  const [x,y,tilt,bx,by,fx,fy,gx,gy,pitch,ox,oy,bp,fp,hp,twist=0]=v
  const lean=tilt*rad, angle=pitch*rad
  const offset=(u,z)=>[x+cos(lean)*u-sin(lean)*z,-y+sin(lean)*u+cos(lean)*z]
  const hip=[x,-y], neck=offset(1,-68), skull=offset(6,-84)
  const near=offset(-12+twist*.45,-55),far=offset(12-twist*.25,-55)
  const lead=[fx,-fy],back=[bx,-by]
  const grip=[gx,-gy]
  const gap = w===2?37:16
  const rear=[gx-cos(angle)*gap,-gy-sin(angle)*gap]
  const cast=f.action==='cast'||f.action==='throw'
  const highBlade=w===3 && cos(angle)<-.6 && gy>125
  const twoHands=!single
  const nearHand=twoHands?rear:grip
  const farHand=twoHands?grip:[ox,-oy]
  const speed=hypot(f.vx,f.vy)
  c.save()
  c.translate(f.x,-f.y); c.scale(f.dir,1)
  if ((tuck>0 || y<70 || f.action==='rise' || sin(angle)*lengths[w]>gy-19) && f.y<45) {
    c.beginPath(); c.rect(-430,-490,860,492+f.y); c.clip()
  }
  if(f.action==='roll' && tuck>0) {
    // Roll about the tucked torso. Its contact point travels from the
    // shoulder to the hip instead of letting the head pass through the floor.
    const [cx,cy]=offset(0,-39)
    const s=sin(spin*rad),cs=cos(spin*rad)
    const bottom=([u,v],r)=>s*(u-cx)+cs*(v-cy)+r
    const contact=max(bottom(skull,21),bottom(hip,19),bottom(near,18),bottom(far,16),
      bottom(back,12),bottom(lead,12),bottom(nearHand,9),bottom(farHand,9),
      bottom(hinge([x-7,-y],back,53,51,-.76),12),
      bottom(hinge([x+7,-y],lead,53,51,-1),12))
    c.translate(cx*(1-tuck),cy-(cy+contact)*tuck)
    c.rotate(spin*rad);c.translate(-cx,-cy)
  } else if(spin) {
    c.translate(x,-y); c.rotate(spin*rad); c.translate(-x,y)
  }
  const compact=1-.78*tuck
  if (trace>.001 && slash) {
    const tip=anim.knee ? [fx+17,-fy] : [gx+cos(angle)*lengths[w],-gy+sin(angle)*lengths[w]]
    drawTrail(c,f,anim,anim.knee?hip:offset(2,-50),tip,team,opts.lite)
  }
  mantle(c,h,team,neck,hip,n,speed,tuck)
  if(h===1) {
    const knot=[skull[0]-12,skull[1]-12]
    streamer(c,knot,(91+speed)*compact,10,(32-speed)*compact,n*.098,speed,ink,iron,true)
    streamer(c,knot,107*compact,4,(18-speed)*compact,n*.098+1,speed,black,iron,false)
    streamer(c,knot,93*compact,1,(14 -speed)*compact,n*.098+1.4,speed,iron,ridge,false)
    dot(c,team.lo,...knot,5); dot(c,gilt,...knot,2.4)
  }
  leg(c,h,team,[x-7,-y],back,bp,false,false,!spin&&!f.y)
  const reaching=cast && f.t>f.active*.55
  if(w===1 && !cast)weapon(c,1,team,farHand,(-39+sin(n*.06)*4)*rad,compact)
  if(highBlade)weapon(c,w,team,grip,angle,compact)
  arm(c,h,team,far,farHand,false,reaching)
  if(single && !reaching)fist(c,farHand,0,team)
  leg(c,h,team,[x+7,-y],lead,fp,true,anim.knee,!spin&&!f.y)
  c.save()
  c.translate(...hip); c.rotate(lean)
  torso(c,h,team)
  c.restore()
  head(c,h,team,skull,hp,n)
  collar(c,team,neck,lean,h)
  arm(c,h,team,near,nearHand,true,false)
  shoulder(c,h,team,near,twist)
  if(!highBlade)weapon(c,w,team,grip,angle,compact)
  if(twoHands)fist(c,grip,angle,team)
  fist(c,nearHand,angle,team)
  if(cast && f.t<=f.active)drawCharge(c,f,farHand,n,opts.lite)
  if(f.action==='frozen')drawFreeze(c,n,opts.lite)
  c.restore()
}
