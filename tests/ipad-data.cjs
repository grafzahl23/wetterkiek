// Daten- und Zeitlogik ohne Browseruhr oder Netz prüfen.
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const src = path.join(__dirname, '../Wetterkiek/skins/Wetterkiek/ipad')
const root = process.argv[2] || '.station/public_html/wetterkiek/ipad'
const original = JSON.parse(fs.readFileSync(path.join(root, 'v1/status.json')))
const code = name => fs.readFileSync(path.join(src, name+'.js'),'utf8')
function client(start=original.row.t, saved={}) {
  let time = start, pending, timeout, next, busy = 0, requests = 0
  const elements = {}
  function node(id) {
    if (!elements[id]) elements[id] = { style:{}, options:[], appendChild(){}, setAttribute(){},
      addEventListener(name,fn){this[name]=fn}, getContext(){return {}}, getBoundingClientRect(){return {top:320}},
      clientWidth:960, clientHeight:220, offsetHeight:42 }
    return elements[id]
  }
  const app = {
    Date: class extends Date { static now() { return time * 1000 } },
    document: { body:{}, documentElement:{lang:'de'}, hidden:false, addEventListener(name,fn){this[name]=fn},
      querySelectorAll(){return []}, createElement(){return {setAttribute(){}}},getElementById:node },
    location:{pathname:'/ipad/'}, addEventListener(){}, requestAnimationFrame(){},
    localStorage:{getItem(){return JSON.stringify(saved)},setItem(key,data){Object.assign(saved,JSON.parse(data))}},
    innerHeight:704,pageYOffset:0, setInterval(fn){app.tick=fn},
    setTimeout(fn,ms) {
      if (busy) timeout = fn
      else next = {fn,ms}
      return fn
    },
    clearTimeout(fn) { if (next && next.fn === fn) next = null },
    XMLHttpRequest: class {
      open(method,url,async) {
        assert.ok(async && method==='GET')
        assert.equal(busy++,0)
        this.url = url
      }
      send(){pending = this; requests++}
      abort(){busy--}
      getResponseHeader(){return new Date(time*1000).toUTCString()}
    }
  }
  app.window = app
  vm.createContext(app)
  vm.runInContext([code('data'),code('chart'),code('app')].join('\n'),app)
  // Für die Taktprüfung werden die Kurven separat durch die Browserprüfung abgedeckt.
  const loadSeries = app.loadSeries
  app.loadSeries = () => {}
  return {
    app,node,loadSeries,
    pending(){return pending && pending.url},
    sleep(seconds){time+=seconds},
    respond(data, status=200) {
      const req = pending
      pending = null
      busy--
      req.responseText = typeof data==='string'?data:JSON.stringify(data)
      req.status = status
      req.onload()
    },
    advance(seconds) { assert.equal(next.ms, seconds*1000);time+=seconds;next.fn() },
    timeout(){time+=15;timeout()},
    count(){return requests}
  }
}
{
  // Uhr des Berichts, unabhängig von Messzeit und Zeitzone des Browsers.
  const day=original.days[29], rise=day+8*3600, sunset=day+17*3600
  const sun={...original,rise,sunset}, saved={night:false}
  const c=client(rise-15,saved), a=c.app, menu=c.node('theme')
  const select=mode=>{menu.value=mode;menu.onchange()}
  c.respond(sun)
  assert.equal(menu.value,'auto')
  assert.equal(a.night,true)
  c.sleep(15)
  a.tick()
  assert.equal(a.night,false)
  const bounds=[a.from,a.to]
  a.marked=a.to
  c.sleep(sunset-rise-15)
  a.lastTick=sunset-15
  a.tick()
  assert.equal(a.night,false)
  c.sleep(15)
  a.tick()
  assert.equal(a.night,true)
  assert.equal(a.marked,a.to)
  assert.deepEqual([a.from,a.to],bounds)
  assert.equal(c.count(),1)
  select('light')
  a.footer()
  assert.equal(a.night,false)
  const restart=client(sunset,saved)
  restart.respond(sun)
  assert.equal(restart.app.night,false)
  assert.equal(restart.node('theme').value,'light')
  select('auto')
  assert.equal(a.night,true)
  assert.equal(saved.theme,'auto')
  c.sleep(86400)
  select('light')
  select('auto')
  assert.equal(a.night,false,'Gestern gilt nicht für heute')
  a.wake()
  c.respond({...sun,rise:rise+86400,sunset:sunset+86400})
  assert.equal(a.night,true)
  for (const bad of [null,undefined,'12:00',sunset]) {
    const d=client(rise,{night:true})
    d.respond({...sun,rise:bad})
    assert.equal(d.app.errorText,'')
    assert.equal(d.app.night,true)
  }
  const d=client(rise-60,{night:true})
  d.respond(sun)
  d.app.clockOffset=60
  d.app.footer()
  assert.equal(d.app.night,false)
}
if (process.argv[3]) {
  const history=JSON.parse(fs.readFileSync(process.argv[3]))
  const c=client(history[0].row.t), a=c.app
  const high={cache:0,points:0,total:0,blocks:0}
  function observe(buffer=[]) {
    const cache=a.cache.reduce((n,block)=>n+block.rows.length,0)
    const counts={cache,points:a.points.length,blocks:a.cache.length,
      total:cache+a.points.length+a.openHour.length+buffer.length}
    for (const k in counts) high[k]=Math.max(high[k],counts[k])
    assert.ok(cache<=1750 && counts.blocks<=16 && counts.points<=1024 && counts.total<=4096)
  }
  const append=a.append
  a.append=(...args)=>{append(...args);observe(args[0])}
  a.loadSeries=c.loadSeries
  function supply(status) {
    let bytes=0, requests=0
    while (c.pending()) {
      const url=c.pending().split('?')[0]
      const body=url==='v1/status.json'?JSON.stringify(status):fs.readFileSync(path.resolve(root,url),'utf8')
      bytes+=Buffer.byteLength(body)
      requests++
      c.respond(body)
    }
    assert.equal(a.errorText+a.chartError,'')
    assert.equal(a.points.at(-1).t,a.to)
    observe()
    return {requests,bytes,groups:a.points.length}
  }
  history.forEach((s,i)=>{
    if (i) c.advance(s.refresh)
    const result=supply(s)
    console.log(s.row.time,result)
    assert.equal(result.requests,[5,1,1,4,1][i])
    assert.equal(a.from,s.row.t-86400)
    assert.equal(a.points[0].start,a.from)
    assert.ok(a.points.every(p=>!p.rain.incomplete))
  })
  for (const f of ['outTemp','windSpeed']) {
    a.loadSeries=()=>{}
    a.pick(f)
    a.choose(7)
    a.cache=[]
    a.openHour=[]
    a.loadSeries=c.loadSeries
    a.loadSeries()
    const result=supply(original)
    console.log('30 Tage ohne Cache',f,result)
    assert.ok(result.requests<=12 && result.bytes<=192*1024)
  }
  const fields=original.groups.map(g=>g[0])
  for (let i=0;i<50;i++) {
    a.pick(fields[i%fields.length])
    a.choose(i%8)
    supply(original)
  }
  console.log('Höchststände nach 50 Wechseln',high)
  // Die Statusdatei ist schon da, ein Abschnitt der neuen Stunde fehlt noch.
  for (const problem of [404,'defekt','alt']) {
    const d=client(history[2].row.t), state=d.app
    state.loadSeries=d.loadSeries
    d.respond(history[2])
    const file=()=>JSON.parse(fs.readFileSync(path.resolve(root,d.pending().split('?')[0])))
    while (d.pending()) d.respond(file())
    const previous=state.points, left=state.from, right=state.to
    state.marked=previous[25].t
    d.advance(60)
    d.respond(history[3])
    d.respond(file())
    assert.match(d.pending(),/early\//)
    if (problem===404) d.respond({},404)
    else if (problem==='defekt') d.respond('{')
    else d.respond({...file(),gen:'a'.repeat(20)})
    assert.equal(state.points,previous)
    assert.equal(state.from,left)
    assert.equal(state.to,right)
    assert.equal(state.chartError,problem===404?'HTTP 404':'Datenfehler')
    d.advance(5)
    d.respond(history[3])
    while (d.pending()) d.respond(file())
    assert.equal(state.chartError,'')
    assert.equal(state.to,right+60)
    assert.equal(state.points.at(-1).t,right+60)
    assert.equal(state.marked,previous[25].t)
  }
}
for (const [status,body,error] of [[304,{},'HTTP 304'],[0,{},'HTTP 0'],[404,{},'HTTP 404'],
    [503,{},'HTTP 503'],[200,'{','Datenfehler'],[200,{...original,v:9},'Datenfehler'],
    [200,{...original,pressureChange3h:'x'},'Datenfehler'],[null,null,'Zeitlimit']]) {
  const c=client()
  if (status===null) c.timeout()
  else c.respond(body,status)
  assert.equal(c.app.errorText,error)
  assert.equal(c.app.lastOK,0)
  assert.equal(c.app.statusData,undefined)
  c.advance(5)
  c.respond(original)
  assert.equal(c.app.errorText,'')
  assert.equal(c.app.failures,0)
  assert.equal(c.app.statusData.row.t,original.row.t)
}
{
  const c=client()
  c.respond({...original,first:null,row:null,live:null,through:0,low:null,high:null,rain:null})
  assert.equal(c.node('outTemp').textContent,'–')
  assert.equal(c.node('pressureTrend').textContent,'–')
  const sample=structuredClone(original)
  sample.gen='b'.repeat(20)
  sample.lang='en'
  sample.name='Test & <b>station</b>'
  for (const field of ['UV','radiation']) if (!sample.fields.includes(field)) {
    sample.fields.push(field)
    sample.groups.push([field])
  }
  sample.row.v={outTemp:32,dewpoint:25,windSpeed:0,windDir:32,UV:0,radiation:0}
  sample.units.outTemp='°F'
  sample.units.radiation='W/m²'
  sample.digits.UV=1
  c.advance(original.refresh)
  c.respond(sample)
  assert.equal(c.node('tempUnit').textContent,'°F')
  assert.equal(c.node('windDir').textContent,'–')
  assert.equal(c.node('rainRate').textContent,'–')
  assert.match(c.node('sensor').textContent,/UV 0.0/)
  assert.equal(c.node('name').textContent,sample.name)
}
{
  const c=client(), s=structuredClone(original)
  s.digits.barometer=1
  s.units.barometer='mbar'
  s.row.v.barometer=1013
  c.respond(s)
  for (const [change,label] of [[1.24,'↗ +1,2 mbar'],[-1.24,'↘ −1,2 mbar'],
    [-.01,'→ 0,0 mbar'],[0,'→ 0,0 mbar'],[null,'–']]) {
    c.advance(s.refresh)
    c.respond({...s,pressureChange3h:change})
    assert.equal(c.node('pressureTrend').textContent,label)
  }
}
{
  const c=client()
  c.respond(original)
  assert.equal(c.node('age').textContent,'Messung und Abruf gerade eben')
  c.advance(original.refresh)
  c.respond(original)
  assert.equal(c.node('age').textContent,'Messung vor '+original.refresh/60+' Min.  ·  Abruf gerade eben')
  c.node('times').onclick()
  assert.match(c.node('age').textContent,/Messung .* \d\d:\d\d .*Abruf .* \d\d:\d\d:\d\d/)
  c.sleep(15)
  c.app.footer()
  assert.doesNotMatch(c.node('age').textContent,/\d:\d/)
  assert.equal(c.app.age(3600),'vor 1 Std.')
  assert.equal(c.app.age(86400),'vor 1 Tag')
  assert.equal(c.app.age(172800),'vor 2 Tagen')
}
for (const seconds of [60,300,1200]) {
  const c=client(), s=structuredClone(original)
  s.interval=s.row.seconds=s.refresh=seconds
  c.respond(s)
  c.advance(seconds)
  c.app.pump()
  assert.equal(c.count(),2)
  c.respond(s)
  assert.equal(c.app.lastOK,s.row.t+seconds)
  c.app.document.hidden=true
  c.app.document.visibilitychange({type:'visibilitychange'})
  c.app.wake({type:'online'})
  assert.equal(c.count(),2)
  c.sleep(7200)
  c.app.document.hidden=false
  c.app.document.visibilitychange({type:'visibilitychange'})
  c.app.wake({type:'focus'})
  c.app.wake({type:'pageshow'})
  c.app.wake({type:'online'})
  assert.equal(c.count(),3)
  c.respond(s)
}
{
  const c=client()
  c.respond(original)
  const first=c.app.lastOK
  c.app.due=true
  c.app.pump()
  c.timeout()
  for (const [wait,status,body] of [[5,503,{}],[10,200,'<html>'],[20,200,{v:3}],
    [40,404,{}],[80,304,{}],[160,0,{}],[300,200,{...original,rain:-1}]]) {
    c.advance(wait)
    c.respond(body,status)
    assert.ok(c.app.errorText)
    assert.equal(c.app.lastOK,first)
    assert.equal(c.app.statusData.row.t,first)
  }
  c.advance(300)
  c.respond(original)
  assert.equal(c.app.failures,0)
  c.advance(original.refresh)
  c.respond(original)
  assert.equal(c.node('retry').textContent,'↻ Veraltet')
  const future=structuredClone(original)
  future.row.t=c.app.stamp()+120
  future.through=Math.floor(future.row.t/3600)*3600
  future.live=future.row.t===future.through ? null :
    '../live/'+'a'.repeat(20)+'/'+future.through/3600+'.json?t='+future.row.t
  c.app.due=true
  c.app.pump()
  c.respond(future)
  assert.equal(c.node('retry').textContent,'↻ Uhr prüfen')
}
{
  const c=client(), a=c.app
  c.respond(original)
  const task={base:0,a:0,b:900}
  function series(f,rows,step) {
    a.field=f
    a.from=task.a
    const result=[]
    a.append(result,task,rows,step)
    return a.finishSeries(result)
  }
  assert.equal(series('outTemp',[[300,300,10],[900,600,16]],3600)[0].outTemp.value,14)
  const wind=series('windSpeed',[[300,300,2,7,359],[900,600,1,7,1]],3600)[0]
  assert.equal(wind.windGust.high,300)
  assert.equal(Math.round(wind.windDir.value)%360,0)
  assert.equal(series('windSpeed',[[300,300,2,7,90],[900,600,1,7,270]],3600)[0].windDir.value,undefined)
  assert.equal(series('rain',[[300,300,.4,1.6],[900,600,.8,1.6]],3600)[0].rainRate.high,300)
  const rain=series('rain',[[300,300,.4],[900,300,.8]],0)
  assert.ok(rain[1].rain.incomplete && rain[1].breakBefore && Math.abs(rain[1].rain.value-1.2)<1e-10)
  a.points=rain
  assert.equal(a.nearest(450),-1)
  task.a=300
  assert.equal(series('rain',[[300,300,.4],[900,300,.8]],0)[0].rain.value,.8)
  const raw=[[60,60,.2],[120,60,.4],[180,60,.8],[240,60,0],[300,60,0]]
  for (const boundary of [119,120,121]) {
    task.a=boundary
    assert.ok(Math.abs(series('rain',raw,300)[0].rain.value - (boundary<120?1.2:.8))<1e-10)
  }
  a.from=60
  const merged=[]
  a.append(merged,{a:60,b:300,base:0},raw,300)
  a.append(merged,{a:300,b:600,level:300,base:0},[[600,[300,0,.4],null]],300)
  a.append(merged,{a:600,b:720,open:true},[
    {t:600,seconds:60,v:{rain:.4}}, {t:660,seconds:60,v:{rain:.2}},{t:720,seconds:60,v:{rain:.2}}],300)
  assert.equal(merged.length,3)
  assert.ok(Math.abs(a.finishSeries(merged)[2].rain.value-2)<1e-10)
  a.statusData.offsets=[[0,3600],[1711846800,7200],[1729990800,3600]]
  assert.equal(a.clock(1711846799,true),'01:59:59')
  assert.equal(a.clock(1711846800,true),'03:00:00')
  assert.equal(a.dateTime(1729989000,true),'27.10. 02:30 UTC+02:00')
  assert.equal(a.dateTime(1729992600,true),'27.10. 02:30 UTC+01:00')
}
{
  const c=client(), a=c.app
  c.respond(original)
  assert.equal(a.field,'overview')
  assert.equal(a.to-a.from,86400)
  a.loadSeries=c.loadSeries
  const load=()=>{
    while (c.pending()) {
      const file=path.resolve(root,c.pending().split('?')[0])
      assert.ok(fs.statSync(file).size<=65536)
      c.respond(JSON.parse(fs.readFileSync(file)))
    }
    assert.equal(a.chartError,'')
  }
  a.loadSeries()
  load()
  assert.ok(a.points.length>=288 && a.points.length<=289)
  const last=a.points.at(-1), now=original.row.t
  assert.equal(last.t,now)
  assert.equal(a.points[0].start,now-86400)
  assert.ok(a.points.every(p=>p.outTemp && p.dewpoint && p.rain && p.rainRate && !p.rain.incomplete))
  assert.match(a.details(last),/Temperatur.*Taupunkt.*Summe.*Regenrate/)
  const expected=[]
  for (const task of ['outTemp','rain']) {
    const raw=[]
    a.field=task
    for (const t of a.tasksFor(original,0)) {
      const file=path.resolve(root,t.url.split('?')[0])
      const block=JSON.parse(fs.readFileSync(file))
      a.append(raw,t,t.open?block:block.rows,300)
    }
    expected.push(a.finishSeries(raw))
  }
  a.field='overview'
  expected.forEach((rows,k)=>{
    assert.equal(rows.length,a.points.length)
    rows.forEach((r,i)=>{
      assert.equal(a.points[i].t,r.t)
      for (const f of k?['rain','rainRate']:['outTemp','dewpoint']) {
        assert.ok(Math.abs(a.points[i][f].value-r[f].value)<1e-8)
        if (f!=='rain') assert.equal(a.points[i][f].high,r[f].high)
      }
    })
  })
  a.marked=last.t
  a.pick('outTemp')
  load()
  assert.equal(a.from,original.days[29])
  assert.equal(a.marked,null)
  c.node('back').onclick()
  load()
  assert.equal(a.to-a.from,86400)
  assert.equal(a.field,'overview')
  assert.equal(a.points.at(-1).rain.value,last.rain.value)
  // Das Fenster der Übersicht bleibt beim Ziehen und Spreizen fest.
  a.canvas.width=960
  a.left=50
  a.right=910
  a.canvas.getBoundingClientRect=()=>({left:0,width:960})
  for (const distance of [0,100]) {
    a.begin({x:250,y:20,distance,ids:'1'},true)
    a.move({x:450,y:20,distance:distance*2,ids:'1'})
    a.end()
    assert.equal(a.from,now-86400)
    assert.equal(a.to,now)
    assert.equal(a.marked,null)
  }
  // Auch am Stundenwechsel darf die Antwort vom vorherigen Block nicht einfließen.
  const next=structuredClone(original)
  next.row.t=next.through=original.through+3600
  next.live=null
  a.accept(next)
  assert.equal(a.from,next.through-86400)
  assert.equal(a.to,next.through)
  const [edge,early,late]=a.tasksFor(next,300)
  assert.equal(edge.a,a.from)
  assert.equal(edge.b,early.a)
  assert.equal(early.b,late.a)
  assert.equal(late.b,a.to)
  assert.throws(()=>a.decode(edge,{v:1,gen:next.gen,field:'overview',step:0,
    base:edge.base,through:edge.b+3600,rows:[]},next),/Datenfehler/)
}
{
  const c=client(), a=c.app
  c.respond(original)
  a.pick('outTemp')
  a.choose(4)
  a.points=[{t:a.to,start:a.to-60,outTemp:{value:1}}]
  a.canvas.width=960
  a.left=60
  a.right=900
  a.canvas.getBoundingClientRect=()=>({left:0,width:960})
  const from=a.from, span=a.to-a.from
  a.begin({x:270,y:20,distance:0,ids:'1'},true)
  a.move({x:690,y:20,distance:0,ids:'1'})
  assert.equal(a.from,from-span/2)
  assert.equal(a.to-a.from,span)
  a.cancel()
  assert.equal(a.from,from)
  a.begin({x:270,y:20,distance:100,ids:'1/2'},false)
  a.move({x:270,y:20,distance:200,ids:'1/2'})
  assert.equal(a.from,from+span/8)
  assert.equal(a.to-a.from,span/2)
  a.end()
  assert.equal(a.live,false)
  assert.equal(a.marked,null)
  const frozen=a.from
  const newer=structuredClone(original)
  newer.row.t+=60
  newer.row.v.outTemp=37
  a.accept(newer)
  assert.equal(a.from,frozen)
  assert.equal(c.node('outTemp').textContent,'37,0')
  a.action('live')
  assert.equal(a.to,newer.row.t)
  assert.equal(a.to-a.from,span/2)
  a.marked=a.from+span/8
  const anchor=a.marked
  a.action('plus')
  assert.equal(a.from+span/16,anchor)
  a.action('reset')
  assert.equal(a.to-a.from,span)
}
{
  const c=client(), a=c.app
  c.respond(original)
  a.pick('outTemp')
  const limit=original.days[30], s=structuredClone(original)
  s.row.t=limit
  s.through=limit
  a.accept(s)
  assert.equal(a.to,limit)
  assert.equal(a.from,s.days[29])
  const next=structuredClone(s)
  next.row.t+=60
  next.days.shift()
  next.days.push(limit+86400)
  next.begin=next.days[0]
  a.accept(next)
  assert.equal(a.to,limit+60)
  assert.equal(a.from,limit)
  a.live=false
  a.from=original.days[0]
  a.to=a.from+3600
  next.row.t+=60
  a.accept({...next,row:{...next.row,t:limit+180}})
  assert.match(a.chartError,/abgelaufen/)
  assert.equal(a.points.length,0)
}
{
  const c=client(), a=c.app, segments=[], rotations=[], labels=[], shades=[]
  const all=structuredClone(original)
  for (const f of ['UV','radiation']) if (!all.fields.includes(f)) {
    all.fields.push(f)
    all.groups.push([f])
  }
  c.respond(all)
  let start
  a.ctx = {
    clearRect(){segments.length=rotations.length=labels.length=shades.length=0},
    fillRect(x,y,w,h){shades.push({x,y,w,h,color:this.fillStyle})},
    fillText(text,x){if (/^\d\d:\d\d$/.test(text)) labels.push({text,x,align:this.textAlign,bold:this.font.startsWith('bold')})},
    save(){},restore(){},clip(){},rect(){},
    beginPath(){},fill(){},stroke(){},arc(){},translate(){},rotate(angle){rotations.push(angle)},
    moveTo(x,y){start=[x,y]},lineTo(x,y){segments.push([...start,x,y]);start=[x,y]}
  }
  a.to=original.through
  a.from=a.to-3600
  const from=a.from
  const plot=(f,rows,step=0)=>{
    a.field=f
    a.resolution=step
    a.drawing=false
    const r=[]
    a.append(r,{base:from,a:from,b:a.to},rows,step)
    a.points=a.finishSeries(r)
    a.marked=null
    a.draw()
    assert.equal(c.node('detail').textContent,'')
    if (a.points.length) a.marked=a.points[a.points.length-1].t
    a.draw()
    assert.ok(segments.flat().every(Number.isFinite))
    assert.equal(a.from,from)
    return c.node('detail').textContent
  }
  for(const f of Object.keys(a.groups)) {
    assert.match(plot(f, [[60,60,1,1,1]]), /1/)
    plot(f,[])
    assert.equal(c.node('notice').textContent,'Keine Messdaten')
  }
  assert.match(plot('outTemp',[[60,60,-4],[120,60,-4]]),/-4,0 °C/)
  plot('outTemp',[[60,60,2],[600,60,-4]])
  assert.ok(segments.every(([x,y,u,v])=>x===u || y===v))
  const rain=plot('rain',[[60,60,.4],[120,60,.8],[360,60,.4]])
  assert.match(rain,/Summe 1,6 mm.*Lücke/)
  assert.ok(segments.every(([x,y,u,v])=>x===u || y===v))
  plot('windSpeed',[[60,60,1,3,0]])
  assert.deepEqual(rotations,[0])
  assert.match(plot('outTemp',[[60,60,0],[120,60,10],[180,60,5],[240,60,10],[300,60,5]],300),/Ø 6,0 °C.*Taupunkt Ø –$/)
  assert.equal(a.points[0].outTemp.lo,0)
  assert.equal(a.points[0].outTemp.hi,10)
  // Stationszeit, auch wenn die Mitternacht kein regulärer Teilstrich ist.
  const mid=Date.parse('2026-03-29T00:00:00+01:00')/1000
  const overview=(end,expected)=>{
    a.from=end-86400
    a.to=end
    a.draw()
    assert.deepEqual(labels.filter(l=>l.bold).map(l=>l.text),expected.map(()=>'00:00'))
    assert.equal(shades.length,expected.length?2:0)
    const x=t=>a.left+(t-a.from)/86400*(a.right-a.left)
    for (const rect of shades) {
      assert.equal(rect.x,a.left)
      assert.equal(rect.w,x(expected.at(-1))-a.left)
      assert.equal(rect.color,a.night?'#203547':'#eff4f8')
      for (const t of expected) {
        const dashes=segments.filter(([u,y,v,z])=>u===x(t)&&v===u&&y>=rect.y&&z<=rect.y+rect.h&&z-y===5)
        assert.ok(dashes.length>=2)
        assert.equal(dashes[1][1]-dashes[0][1],9)
      }
    }
    labels.sort((l,r)=>l.x-r.x)
    assert.equal(labels[0].text,a.clock(a.from))
    assert.equal(labels.at(-1).text,a.clock(a.to))
    let right=0
    for (const l of labels) {
      const width=l.bold?42:36
      const left=l.x-(l.align==='left'?0:l.align==='right'?width:width/2)
      assert.ok(left>=right && left+width<=a.canvas.width)
      right=left+width
    }
  }
  a.field='overview'
  a.marked=null
  a.points=[]
  a.statusData.days=[mid-86400,mid,mid+23*3600]
  a.statusData.offsets=[[mid-86400,3600],[mid+7200,7200]]
  for (const night of [true,false]) {
    a.night=night
    overview(mid-60,[mid-86400])
    overview(mid,[mid-86400,mid])
    overview(mid+60,[mid])
    overview(mid+16*3600,[mid])
    overview(mid+23*3600+60,[mid,mid+23*3600])
  }
  a.statusData.days=[mid,mid+25*3600]
  a.statusData.offsets=[[mid,3600],[mid+3*3600,0]]
  overview(mid+24*3600+60,[])
  a.field='outTemp'
  a.from=mid-3600
  a.to=mid+3600
  a.points=[{t:mid,outTemp:{value:1,lo:1,hi:1}}]
  a.draw()
  assert.equal(shades.length,0)
  assert.ok(labels.every(l=>!l.bold))
  a.ctx=null
  a.draw()
  assert.match(c.node('notice').textContent,/Canvas/)
}
{
  const c=client(), a=c.app
  c.respond(original)
  a.pick('outTemp')
  a.choose(4)
  a.points=[{t:a.to,start:a.to-60,outTemp:{value:1}}]
  a.canvas.width=960
  a.left=60
  a.right=900
  a.canvas.getBoundingClientRect=()=>({left:0,width:960})
  const tap=(type,pts)=>{
    let prevented=false
    a.canvas[type]({type, touches:pts.map(([identifier,clientX,target=a.canvas])=>
      ({identifier,clientX,target,clientY:100})), preventDefault(){prevented=true}})
    return prevented
  }
  assert.equal(tap('touchstart',[[1,270]]),true)
  tap('touchmove',[[1,277]])
  tap('touchend',[])
  assert.ok(a.marked)
  tap('touchstart',[[1,270]])
  tap('touchstart',[[1,270],[2,370]])
  tap('touchmove',[[2,420],[1,220]])
  const mid=a.from
  tap('touchend',[[1,220]])
  tap('touchmove',[[1,220]])
  assert.equal(a.from,mid)
  tap('touchcancel',[])
  assert.equal(a.gesture,null)
  assert.equal(a.to-a.from,86400)
  const prior=a.marked
  a.canvas.mousedown({button:0,clientX:480,clientY:100})
  a.document.mouseup()
  assert.equal(a.marked,prior)
  assert.equal(tap('touchstart',[[1,120],[2,140],[3,170]]),false)
  assert.equal(tap('touchstart',[[1,120],[2,140,{}]]),false)
  tap('touchstart',[[1,300]])
  tap('touchend',[])
  assert.equal(a.marked,a.from+86400*240/840)
  a.ignoreMouse=0
  a.canvas.mousedown({button:0,clientX:480,clientY:100})
  a.document.mouseup()
  assert.equal(a.marked,a.from+43200)
  a.action('prev')
  const past=a.from
  a.action('next')
  assert.equal(a.from,past+43200)
  for(let i=0;i<10;i++) a.action('plus')
  a.controls()
  assert.equal(c.node('plus').disabled,true)
  a.action('reset')
  a.controls()
  assert.equal(c.node('next').disabled,true)
  assert.equal(a.to-a.from,86400)
}
for (const dayHours of [23,25]) {
  const c=client(), a=c.app, s=structuredClone(original)
  s.row.t=s.days[30]=s.days[29]+dayHours*3600
  s.through=s.row.t
  s.live=null
  c.respond(s)
  assert.equal(a.to-a.from,86400)
  a.pick('outTemp')
  assert.equal(a.to-a.from,dayHours*3600)
  a.choose(4)
  assert.equal(a.to-a.from,86400)
}
{
  const c=client(), a=c.app
  c.respond(original)
  a.pick('outTemp')
  a.loadSeries=c.loadSeries
  a.choose(7)
  assert.match(c.pending(),/outTemp\/3600/)
  a.pick('windSpeed')
  a.pick('rain')
  a.points=[{t:a.to,start:a.to-60}]
  a.canvas.width=960
  a.right=900
  a.canvas.getBoundingClientRect=()=>({left:0,width:960})
  a.begin({x:200,y:40,ids:'1'},true)
  c.respond('ungültige alte Antwort')
  a.move({x:240,y:40,ids:'1'})
  assert.equal(c.pending(),null)
  a.end()
  assert.match(c.pending(),/rain\//)
  assert.equal(a.chartError,'')
  c.respond({v:1,gen:'falscher Stand'})
  assert.match(a.chartError,/Datenfehler/)
  assert.equal(a.points.length,1)
  c.advance(5)
  c.respond(original)
  assert.match(c.pending(),/rain\//)
}
{
  for (const interval of [60,300,1200]) {
    const c=client(), a=c.app
    const s=structuredClone(original)
    s.row.seconds=s.interval=s.refresh=interval
    c.respond(s)
    a.pick('outTemp')
    a.loadSeries=c.loadSeries
    for (const i of [0,1,2,3,4,5,6,7]) {
      a.tasksFor=()=>[]
      a.choose(i)
      assert.equal(a.to,s.row.t)
      const step=a.resolution || interval
      assert.ok(Math.ceil((a.to-a.from)/step)<=1024)
      if (interval===60 && i) assert.equal(a.resolution,[0,0,0,300,300,3600,3600][i-1])
      if (!i) assert.equal(a.from,s.days[29])
    }
    if (interval===60) {
      a.pick('windSpeed')
      for (const i of [1,2,3,4,5,6,7]) {
        a.choose(i)
        assert.equal(a.resolution,[0,300,600,600,3600,3600,3600][i-1])
      }
    }
    a.statusData.begin=s.row.t-3600
    a.choose(3)
    assert.equal(a.to-a.from,3600)
    a.draw=()=>{}
    a.controls()
    assert.match(c.node('range').textContent,/Teilweise/)
  }
}
console.log('iPad: Takte, Rückkehr, Fehlerfolge, Alter, Messwerte und Zeitwechsel OK')
