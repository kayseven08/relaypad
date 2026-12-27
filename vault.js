import {execFile} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {dirname,join} from 'node:path'

export function vault(action,value){
  const bundled=process.env.RELAYPAD_DESKTOP==='1'
  const program=bundled?join(dirname(process.execPath),'relaypad-vault'):'/usr/bin/swift'
  const args=bundled?[action]:[fileURLToPath(new URL('./mac/vault.swift',import.meta.url)),action]
  return new Promise((resolve,reject)=>{
    const child=execFile(program,args,{timeout:30000,maxBuffer:4096},(error,out)=>{
      if(error?.code===2&&action!=='save')return resolve(null)
      if(!error){
        try{return resolve(action==='read'?JSON.parse(out):null)}catch{}
      }
      reject(Error('Keychain unavailable. Check macOS access or enter the key manually.'))
    })
    child.stdin.on('error',()=>{})
    child.stdin.end(value?JSON.stringify(value):'')
  })
}
