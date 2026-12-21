import fs from 'node:fs'
import {build} from 'esbuild'
const code=await build({entryPoints:['world.js'],format:'iife',globalName:'api',write:false,bundle:true,plugins:[{name:'groves',setup(b){b.onLoad({filter:/world\.js$/},a=>({contents:fs.readFileSync(a.path,'utf8').replace('if(grove)return','if(grove){sceneTrees.push([x,z,h,slim]);return}').replace('export const land','export const sceneTrees=[];export {surfaceAt};export const land').replace('  harbour(scene)','  return;')}))}}]})
const api=Function(code.outputFiles[0].text+';return api')()
const islands=[],trees=api.sceneTrees
api.createWorld({add(mesh){
 const i=api.land.length-1
 if(i<11||i>14)return
 const {x,z,h,r}=api.land[i]
 const {position,color}=mesh.geometry.attributes
 const items=trees.splice(0).map(([a,b,l,s])=>[a,api.surfaceAt(a,b),b,l,s])
 islands.push({x,z,h,r,items,mesh:[position,color].map(a=>Buffer.from(a.array.buffer).toString('base64'))})
 console.log(x,z,h,items.length,api.surfaceAt(x,z))
}})
fs.writeFileSync('blender/islets.json',JSON.stringify(islands))
