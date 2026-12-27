import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {cpSync,copyFileSync,writeFileSync,readFileSync} from 'node:fs'
import {icon} from './icons.js'
cpSync('scanner','dist/scan',{recursive:true})
// Include only the player UI in the static site. The manager stays on loopback.
const html=readFileSync('public/index.html','utf8')
  .replace(/<main hidden id="manager">[\s\S]*?<\/main>/,'')
  .replace('href="/style.css"','href="./style.css"')
  .replace('src="/layout.js"','src="./layout.js"')
  .replace('src="/app.js"','src="./play.js"')
writeFileSync('dist/scan/play.html',html)
for(const asset of ['layout.js','app.js','style.css'])copyFileSync('public/'+asset,'dist/scan/'+asset)
const home=readFileSync('scanner/index.html','utf8').replace('<!-- hosted-option -->',
  '<label id="stay"><input type="checkbox" id="hosted"> Stay on this site for HTTPS managers</label>')
// Keep hosted play in the installed scanner's browsing context. No navigation
// or session storage is required between a QR scan and the controller.
const panel=html.slice(html.indexOf('<div id="tuning"'),html.indexOf('<script src="./layout.js"'))
writeFileSync('dist/scan/index.html',home.replace('</main>',`</main>
<template id="controllerPanel">${panel}</template>
<link id="controllerStyle" rel="stylesheet" href="./style.css" media="not all">
<script src="./layout.js"></script>`))
const worker=readFileSync('scanner/sw.js','utf8').replace("const assets=[",
  "const assets=['play.html','play.js','layout.js','app.js','style.css',")
copyFileSync('node_modules/jsqr/dist/jsQR.js','dist/scan/jsQR.js')
copyFileSync('node_modules/jsqr/LICENSE','dist/scan/jsQR-LICENSE.txt')
for(const n of [192,512])writeFileSync('dist/scan/icon-'+n+'.png',icon(n))
const revision=createHash('sha256').update(worker)
for(const file of ['index.html','scan.js','target.js','jsQR.js','manifest.webmanifest','icon-192.png','icon-512.png',
  'play.html','play.js','layout.js','app.js','style.css'])revision.update(readFileSync('dist/scan/'+file))
writeFileSync('dist/scan/sw.js',worker.replace(/local-v\d+/,revision.digest('hex').slice(0,16)))
console.log('Serve dist/scan on your HTTPS domain as a standalone static site.')
if(process.platform==='darwin')execFileSync('ditto',['-c','-k','--norsrc','--noextattr','dist/scan','dist/Relaypad-scanner.zip'])
