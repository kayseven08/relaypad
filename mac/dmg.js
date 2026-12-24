import {execFileSync} from 'node:child_process'
import {cpSync,mkdirSync,mkdtempSync,renameSync,rmSync,symlinkSync} from 'node:fs'
import {join} from 'node:path'

const source='dist/Relaypad.app'
const run=(command,...args)=>execFileSync(command,args,{encoding:'utf8'}).trim()
run('codesign','--verify','--deep','--strict',source)
const arch=run('lipo','-archs',source+'/Contents/MacOS/Relaypad')
if(!['arm64','x86_64'].includes(arch))throw Error('Unexpected Mac app architecture: '+arch)
const destination='dist/Relaypad-'+arch+'.dmg'
const temp=mkdtempSync('dist/.relaypad-dmg-')
try{
  const folder=join(temp,'Relaypad')
  const raw=join(temp,'uncompressed.dmg')
  const image=join(temp,'compressed.dmg')
  mkdirSync(folder)
  cpSync(source,join(folder,'Relaypad.app'),{recursive:true})
  symlinkSync('/Applications',join(folder,'Applications'))
  // Build the filesystem without mounting a writable disk image.
  run('hdiutil','makehybrid','-hfs','-hfs-volume-name','Relaypad','-o',raw,folder)
  run('hdiutil','convert',raw,'-format','UDZO','-o',image)
  run('hdiutil','verify',image)
  renameSync(image,destination)
  console.log('Verified '+destination)
}finally{
  rmSync(temp,{recursive:true,force:true})
}
