import {bindingsFor} from './bindings.js'
import {gamepadReport} from './report.js'
import {spawn} from 'node:child_process'

const playerCounts={ryujinx4:4,ryujinx:5}

export class Keyboard {
  mode='off'
  status='DSU only'
  child=null

  select(mode){
    const old=this.child
    this.child=null
    old?.stdin.end()
    this.mode=mode
    if(mode==='off'){
      this.status='DSU only'
      return
    }
    if(process.platform!=='darwin'){
      this.status='Native output requires macOS'
      return
    }
    const hid=mode==='hid'
    this.status='Starting output…'
    const helper=process.env.RELAYPAD_KEYS
    const program=hid?'./relaypad-hid':helper||'swift'
    const args=hid?[]:helper?[mode]:['keys.swift',mode]
    if(playerCounts[mode])args.splice(args.length-1,0,...bindingsFor(playerCounts[mode]).map(row=>row.map(([,code])=>code).join(',')))
    const child=spawn(program,args,{stdio:['pipe','pipe','inherit']})
    this.child=child
    child.stdout.once('data',()=>{
      if(this.child===child)this.status=hid?'Gamepad ready · Relaypad Gamepad':'Keyboard ready · focus the game'
    })
    const fail=message=>{
      if(this.child!==child)return
      this.child=null
      this.status=message
      child.stdin.destroy()
    }
    child.stdin.on('error',()=>fail('Output stopped · retry'))
    child.on('error',()=>fail(hid?'Build the gamepad helper with npm run build:hid':'Swift unavailable · install Command Line Tools'))
    child.on('exit',code=>fail(hid ? (code===77?'macOS rejected HID creation. Check virtual HID entitlement and permissions.':'Gamepad stopped · check helper') : code===77
      ? 'Allow the app named in the macOS prompt under Privacy & Security → Accessibility or Device Control and Data Access. Then click Retry output.'
      : 'Output stopped · check terminal output'))
  }
  input(frame,slot=0){
    const count=playerCounts[this.mode]
    if(slot>=(count??(this.mode==='multi'?4:1)))return
    if(!this.child || !this.status.includes(' ready'))return
    const stream=this.child.stdin
    if(stream.writableNeedDrain){
      this.select('off')
      this.status='Output disabled · input stalled'
      return
    }
    if(this.mode==='hid')return stream.write(gamepadReport(frame))
    const values=frame?[frame[0],frame[1],frame[4],frame[5]]:[0,0,128,128]
    values.push(slot)
    if(count)values.push(frame?.[6]??128,frame?.[7]??128)
    stream.write(values.join(' ')+'\n')
  }
}
