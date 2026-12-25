import ship from './models/market-ship.json'
import {species,createFish,portrait} from './fish.js'
import {el,toast} from './hud.js'

const STORAGE_KEY='pruva.hotbar.v1'
const SLOTS=4
const hex=c=>'#'+c.toString(16).padStart(6,'0')

function shade(hexColor,factor){
  const n=parseInt(hexColor.slice(1),16)
  const r=Math.max(0,Math.min(255,Math.round(((n>>16)&255)*factor)))
  const g=Math.max(0,Math.min(255,Math.round(((n>>8)&255)*factor)))
  const b=Math.max(0,Math.min(255,Math.round((n&255)*factor)))
  return `rgb(${r},${g},${b})`
}

const iconCache=new Map()
let fishPortraitCache=null
function getFishPortrait(index){
  if(!fishPortraitCache)fishPortraitCache=new Map()
  if(!fishPortraitCache.has(index)){
    const type=species[index]
    if(!type)return null
    fishPortraitCache.set(index,portrait(createFish(type)))
  }
  return fishPortraitCache.get(index)
}

function drawRodIcon(ctx){
  ctx.save()
  ctx.shadowColor='rgba(0,0,0,0.45)'
  ctx.shadowBlur=7
  ctx.shadowOffsetY=3

  // Monofilament tip line
  ctx.strokeStyle='rgba(235,252,255,0.85)'
  ctx.lineWidth=2
  ctx.beginPath()
  ctx.moveTo(106,19)
  ctx.quadraticCurveTo(114,48,108,84)
  ctx.stroke()

  // Tiny red/white bobber on the line
  ctx.fillStyle='#ff4824'
  ctx.beginPath()
  ctx.arc(108,86,5.5,Math.PI,0)
  ctx.fill()
  ctx.fillStyle='#fff6dc'
  ctx.beginPath()
  ctx.arc(108,86,5.5,0,Math.PI)
  ctx.fill()

  // Diagonal rod blank (bottom-left -> top-right, How to Fish style)
  ctx.lineCap='round'
  ctx.strokeStyle='#7cc4dc'
  ctx.lineWidth=4.5
  ctx.beginPath()
  ctx.moveTo(22,106)
  ctx.lineTo(106,19)
  ctx.stroke()

  // Bright tip section
  ctx.strokeStyle='#fb6431'
  ctx.lineWidth=3.6
  ctx.beginPath()
  ctx.moveTo(95,30)
  ctx.lineTo(106,19)
  ctx.stroke()

  // Guide rings along blank
  ctx.fillStyle='#dceef5'
  for(const u of [.34,.52,.69,.84]){
    const x=22+(106-22)*u,y=106+(19-106)*u
    ctx.beginPath()
    ctx.arc(x+3,y+3,2.3,0,Math.PI*2)
    ctx.fill()
  }

  // Cork handle grip
  ctx.strokeStyle='#b67749'
  ctx.lineWidth=8.5
  ctx.beginPath()
  ctx.moveTo(20,108)
  ctx.lineTo(41,86)
  ctx.stroke()

  // Dark grip collar
  ctx.strokeStyle='#18293a'
  ctx.lineWidth=9.2
  ctx.beginPath()
  ctx.moveTo(35,92)
  ctx.lineTo(44,83)
  ctx.stroke()

  // Spinning reel beneath handle
  ctx.fillStyle='#243b4e'
  ctx.strokeStyle='#c7dae4'
  ctx.lineWidth=2
  ctx.beginPath()
  ctx.arc(48,96,9.5,0,Math.PI*2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle='#e8c170'
  ctx.beginPath()
  ctx.arc(48,96,3.4,0,Math.PI*2)
  ctx.fill()
  ctx.restore()
}

function drawGroceryIcon(ctx,code){
  const entry=ship.products[code]
  if(!entry)return
  const [,kind,colorNum]=entry
  const color=hex(colorNum)
  const dark=shade(color,.72)
  const light=shade(color,1.18)

  ctx.save()
  ctx.translate(64,66)
  ctx.rotate(-.16)
  ctx.shadowColor='rgba(0,0,0,0.42)'
  ctx.shadowBlur=8
  ctx.shadowOffsetY=4

  if(kind==='bread'){
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.ellipse(0,2,42,24,0,0,Math.PI*2)
    ctx.fill()
    ctx.strokeStyle=dark
    ctx.lineWidth=3
    ctx.stroke()
    ctx.strokeStyle='#fae0a8'
    ctx.lineWidth=4
    ctx.lineCap='round'
    for(const dx of [-18,-2,14]){
      ctx.beginPath()
      ctx.moveTo(dx-5,-10)
      ctx.lineTo(dx+7,6)
      ctx.stroke()
    }
  }else if(kind==='bottle'){
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.roundRect(-18,-18,36,56,10)
    ctx.fill()
    ctx.fillStyle=light
    ctx.beginPath()
    ctx.roundRect(-10,-40,20,24,5)
    ctx.fill()
    ctx.fillStyle='#0d3a54'
    ctx.beginPath()
    ctx.roundRect(-11,-48,22,11,3)
    ctx.fill()
    ctx.fillStyle='#fff6df'
    ctx.fillRect(-18,-2,36,20)
    ctx.fillStyle=dark
    ctx.fillRect(-13,5,26,5)
  }else if(kind==='carton'){
    ctx.fillStyle='#faf7ef'
    ctx.beginPath()
    ctx.roundRect(-22,-22,44,60,5)
    ctx.fill()
    ctx.fillStyle=color
    ctx.fillRect(-22,-4,44,30)
    ctx.fillStyle='#ffd272'
    ctx.fillRect(-22,-12,44,8)
    ctx.fillStyle='#e8e2d2'
    ctx.beginPath()
    ctx.moveTo(-22,-22);ctx.lineTo(0,-42);ctx.lineTo(22,-22);ctx.closePath()
    ctx.fill()
    ctx.fillStyle='#fff'
    ctx.fillRect(-20,-45,40,6)
  }else if(kind==='jar'){
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.roundRect(-24,-18,48,54,14)
    ctx.fill()
    ctx.fillStyle='#fff4d6'
    ctx.beginPath()
    ctx.roundRect(-22,-4,44,22,4)
    ctx.fill()
    ctx.fillStyle=dark
    ctx.fillRect(-13,4,26,5)
    ctx.fillStyle='#e5b55c'
    ctx.beginPath()
    ctx.roundRect(-20,-34,40,14,5)
    ctx.fill()
  }else if(kind==='can'){
    ctx.fillStyle='#d9e4eb'
    ctx.beginPath()
    ctx.roundRect(-22,-26,44,58,7)
    ctx.fill()
    ctx.fillStyle=color
    ctx.fillRect(-22,-18,44,42)
    ctx.fillStyle='#ffd272'
    ctx.fillRect(-22,-6,44,10)
    ctx.fillStyle='#eef5f9'
    ctx.beginPath()
    ctx.ellipse(0,-26,22,6,0,0,Math.PI*2)
    ctx.fill()
  }else if(kind==='fruit'){
    ctx.fillStyle=color
    ctx.beginPath()
    if(code==='lemon')ctx.ellipse(0,4,34,23,0,0,Math.PI*2)
    else if(code==='pear'){
      ctx.arc(0,12,24,0,Math.PI*2)
      ctx.arc(0,-10,16,0,Math.PI*2)
    }else ctx.arc(0,6,29,0,Math.PI*2)
    ctx.fill()
    ctx.fillStyle='rgba(255,255,255,0.28)'
    ctx.beginPath()
    ctx.ellipse(-10,-6,8,12,-.4,0,Math.PI*2)
    ctx.fill()
    ctx.strokeStyle='#5e3d1e'
    ctx.lineWidth=4.5
    ctx.lineCap='round'
    ctx.beginPath()
    ctx.moveTo(0,-22);ctx.lineTo(4,-36)
    ctx.stroke()
    ctx.fillStyle='#45b057'
    ctx.beginPath()
    ctx.ellipse(15,-28,12,6,-.35,0,Math.PI*2)
    ctx.fill()
  }else{
    ctx.fillStyle='#fcf7ea'
    ctx.beginPath()
    ctx.roundRect(-24,-32,48,66,7)
    ctx.fill()
    ctx.fillStyle=color
    ctx.beginPath()
    ctx.roundRect(-24,-6,48,40,6)
    ctx.fill()
    ctx.fillStyle='#ffcd68'
    ctx.fillRect(-24,-22,48,12)
  }
  ctx.restore()
}

function getIconUrl(id){
  if(!id)return ''
  if(iconCache.has(id))return iconCache.get(id)
  const canvas=document.createElement('canvas')
  canvas.width=128;canvas.height=128
  const ctx=canvas.getContext('2d')
  if(id==='rod'){
    drawRodIcon(ctx)
  }else if(id.startsWith('grocery:')){
    drawGroceryIcon(ctx,id.slice(8))
  }else if(id.startsWith('fish:')){
    const p=getFishPortrait(Number(id.slice(5)))
    if(p){
      ctx.save()
      ctx.translate(64,64)
      ctx.rotate(-.28)
      ctx.shadowColor='rgba(0,0,0,0.45)'
      ctx.shadowBlur=8
      ctx.shadowOffsetY=4
      ctx.drawImage(p,-54,-28,108,56)
      ctx.restore()
    }
  }
  const url=canvas.toDataURL('image/png')
  iconCache.set(id,url)
  return url
}

export function itemMeta(id){
  if(!id)return null
  if(id==='rod'){
    return {id,name:'Olta',category:'tool',locked:true,heal:0,verb:''}
  }
  if(id.startsWith('grocery:')){
    const code=id.slice(8)
    const entry=ship.products[code]
    if(!entry)return null
    const [name,kind,color]=entry
    const drink=kind==='bottle'||code==='orange'||code==='cherry'||code==='milk'||code==='ayran'||code==='tea'||code==='cocoa'
    const heal=drink?15:kind==='fruit'?20:25
    return {id,code,name,kind,color:hex(color),category:'grocery',locked:false,heal,verb:drink?'içtin':'yedin'}
  }
  if(id.startsWith('fish:')){
    const idx=Number(id.slice(5))
    const type=species[idx]
    if(!type)return null
    return {id,speciesIndex:idx,name:type.name,category:'fish',locked:false,heal:0,verb:''}
  }
  return null
}

export function createHotbar(opts={}){
  const {onEquipChange,onConsume,onDrop,initialGroceries}=opts
  let slots=[{id:'rod',count:1},null,null,null]
  let bag=[]
  let selected=-1
  let hoveredBagId=null
  let dragSource=null

  function normalize(){
    // Ensure Olta always exists once somewhere (default Slot 1)
    let hasRod=false
    for(let i=0;i<SLOTS;i++){
      const s=slots[i]
      if(!s||!itemMeta(s.id)||!(s.count>0)){slots[i]=null;continue}
      if(s.id==='rod'){
        if(hasRod)slots[i]=null
        else {hasRod=true;s.count=1}
      }
    }
    bag=bag.filter(item=>{
      if(!item||!itemMeta(item.id)||!(item.count>0))return false
      if(item.id==='rod'){
        if(hasRod)return false
        hasRod=true;item.count=1
      }
      return true
    })
    if(!hasRod){
      if(!slots[0])slots[0]={id:'rod',count:1}
      else{
        const free=slots.indexOf(null)
        if(free>=0)slots[free]={id:'rod',count:1}
        else{
          bag.unshift(slots[0])
          slots[0]={id:'rod',count:1}
        }
      }
    }
    if(selected<-1||selected>=SLOTS)selected=-1
  }

  function load(){
    let restored=false
    try{
      const saved=JSON.parse(localStorage.getItem(STORAGE_KEY))
      if(saved&&Array.isArray(saved.slots)&&saved.slots.length===SLOTS){
        slots=saved.slots.map(s=>s&&typeof s.id==='string'&&Number.isInteger(s.count)&&s.count>0?{id:s.id,count:s.count}:null)
        bag=Array.isArray(saved.bag)?saved.bag.filter(b=>b&&typeof b.id==='string'&&Number.isInteger(b.count)&&b.count>0).map(b=>({id:b.id,count:b.count})):[]
        restored=true
      }
    }catch{}
    if(!restored&&initialGroceries){
      for(const [code,count] of initialGroceries){
        if(count>0)addItemInternal('grocery:'+code,count)
      }
    }
    normalize()
  }

  function save(){
    try{
      localStorage.setItem(STORAGE_KEY,JSON.stringify({slots,bag}))
    }catch{}
  }

  function addItemInternal(id,amount=1){
    if(!itemMeta(id)||amount<=0)return false
    for(const s of slots){
      if(s&&s.id===id){s.count+=amount;return true}
    }
    for(const b of bag){
      if(b.id===id){b.count+=amount;return true}
    }
    for(let i=0;i<SLOTS;i++){
      if(!slots[i]){
        slots[i]={id,count:amount}
        return true
      }
    }
    bag.push({id,count:amount})
    return true
  }

  function findSlotById(id){
    return slots.findIndex(s=>s&&s.id===id)
  }

  function getActiveEntry(){
    return selected>=0&&selected<SLOTS?slots[selected]:null
  }

  function getActiveItem(){
    const entry=getActiveEntry()
    if(!entry)return null
    const meta=itemMeta(entry.id)
    return meta?{...meta,count:entry.count,slot:selected}:null
  }

  function notifyEquip(){
    onEquipChange?.(getActiveItem(),selected)
  }

  function select(index,{toggle=true,silent=false}={}){
    if(index<-1||index>=SLOTS)return false
    const next=toggle&&selected===index&&index>=0?-1:index
    if(next===selected){
      if(!silent)render()
      return true
    }
    selected=next
    render()
    if(!silent)notifyEquip()
    return true
  }

  function selectById(id,{equipOnly=false}={}){
    const idx=findSlotById(id)
    if(idx>=0){
      if(equipOnly&&selected===idx)return true
      return select(idx,{toggle:!equipOnly})
    }
    // Pull from bag into free slot or swap into slot 0
    const bi=bag.findIndex(b=>b.id===id)
    if(bi<0)return false
    const free=slots.indexOf(null)
    const target=free>=0?free:0
    assignFromBag(id,target)
    return select(target,{toggle:false})
  }

  function cycle(delta){
    const dir=delta>=0?1:-1
    const next=selected<0?(dir>0?0:SLOTS-1):(selected+dir+SLOTS)%SLOTS
    select(next,{toggle:false})
  }

  function addItem(id,amount=1){
    if(!addItemInternal(id,amount))return false
    normalize()
    save()
    render()
    return true
  }

  function swapSlots(from,to){
    if(from===to||from<0||from>=SLOTS||to<0||to>=SLOTS)return
    const tmp=slots[from]
    slots[from]=slots[to]
    slots[to]=tmp
    if(selected===from)selected=to
    else if(selected===to)selected=from
    save()
    render()
    notifyEquip()
  }

  function assignFromBag(bagId,slotIndex){
    if(slotIndex<0||slotIndex>=SLOTS)return false
    const bi=bag.findIndex(b=>b.id===bagId)
    if(bi<0)return false
    const picked=bag.splice(bi,1)[0]
    const displaced=slots[slotIndex]
    slots[slotIndex]=picked
    if(displaced)bag.splice(bi,0,displaced)
    save()
    render()
    if(selected===slotIndex)notifyEquip()
    return true
  }

  function moveSlotToBag(slotIndex){
    if(slotIndex<0||slotIndex>=SLOTS)return false
    const entry=slots[slotIndex]
    if(!entry||entry.id==='rod')return false
    slots[slotIndex]=null
    const existing=bag.find(b=>b.id===entry.id)
    if(existing)existing.count+=entry.count
    else bag.push(entry)
    save()
    render()
    if(selected===slotIndex)notifyEquip()
    return true
  }

  function consumeSelected(){
    const entry=getActiveEntry()
    if(!entry)return null
    const meta=itemMeta(entry.id)
    if(!meta||meta.category!=='grocery')return null
    entry.count--
    if(entry.count<=0)slots[selected]=null
    save()
    render()
    onConsume?.(meta)
    if(!slots[selected])notifyEquip()
    return meta
  }

  function dropSelected(){
    const entry=getActiveEntry()
    if(!entry)return null
    const meta=itemMeta(entry.id)
    if(!meta)return null
    if(meta.locked){
      toast('Olta bırakılamaz')
      return null
    }
    entry.count--
    if(entry.count<=0)slots[selected]=null
    save()
    render()
    onDrop?.(meta)
    if(!slots[selected])notifyEquip()
    return meta
  }

  function clearFish(){
    let changed=false
    for(let i=0;i<SLOTS;i++){
      if(slots[i]?.id.startsWith('fish:')){
        slots[i]=null
        changed=true
        if(selected===i)notifyEquip()
      }
    }
    const before=bag.length
    bag=bag.filter(b=>!b.id.startsWith('fish:'))
    if(bag.length!==before)changed=true
    if(changed){
      save()
      render()
    }
    return changed
  }

  function totalCount(){
    let n=0
    for(const s of slots)if(s&&s.id!=='rod')n+=s.count
    for(const b of bag)if(b.id!=='rod')n+=b.count
    return n
  }

  // DOM Elements
  const bar=el('hotbar')
  const hint=el('hotbarHint')
  const packPanel=el('inventory')
  const packBtn=el('pack')
  const packCount=el('itemCount')
  const groceriesList=el('groceries')

  const slotEls=[]
  function buildHotbarDOM(){
    if(!bar)return
    bar.replaceChildren()
    slotEls.length=0
    for(let i=0;i<SLOTS;i++){
      const btn=document.createElement('button')
      btn.type='button'
      btn.className='hb-slot'
      btn.dataset.slot=String(i)
      btn.setAttribute('aria-label',`Yuva ${i+1}`)
      btn.draggable=true

      const num=document.createElement('span')
      num.className='hb-num'
      num.textContent=String(i+1)

      const img=document.createElement('img')
      img.className='hb-icon'
      img.alt=''
      img.draggable=false

      const qty=document.createElement('span')
      qty.className='hb-qty'

      const name=document.createElement('span')
      name.className='hb-name'

      btn.append(num,img,qty,name)

      btn.addEventListener('click',e=>{
        e.stopPropagation()
        select(i,{toggle:true})
      })
      btn.addEventListener('dragstart',e=>{
        if(!slots[i]){e.preventDefault();return}
        dragSource={kind:'slot',index:i}
        btn.classList.add('dragging')
        e.dataTransfer?.setData('text/plain',`slot:${i}`)
      })
      btn.addEventListener('dragend',()=>{
        dragSource=null
        btn.classList.remove('dragging')
        for(const s of slotEls)s.classList.remove('drop-target')
      })
      btn.addEventListener('dragover',e=>{
        if(!dragSource)return
        e.preventDefault()
        btn.classList.add('drop-target')
      })
      btn.addEventListener('dragleave',()=>btn.classList.remove('drop-target'))
      btn.addEventListener('drop',e=>{
        e.preventDefault()
        btn.classList.remove('drop-target')
        if(!dragSource)return
        if(dragSource.kind==='slot')swapSlots(dragSource.index,i)
        else if(dragSource.kind==='bag')assignFromBag(dragSource.id,i)
        dragSource=null
      })

      bar.append(btn)
      slotEls.push({btn,img,qty,name})
    }
  }

  function renderBackpack(){
    if(packCount)packCount.textContent=String(totalCount())
    if(!groceriesList)return
    groceriesList.replaceChildren()
    hoveredBagId=null

    const allItems=[]
    for(let i=0;i<SLOTS;i++){
      if(slots[i])allItems.push({entry:slots[i],slotIndex:i})
    }
    for(const b of bag){
      allItems.push({entry:b,slotIndex:-1})
    }

    if(allItems.length<=1){
      const empty=document.createElement('div')
      empty.className='inv-empty'
      empty.textContent='Marketteki ürünlere E ile bas veya balık yakala. Eşyaları 1–4 tuşlarıyla alt çubuğa ata.'
      groceriesList.append(empty)
    }

    const grid=document.createElement('div')
    grid.className='inv-grid'
    for(const {entry,slotIndex} of allItems){
      const meta=itemMeta(entry.id)
      if(!meta)continue
      const card=document.createElement('div')
      card.className='inv-item'+(slotIndex>=0?' in-bar':'')
      card.draggable=true
      card.title=slotIndex>=0
        ?`${meta.name} (Yuva ${slotIndex+1}) · Başka yuvaya sürükle veya 1–4 bas`
        :`${meta.name} · Tıkla, sürükle veya üzerine gelip 1–4 bas`

      const img=document.createElement('img')
      img.className='inv-icon'
      img.src=getIconUrl(entry.id)
      img.alt=meta.name
      img.draggable=false

      const label=document.createElement('span')
      label.className='inv-title'
      label.textContent=meta.name

      card.append(img,label)

      if(entry.count>1){
        const badge=document.createElement('span')
        badge.className='inv-qty'
        badge.textContent='×'+entry.count
        card.append(badge)
      }
      if(slotIndex>=0){
        const slotTag=document.createElement('span')
        slotTag.className='inv-slot-tag'
        slotTag.textContent=String(slotIndex+1)
        card.append(slotTag)
      }

      card.addEventListener('pointerenter',()=>{hoveredBagId={id:entry.id,slotIndex}})
      card.addEventListener('pointerleave',()=>{
        if(hoveredBagId?.id===entry.id)hoveredBagId=null
      })
      card.addEventListener('click',()=>{
        if(slotIndex>=0){
          select(slotIndex,{toggle:false})
        }else{
          const target=slots.indexOf(null)
          assignFromBag(entry.id,target>=0?target:SLOTS-1)
        }
      })
      card.addEventListener('dragstart',e=>{
        dragSource=slotIndex>=0?{kind:'slot',index:slotIndex}:{kind:'bag',id:entry.id}
        e.dataTransfer?.setData('text/plain',entry.id)
      })
      card.addEventListener('dragend',()=>{
        dragSource=null
        for(const s of slotEls)s.classList.remove('drop-target')
      })
      grid.append(card)
    }
    groceriesList.append(grid)
  }

  function render(){
    for(let i=0;i<SLOTS;i++){
      const refs=slotEls[i]
      if(!refs)continue
      const entry=slots[i]
      const meta=entry?itemMeta(entry.id):null
      const isSelected=selected===i
      refs.btn.classList.toggle('active',isSelected)
      refs.btn.classList.toggle('filled',!!meta)
      refs.btn.setAttribute('aria-pressed',String(isSelected))
      if(meta){
        refs.img.src=getIconUrl(entry.id)
        refs.img.hidden=false
        refs.qty.textContent=entry.count>1?String(entry.count):''
        refs.qty.hidden=entry.count<=1
        refs.name.textContent=meta.name
      }else{
        refs.img.removeAttribute('src')
        refs.img.hidden=true
        refs.qty.textContent=''
        refs.qty.hidden=true
        refs.name.textContent=''
      }
    }
    if(hint){
      const active=getActiveItem()
      if(active&&active.category==='grocery'){
        hint.innerHTML=`<span><kbd>Sol Tık</kbd>/<kbd>R</kbd> ${active.verb==='içtin'?'İç':'Ye'} (+${active.heal} Can)</span><span><kbd>Q</kbd> Bırak</span>`
        hint.hidden=false
      }else if(active&&active.category==='fish'){
        hint.innerHTML=`<span>Balıkçıda <kbd>E</kbd> ile sat</span><span><kbd>Q</kbd> Bırak</span>`
        hint.hidden=false
      }else{
        hint.hidden=true
      }
    }
    renderBackpack()
  }

  function toggleBackpack(open){
    if(!packPanel)return false
    const next=open===undefined?packPanel.hidden:Boolean(open)
    packPanel.hidden=!next
    packBtn?.setAttribute('aria-expanded',String(next))
    if(next){
      const bagEl=el('bag')
      if(bagEl)bagEl.hidden=true
      el('bagButton')?.setAttribute('aria-expanded','false')
      renderBackpack()
    }
    return next
  }

  function handleNumberKey(slotIndex){
    if(slotIndex<0||slotIndex>=SLOTS)return false
    // Exact How to Fish behavior: if backpack open & hovering an item, bind to slot 1–4!
    if(packPanel&&!packPanel.hidden&&hoveredBagId){
      if(hoveredBagId.slotIndex>=0){
        swapSlots(hoveredBagId.slotIndex,slotIndex)
      }else{
        assignFromBag(hoveredBagId.id,slotIndex)
      }
      hoveredBagId=null
      return true
    }
    return select(slotIndex,{toggle:true})
  }

  // Allow dropping hotbar items back onto the backpack panel
  if(packPanel){
    packPanel.addEventListener('dragover',e=>{
      if(dragSource?.kind==='slot'&&slots[dragSource.index]?.id!=='rod')e.preventDefault()
    })
    packPanel.addEventListener('drop',e=>{
      if(dragSource?.kind==='slot'){
        e.preventDefault()
        moveSlotToBag(dragSource.index)
        dragSource=null
      }
    })
  }

  packBtn?.addEventListener('click',()=>toggleBackpack())

  buildHotbarDOM()
  load()
  render()

  return {
    select,
    selectById,
    cycle,
    handleNumberKey,
    addItem,
    consumeSelected,
    dropSelected,
    clearFish,
    swapSlots,
    assignFromBag,
    toggleBackpack,
    getActiveItem,
    getSelected:()=>selected,
    getSlots:()=>slots.map(s=>s?{...s}:null),
    getBag:()=>bag.map(b=>({...b})),
    getState:()=>({
      selected,
      active:getActiveItem(),
      slots:slots.map(s=>s?{...s,name:itemMeta(s.id)?.name}:null),
      bag:bag.map(b=>({...b,name:itemMeta(b.id)?.name})),
      backpackOpen:packPanel?!packPanel.hidden:false
    })
  }
}
