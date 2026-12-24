import {target} from './target.js'

function takeManager(){
  try{
    const raw=sessionStorage.getItem('relaypad.pending')
    sessionStorage.removeItem('relaypad.pending')
    const manager=target(raw)
    if(location.protocol==='https:' && manager.protocol==='https:')return manager
  }catch{}
}
const manager=takeManager()
if(manager){
  window.relaypadManager=manager
  await import('./app.js')
}else location.replace('./')
