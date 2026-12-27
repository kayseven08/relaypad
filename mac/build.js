import {execFileSync} from 'node:child_process'
import {copyFileSync,cpSync,existsSync,mkdirSync,rmSync,writeFileSync,mkdtempSync,realpathSync} from 'node:fs'
import {dirname,join,resolve} from 'node:path'
import {tmpdir} from 'node:os'
import {macIcon} from '../icons.js'

if(process.platform!=='darwin')throw Error('Build Relaypad.app on macOS with Command Line Tools installed.')
const run=(cmd,...args)=>execFileSync(cmd,args,{encoding:'utf8'}).trim()
const arch=process.arch==='arm64'?'arm64':'x86_64'
const runtime=realpathSync(process.env.NODE_BINARY||process.execPath)
const dependencies=run('otool','-L',runtime).split('\n').slice(1).filter(l=>l.startsWith('\t'))
if(dependencies.some(l=>!/^\s+\/(usr\/lib|System\/Library)\//.test(l)))
  throw Error('Node needs non-system libraries. Set NODE_BINARY to a standalone Node executable from the macOS tarball.')
const version=run(runtime,'-p','process.versions.node')
const [major,minor]=version.split('.').map(Number)
if(major<22 || major===22&&minor<15 || run(runtime,'-p','process.arch')!==process.arch)
  throw Error('Use a standalone Node >=22.15 for the same architecture as your build process.')
const stage=mkdtempSync(join(tmpdir(),'relaypad-build-'))
const app=join(stage,'Relaypad.app')
const contents=join(app,'Contents')
const bin=join(contents,'MacOS')
const res=join(contents,'Resources')
const root=join(res,'bridge')
try{
  mkdirSync(bin,{recursive:true})
  mkdirSync(root,{recursive:true})
  copyFileSync('mac/Info.plist',join(contents,'Info.plist'))
  writeFileSync(join(res,'Relaypad.icns'),macIcon())
  const license=process.env.NODE_LICENSE||resolve(dirname(runtime),'../LICENSE')
  if(existsSync(license))copyFileSync(license,join(res,'Node-LICENSE.txt'))
  else console.warn('Local build only. Supply NODE_LICENSE for this runtime before distributing.')
  writeFileSync(join(res,'runtime.txt'),'Node '+version+' · '+arch+'\nhttps://github.com/nodejs/node/blob/v'+version+'/LICENSE\n')
  copyFileSync(runtime,join(bin,'node'))
  for(const file of ['server.js','vault.js','internet.js','ryujinx.js','network.js','dsu.js','dsu-input.js','icons.js','keyboard.js','bindings.js','lobby.js','report.js','package.json','public','scanner'])
    cpSync(file,join(root,file),{recursive:true})
  for(const pkg of ['qrcode-terminal','jsqr','ws'])
    cpSync('node_modules/'+pkg,join(root,'node_modules',pkg),{recursive:true})
  for(const [file,exe] of [['mac/vault.swift','relaypad-vault'],['keys.swift','relaypad-keys'],['mac/main.swift','Relaypad']]){
    run('swiftc','-module-cache-path',join(tmpdir(),'relaypad-swift-modules'),
      '-target',arch+'-apple-macos14','-O',file,'-o',join(bin,exe))
  }
  for(const file of ['node','relaypad-keys','relaypad-vault','Relaypad'])
    run('codesign','--force','--sign','-',join(bin,file))
  run('codesign','--force','--sign','-',app)
  run('codesign','--verify','--deep','--strict',app)
  run('plutil','-lint',join(contents,'Info.plist'))
  run(join(bin,'node'),'--check',join(root,'server.js'))
  run(join(bin,'node'),'mac/check.mjs',root)
  execFileSync(join(bin,'node'),['--input-type=module','-e',
    "import 'ws'; import 'jsqr'; import './lobby.js'; import './keyboard.js'; import './dsu.js'"],{cwd:root})
  const test=execFileSync(join(bin,'relaypad-keys'),['--dry-run','multi'],
    {encoding:'utf8',input:'0 64 128 128 0\n0 0 128 128 0\n'})
  if(test.trim()!=='[6]\n[]')throw Error('Keyboard helper check failed.')
  mkdirSync('dist',{recursive:true})
  rmSync('dist/Relaypad.app',{recursive:true,force:true})
  cpSync(app,'dist/Relaypad.app',{recursive:true})
  run('codesign','--verify','--deep','--strict','dist/Relaypad.app')
  run('ditto','-c','-k','--norsrc','--noextattr','--keepParent','dist/Relaypad.app','dist/Relaypad-'+arch+'.zip')
  console.log('Verified dist/Relaypad.app and packaged dist/Relaypad-'+arch+'.zip with Node '+version)
}finally{
  rmSync(stage,{recursive:true,force:true})
}
