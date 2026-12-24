// DSU frame to the nine-byte HID report described in gamepad.m
export function gamepadReport(frame){
  const b=Buffer.alloc(9)
  b[2]=8
  b.fill(128,3,7)
  if(!frame)return b
  const [d,f,home,click,lx,ly,rx,ry]=frame
  const buttons=[f&64,f&32,f&128,f&16,f&4,f&8,d&1,d&8,d&2,d&4,home,click,f&1,f&2]
  buttons.forEach((on,i)=>{if(on)b[i>>3]|=1<<(i%8)})
  const x=Number(!!(d&32))-Number(!!(d&128))
  const y=Number(!!(d&64))-Number(!!(d&16))
  b[2]=[7,0,1,6,8,2,5,4,3][(y+1)*3+x+1]
  const invert=v=>v===128?128:255-v
  b.set([lx,invert(ly),rx,invert(ry),frame[19],frame[18]],3)
  return b
}
