import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'

export const tau = Math.PI * 2
export const V = (x,y,z) => new T.Vector3(x,y,z)
let seed = 713
export function random(low = 0, high = 1) {
  seed = (Math.imul(seed,1664525) + 1013904223) >>> 0
  return low + (high - low) * seed / 4294967296
}
export const pick = list => list[Math.floor(random(0,list.length))]
export const finish = new T.MeshStandardMaterial({vertexColors:true, flatShading:true, roughness:0.86, side:T.DoubleSide})
const cube = new T.BoxGeometry()
const stone = new T.DodecahedronGeometry(1)
const tube = new T.CylinderGeometry(1,1,1,12)
const cone = new T.CylinderGeometry(0,1,1,9)

// Bake static parts into one draw call, including their local orientation and paint.
export function kit() {
  const parts = []
  function add(geometry, color, x,y,z, sx=1,sy=1,sz=1, rx=0,ry=0,rz=0) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry.clone()
    g.deleteAttribute('uv')
    g.deleteAttribute('normal')
    g.scale(sx,sy,sz).rotateX(rx).rotateZ(rz).rotateY(ry).translate(x,y,z)
    if(color !== null) {
      const paint = new T.Color(color)
      const colors = new Float32Array(g.attributes.position.count * 3)
      for(let i=0; i<colors.length; i+=3) paint.toArray(colors,i)
      g.setAttribute('color',new T.BufferAttribute(colors,3))
    }
    parts.push(g)
  }
  function beam(a,b,r,color) {
    const delta = b.clone().sub(a)
    const q = new T.Quaternion().setFromUnitVectors(V(0,1,0),delta.clone().normalize())
    const g = tube.clone().scale(r,delta.length(),r).applyQuaternion(q)
    add(g,color,(a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2)
  }
  function mesh() {
    const g = mergeGeometries(parts)
    g.computeVertexNormals()
    const m = new T.Mesh(g,finish)
    m.castShadow = m.receiveShadow = true
    parts.length = 0
    return m
  }
  return {add,beam,mesh,
    box:(...args)=>add(cube,...args),
    rock:(...args)=>add(stone,...args),
    cyl:(color,x,y,z,r,h,...rot)=>add(tube,color,x,y,z,r,h,r,...rot),
    cone:(color,x,y,z,r,h,...rot)=>add(cone,color,x,y,z,r,h,r,...rot)}
}
export function surface(){
  const points=[],colors=[]
  function tri(a,b,c,paint) {
    const color = new T.Color(paint)
    for(const p of [a,b,c]){
      points.push(p.x,p.y,p.z)
      colors.push(color.r,color.g,color.b)
    }
  }
  function geometry(){
    const g = new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(points,3))
    g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
    return g
  }
  return {tri,geometry}
}
