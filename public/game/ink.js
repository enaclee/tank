// Cache static outlines and draw animated geometry separately.
const paths=new Map()
export const ink='#070a0f', iron='#131b24', ridge='#2c3941'
export const gilt='#ae905c', edge='#88989b'
export const colors=[
  {main:'#e63528',lo:'#761419',bright:'#ff8160',glow:'#ff4831',light:'#ffbe99'},
  {main:'#39d5ec',lo:'#11506c',bright:'#a5ffff',glow:'#52e7ff',light:'#c8faff'}
]
export const magic=[
  {main:'#ff5722',lo:'#cd170b',bright:'#ffdf77',glow:'#ff570d',light:'#fff2b0'},
  {main:'#39d3ff',lo:'#276cdd',bright:'#bdffff',glow:'#27ccff',light:'#e6ffff'},
  {main:'#b385ff',lo:'#633cde',bright:'#f6ceff',glow:'#9b52ff',light:'#fef0ff'}
]
function cached(d) {
  let path=paths.get(d)
  if (!path) {
    path=new Path2D(d)
    paths.set(d,path)
  }
  return path
}
export function fill(c,color,d) {
  c.fillStyle=color;c.fill(cached(d))
}
export function stroke(c,color,width,d) {
  c.lineWidth=width;c.strokeStyle=color;c.stroke(cached(d))
}
export function line(c,color,w,...pts) {
  c.beginPath();c.moveTo(pts[0],pts[1])
  for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
  c.lineWidth=w;c.strokeStyle=color;c.stroke()
}
export function shape(c,color,...pts) {
  c.beginPath();c.moveTo(pts[0],pts[1])
  for(let i=2;i<pts.length;i+=2)c.lineTo(pts[i],pts[i+1])
  c.fillStyle=color;c.fill()
}
export function dot(c,color,x,y,r) {
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
}
export function glow(c,color,x,y,r) {
  const g=c.createRadialGradient(x,y,0,x,y,r)
  g.addColorStop(0,color+'c0')
  g.addColorStop(.24,color+'72')
  g.addColorStop(1,color+'00')
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
}
