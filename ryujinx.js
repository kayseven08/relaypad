import {readdirSync,readFileSync,writeFileSync,renameSync,mkdirSync,existsSync} from 'node:fs'
import {homedir} from 'node:os'
import {basename,join,dirname,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {spawnSync} from 'node:child_process'
import {controllers,bindingsFor} from './bindings.js'

const standard=join(homedir(),'Library/Application Support/Ryujinx/Config.json')
const read=file=>readFileSync(file,'utf8')
const json=value=>JSON.stringify(value,null,2)+'\n'
function matches(actual,expected){
  if(Array.isArray(expected))return Array.isArray(actual)&&actual.length===expected.length&&expected.every((v,i)=>matches(actual[i],v))
  if(expected&&typeof expected==='object')return Object.entries(expected).every(([key,v])=>matches(actual?.[key],v))
  return actual===expected
}
function plan(count,path){
  if(![4,5].includes(count))throw Error('Choose 4 or 5 players.')
  return controllers(count).map(pad=>{
    const profile_name='Relaypad-'+count+'P-'+pad.player_index
    const assignment={player_index:pad.player_index,enable_dynamic_input_swap:false,
      devices:[{type:'Keyboard',id:'0',profile_name}]}
    return {pad,assignment,file:join(dirname(path),'profiles','keyboard',profile_name+'.json')}
  })
}
function conflicts(config,count){
  const keys=new Set(bindingsFor(count).flat().map(([key])=>key))
  return Object.entries(config.hotkeys??{}).filter(([,key])=>keys.has(key))
}
function staleFifth(config,count){
  return count===4 && config.player_input_assignments?.some(p=>p.player_index==='Player5' &&
    p.devices?.some(d=>/^Relaypad-(5P-)?Player5$/.test(d.profile_name)))
}
export function check(count,path=standard){
  const config=JSON.parse(read(path))
  const errors=conflicts(config,count).map(([action,key])=>'shortcut '+action+' ('+key+')')
  if(staleFifth(config,count))errors.push('Relaypad Player5 still active')
  for(const {pad,assignment,file} of plan(count,path)){
    const id=pad.player_index
    const inputs=config.input_config?.filter(p=>p.player_index===id)??[]
    if(!matches(inputs,[pad]))errors.push(id+' mapping')
    if(!matches(config.player_input_assignments?.filter(p=>p.player_index===id),[assignment]))errors.push(id+' assignment')
    if(!existsSync(file)||!matches(JSON.parse(read(file)),pad))errors.push(id+' profile')
  }
  return errors
}

function requireClosed(path){
  if(process.platform==='darwin' && resolve(path)===standard &&
    spawnSync('/usr/bin/pgrep',['-ix','Ryujinx']).status===0)throw Error('Quit Ryujinx before installing profiles.')
}

export function backups(path=standard){
  const prefix=basename(path)+'.relaypad-'
  return readdirSync(dirname(path)).filter(name=>name.startsWith(prefix))
    .map(name=>name.slice(prefix.length)).filter(name=>/^\d{13}\.bak$/.test(name))
    .map(name=>name.slice(0,13)).sort().reverse()
}

export function restoreInputs(id,path=standard){
  requireClosed(path)
  if(!backups(path).includes(id))throw Error('Select an existing Relaypad backup.')
  const saved=JSON.parse(read(path+'.relaypad-'+id+'.bak'))
  const original=read(path),config=JSON.parse(original)
  if(!Array.isArray(saved.input_config)||!Array.isArray(config.input_config))throw Error('Invalid input configuration.')
  for(const key of ['input_config','player_input_assignments','hotkeys'])config[key]=saved[key]
  const backup=path+'.relaypad-'+Date.now()+'.bak'
  writeFileSync(backup,original,{flag:'wx',mode:0o600})
  writeFileSync(backup+'.tmp',json(config),{flag:'wx',mode:0o600})
  if(read(path)!==original)throw Error('Settings changed. Quit Ryujinx and retry.')
  renameSync(backup+'.tmp',path)
  return backup
}

export function install(count,path=standard){
  requireClosed(path)
  const original=read(path),config=JSON.parse(original)
  if(!Array.isArray(config.input_config))throw Error('Expected Ryujinx input_config')
  const plans=plan(count,path)
  for(const [action] of conflicts(config,count))config.hotkeys[action]='Unbound'
  const removeFifth=staleFifth(config,count)
  const other=p=>!(removeFifth && p.player_index==='Player5')&&p.player_index!=='Handheld'&&!plans.some(x=>x.pad.player_index===p.player_index)
  config.input_config=[...plans.map(x=>x.pad),...config.input_config.filter(other)]
  config.player_input_assignments=[...plans.map(x=>x.assignment),...(config.player_input_assignments??[]).filter(other)]
  const suffix='.relaypad-'+Date.now()
  const backup=path+suffix+'.bak'
  writeFileSync(backup,original,{flag:'wx',mode:0o600})
  function replace(file,text){
    writeFileSync(file+suffix+'.tmp',text,{flag:'wx',mode:0o600})
    renameSync(file+suffix+'.tmp',file)
  }
  for(const {file,pad} of plans){
    mkdirSync(dirname(file),{recursive:true})
    if(existsSync(file)){
      if(read(file)===json(pad))continue
      writeFileSync(file+suffix+'.bak',read(file),{flag:'wx',mode:0o600})
    }
    replace(file,json(pad))
  }
  if(read(path)!==original)throw Error('Ryujinx settings changed during installation. Quit Ryujinx and retry.')
  replace(path,json(config))
  return backup
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const args=process.argv.slice(2)
  const checking=args[0]==='--check'
  if(checking)args.shift()
  const [n,path=standard]=args
  try{
    if(!checking)console.log('Configuration backup:',install(Number(n),path))
    const errors=check(Number(n),path)
    if(errors.length)throw Error('Ryujinx settings differ: '+errors.join(', '))
    console.log('Verified '+n+' profiles, keyboard assignments and bindings on disk.')
  }catch(error){console.error(error.message);process.exitCode=1}
}
