import {execFileSync} from 'node:child_process'
import {cpSync,copyFileSync,writeFileSync} from 'node:fs'
import {icon} from './icons.js'
cpSync('scanner','dist/scan',{recursive:true})
copyFileSync('node_modules/jsqr/dist/jsQR.js','dist/scan/jsQR.js')
copyFileSync('node_modules/jsqr/LICENSE','dist/scan/jsQR-LICENSE.txt')
for(const n of [192,512])writeFileSync('dist/scan/icon-'+n+'.png',icon(n))
console.log('Serve dist/scan on your HTTPS domain as a standalone static site.')
if(process.platform==='darwin')execFileSync('ditto',['-c','-k','--norsrc','--noextattr','dist/scan','dist/Relaypad-scanner.zip'])
