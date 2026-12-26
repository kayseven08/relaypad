import {target,internetTarget} from './target.js'

function takeManager(){
  try{
    const raw=sessionStorage.getItem('relaypad.pending')
    sessionStorage.removeItem('relaypad.pending')
    const remote=internetTarget(raw)
    if(remote && location.origin==='https://relaypad-82n.pages.dev')return remote
    const manager=target(raw)
    if(location.protocol==='https:' && manager.protocol==='https:')return manager
  }catch{}
}
const manager=takeManager()
if(manager){
  if(manager.endpoint)window.relaypadInvite=manager
  else window.relaypadManager=manager
  await import('./app.js')
}else location.replace('./')
