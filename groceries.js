import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import ship from './models/market-ship.json'
import {el,toast} from './hud.js'

const key='pruva.groceries.v1'
const collected=new Set()
let pickupHandler=null,inventoryHandler=null
try{
  const ids=JSON.parse(localStorage.getItem(key))
  if(Array.isArray(ids))for(const id of ids){
    if(Number.isInteger(id)&&id>=0&&id<ship.stock.length)collected.add(id)
  }
}catch{}

export function collectedCounts(){
  const counts=new Map()
  for(const id of collected){
    const code=ship.stock[id][0]
    counts.set(code,(counts.get(code)||0)+1)
  }
  return counts
}
export function setPickupHandler(fn){pickupHandler=fn}
export function setInventoryHandler(fn){inventoryHandler=fn}

function updateInventory(){
  if(inventoryHandler)return
  const counts=collectedCounts()
  const list=el('groceries')
  el('itemCount').textContent=collected.size
  list.replaceChildren()
  if(!counts.size)list.textContent='Markette bir ürüne bak ve E ile al.'
  for(const [code,count] of counts){
    const [name,,color]=ship.products[code]
    const row=document.createElement('div'),n=document.createElement('b')
    row.style.setProperty('--item',hex(color))
    n.textContent='× '+count
    row.append(name,n)
    list.append(row)
  }
}

export function inventory(open){
  if(inventoryHandler)return inventoryHandler(open)
  const panel=el('inventory')
  if(open===undefined)open=panel.hidden
  panel.hidden=!open
  el('pack').setAttribute('aria-expanded',String(open))
  if(open){
    el('bag').hidden=true
    el('bagButton').setAttribute('aria-expanded','false')
    updateInventory()
  }
}
export function initInventory(){
  if(inventoryHandler)return
  el('pack').onclick=()=>inventory()
  updateInventory()
}

function hex(c){return '#'+c.toString(16).padStart(6,'0')}
function sheet(w,h){
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  const ctx=c.getContext('2d')
  ctx.textAlign='center'
  ctx.textBaseline='middle'
  return ctx
}
function texture(ctx){
  const map=new T.CanvasTexture(ctx.canvas)
  map.colorSpace=T.SRGBColorSpace
  map.anisotropy=4
  return map
}

// A single atlas for both sides of the hull, suspended signs and shelf headers.
function signage(boat){
  const rows=16,cols=Math.ceil(ship.signs.length/rows)
  const ctx=sheet(cols*512,rows*128)
  const planes=ship.signs.map(([title,x,y,z,w,h,angle,color],i)=>{
    const col=Math.floor(i/rows),row=i%rows
    ctx.save()
    ctx.translate(col*512,row*128)
    ctx.fillStyle=hex(color)
    ctx.fillRect(0,0,512,128)
    ctx.fillStyle='#fff6de'
    ctx.scale(4*h/w,1)
    ctx.font='900 86px Segoe UI, sans-serif'
    ctx.fillText(title,64*w/h,60,116*w/h)
    ctx.restore()
    const g=new T.PlaneGeometry(w,h).rotateY(angle*Math.PI/180).translate(x,y,z)
    const uv=g.attributes.uv
    for(let j=0;j<uv.count;j++)uv.setXY(j,(col+.01+.98*uv.getX(j))/cols,
      1-(row+.97-.94*uv.getY(j))/rows)
    return g
  })
  boat.add(new T.Mesh(mergeGeometries(planes),new T.MeshBasicMaterial({map:texture(ctx)})))
}

function packageMap(geometry,title,paint){
  const ctx=sheet(256,256)
  ctx.fillStyle='white'
  ctx.fillRect(0,0,256,256)
  ctx.fillStyle='#ffcd68'
  ctx.fillRect(0,19,256,65)
  ctx.fillRect(0,215,256,22)
  ctx.fillStyle='#073957'
  ctx.font='bold 28px Segoe UI'
  ctx.fillText('DENİZCİK',128,52)
  ctx.font='900 66px Segoe UI'
  ctx.fillText(title,128,140,238)
  ctx.fillStyle=hex(paint)
  ctx.beginPath()
  ctx.moveTo(0,192)
  ctx.bezierCurveTo(90,160,162,236,256,178)
  ctx.lineTo(256,224)
  ctx.lineTo(0,224)
  ctx.fill()
  const {position:p,color}=geometry.attributes
  const uv=new T.BufferAttribute(new Float32Array(p.count*2),2)
  for(let i=0;i<p.count;i++){
    if(Math.abs(p.getZ(i)-.092)<.0001 && color.getX(i)>.98){
      uv.setXY(i,.5+p.getX(i)/.156,(p.getY(i)-.056)/.109)
    }else uv.setXY(i,.5,.973)
  }
  geometry.setAttribute('uv',uv)
  return texture(ctx)
}

export function stockMarket(boat,geometry,material){
  signage(boat)
  const goods=[],transform=new T.Matrix4()
  const ray=new T.Raycaster(),center=new T.Vector2()
  const blockers=['interior','hull','glass'].map(name=>boat.getObjectByName(name))
  let selected=null
  for(const [code,[name,kind,paint]] of Object.entries(ship.products)){
    const g=geometry(code),mat=material.clone()
    mat.onBeforeCompile=material.onBeforeCompile
    if(kind!=='bread'&&kind!=='fruit')mat.map=packageMap(g,name,paint)
    const ids=[]
    for(const [id,[type]] of ship.stock.entries())if(type===code&&!collected.has(id))ids.push(id)
    if(!ids.length)continue
    const mesh=new T.InstancedMesh(g,mat,ids.length)
    mesh.name=name
    mesh.userData.ids=ids
    ids.forEach((id,i)=>{
      const [,x,y,z,angle]=ship.stock[id]
      mesh.setMatrixAt(i,transform.makeRotationY(angle*Math.PI/180).setPosition(x,y,z))
      mesh.setColorAt(i,new T.Color(1,1,1))
    })
    goods.push(mesh)
    boat.add(mesh)
  }

  function highlight(hit,on){
    if(!hit)return
    hit.object.setColorAt(hit.instanceId,on?new T.Color(1.7,1.6,1.15):new T.Color(1,1,1))
    hit.object.instanceColor.needsUpdate=true
  }
  function aim(camera){
    let hit
    if(camera){
      ray.setFromCamera(center,camera)
      ray.far=2.35
      hit=ray.intersectObjects(goods,false)[0]
      if(hit){
        ray.far=hit.distance-.001
        if(ray.intersectObjects(blockers,false).length)hit=null
      }
    }
    if(hit?.object!==selected?.object||hit?.instanceId!==selected?.instanceId){
      highlight(selected,false)
      highlight(hit,true)
    }
    selected=hit
    return hit?.object.name
  }

  function take(){
    if(!selected)return
    const {object:mesh,instanceId:i}=selected
    const ids=mesh.userData.ids
    const takenId=ids[i]
    const code=ship.stock[takenId][0]
    const item={id:'grocery:'+code,code,name:mesh.name,category:'grocery'}
    if(pickupHandler?.(item)==='blocked')return 'blocked'
    aim(null)
    // Swap the final instance into the vacant slot. Saved IDs stay stable.
    collected.add(takenId)
    mesh.getMatrixAt(--mesh.count,transform)
    mesh.setMatrixAt(i,transform)
    ids[i]=ids[mesh.count]
    ids.pop()
    mesh.instanceMatrix.needsUpdate=true
    let message=mesh.name+' ele alındı · 1–4 Yuvaya koy · Q Fırlat'
    try{localStorage.setItem(key,JSON.stringify([...collected]))}
    catch{message+=' · Yalnız bu oturum'}
    updateInventory()
    toast(message)
  }
  return {aim,take}
}
