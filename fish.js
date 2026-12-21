import * as T from 'three'
import stock from './models/fish.json'
export const species=stock
const decode=(s,Type)=>new Type(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer)
const material=new T.MeshStandardMaterial({vertexColors:true,side:T.DoubleSide,roughness:.47,metalness:.12,flatShading:true})
export function createFish(type){
  const xyz=decode(type.xyz,Int16Array),indices=decode(type.tri,Uint16Array)
  const ids=decode(type.color,Uint8Array),palette=type.palette.map(hex=>new T.Color(hex))
  const pos=new Float32Array(indices.length*3),rgb=new Float32Array(pos.length)
  indices.forEach((k,i)=>{
    for(let j=0;j<3;j++)pos[i*3+j]=xyz[k*3+j]/10000
    palette[ids[Math.floor(i/3)]].toArray(rgb,i*3)
  })
  const geom=new T.BufferGeometry()
  geom.setAttribute('position',new T.BufferAttribute(pos,3))
  geom.setAttribute('color',new T.BufferAttribute(rgb,3))
  geom.computeVertexNormals()
  const mesh=new T.Mesh(geom,material)
  mesh.name=type.name
  mesh.visible=false
  return mesh
}
// Project the same triangles into a side view once per species.
export function portrait(mesh){
  const canvas=document.createElement('canvas')
  canvas.width=240;canvas.height=124
  const ctx=canvas.getContext('2d')
  const {position:p,color:c}=mesh.geometry.attributes
  mesh.geometry.computeBoundingBox()
  const bounds=mesh.geometry.boundingBox,center=bounds.getCenter(new T.Vector3())
  const scale=Math.min(228/(bounds.max.x-bounds.min.x),115/(bounds.max.y-bounds.min.y))
  const faces=[]
  for(let i=0;i<p.count;i+=3)faces.push(i)
  const depth=i=>p.getZ(i)+p.getZ(i+1)+p.getZ(i+2)
  faces.sort((a,b)=>depth(a)-depth(b))
  const tint=new T.Color()
  ctx.lineWidth=1.12
  for(const i of faces){
    ctx.fillStyle=ctx.strokeStyle=tint.fromBufferAttribute(c,i).getStyle()
    ctx.beginPath()
    for(let j=i;j<i+3;j++)ctx.lineTo(120+scale*(p.getX(j)-center.x),62-scale*(p.getY(j)-center.y))
    ctx.closePath()
    ctx.fill();ctx.stroke()
  }
  return canvas
}
const coastal=species.map((_,i)=>i).filter(i=>species[i].max<4)
export function rollFish(charge){
  if(charge<=.55&&Math.random()<.58)return coastal[Math.floor(Math.random()*coastal.length)]
  return Math.floor(Math.random()*species.length)
}
