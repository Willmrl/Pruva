import {stockMarket} from './groceries.js'
import * as T from 'three'
import {finish,kit,V,surface,tau} from './mesh.js'
import ship from './models/market-ship.json'

function buildMarketShip(){
  const boat=new T.Group()
  const decode=(s,Type)=>new Type(Uint8Array.from(atob(s),c=>c.charCodeAt(0)).buffer)
  function geometryFor(name){
    const data=ship[name],xyz=decode(data.xyz,Int16Array),indices=decode(data.tri,Uint16Array)
    const colors=decode(data.color,Uint8Array),palette=data.palette.map(c=>new T.Color(c))
    const pos=new Float32Array(indices.length*3),rgb=new Float32Array(pos.length)
    indices.forEach((k,i)=>{
      for(let j=0;j<3;j++)pos[3*i+j]=xyz[3*k+j]/ship.scale
      palette[colors[Math.floor(i/3)]].toArray(rgb,3*i)
    })
    const geometry=new T.BufferGeometry()
    geometry.setAttribute('position',new T.BufferAttribute(pos,3))
    geometry.setAttribute('color',new T.BufferAttribute(rgb,3))
    geometry.computeVertexNormals()
    return geometry
  }
  function part(name,material=finish){
    const mesh=new T.Mesh(geometryFor(name),material)
    mesh.name=name
    mesh.castShadow=mesh.receiveShadow=name!=='glass'
    boat.add(mesh)
    return mesh
  }
  part('hull')
  const salon=finish.clone()
  // Keep the produce colors visible under the promenade even at dusk.
  salon.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <emissivemap_fragment>',
      'totalEmissiveRadiance += diffuseColor.rgb * vec3(.56,.49,.41);')
  }
  part('interior',salon)
  part('glass',new T.MeshStandardMaterial({vertexColors:true,transparent:true,opacity:.28,
    roughness:.14,metalness:.35,depthWrite:false,side:T.DoubleSide}))
  const radar=part('radar')
  radar.position.fromArray(ship.pivot)
  return {boat,shop:stockMarket(boat,geometryFor,salon),animate(t){radar.rotation.y=t*1.7}}
}

export function buildBoat(vesselId='fishing'){
  if(vesselId==='market')return buildMarketShip()
  let {add,box,cyl,rock,beam,mesh} = kit()
  const hull = surface()
  const navy = 0x11304b, red=0xe64622, cream=0xfff4d5, gold=0xffad21
  const steel=0x445465, rubber=0x162437, glass=0x174060, oak=0xba6634
  // Stations run from the pointed bow to the transom.
  const stations = [[-6.2,.04,.72],[-5.55,1.05,.54],[-4.45,1.76,.33],[-3,2.1,.14],[-1,2.22,0],[2.75,2.19,0],[4.55,2.02,.05],[5.28,1.63,.12],[5.46,1.12,.12]]
  function rim(h,s,flare){
    const edge = stations.map(([z,w,rise])=>V(w*s,h+rise*flare,z*s))
    return edge.concat(edge.map(p=>V(-p.x,p.y,p.z)).reverse())
  }
  const bands = [[-1.2,.71,0,red],[.18,.94,.1,red],[.29,.96,.26,cream],[.38,.97,.26,navy],[1.28,1,1,rubber],[1.5,1.025,1,cream],[1.62,1,1,navy],[1.67,.9,1,oak]]
  for (const [i,[h,s,f,paint]] of bands.entries()) {
    const lower=rim(h,s,f)
    const upper=i===bands.length-1?lower:rim(...bands[i+1])
    for(let j=0;j<lower.length;j++){
      const n=(j+1)%lower.length
      hull.tri(lower[j],lower[n],upper[j],paint)
      hull.tri(upper[j],lower[n],upper[n],paint)
      if(i===bands.length-1) hull.tri(lower[j],lower[n],V(0,1.67,0),oak)
    }
  }
  add(hull.geometry(),null,0,0,0)
  for(let i=-7;i<=7;i++) box(i%2?0xdb9454:0xe6a368,i*.225,1.735,1.37,.214,.055,i===7||i===-7?6.95:7.27)
  // Guard rails and black tyre fenders.
  for(const side of [-1,1]){
    for(let i=1;i<stations.length;i++){
      const p = rim(1.65,.97,1)[i]
      p.x *= side
      const top=p.clone().add(V(0,.68,0))
      beam(p,top,.037,cream)
      if(i>1){
        const prev=rim(1.65,.97,1)[i-1]
        prev.x *= side
        beam(prev.add(V(0,.68,0)),top,.043,cream)
        beam(prev.add(V(0,-.33,0)),top.clone().add(V(0,-.33,0)),.023,steel)
      }
    }
    for (const z of [-3.4,-1.4,1.6,3.75]){
      const x=(Math.abs(z)>3?2.13:2.29)*side
      add(new T.TorusGeometry(.42,.145,8,24),rubber,x,1.03,z,1,1,1,0,Math.PI/2)
      beam(V(x,1.46,z),V(x*.88,2,z),.035,oak)
    }
    for (const z of [-3,4.1]){
      cyl(navy,side*1.38,1.95,z,.14,.42)
      cyl(steel,side*1.38,2.16,z,.19,.08)
    }
    box(cream,side*1.7,2.07,.2,.23,.72,3.95)
  }
  beam(V(-1.1,2.45,5.3),V(1.1,2.45,5.3),.045,cream)
  cyl(navy,-1.04,2.1,2.88,.46,.65)
  for(let i=0;i<5;i++) cyl(0xd8b678,-1.04,1.9+i*.092,2.88,.51,.079)
  cyl(steel,-1.04,2.42,2.88,.59,.11)
  const boat=mesh()
  // The close deck camera can pass inside the wheelhouse.
  ;({add,box,cyl,rock,beam,mesh}=kit())
  // Engine housing, pilothouse and glazing.
  box(cream,0,2.44,-.46,3.32,1.52,4.68)
  box(red,0,3.18,-.46,3.45,.16,4.88)
  box(gold,0,3.47,-1.03,3.08,.48,3.2)
  box(navy,0,4.24,-1.03,3.1,1.28,3.18)
  for(let i=-1;i<=1;i++){
    for(const s of [-1,1]){
      box(glass,i*.98,4.23,-1.03+s*1.6,.845,1.02,.055)
      box(0x538ca6,i*.98,4.61,-1.03+s*1.634,.83,.21,.02)
      box(glass,1.56*s,4.23,-1.03+i, .04,1.02,.84)
      box(0x5298ad,1.59*s,4.61,-1.03+i, .04,.21,.84)
      cyl(navy,1.68*s,2.53,-1.7+i*1.1,.32,.11,0,0,Math.PI/2)
      cyl(0x497990,1.74*s,2.53,-1.7+i*1.1,.226,.03,0,0,Math.PI/2)
    }
  }
  box(cream,0,4.94,-1.03,3.72,.19,3.85)
  box(red,0,5.06,-1.03,3.6,.1,3.7)
  for (const s of [-1,1]){
    box(gold,s*1.53,4.24,-1.03,.115,1.35,.115)
    cyl(s<0?0xff2411:0x20ef8f,s*1.68,5.22,-.4,.12,.22)
    cyl(navy,s*1.68,5.36,-.4,.14,.07)
    for(let i=0;i<6;i++) box(steel,1.15*s,2.32+i*.107,1.9,.61,.052,.07)
  }
  box(navy,0,2.46,1.91,.97,1.46,.09)
  box(oak,0,2.46,1.99,.82,1.39,.06)
  cyl(steel,0,2.75,2.03,.285,.05,Math.PI/2)
  cyl(glass,0,2.75,2.07,.225,.05,Math.PI/2)
  box(gold,.29,2.3,2.07,.17,.05,.085)
  function lifeRing(x,y,z,r){
    for(let i=0;i<8;i++){
      const angle=i%2?.38:Math.PI/2-.38
      const start=Math.floor(i/2)*Math.PI/2+(i%2?Math.PI/2-.38:0)
      add(new T.TorusGeometry(r,r*.265,7,10,angle).rotateZ(start),i%2?cream:0xff4c16,x,y,z)
    }
  }
  lifeRing(-1.12,2.61,2.04,.43)
  lifeRing(1.12,2.61,2.04,.43)
  // Twin exhausts.
  for(const s of [-1,1]){
    cyl(navy,s*1.15,3.92,1.28,.29,1.52)
    cyl(red,s*1.15,4.48,1.28,.315,.38)
    cyl(rubber,s*1.15,4.85,1.28,.34,.39)
    cyl(0x080e16,s*1.15,5.06,1.28,.245,.04)
  }
  cyl(cream,0,6.41,-.87,.07,2.74)
  cyl(navy,0,5.42,-.87,.22,.55)
  box(cream,0,6.54,-.87,2.48,.09,.12)
  for (const s of [-1,1]){
    beam(V(0,5.65,-.87),V(.9*s,6.55,-.87),.033,cream)
    beam(V(1.2*s,6.5,-.87),V(1.2*s,7.07,-.87),.024,navy)
    beam(V(0,7.51,-.87),V(1.48*s,5.14,-2.43),.014,navy)
  }
  rock(gold,0,7.82,-.87,.14,.17,.14)
  const cabin=mesh()
  cabin.name='wheelhouse'
  boat.add(cabin)
  const radar = new T.Group()
  const scanner=kit()
  scanner.box(cream,0,0,0,1.65,.18,.32)
  scanner.cyl(navy,0,-.17,0,.14,.26)
  radar.add(scanner.mesh())
  radar.position.set(0,5.44,-2.13)
  cabin.add(radar)
  const flag = new T.Mesh(new T.PlaneGeometry(1.35,.73,15,3).translate(.675,0,0),
    new T.MeshStandardMaterial({color:0xff3016,side:T.DoubleSide}))
  flag.position.set(0,7.23,-.87)
  cabin.add(flag)
  function animate(t,speed){
    radar.rotation.y=t*1.7
    const pos=flag.geometry.attributes.position
    for(let i=0;i<pos.count;i++){
      const u=(i%16)/15
      pos.setXYZ(i,u*(1.22-speed*.035),(.5-Math.floor(i/16)/3)*.73+.06*u*Math.cos(t*6-u*5),u*(.38+speed*.05)+.22*u*Math.sin(u*8-t*8))
    }
    pos.needsUpdate=true
    flag.geometry.computeVertexNormals()
  }
  return {boat,animate}
}
