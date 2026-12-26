import {readFileSync,writeFileSync,renameSync} from 'node:fs'
import {homedir} from 'node:os'
import {join} from 'node:path'
import {controllers} from './bindings.js'

const [n,path=join(homedir(),'Library/Application Support/Ryujinx/Config.json')]=process.argv.slice(2)
if(!['4','5'].includes(n))throw Error('Quit Ryujinx, then run node ryujinx.js 4 or node ryujinx.js 5')
const original=readFileSync(path,'utf8')
const config=JSON.parse(original)
if(!Array.isArray(config.input_config))throw Error('Expected Ryujinx input_config')
const pads=controllers(Number(n))
config.input_config=[...pads,...config.input_config.filter(old=>
  old.player_index!=='Handheld'&&!pads.some(p=>p.player_index===old.player_index))]
const backup=path+'.relaypad-'+Date.now()+'.bak'
writeFileSync(backup,original,{flag:'wx',mode:0o600})
writeFileSync(backup+'.tmp',JSON.stringify(config,null,2)+'\n',{flag:'wx',mode:0o600})
renameSync(backup+'.tmp',path)
console.log('Installed',n,'keyboard controllers. Original config saved to',backup)
