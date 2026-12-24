// Centers and sizes in a reference viewport. Positions scale independently
// along each axis. Uniform button scaling preserves circles on wide phones.
const padGeometry={
  landscape:{width:800,height:340,items:[
    [41,246,54],[98,303,54],[155,246,54],[98,189,54],
    [445,194,80,40],[548,313,70,40],[255,302,70,40],[347,194,90,40],
    [626,176,68],[693,243,68],[760,176,68],[693,109,68],
    [594,32,115,50],[206,32,115,50],[727,32,125,50],[73,32,125,50],
    [355,253,80,40],[445,253,80,40],
    [225,139,140],[548,228,116],[400,89,210,144]
  ]},
  portrait:{width:380,height:680,items:[
    [35,520,56],[94,579,56],[153,520,56],[94,461,56],
    [239,215,90,42],[286,643,78,42],[94,643,78,42],[141,215,90,42],
    [225,520,60],[286,581,60],[347,520,60],[286,459,60],
    [316,108,108,54],[64,108,108,54],[316,42,108,54],[64,42,108,54],
    [141,265,90,42],[239,265,90,42],
    [92,361,134],[288,361,134],[190,101,126,154]
  ]}
}

function readLayoutFile(text,orientation){
  const data=JSON.parse(text)
  if(data?.format!=='relaypad-1' || data.orientation!==orientation ||
     !Array.isArray(data.controls) || data.controls.length!==padGeometry[orientation].items.length)
    throw Error('Choose a Relaypad layout for '+orientation+' orientation.')
  return data.controls.map(value=>{
    const {x,y,scale,hidden}=value??{}
    if(![x,y,scale].every(Number.isFinite) || x<0 || x>1 || y<0 || y>1 ||
       scale<60 || scale>170 || typeof hidden!=='boolean')
      throw Error('This layout has invalid controls.')
    return {x,y,scale,hidden}
  })
}

function createLayout(surface,controls,releaseAll){
  const find=id=>document.querySelector('#'+id)
  const bar=find('bar'), editor=find('editor'),part=find('part'),size=find('size')
  const profile=find('profile'),hide=find('hide')
  const names=controls.map(([label],i)=>label||['Left stick','Right stick','Touchpad'][i-18])
  part.innerHTML=names.map((name,i)=>'<option value="'+i+'">'+name+'</option>').join('')
  const media=matchMedia('(orientation: portrait)')
  const key='relaypad.layouts.v1'
  let saved={}
  try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
  if(typeof saved!=='object'||Array.isArray(saved))saved={}
  let editing=false,selected=9,drag=null,layout,geometry,orientation,active
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(hi,n))
  function load(index){
    active=index
    profile.value=String(index)
    const data=saved[orientation+'.'+index]
    layout=geometry.items.map(([x,y,w,h=w],i)=>{
      const v=data?.[i]
      const item={x:x/geometry.width,y:y/geometry.height,w,h,scale:100,hidden:false}
      if(v && [v.x,v.y,v.scale].every(Number.isFinite)){
        item.x=clamp(v.x,0,1)
        item.y=clamp(v.y,0,1)
        item.scale=clamp(v.scale,60,170)
        item.hidden=v.hidden===true
      }
      return item
    })
    render()
  }
  function render(){
    const width=surface.clientWidth,height=surface.clientHeight
    if(!width||!height)return
    const unit=Math.min(width/geometry.width,height/geometry.height)
    layout.forEach(({x,y,w,h,scale,hidden},i)=>{
      const el=surface.children[i]
      el.hidden=hidden
      const factor=unit*scale/100
      const a=w*factor,b=h*factor
      const cx=clamp(x*width,a/2,width-a/2)
      const cy=clamp(y*height,b/2,height-b/2)
      el.classList.toggle('chosen',editing&&selected===i)
      Object.assign(el.style,{left:cx+'px',top:cy+'px',width:a+'px',height:b+'px',
        fontSize:clamp(Math.min(a,b)*(i<4||i>=8&&i<=11 ? .43 : .32),10,32)+'px'})
    })
    part.value=String(selected)
    size.value=layout[selected].scale
    hide.textContent=layout[selected].hidden?'Show':'Hide'
  }
  function resetView(){
    drag=null
    releaseAll()
    editing=false
    bar.hidden=false
    editor.hidden=true
    surface.classList.toggle('editing',false)
    orientation=media.matches?'portrait':'landscape'
    geometry=padGeometry[orientation]
    const index=saved[orientation]
    load([0,1,2].includes(index)?index:0)
  }
  function start(e,i,el){
    if(!editing)return false
    if(drag)return true
    selected=i
    const rect=el.getBoundingClientRect()
    drag={id:e.pointerId,x:e.clientX-rect.left-rect.width/2,y:e.clientY-rect.top-rect.height/2}
    el.setPointerCapture(e.pointerId)
    render()
    return true
  }
  function move(e){
    if(!editing)return false
    if(drag?.id===e.pointerId){
      const r=surface.getBoundingClientRect()
      layout[selected].x=clamp((e.clientX-r.left-drag.x)/r.width,0,1)
      layout[selected].y=clamp((e.clientY-r.top-drag.y)/r.height,0,1)
      render()
    }
    return true
  }
  function end(id){if(drag?.id===id)drag=null}
  find('edit').onclick=()=>{
    releaseAll()
    editing=true
    bar.hidden=true
    editor.hidden=false
    surface.classList.toggle('editing',true)
    render()
  }
  const upload=find('upload')
  profile.onchange=()=>{
    drag=null
    const action=profile.value
    profile.value=String(active)
    if(action==='import'){upload.click();return}
    if(action==='export'){
      const data={format:'relaypad-1',orientation,controls:layout.map(({x,y,scale,hidden})=>({x,y,scale,hidden}))}
      const link=document.createElement('a')
      link.href=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:'application/json'}))
      link.download='relaypad-'+orientation+'-'+(active+1)+'.json'
      link.click()
      setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      return
    }
    load(Number(action))
  }
  upload.onchange=async()=>{
    const file=upload.files[0]
    upload.value=''
    if(!file)return
    try{
      if(file.size>32768)throw Error('Layout too large.')
      const text=await file.text()
      if(!editing)return
      const values=readLayoutFile(text,orientation)
      layout.forEach((item,i)=>Object.assign(item,values[i]))
      render()
    }catch(error){alert(error instanceof SyntaxError?'Choose a JSON layout file.':error.message)}
  }
  part.onchange=()=>{drag=null;selected=Number(part.value);render()}
  size.oninput=()=>{layout[selected].scale=Number(size.value);render()}
  hide.onclick=()=>{layout[selected].hidden=!layout[selected].hidden;render()}
  find('restore').onclick=()=>{
    const data=saved[orientation+'.'+active]
    delete saved[orientation+'.'+active]
    load(active)
    saved[orientation+'.'+active]=data
  }
  find('cancel').onclick=resetView
  find('save').onclick=()=>{
    saved[orientation+'.'+active]=layout
    saved[orientation]=active
    try{localStorage.setItem(key,JSON.stringify(saved))}
    catch{alert('Storage unavailable. Changes will last for this session only.')}
    resetView()
  }
  media.addEventListener('change',resetView)
  new ResizeObserver(render).observe(surface)
  resetView()
  return {start,move,end,get editing(){return editing}}
}
