import {crc32,deflateSync} from 'node:zlib'

function uint(n){
  const b=Buffer.alloc(4)
  b.writeUInt32BE(n)
  return b
}
function chunk(name,data){
  const body=Buffer.concat([Buffer.from(name),data])
  return Buffer.concat([uint(data.length),body,uint(crc32(body))])
}

// Original gamepad mark, shared by the Mac and web builds.
export function icon(size,rounded=false){
  const pixels=Buffer.alloc((4*size+1)*size)
  const box=(x,y,w,h,r)=>Math.hypot(Math.max(0,Math.abs(x)-w+r),Math.max(0,Math.abs(y)-h+r))<=r
  for(let j=0;j<size;j++)for(let i=0;i<size;i++){
    const x=(i+.5)/size*100-50,y=(j+.5)/size*100-50
    if(rounded&&!box(x,y,45,45,11))continue
    let color=[33,32,46,255]
    const pad=box(x,y+3,29,15,12)||box(Math.abs(x)-25-y*.2,y+1,8,20,8)
    const plus=box(x+16,y+3,7,2,1)||box(x+16,y+3,2,7,1)
    const dots=Math.hypot(x-12,y)<3.3||Math.hypot(x-20,y+7)<3.3
    if(pad&&!plus&&!dots)color=[181,250,144,255]
    pixels.set(color,j*(size*4+1)+1+i*4)
  }
  const header=Buffer.concat([uint(size),uint(size),Buffer.from([8,6,0,0,0])])
  return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),
    chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
}

export function macIcon(){
  const block=(name,data)=>Buffer.concat([Buffer.from(name),uint(data.length+8),data])
  return block('icns',Buffer.concat(['ic07','ic08','ic09','ic10'].map((name,i)=>block(name,icon(128<<i,true)))))
}
