/* KAMI Atlas – Offshore Study Desk.
   Loaded after the main script in index.html and shares its helpers (map, S, esc, km, buildAttacks, openSource …).
   Open sea data: EMODnet Human Activities (WFS), Bathymetry (WMS, depth profile), Geology (WMS), via api/sea.js. */
"use strict";
const SEA = (() => {
  const TYPES = {
    mine:   {label:"Minelaying",               de:"Minenlegung",            col:"#c9b6e8", ink:"#6a4a9c"},
    dump:   {label:"Munition dumping",         de:"Munitionsversenkung",    col:"#f4b6a8", ink:"#a83f2a"},
    jett:   {label:"Jettisoned bombs",         de:"Notabwurf",              col:"#f7cf9d", ink:"#955709"},
    ship:   {label:"Attack on ships",          de:"Angriff auf Schiffe",    col:"#a5dcdc", ink:"#176c74"},
    harbour:{label:"Raid on harbour or shipyard", de:"Angriff auf Hafen",   col:"#a9c9f0", ink:"#2d5fa6"},
    coast:  {label:"Raid on island or coast",  de:"Angriff auf Insel/Küste",col:"#bcd9a8", ink:"#4a6f2e"},
    flak:   {label:"Coastal flak or firing range", de:"Küstenflak, Schießgebiet", col:"#f1e2a0", ink:"#766007"},
    wreck:  {label:"Wreck",                    de:"Wrack",                  col:"#c4cdd4", ink:"#4f5c66"}
  };
  const CATS = {
    mine:   {label:"Sea mines",            col:"#c9b6e8", ink:"#6a4a9c"},
    bomb:   {label:"Bombs",                col:"#f7cf9d", ink:"#955709"},
    torpedo:{label:"Torpedoes and depth charges", col:"#a5dcdc", ink:"#176c74"},
    shell:  {label:"Shells and small calibre",   col:"#bcd9a8", ink:"#4a6f2e"},
    other:  {label:"Other or not identified",    col:"#c4cdd4", ink:"#4f5c66"}
  };
  /* what each event type can leave on the seabed */
  const LEAVES = {
    mine:   {cats:["mine"], items:[["Air-laid ground mines (RAF)","Magnetic or acoustic fuzes, roughly 1,000–2,000 lb. They lie on the seabed or sink into it."],["Moored mines","German EMA, UMA and similar types from defensive fields, also from the First World War. Anchors, chains and drifted mine bodies."]]},
    dump:   {cats:["mine","bomb","torpedo","shell","other"], items:[["Mixed dumped munitions","Shells, bombs, mines, torpedo warheads and depth charges, often in crates or heaps. Ammunition was also thrown overboard on the way to the dump site."]]},
    jett:   {cats:["bomb"], items:[["Jettisoned bombs","Dropped safe or armed, usually along the flight route and not on a target."]]},
    ship:   {cats:["bomb","torpedo","shell"], items:[["Bombs, rockets and aircraft ammunition","High-explosive and semi-armour-piercing bombs, rockets, 20 mm and cal .50 rounds."],["Torpedoes and depth charges","From air, submarine and escort attacks, and as cargo of sunk ships."]]},
    harbour:{cats:["bomb"], items:[["High-explosive bombs","Duds in basins, approaches and fairways beside the target."]]},
    coast:  {cats:["bomb","shell"], items:[["High-explosive bombs","Misses fell into the sea around islands and coastal batteries."],["Flak and coastal artillery shells","Fired out to sea from the defended position."]]},
    flak:   {cats:["shell"], items:[["Flak and artillery shells","About 2 cm to 28 cm, spread over the firing sector."]]},
    wreck:  {cats:["torpedo","shell","bomb"], items:[["The ship’s own ammunition","Shells, depth charges and torpedoes in and around the wreck."]]}
  };
  const AREA={dumps:["#f4b6a8","#a83f2a"],military:["#f1e2a0","#766007"],wind:["#a5dcdc","#176c74"]};
  const REGION = [3, 53, 15.6, 56.2];
  const PILOTS = [["Lübeck Bay",{type:"circle",lat:54.07,lon:10.95,r:12}],["Heligoland Bight",{type:"circle",lat:54.1,lon:7.9,r:25}],["Kadet Channel",{type:"circle",lat:54.5,lon:12.25,r:15}]];
  const SED = {
    "1":{label:"Mud to muddy sand",note:"Heavy objects can sink in and be covered. Sonar may miss them, so plan a magnetometer survey."},
    "2":{label:"Sand",note:"Sand moves with currents and storms. Objects can be buried and uncovered again, so survey results age."},
    "3":{label:"Coarse sediment",note:"Objects more often stay on the surface. Stones make sonar images harder to read."},
    "4":{label:"Mixed sediment",note:"Conditions change over short distances. Expect both buried and exposed objects."},
    "5":{label:"Rock and boulders",note:"Little burial, but boulders look like munitions on sonar and create many false contacts."}
  };
  const st = {on:false, ready:false, area:null, buf:5, tool:null, pts:[], docs:[], src:[], types:new Set(Object.keys(TYPES)),
    ly:{bathy:true, contours:false, sediment:false, finds:true, dumps:true, military:false, wrecks:false, wind:true},
    style:"atlas", data:{}, got:{}, state:{}, depth:null, sed:null, tok:0, showAll:false, srcTag:"", grid:null, pick:null, hidden:[]};
  try{ const s=JSON.parse(localStorage.getItem("khm-sea")||"{}"); Object.assign(st.ly,s.ly||{}); if(Number.isFinite(s.buf)) st.buf=s.buf; if(s.area) st.area=s.area; if(s.style) st.style=s.style; }catch{}
  const save = () => { try{ localStorage.setItem("khm-sea",JSON.stringify({ly:st.ly,buf:st.buf,area:st.area,style:st.style})); }catch{} };

  /* ---------- map panes and layers ---------- */
  const pane=(n,z,ev)=>{ const p=map.createPane(n); p.style.zIndex=z; if(!ev) p.style.pointerEvents="none"; return n; };
  pane("seaBathy",206); pane("seaSed",207); pane("seaCont",208); /* above the simplified land, whose coast is too coarse for sea work */ pane("seaBuf",256); pane("seaPoly",258,true); pane("seaEv",395,true); pane("seaPts",410,true); pane("seaDraw",430,true);
  const cv = L.canvas({pane:"seaPts",padding:.3}), svgBuf = L.svg({pane:"seaBuf",padding:.5});
  const G = {area:L.layerGroup(), ev:L.layerGroup(), draw:L.layerGroup(), finds:L.layerGroup(), dumps:L.layerGroup(), military:L.layerGroup(), wrecks:L.layerGroup(), wind:L.layerGroup(), grid:L.layerGroup()};
  const EMO='<a href="https://emodnet.ec.europa.eu" target="_blank" rel="noopener">EMODnet</a>';
  const wms=(url,layers,o)=>L.tileLayer.wms(url,{layers,format:"image/png",transparent:true,version:"1.1.1",maxZoom:19,...o});
  /* The depth service only offers strong colours. This filter reads the depth back from them and paints a pastel ramp
     (cream at the shore, mint, sky blue, lavender in deep water). It sits inside #map so that the PNG export takes it along. */
  const RAMP=["#fdf1e4","#e2f3ec","#cbe8f0","#b9d8f2","#bac8f0","#c6b9ea"];
  (function(){
    const ch=i=>RAMP.map(h=>(parseInt(h.slice(1+2*i,3+2*i),16)/255).toFixed(3)).join(" "), v="-1 .5 -.86 0 1.15", d=document.createElement("div");
    d.style.cssText="position:absolute;width:0;height:0;overflow:hidden"; d.setAttribute("aria-hidden","true");
    d.innerHTML=`<svg width="0" height="0"><filter id="sea-pastel" x="-.02" y="-.02" width="1.04" height="1.04" color-interpolation-filters="sRGB"><feColorMatrix in="SourceGraphic" values="0 0 0 0 1 1 0 0 0 0 1 0 0 0 0 0 0 0 1 0" result="a"/><feBlend in="a" in2="SourceGraphic" mode="multiply"/><feColorMatrix values="${v} ${v} ${v} 0 0 0 1 0"/><feComponentTransfer>${["R","G","B"].map((c,i)=>`<feFunc${c} type="table" tableValues="${ch(i)}"/>`).join("")}</feComponentTransfer></filter></svg>`;
    $("#map").appendChild(d);
  })();
  const TL = {
    bathy:()=>wms("https://ows.emodnet-bathymetry.eu/wms","emodnet:mean_multicolour",{pane:"seaBathy",attribution:"Depth: "+EMO+" Bathymetry"}),
    contours:()=>wms("https://ows.emodnet-bathymetry.eu/wms","emodnet:contours",{pane:"seaCont",opacity:.75,attribution:"Depth: "+EMO+" Bathymetry"}),
    sediment:()=>wms("https://drive.emodnet-geology.eu/geoserver/gtk/wms","gtk:seabed_substrate_250k",{pane:"seaSed",opacity:.55,attribution:"Seabed: "+EMO+" Geology"})
  };
  const LY = {
    finds:"Munition finds and clearances", dumps:"Dump sites and mine risk areas", military:"Military areas today", wrecks:"Wrecks", wind:"Wind farms",
    bathy:"Water depth", contours:"Depth contours", sediment:"Seabed sediment"
  };
  const WFS = {finds:"munitions", dumps:"munitionspoly", military:"militaryareaspoly", wrecks:"wwshipwrecks", wind:"windfarmspoly"};
  const tiles={};

  /* ---------- open data ---------- */
  async function getJson(url){ const r=await fetch(url); if(!r.ok) throw new Error("http "+r.status); const t=await r.text(); return JSON.parse(t); }
  async function wfs(layer,b){
    const bb=b.map(v=>+v.toFixed(4)).join(",");
    try{ return await getJson(`api/sea?op=wfs&layer=${layer}&bbox=${bb}`); }
    catch{ return await getJson(`https://ows.emodnet-humanactivities.eu/wfs?SERVICE=WFS&VERSION=1.0.0&REQUEST=GetFeature&TYPENAME=emodnet:${layer}&MAXFEATURES=4000&OUTPUTFORMAT=application/json&BBOX=${bb}`); }
  }
  const inside=(a,b)=>a[0]>=b[0]&&a[1]>=b[1]&&a[2]<=b[2]&&a[3]<=b[3];
  async function ensure(k,box){
    const list=st.got[k]=st.got[k]||[]; if(list.some(b=>inside(box,b))) return;
    if (st.state[k]==="loading") return st.wait?.[k];
    st.state[k]="loading"; layerNote(); st.wait=st.wait||{};
    return st.wait[k]=(async()=>{
      try{
        const j=await wfs(WFS[k],box), m=st.data[k]=st.data[k]||new Map();
        for (const f of j.features||[]) if(f.geometry) m.set(f.id,k==="finds"?find(f):f);
        list.push(box); st.state[k]="ok";
      }catch(e){ st.state[k]="error"; }
      layerNote(); drawLayer(k);
    })();
  }
  /* EMODnet description, e.g. "Mine. British buoyant mine ELIA. Not chemical munition. Unknown condition. Neutralised. Blasted" */
  function find(f){
    const d=String(f.properties.description||""), l=d.toLowerCase(), first=l.split(".")[0].trim();
    const cat = /^mine/.test(first)?"mine" : /^bomb/.test(first)?"bomb" : /^torpedo|depth/.test(first)||/depth charge/.test(l)?"torpedo" : /^(shell|grenade|mortar|cartridge|projectile|ammunition|munition)/.test(first)?"shell":"other";
    const parts=d.split(". ").map(s=>s.trim()).filter(Boolean);
    const what=(parts[1]&&!/^(not )?chemical|^unknown/i.test(parts[1]) ? parts[1] : parts[0]||"Munition").replace(/\.$/,"");
    const done=/neutralised|moved/i.test(d);
    return {id:f.id, lon:f.geometry.coordinates[0], lat:f.geometry.coordinates[1], cat, what, desc:d, done, chem:/chemical/i.test(f.properties.munition_type||"") || (/chemical munition/i.test(d)&&!/not chemical/i.test(d)), year:f.properties.thedate||"", prov:f.properties.infoprov||""};
  }

  /* ---------- geometry (local plane, good to well under 1 % at this scale) ---------- */
  const R1=111.32, toXY=(lat,lon,c)=>[(lon-c.lon)*R1*Math.cos(c.lat*Math.PI/180),(lat-c.lat)*110.57];
  function segD(p,a,b){ const dx=b[0]-a[0],dy=b[1]-a[1],l=dx*dx+dy*dy; let t=l?((p[0]-a[0])*dx+(p[1]-a[1])*dy)/l:0; t=Math.max(0,Math.min(1,t)); return Math.hypot(p[0]-a[0]-t*dx,p[1]-a[1]-t*dy); }
  const rings=a=>a.type==="poly"?a.polys:[];
  function distArea(a,lat,lon){ // km from the study area, 0 when inside
    if (a.type==="circle") return Math.max(0,km(a.lat,a.lon,lat,lon)-a.r);
    const c={lat,lon};
    if (a.type==="line"){ let d=1e9; for(let i=1;i<a.pts.length;i++) d=Math.min(d,segD([0,0],toXY(a.pts[i-1][1],a.pts[i-1][0],c),toXY(a.pts[i][1],a.pts[i][0],c))); return d; }
    if (inPoly(lon,lat,{type:"MultiPolygon",coordinates:a.polys})) return 0;
    let d=1e9; for (const p of a.polys) for (const r of p) for (let i=1;i<r.length;i++) d=Math.min(d,segD([0,0],toXY(r[i-1][1],r[i-1][0],c),toXY(r[i][1],r[i][0],c)));
    return d;
  }
  function boxOf(a){
    let b=[180,90,-180,-90]; const add=(x,y)=>{ b=[Math.min(b[0],x),Math.min(b[1],y),Math.max(b[2],x),Math.max(b[3],y)]; };
    if (a.type==="circle"){ const dy=a.r/110.57,dx=a.r/(R1*Math.cos(a.lat*Math.PI/180)); add(a.lon-dx,a.lat-dy); add(a.lon+dx,a.lat+dy); }
    else (a.type==="line"?a.pts:a.polys.flat(2)).forEach(p=>add(p[0],p[1]));
    return b;
  }
  const grow=(b,k)=>{ const la=(b[1]+b[3])/2, dy=k/110.57, dx=k/(R1*Math.cos(la*Math.PI/180)); return [b[0]-dx,b[1]-dy,b[2]+dx,b[3]+dy]; };
  const centre=a=>{ if(a.type==="circle") return {lat:a.lat,lon:a.lon}; const b=boxOf(a); return {lat:(b[1]+b[3])/2,lon:(b[0]+b[2])/2}; };
  function lenKm(a){ let s=0; for(let i=1;i<a.pts.length;i++) s+=km(a.pts[i-1][1],a.pts[i-1][0],a.pts[i][1],a.pts[i][0]); return s; }
  function areaKm2(a){ if(a.type==="circle") return Math.PI*a.r*a.r; const c=centre(a); let s=0; for(const p of a.polys) p.forEach((r,i)=>{ let x=0; const q=r.map(v=>toXY(v[1],v[0],c)); for(let j=1;j<q.length;j++) x+=q[j-1][0]*q[j][1]-q[j][0]*q[j-1][1]; s+=(i?-1:1)*Math.abs(x/2); }); return s; }
  const thin=(p,n)=>{ if(p.length<=n) return p; const o=[]; for(let i=0;i<n-1;i++) o.push(p[Math.floor(i*(p.length-1)/(n-1))]); o.push(p.at(-1)); return o; };
  const areaName=a=>a?.name||"Study area";

  /* ---------- events at sea ---------- */
  const RX_SHIP=/\b(war)?ships?\b|\bshipping\b|\bvessels?\b|\bbarges?\b|\bconvoy\b|\bcruisers?\b|\bdestroyers?\b|\bbattleships?\b|\btankers?\b|\bsubmarines?\b(?!\s*(yards?|works|construction|base|pens?))|\bu-?boats?\b(?!\s*(yards?|works|construction|base|pens?))/i;
  const RX_HARB=/\b(naval|harbou?rs?|dockyards?|docks?|shipyards?|port area|submarine (yards?|works|base|construction)|u-?boat (yards?|works|base|pens?)|torpedo works)\b/i;
  const RX_COAST=/heligoland|helgoland|borkum|juist|norderney|baltrum|langeoog|spiekeroog|wangerooge|sylt|westerland|amrum|pellworm|fehmarn|cuxhaven|sea sweep|schillig|shillig|swinem|sassnitz|peenem|zinnowitz|minsener/i;
  function seaTypeOf(e){
    if (e.seaType) return TYPES[e.seaType]?e.seaType:null;
    if (e.lat==null||e.lat<53.15||e.leaflets||e.missionClass==="ground"||e.missionClass==="unit-move") return null;
    const t=`${e.summary||""} ${e.placeAsWritten||""}`;
    if (/jettison(?!-?\s*able)/i.test(t)) return "jett";
    if (/\bflak (battery|ship)/i.test(t)&&RX_COAST.test(`${e.place} ${t}`)) return "coast";
    if (RX_SHIP.test(t)&&!/truck convoy|airship/i.test(t)) return "ship";
    if (e.targetType==="harbour"||RX_HARB.test(t)) return "harbour";
    if (RX_COAST.test(e.place||"")) return "coast";
    return null;
  }
  let evKey="", evList=[];
  function events(){
    const key=S.evVer+"|"+S.events.length+"|"+st.docs.length+"|"+(S.seaDb||[]).length+"|"+st.dbVer; if(key===evKey) return evList;
    const land=buildAttacks(S.events.filter(e=>seaTypeOf(e))).map(e=>({...e,_t:seaTypeOf(e)||"coast",_r:0}));
    const own=[...st.docs,...(S.seaDb||[])].map(e=>({...e,_t:TYPES[e.seaType]?e.seaType:"ship",_r:+e.radiusKm||0}));
    evKey=key; return evList=[...own,...land].sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  }
  st.dbVer=0;
  /* inside: the recorded point, or the whole uncertainty circle, lies in the area or buffer; possible: the circle only overlaps it */
  const within=(a,e)=>[...Array(16)].every((_,i)=>{ const t=i/8*Math.PI; return distArea(a,e.lat+e._r*Math.sin(t)/110.57,e.lon+e._r*Math.cos(t)/(R1*Math.cos(e.lat*Math.PI/180)))<=st.buf; });
  function study(){
    const a=st.area; if(!a) return null;
    const near=[], poss=[];
    for (const e of events()){ if(!st.types.has(e._t)||e.lat==null) continue; const d=distArea(a,e.lat,e.lon); if(e._r?d<=st.buf&&within(a,e):d<=st.buf) near.push({e,d}); else if(d<=st.buf+e._r) poss.push({e,d}); }
    const fs=[...(st.data.finds?.values()||[])].map(f=>({f,d:distArea(a,f.lat,f.lon)})).filter(x=>x.d<=st.buf);
    const poly=k=>[...(st.data[k]?.values()||[])].filter(f=>touches(a,f));
    const wr=[...(st.data.wrecks?.values()||[])].filter(f=>distArea(a,f.geometry.coordinates[1],f.geometry.coordinates[0])<=st.buf);
    let landRaids=0; const bb=grow(boxOf(a),st.buf);
    for (const e of S.events) if(e.lat>=bb[1]&&e.lat<=bb[3]&&e.lon>=bb[0]&&e.lon<=bb[2]&&!seaTypeOf(e)&&(e.missionClass==="heavy"||e.missionClass==="medium")&&distArea(a,e.lat,e.lon)<=st.buf) landRaids++;
    return {near,poss,finds:fs,dumps:poly("dumps"),military:poly("military"),wrecks:wr,landRaids};
  }
  function touches(a,f){
    const g=f.geometry, polys=g.type==="Polygon"?[g.coordinates]:g.type==="MultiPolygon"?g.coordinates:[]; if(!polys.length) return false;
    const fb=f._bb||(f._bb=bboxOf(g)), ab=grow(boxOf(a),st.buf);
    if (fb[2]<ab[0]||fb[0]>ab[2]||fb[3]<ab[1]||fb[1]>ab[3]) return false;
    const c=centre(a); if (inPoly(c.lon,c.lat,g)) return true;
    const edge=a.type==="line"?a.pts:a.type==="poly"?a.polys.flat(2):[]; if (edge.some(p=>inPoly(p[0],p[1],g))) return true;
    const b={type:"poly",polys};
    if (a.type==="circle") return distArea(b,a.lat,a.lon)<=a.r+st.buf;
    if (edge.some(p=>distArea(b,p[1],p[0])<=st.buf)) return true;
    return polys.some(p=>thin(p[0],400).some(q=>distArea(a,q[1],q[0])<=st.buf));
  }

  /* ---------- drawing ---------- */
  /* once the depth picture is complete it draws the coast, so everything it leaves empty is land */
  const shore=on=>document.body.classList.toggle("seashore",on&&st.on);
  const STY={atlas:"Atlas",schematic:"Schematic",sat:"Satellite"};
  function mapStyle(k){ st.style=STY[k]?k:"atlas"; if(S.mapStyle!==st.style) setMapStyle(st.style); }
  const exact=()=>!!KHM.isOwner;
  function drawLayer(k){
    if (TL[k]){ if(st.on&&st.ly[k]){ if(!tiles[k]){ tiles[k]=TL[k](); if(k==="bathy") tiles[k].on("loading",()=>shore(false)).on("tileerror",()=>{ st.badTile=true; }).on("load",()=>{ shore(!st.badTile); st.badTile=false; }); } tiles[k].addTo(map); } else if(tiles[k]){ map.removeLayer(tiles[k]); if(k==="bathy") shore(false); } legend(); return; }
    const g=G[k]; if(!g) return; g.clearLayers(); if(!st.on||!st.ly[k]){ map.removeLayer(g); legend(); return; } g.addTo(map);
    const list=[...(st.data[k]?.values()||[])];
    if (k==="finds"){
      if (exact()) for (const f of list) L.circleMarker([f.lat,f.lon],{renderer:cv,radius:4,color:CATS[f.cat].ink,weight:1,fillColor:CATS[f.cat].col,fillOpacity:.95,bubblingMouseEvents:false}).bindPopup(()=>findPop(f),{maxWidth:300}).addTo(g);
      else { // visitors: finds grouped into cells of about 2 km
        const m=new Map(); for (const f of list){ const key=Math.round(f.lat/.02)+"|"+Math.round(f.lon/.034); (m.get(key)||m.set(key,[]).get(key)).push(f); }
        for (const [key,l] of m){ const [y,x]=key.split("|").map(Number), n={}; l.forEach(f=>n[f.cat]=(n[f.cat]||0)+1); const top=Object.entries(n).sort((a,b)=>b[1]-a[1]);
          L.circleMarker([y*.02,x*.034],{renderer:cv,radius:Math.min(13,4+Math.sqrt(l.length)*1.3),color:CATS[top[0][0]].ink,weight:1,fillColor:CATS[top[0][0]].col,fillOpacity:.85,bubblingMouseEvents:false}).bindPopup(`<div class="pop"><h3>${l.length} recorded find${l.length>1?"s":""}</h3>${top.map(([c,q])=>`<span>${esc(CATS[c].label)}: ${q}</span>`).join("")}<span class="hint">Grouped into cells of about 2 km. Source: EMODnet Human Activities.</span></div>`).addTo(g); }
      }
    } else if (k==="wrecks"){
      for (const f of list){ const p=f.properties, [lo,la]=f.geometry.coordinates; L.circleMarker([la,lo],{renderer:cv,radius:3,color:"#6d7a86",weight:1,fillColor:"#fdfdfb",fillOpacity:1,bubblingMouseEvents:false}).bindPopup(`<div class="pop"><h3>${esc(ok(p.name)||"Wreck, name not recorded")}</h3><span>${esc(ok(p.category)||"")}</span>${ok(p.water_dept)?`<span>Water depth ${esc(p.water_dept)} m</span>`:""}<span class="hint">UK Hydrographic Office via EMODnet. Being a wreck does not mean it holds ammunition.</span></div>`).addTo(g); }
    } else {
      const [col,ink]=AREA[k];
      for (const f of list) L.geoJSON(f.geometry,{pane:"seaPoly",bubblingMouseEvents:false,style:{color:ink,opacity:.8,weight:1.2,dashArray:k==="military"?"5 4":null,fillColor:col,fillOpacity:k==="dumps"?.6:k==="wind"?.45:.22}}).on("click",ev=>polyClick(k,f,ev)).addTo(g);
    }
    legend();
  }
  const ok=v=>v&&!/^(n\/a|none( reported)?|null|unknown)$/i.test(String(v).trim())?String(v):"";
  const findPop=f=>`<div class="pop"><h3>${esc(f.what)}</h3><span class="pill" style="color:${CATS[f.cat].ink}">${esc(CATS[f.cat].label)}</span><span>${f.done?"Recorded as moved or neutralised.":"No record that it was moved or neutralised."}</span><span class="hint">${esc(f.desc)}</span><span class="hint">EMODnet record ${esc(f.id)}, dataset year ${esc(f.year)}. The year is not the year of the find.</span></div>`;
  function polyClick(k,f,ev){
    if (st.tool){ addPt(ev.latlng); return; }
    const p=f.properties; let h="";
    if (k==="wind") h=`<h3>${esc(p.name||"Wind farm")}</h3><span>${esc([p.country,p.status,ok(p.power_mw)&&p.power_mw+" MW"].filter(Boolean).join(" · "))}</span><button class="btn primary" id="sea-usewf">Study this wind farm</button>`;
    if (k==="dumps") h=`<h3>${esc(ok(p.munition_type)||"Munition")} area</h3><span>${esc(p.description||"")}</span><span class="hint">EMODnet Human Activities${p.infoprov?", from "+esc(p.infoprov):""}</span>`;
    if (k==="military") h=`<h3>${esc([p.type_1,p.type_2].map(ok).filter(Boolean).join(", ")||"Military area")}</h3><span>${esc(p.country||"")}</span><span class="hint">Area in use today, from ${esc(p.resource||"EMODnet")}. Practice munitions are possible.</span>`;
    L.popup({maxWidth:300}).setLatLng(ev.latlng).setContent(`<div class="pop">${h}</div>`).openOn(map);
    const b=$("#sea-usewf"); if(b) b.onclick=()=>{ map.closePopup(); setArea({type:"poly",polys:f.geometry.type==="Polygon"?[f.geometry.coordinates]:f.geometry.coordinates,name:p.name||"Wind farm"}); };
  }
  function drawEv(){
    G.ev.clearLayers(); if(!st.on) return; G.ev.addTo(map);
    const zones=new Map(), pts=new Map();
    for (const e of events()){ if(!st.types.has(e._t)||e.lat==null) continue; const m=e._r?zones:pts, k=e._t+e.lat.toFixed(3)+","+e.lon.toFixed(3)+(e._r||""); (m.get(k)||m.set(k,[]).get(k)).push(e); }
    for (const l of [...zones.values()].sort((a,b)=>b[0]._r-a[0]._r)){ const e=l[0], c=TYPES[e._t], wide=e._r>100;
      L.circle([e.lat,e.lon],{pane:"seaEv",radius:e._r*1000,color:c.ink,opacity:.7,weight:wide?1:1.4,dashArray:"5 6",fillColor:c.col,fillOpacity:wide?0:e._r>30?.12:.3,interactive:false}).addTo(G.ev);
      mark(l,c,true); }
    for (const l of pts.values()) mark(l,TYPES[l[0]._t],false);
  }
  function mark(l,c,zone){
    const e=l[0], m=L.circleMarker([e.lat,e.lon],{renderer:cv,radius:zone?7:Math.min(9,3.5+Math.sqrt(l.length)),color:c.ink,weight:1.6,fillColor:c.col,fillOpacity:1,bubblingMouseEvents:false});
    m.bindTooltip(`${esc(e.place)} · ${esc(TYPES[e._t].label)} · ${l.length} event${l.length>1?"s":""}`,{direction:"top"});
    m.bindPopup(()=>`<div class="pop"><h3>${esc(e.place)}</h3>${l.slice(0,30).map(x=>`<div class="ev"><span class="mono hint">${esc(x.dateLabel||x.date)}</span><span>${esc(x.summary)}</span><span class="meta-line"><span class="pill" style="color:${c.ink}">${esc(TYPES[x._t].label)}</span>${chip(x)}</span></div>`).join("")}${l.length>30?`<span class="hint">First 30 of ${l.length}.</span>`:""}</div>`,{maxWidth:320});
    m.on("popupopen",ev=>wireChips(ev.popup.getElement())); m.addTo(G.ev);
  }
  function drawArea(){
    G.area.clearLayers(); if(!st.on||!st.area) return; G.area.addTo(map);
    const a=st.area, c=SELC(), s={pane:"seaBuf",renderer:svgBuf,interactive:false,color:c,weight:2.5,fillColor:c,fillOpacity:.04};
    const mpp=40075016.686*Math.cos(centre(a).lat*Math.PI/180)/Math.pow(2,map.getZoom()+8), w=2*st.buf*1000/mpp;
    const wide={...s,color:c,weight:w,opacity:.16,fill:false,lineJoin:"round",lineCap:"round"};
    if (a.type==="circle"){ if(st.buf) L.circle([a.lat,a.lon],{...s,radius:(a.r+st.buf)*1000,weight:1,dashArray:"4 4",fillOpacity:.04}).addTo(G.area); L.circle([a.lat,a.lon],{...s,radius:a.r*1000}).addTo(G.area); }
    else if (a.type==="line"){ const ll=a.pts.map(p=>[p[1],p[0]]); if(st.buf) L.polyline(ll,wide).addTo(G.area); L.polyline(ll,{...s,weight:3.5,fill:false}).addTo(G.area); }
    else for (const p of a.polys){ const ll=p.map(r=>r.map(q=>[q[1],q[0]])); if(st.buf) L.polygon(ll,wide).addTo(G.area); L.polygon(ll,s).addTo(G.area); }
  }
  map.on("zoomend",()=>{ if(st.on) drawArea(); });
  const SELC=()=>document.documentElement.dataset.theme==="hud"?css("--sel"):"#3b5f9a", DRAWC=()=>document.documentElement.dataset.theme==="hud"?css("--accent"):"#c2557a";

  /* ---------- drawing tools ---------- */
  function startTool(t){
    st.tool=t; st.pts=[]; G.draw.clearLayers(); G.draw.addTo(map); map.doubleClickZoom.disable(); $("#map").style.cursor="crosshair";
    if (isPhone()) mview("map"); bar(); panel();
  }
  function stopTool(){ st.tool=null; st.pts=[]; G.draw.clearLayers(); map.doubleClickZoom.enable(); $("#map").style.cursor=""; bar(); panel(); }
  function bar(){
    let b=$("#seabar"); if(!b){ b=document.createElement("div"); b.id="seabar"; $("#mapwrap").appendChild(b); L.DomEvent.disableClickPropagation(b); }
    b.hidden=!st.on||!(st.tool||st.pick); if(b.hidden) return;
    const need=st.tool==="poly"?3:2, n=st.pts.length;
    const t=st.pick?"Tap the map to set the position":st.tool==="circle"?"Tap the centre of the area":n<need?`Tap at least ${need-n} more point${need-n>1?"s":""}`:`${n} points. Add more or finish.`;
    b.innerHTML=`<span>${t}</span>${st.tool&&st.tool!=="circle"?`<button class="btn" id="sb-undo" ${n?"":"disabled"}>Undo</button><button class="btn primary" id="sb-ok" ${n>=need?"":"disabled"}>Finish</button>`:""}<button class="btn" id="sb-x">Cancel</button>`;
    $("#sb-x").onclick=()=>{ if(st.pick){ const f=st.pick; st.pick=null; $("#map").style.cursor=""; bar(); f(null); } else stopTool(); };
    if ($("#sb-undo")) $("#sb-undo").onclick=()=>{ st.pts.pop(); sketch(); bar(); };
    if ($("#sb-ok")) $("#sb-ok").onclick=()=>{ const p=st.pts, t=st.tool; stopTool(); setArea(t==="line"?{type:"line",pts:p,name:"Cable or pipeline route"}:{type:"poly",polys:[[[...p,p[0]]]],name:"Drawn area"}); };
  }
  function addPt(ll){
    if (st.tool==="circle"){ const r=+($("#sea-r")?.value||10); stopTool(); setArea({type:"circle",lat:ll.lat,lon:ll.lng,r,name:"Circle, "+r+" km"}); return; }
    st.pts.push([+ll.lng.toFixed(6),+ll.lat.toFixed(6)]); sketch(); bar();
  }
  function sketch(){ G.draw.clearLayers(); const ll=st.pts.map(p=>[p[1],p[0]]), c=DRAWC(); (st.tool==="poly"&&ll.length>2?L.polygon(ll,{pane:"seaDraw",color:c,weight:2.5,fillOpacity:.08,interactive:false}):L.polyline(ll,{pane:"seaDraw",color:c,weight:2.5,interactive:false})).addTo(G.draw); ll.forEach(p=>L.circleMarker(p,{pane:"seaDraw",radius:5,color:"#fff",weight:2,fillColor:c,fillOpacity:1,interactive:false}).addTo(G.draw)); }
  map.on("click",e=>{ if(!st.on) return; if(st.pick){ const f=st.pick; st.pick=null; $("#map").style.cursor=""; bar(); f(e.latlng); return; } if(st.tool) addPt(e.latlng); });

  function setArea(a,keep){
    st.area=a; st.depth=null; st.sed=null; st.showAll=false; save(); drawArea(); panel(); report();
    if (!a) return; const b=boxOf(a);
    if (!keep) map.fitBounds([[b[1],b[0]],[b[3],b[2]]],{padding:[50,50],maxZoom:12});
    const nb=grow(b,st.buf+5), tk=++st.tok;
    if (nb[2]-nb[0]<=20&&nb[3]-nb[1]<=12) Promise.all(Object.keys(WFS).map(k=>ensure(k,inside(nb,REGION)?REGION:nb))).then(()=>{ if(tk===st.tok) report(); });
    depth(a,tk); sediment(a,tk);
  }
  function samples(a){ // points inside the area for the sediment check
    const c=centre(a), o=[[c.lon,c.lat]]; if(a.type==="line") return thin(a.pts,7);
    const b=boxOf(a); for (const fy of [.25,.5,.75]) for (const fx of [.25,.5,.75]){ const p=[b[0]+(b[2]-b[0])*fx,b[1]+(b[3]-b[1])*fy]; if((fx!==.5||fy!==.5)&&distArea(a,p[1],p[0])===0) o.push(p); }
    return o.filter(p=>distArea(a,p[1],p[0])<.01).slice(0,9);
  }
  /* the depth service only reads the straight line between two points, so routes go section by section and areas along four chords */
  async function chord(p,q){
    const f=v=>v.map(x=>+x.toFixed(5));
    let j; try{ j=await getJson(`api/sea?op=profile&line=${encodeURIComponent(f(p).join(",")+";"+f(q).join(","))}`); }
    catch{ j=await getJson(`https://rest.emodnet-bathymetry.eu/depth_profile?geom=${encodeURIComponent("LINESTRING("+f(p).join(" ")+","+f(q).join(" ")+")")}`); }
    if (!Array.isArray(j)||!j.length) throw new Error("empty"); return j;
  }
  const resample=(v,n)=>v.length<=n?v:[...Array(n)].map((_,i)=>v[Math.round(i*(v.length-1)/Math.max(1,n-1))]);
  async function depth(a,tk){
    try{
      let all=[];
      if (a.type==="line"){
        const p=thin(a.pts,17), L_=p.slice(1).map((q,i)=>km(p[i][1],p[i][0],q[1],q[0])), T=L_.reduce((s,x)=>s+x,0)||1;
        const r=await Promise.all(L_.map((l,i)=>l<.02?[]:chord(p[i],p[i+1]))); r.forEach((v,i)=>all.push(...resample(v,Math.max(2,Math.round(320*L_[i]/T)))));
      } else {
        const [w,s0,e,n]=boxOf(a), cx=(w+e)/2, cy=(s0+n)/2, C=[[[w,cy],[e,cy]],[[cx,s0],[cx,n]],[[w,s0],[e,n]],[[w,n],[e,s0]]];
        const r=await Promise.all(C.map(c=>chord(...c))); r.forEach((v,i)=>{ const x=resample(v,200),[p,q]=C[i]; x.forEach((z,k)=>{ const t=k/Math.max(1,x.length-1); if(distArea(a,p[1]+(q[1]-p[1])*t,p[0]+(q[0]-p[0])*t)===0) all.push(z); }); });
      }
      if (tk!==st.tok) return; const v=all.filter(x=>typeof x==="number"&&x<0).map(x=>-x);
      st.depth=v.length?{min:Math.min(...v),max:Math.max(...v),mean:v.reduce((s,x)=>s+x,0)/v.length,line:a.type==="line"?all:null}:{none:true};
    }catch{ if(tk===st.tok) st.depth={error:true}; }
    if (tk===st.tok) report();
  }
  async function sediment(a,tk){
    const r=await Promise.all(samples(a).map(p=>getJson(`api/sea?op=sediment&at=${p.map(v=>v.toFixed(5)).join(",")}`).then(j=>j.cls||"").catch(()=>null)));
    if (tk!==st.tok) return; const good=r.filter(x=>x!==null);
    if (!good.length) st.sed={error:true}; else { const n={}; good.forEach(x=>{ const c=x.match(/^\d/)?.[0]; if(SED[c]) n[c]=(n[c]||0)+1; }); st.sed={n,total:good.length}; }
    report();
  }

  /* ---------- import of client areas ---------- */
  async function importFile(f){
    const msg=t=>{ const h=$("#sea-imp"); if(h) h.textContent=t; };
    try{
      const t=await f.text(), polys=[], lines=[];
      if (/\.kml$/i.test(f.name)||/^\s*<\?xml|<kml/i.test(t)){
        const x=new DOMParser().parseFromString(t,"text/xml"), co=n=>n.textContent.trim().split(/\s+/).map(s=>s.split(",").slice(0,2).map(Number)).filter(p=>p.length===2&&p.every(Number.isFinite));
        for (const p of x.getElementsByTagNameNS("*","Polygon")){ const rs=[...p.getElementsByTagNameNS("*","coordinates")].map(co).filter(r=>r.length>3); if(rs.length) polys.push(rs); }
        for (const l of x.getElementsByTagNameNS("*","LineString")){ const c=l.getElementsByTagNameNS("*","coordinates")[0]; const r=c?co(c):[]; if(r.length>1) lines.push(r); }
      } else {
        const j=JSON.parse(t), walk=g=>{ if(!g) return; if(g.type==="FeatureCollection") g.features.forEach(walk); else if(g.type==="Feature") walk(g.geometry); else if(g.type==="GeometryCollection") g.geometries.forEach(walk); else if(g.type==="Polygon") polys.push(g.coordinates); else if(g.type==="MultiPolygon") polys.push(...g.coordinates); else if(g.type==="LineString") lines.push(g.coordinates); else if(g.type==="MultiLineString") lines.push(...g.coordinates); }; walk(j);
      }
      const flat=[...polys.flat(2),...lines.flat(1)]; if(!flat.length){ msg("No area or route found in this file."); return; }
      if (flat.some(p=>Math.abs(p[0])>180||Math.abs(p[1])>90)){ msg("The coordinates are not longitude and latitude. Export the file in WGS 84 (EPSG:4326)."); return; }
      const name=f.name.replace(/\.[^.]+$/,"");
      if (polys.length) setArea({type:"poly",polys:polys.map(p=>p.map(r=>thin(r.map(q=>[+q[0],+q[1]]),600))),name});
      else setArea({type:"line",pts:thin(lines.sort((a,b)=>b.length-a.length)[0].map(q=>[+q[0],+q[1]]),600),name});
      if (!polys.length&&lines.length>1) msg("The file has several lines. The longest one is used.");
    }catch{ msg("This file could not be read. Use GeoJSON or KML."); }
  }

  /* ---------- naval grid (Marinequadratkarte): 3 × 3 division of squares whose corners the user has read from a chart ---------- */
  const GK="khm-seagrid";
  const known=()=>{ try{ return JSON.parse(localStorage.getItem(GK)||"{}"); }catch{ return {}; } };
  const cleanRef=s=>String(s||"").toUpperCase().replace(/[^A-Z0-9]/g,"");
  function gridCell(ref){
    ref=cleanRef(ref); if(!/^[A-Z]{2}[1-9]{0,4}$/.test(ref)) return {err:"Write two letters and up to four digits from 1 to 9, for example AN 9513."};
    const k=known(); let base=null; for(let i=ref.length;i>=2;i--) if(k[ref.slice(0,i)]){ base=ref.slice(0,i); break; }
    if (!base) return {err:"need",sq:ref.slice(0,2)};
    let [n,w,s,e]=k[base];
    for (const d of ref.slice(base.length)){ const c=(+d-1)%3, r=Math.floor((+d-1)/3), dy=(n-s)/3, dx=(e-w)/3; n=n-r*dy; s=n-dy; w=w+c*dx; e=w+dx; }
    const lat=(n+s)/2, lon=(w+e)/2; return {ref,base,n,w,s,e,lat,lon,wkm:km(lat,w,lat,e),hkm:km(n,lon,s,lon)};
  }
  const fmtRef=r=>r.length>2?r.slice(0,2)+" "+r.slice(2):r;
  function showCell(c){ G.grid.clearLayers(); G.grid.addTo(map); L.rectangle([[c.s,c.w],[c.n,c.e]],{pane:"seaDraw",color:DRAWC(),weight:2.5,fillOpacity:.08,interactive:false}).addTo(G.grid); map.fitBounds([[c.s,c.w],[c.n,c.e]],{padding:[70,70],maxZoom:11}); if(isPhone()) mview("map"); }
  function gridUi(){
    const k=known(), n=Object.keys(k);
    return `<span class="hint">Turns codes from German war diaries, such as AN 9513, into a square on the map. You enter the corners of a large square once, read from an original chart. KAMI then divides it 3 × 3 for each digit.</span>
      <div class="row"><input type="text" id="sg-ref" placeholder="e.g. AN 9513" aria-label="Naval grid code" style="flex:1;min-width:120px"><button class="btn primary" id="sg-go">Show</button></div><div id="sg-out"></div>
      <details class="seasub"><summary>Known squares (${n.length})</summary><div class="group">
        ${n.map(x=>`<div class="row"><b>${esc(fmtRef(x))}</b><span class="hint" style="flex:1">${k[x].map(v=>v.toFixed(3)).join(" / ")}</span><button class="btn" data-sgdel="${esc(x)}">Remove</button></div>`).join("")||`<span class="hint">None yet.</span>`}
        <label class="hint" for="sg-id">Square</label><input type="text" id="sg-id" placeholder="AN, or a part such as AN 9">
        <div class="seagrid2"><label>North edge<input type="number" step="any" id="sg-n" placeholder="lat"></label><label>South edge<input type="number" step="any" id="sg-s" placeholder="lat"></label><label>West edge<input type="number" step="any" id="sg-w" placeholder="lon"></label><label>East edge<input type="number" step="any" id="sg-e" placeholder="lon"></label></div>
        <button class="btn" id="sg-save">Save square</button><span class="hint" id="sg-msg"></span>
        <span class="hint">Squares near coasts were often irregular. If a large square is not a plain rectangle, save its numbered parts instead. Corners: <a href="https://www.navalgrid.com/" target="_blank" rel="noopener">navalgrid.com</a> or the charts in the Bibliothek für Zeitgeschichte in Stuttgart. Saved in this browser only.</span></div></details>
      <details class="seasub"><summary>Find codes in a text</summary><div class="group"><textarea id="sg-txt" rows="4" placeholder="Paste a passage from a war diary" aria-label="Text with grid codes"></textarea><button class="btn" id="sg-scan">Find codes</button><div id="sg-hits"></div></div></details>`;
  }
  function wireGrid(){
    const go=()=>{ const c=gridCell($("#sg-ref").value), o=$("#sg-out");
      if (c.err==="need"){ o.innerHTML=`<div class="find"><b>Square ${esc(c.sq)} is not set up yet</b><span>Enter its four edges once under “Known squares”.</span></div>`; document.querySelectorAll("#p-sea .seasub")[0].open=true; $("#sg-id").value=c.sq; return; }
      if (c.err){ o.innerHTML=`<span class="hint">${esc(c.err)}</span>`; return; }
      st.grid=c; o.innerHTML=`<div class="find"><b>${esc(fmtRef(c.ref))}</b><span>${c.lat.toFixed(3)}° N, ${c.lon.toFixed(3)}° E · about ${c.wkm.toFixed(0)} × ${c.hkm.toFixed(0)} km</span><span class="hint">Calculated from square ${esc(fmtRef(c.base))}.</span><div class="row"><button class="btn" id="sg-area">Use as study area</button><button class="btn" id="sg-ev">Add an event here</button></div></div>`;
      $("#sg-area").onclick=()=>setArea({type:"poly",polys:[[[[c.w,c.n],[c.e,c.n],[c.e,c.s],[c.w,c.s],[c.w,c.n]]]],name:"Naval grid "+fmtRef(c.ref)});
      $("#sg-ev").onclick=()=>eventForm({lat:c.lat,lon:c.lon,radiusKm:Math.ceil(Math.hypot(c.wkm,c.hkm)/2),place:"Naval grid "+fmtRef(c.ref)}); showCell(c); };
    $("#sg-go").onclick=go; $("#sg-ref").onkeydown=e=>{ if(e.key==="Enter") go(); };
    $("#sg-save").onclick=()=>{ const id=cleanRef($("#sg-id").value), v=["n","w","s","e"].map(x=>$("#sg-"+x).value.trim()===""?NaN:+$("#sg-"+x).value), m=$("#sg-msg");
      if(!/^[A-Z]{2}[1-9]{0,3}$/.test(id)){ m.textContent="Enter two letters, and digits from 1 to 9 for a part."; return; }
      if(!v.every(Number.isFinite)||v[0]<=v[2]||v[3]<=v[1]||Math.abs(v[0])>90||Math.abs(v[2])>90||Math.abs(v[1])>180||Math.abs(v[3])>180){ m.textContent="Check the edges: north must be larger than south, and east larger than west."; return; }
      const k=known(); k[id]=v; try{ localStorage.setItem(GK,JSON.stringify(k)); }catch{} const ref=$("#sg-ref").value; $("#sea-grid").innerHTML=gridUi(); wireGrid(); $("#sg-ref").value=ref||id; if(ref) $("#sg-go").click(); };
    document.querySelectorAll("[data-sgdel]").forEach(b=>b.onclick=()=>{ const k=known(); delete k[b.dataset.sgdel]; try{ localStorage.setItem(GK,JSON.stringify(k)); }catch{} $("#sea-grid").innerHTML=gridUi(); wireGrid(); });
    $("#sg-scan").onclick=()=>{ const hits=[...new Set([...$("#sg-txt").value.matchAll(/\b([A-Z]{2})[ .]{0,2}([1-9]{2,4})\b/g)].map(m=>m[1]+m[2]))].slice(0,60);
      $("#sg-hits").innerHTML=hits.length?`<div class="row">${hits.map(h=>`<button class="src" data-sgh="${h}">${esc(fmtRef(h))}</button>`).join("")}</div>`:`<span class="hint">No grid codes found.</span>`;
      $("#sg-hits").querySelectorAll("[data-sgh]").forEach(b=>b.onclick=()=>{ $("#sg-ref").value=fmtRef(b.dataset.sgh); go(); }); };
  }

  /* ---------- add an event ---------- */
  function eventForm(pre={}){
    let m=$("#m-sea"); if(!m){ m=document.createElement("div"); m.className="modal"; m.id="m-sea"; m.hidden=true; document.body.appendChild(m); }
    const v={date:"",place:"",radiusKm:5,seaType:"dump",...pre}, val=x=>esc(x??"");
    m.innerHTML=`<div class="dlg" role="dialog" aria-modal="true" aria-labelledby="sf-t" style="max-width:560px"><div class="dh"><h2 id="sf-t">Add a sea event</h2><button class="btn x" id="sf-x">Close</button></div><div class="db seaform">
      <label>Type<select id="sf-type">${Object.entries(TYPES).map(([k,t])=>`<option value="${k}" ${k===v.seaType?"selected":""}>${esc(t.label)}</option>`).join("")}</select></label>
      <label>Date<input type="date" id="sf-date" value="${val(v.date)}"></label>
      <label>Place or sea area<input type="text" id="sf-place" value="${val(v.place)}" placeholder="e.g. Kiel Bight"></label>
      <div class="seagrid2"><label>Latitude<input type="number" step="any" id="sf-lat" value="${v.lat!=null?v.lat.toFixed(5):""}"></label><label>Longitude<input type="number" step="any" id="sf-lon" value="${v.lon!=null?v.lon.toFixed(5):""}"></label></div>
      <button class="btn" id="sf-pick">Pick on the map</button>
      <label>Uncertainty in km<input type="number" id="sf-r" min="0" max="200" step="any" value="${val(v.radiusKm)}"></label>
      <label>What happened<textarea id="sf-sum" rows="3" placeholder="One sentence, with munition types and numbers if the source gives them">${val(v.summary)}</textarea></label>
      <label>Source<select id="sf-src"><option value="">Other source, write it below</option>${Object.entries(S.sources).sort((a,b)=>String(a[1].title).localeCompare(String(b[1].title))).map(([id,s])=>`<option value="${esc(id)}" ${id===v.sourceId?"selected":""}>${esc(s.title)}</option>`).join("")}</select></label>
      <div class="seagrid2"><label>Source, page or link<input type="text" id="sf-stxt" value="${val(v.sourceText)}"></label><label>Page<input type="number" id="sf-page" min="1" value="${val(v.page)}"></label></div>
      <span class="hint" id="sf-msg" role="alert"></span></div><div class="df"><span class="hint" style="margin-right:auto">${KHM.isOwner?"Saved to your database. The offshore desk is shown to you only.":"Saved in this browser only."}</span><button class="btn primary" id="sf-save">Save event</button></div></div>`;
    m.hidden=false; const read=()=>{ const n=id=>$(id).value.trim()===""?null:+$(id).value; return {seaType:$("#sf-type").value,date:$("#sf-date").value,place:$("#sf-place").value.trim(),lat:n("#sf-lat"),lon:n("#sf-lon"),radiusKm:n("#sf-r")??0,summary:$("#sf-sum").value.trim(),sourceId:$("#sf-src").value,sourceText:$("#sf-stxt").value.trim(),page:n("#sf-page")}; };
    $("#sf-x").onclick=()=>m.hidden=true;
    $("#sf-pick").onclick=()=>{ const cur=read(); m.hidden=true; if(isPhone()) mview("map"); $("#map").style.cursor="crosshair"; st.pick=ll=>eventForm({...cur,...(ll?{lat:ll.lat,lon:ll.lng}:{})}); bar(); };
    $("#sf-save").onclick=async()=>{ const x=read(), msg=$("#sf-msg");
      if(!x.date){ msg.textContent="Enter a date. If only the month is known, use its first day and say so in the text."; return; }
      if(!Number.isFinite(x.lat)||!Number.isFinite(x.lon)||x.lat==null||x.lon==null||Math.abs(x.lat)>90||Math.abs(x.lon)>180){ msg.textContent="Enter the position or pick it on the map."; return; }
      if(!x.summary){ msg.textContent="Describe what happened in one sentence."; return; }
      if(!x.sourceId&&!x.sourceText){ msg.textContent="Name the source, so the entry can be checked later."; return; }
      if(!S.db){ msg.textContent="The storage is not ready yet. Try again in a moment."; return; }
      const b=$("#sf-save"); b.disabled=true;
      try{ await S.db.doc("events/sea-"+Date.now().toString(36)+Math.random().toString(36).slice(2,6)).set({...x,place:x.place||nearestName(x.lat,x.lon),sea:true,missionClass:"other",targetType:"other",force:"",locPrecision:x.radiusKm?"± "+x.radiusKm+" km":"as given",sourceId:x.sourceId||"sea-own",radiusKm:Math.min(200,Math.max(0,x.radiusKm))}); m.hidden=true; toast("Sea event saved"); }
      catch(e){ msg.textContent="Could not be saved: "+(e?.message||e?.code||"error"); b.disabled=false; } };
  }

  /* ---------- source links ---------- */
  function chip(e){
    if (e._members||S.sources[e.sourceId]||(e.sourceId&&e.sourceId!=="sea-own"&&!e.sourceUrl)) return (e._members||[e]).map(m=>{ const s=S.sources[m.sourceId]; return `<button class="src" data-sev="${esc(m._id||m.id)}">↗ ${esc((s?.short||s?.title||"source").split(/[(–:]/)[0].trim().slice(0,28))}${m.page?" · p. "+m.page:""}</button>`; }).join("");
    if (e.sourceUrl) return `<a class="src" href="${esc(e.sourceUrl)}" target="_blank" rel="noopener">↗ ${esc(String(e.sourceText||"source").slice(0,40))}</a>`;
    return `<span class="hint">${esc(e.sourceText||"Source not given")}${e.page?", p. "+esc(e.page):""}</span>`;
  }
  const srcName=e=>(e._members||[e]).map(m=>(S.sources[m.sourceId]?.title||m.sourceText||m.sourceId||"")+(m.page?", p. "+m.page:"")).filter((x,i,a)=>a.indexOf(x)===i).join("; ");
  function wireChips(root){ root?.querySelectorAll("[data-sev]").forEach(b=>b.onclick=ev=>{ ev.stopPropagation(); const id=b.dataset.sev, sea=[...st.docs,...(S.seaDb||[])].find(e=>(e._id||e.id)===id), e=sea||S.events.find(x=>x._id===id); if(!e) return; openSource(e); if(sea){ $("#ev-edit")?.remove(); $("#ms-flag")?.remove(); } }); }

  /* ---------- left panel ---------- */
  const grp=(id,t,h,open)=>`<details class="panel" data-sp="${id}" ${(UIST.open?.["sea:"+id]??open)?"open":""}><summary><span class="chev">▸</span><span>${t}</span></summary><div class="pbody"><div class="group">${h}</div></div></details>`;
  function panel(){
    const p=$("#p-sea"); if(!p||!st.on) return; const a=st.area, sc=p.closest(".side").scrollTop;
    const cnt={}; for (const e of events()) cnt[e._t]=(cnt[e._t]||0)+1;
    p.innerHTML=grp("area","Study area",`
      <div class="seabtns"><button class="btn ${st.tool==="poly"?"on":""}" data-tool="poly">Draw area</button><button class="btn ${st.tool==="line"?"on":""}" data-tool="line">Draw cable route</button><button class="btn ${st.tool==="circle"?"on":""}" data-tool="circle">Circle</button><label class="btn">Load GeoJSON or KML<input type="file" id="sea-file" accept=".geojson,.json,.kml" hidden></label></div>
      ${st.tool==="circle"?`<div class="row"><label class="hint" for="sea-r">Circle radius</label><input type="number" id="sea-r" min="1" max="100" value="10" style="width:80px"><span class="hint">km</span></div>`:""}
      <span class="hint" id="sea-imp" role="status">Or tap a wind farm on the map and choose “Study this wind farm”.</span>
      <div class="row"><label class="hint" for="sea-buf">Buffer</label><input type="range" id="sea-buf" min="0" max="25" step="1" value="${st.buf}" style="flex:1"><span class="mono" id="sea-bufv">${st.buf} km</span></div>
      <span class="lbl">Examples</span><div class="row">${PILOTS.map((x,i)=>`<button class="btn chip" data-pilot="${i}">${x[0]}</button>`).join("")}</div>
      ${a?`<div class="row"><b style="flex:1">${esc(areaName(a))}</b><button class="btn" id="sea-clear">Clear</button></div>`:""}`,true)
    +grp("types","Sea events",`${Object.entries(TYPES).map(([k,t])=>`<label class="chk"><input type="checkbox" data-st="${k}" ${st.types.has(k)?"checked":""}><span class="dot" style="background:${t.col};color:${t.ink}"></span><span>${t.label} <span class="mono hint">${cnt[k]||0}</span></span></label>`).join("")}<button class="btn" id="sea-add">Add a sea event</button><span class="hint">A dashed circle shows an uncertain position: the source names only the sea area.</span>`,true)
    +grp("layers","Sea layers",`<div class="row"><span class="hint">Map</span>${Object.entries(STY).map(([k,t])=>`<button class="btn chip ${st.style===k?"on":""}" data-sty="${k}">${t}</button>`).join("")}</div>${Object.entries(LY).map(([k,t])=>`<label class="chk"><input type="checkbox" data-sl="${k}" ${st.ly[k]?"checked":""}><span>${t} <span class="hint" data-sn="${k}"></span></span></label>`).join("")}<span class="hint">Open data from EMODnet. ${exact()?"Exact find positions are shown to you only; visitors see groups of about 2 km.":"Finds are grouped into cells of about 2 km."}</span>`,true)
    +grp("grid","Naval grid codes",`<div class="group" id="sea-grid">${gridUi()}</div>`,false)
    +grp("src","Documents to add",srcUi(),false);
    p.closest(".side").scrollTop=sc;
    p.querySelectorAll("[data-sp]").forEach(d=>d.addEventListener("toggle",()=>{ (UIST.open=UIST.open||{})["sea:"+d.dataset.sp]=d.open; saveUI(); }));
    p.querySelectorAll("[data-tool]").forEach(b=>b.onclick=()=>st.tool===b.dataset.tool?stopTool():startTool(b.dataset.tool));
    p.querySelectorAll("[data-pilot]").forEach(b=>b.onclick=()=>{ const x=PILOTS[+b.dataset.pilot]; if(isPhone()) mview("map"); setArea({...x[1],name:x[0]}); });
    p.querySelectorAll("[data-st]").forEach(i=>i.onchange=()=>{ i.checked?st.types.add(i.dataset.st):st.types.delete(i.dataset.st); drawEv(); report(); });
    p.querySelectorAll("[data-sl]").forEach(i=>i.onchange=()=>{ const k=i.dataset.sl; st.ly[k]=i.checked; save(); if(i.checked&&WFS[k]) ensure(k,REGION); drawLayer(k); });
    p.querySelectorAll("[data-sty]").forEach(b=>b.onclick=()=>{ mapStyle(b.dataset.sty); save(); drawLayer("bathy"); panel(); });
    $("#sea-file").onchange=e=>e.target.files[0]&&importFile(e.target.files[0]);
    $("#sea-buf").oninput=e=>{ st.buf=+e.target.value; $("#sea-bufv").textContent=st.buf+" km"; save(); drawArea(); clearTimeout(st.bt); st.bt=setTimeout(report,200); };
    if ($("#sea-clear")) $("#sea-clear").onclick=()=>setArea(null);
    $("#sea-add").onclick=()=>eventForm(a?{lat:centre(a).lat,lon:centre(a).lon}:{});
    wireGrid(); wireSrc(); layerNote();
  }
  function layerNote(){ document.querySelectorAll("[data-sn]").forEach(s=>{ const k=s.dataset.sn, x=st.state[k]; s.textContent=!WFS[k]?"":x==="loading"?"loading…":x==="error"?"not reachable, untick and tick to retry":x==="ok"?(st.data[k]?.size||0).toLocaleString("en-GB"):""; }); }
  const TAGS={"":"All",mines:"Mines",dump:"Dumping",grid:"Naval grid",ships:"Ships",north:"North Sea",baltic:"Baltic",wreck:"Wrecks",method:"Methods and law"};
  function srcUi(){
    const l=st.src.filter(s=>!st.srcTag||s.tags.split(" ").includes(st.srcTag));
    return `<span class="hint">${KHM.isOwner?"“Load into KAMI” fetches a document and adds it to your Sources.":"The site owner can load these documents into KAMI."} Single events can be entered with “Add a sea event”.</span><div class="row">${Object.entries(TAGS).map(([k,t])=>`<button class="btn chip ${st.srcTag===k?"on":""}" data-tag="${k}">${t}</button>`).join("")}</div>${l.map(refCard).join("")}`;
  }
  function wireSrc(){ document.querySelectorAll("#p-sea [data-tag]").forEach(b=>b.onclick=()=>{ st.srcTag=b.dataset.tag; const g=b.closest(".group"); g.innerHTML=srcUi(); wireSrc(); }); }
  function legend(){
    let g=$("#sealegend"); if(!g){ g=document.createElement("div"); g.id="sealegend"; g.className="maplegend"; $("#mapwrap").appendChild(g); L.DomEvent.disableClickPropagation(g); }
    g.hidden=!st.on; if(!st.on) return; const open=g.querySelector("details")?.open??(!isPhone()&&$("#mapwrap").clientHeight>560);
    const dot=(c,t,k)=>`<span class="row" style="gap:6px"><span class="dot" style="background:${c};color:${k||"#8a949e"}"></span>${esc(t)}</span>`;
    g.innerHTML=`<details ${open?"open":""}><summary class="lbl">Sea legend</summary><div class="lgbody">${st.ly.finds?`<span class="lbl">Recorded finds</span>${Object.values(CATS).map(c=>dot(c.col,c.label,c.ink)).join("")}`:""}
      <span class="lbl" style="margin-top:4px">Areas</span><span class="row" style="gap:6px"><i class="seadash"></i>Sea event, position uncertain</span>${st.ly.dumps?dot(AREA.dumps[0],"Dump site or mine risk area",AREA.dumps[1]):""}${st.ly.wind?dot(AREA.wind[0],"Wind farm",AREA.wind[1]):""}${st.ly.military?dot(AREA.military[0],"Military area today",AREA.military[1]):""}
      ${st.ly.bathy?`<span class="lbl" style="margin-top:4px">Water depth</span><i class="seadepth"></i><span class="seaticks"><span style="left:0">0</span><span style="left:15%">10</span><span style="left:65%">50</span><span style="left:85%">150 m</span></span>`:""}
      ${st.ly.sediment?`<span class="lbl" style="margin-top:4px">Seabed</span>${[["#8edcfb","Mud to muddy sand"],["#f7f07b","Sand"],["#cdc962","Coarse"],["#dfae9d","Mixed"],["#7f0000","Rock"]].map(x=>dot(...x)).join("")}`:""}</div></details>`;
  }

  /* ---------- report ---------- */
  const LV={high:"High indication",medium:"Moderate indication",low:"Low indication",none:"No indication in the loaded sources"};
  function assess(x){
    const open=x.finds.filter(f=>!f.f.done).length, strong=x.near.filter(n=>n.e._t==="mine"||n.e._t==="dump").length, some=x.near.filter(n=>["ship","jett","flak","wreck","harbour","coast"].includes(n.e._t)).length, poss=x.poss.length;
    const level = x.finds.length>=5||strong||x.dumps.length ? "high" : x.finds.length||some>=3||poss ? "medium" : some||x.military.length||x.wrecks.length ? "low" : "none";
    const types=new Set([...x.near,...x.poss].map(n=>n.e._t)), exp={}; for (const t of types) for (const c of LEAVES[t].cats) (exp[c]=exp[c]||new Set()).add(t);
    if (x.dumps.length) for (const c of LEAVES.dump.cats) (exp[c]=exp[c]||new Set()).add("dump");
    const got={}; for (const {f} of x.finds) (got[f.cat]=got[f.cat]||[]).push(f);
    return {level,open,exp,got,types};
  }
  function compare(A,loaded){
    return Object.keys(CATS).filter(c=>A.exp[c]||A.got[c]).map(c=>{ const e=A.exp[c]?[...A.exp[c]].map(t=>TYPES[t].label.toLowerCase()).join(", "):"", n=A.got[c]?.length||0;
      const r=c==="other"?["","Type not recorded, so it cannot be compared."]:!loaded?["","Finds are not loaded, so no comparison is possible."]:e&&n?["ok","Archive and finds point the same way."]:e?["warn","Expected, but no find recorded here. Not surveyed, already cleared or buried."]:["crit","Found, but no loaded source explains it. Look for more archive sources."];
      return {c,e,n,cls:r[0],txt:r[1]}; });
  }
  function profileSvg(d){
    const v=d.line.map(x=>typeof x==="number"?x:null); if(v.filter(x=>x!=null).length<5) return "";
    const W=400,H=110,l=34,b=18,mx=Math.max(1,d.max), n=v.length, X=i=>l+(W-l-6)*i/(n-1), Y=z=>8+(H-b-8)*Math.max(0,-z)/mx;
    let p=""; v.forEach((z,i)=>{ if(z==null) return; p+=(p?"L":"M")+X(i).toFixed(1)+" "+Y(z).toFixed(1); });
    return `<svg viewBox="0 0 ${W} ${H}" class="seaprof" role="img" aria-label="Water depth along the route, ${d.min.toFixed(0)} to ${d.max.toFixed(0)} metres"><path d="${p}L${X(n-1).toFixed(1)} 8L${l} 8Z" fill="var(--sel)" opacity=".16"/><path d="${p}" fill="none" stroke="var(--sel)" stroke-width="1.8"/><line x1="${l}" x2="${W-6}" y1="8" y2="8" stroke="var(--muted)" stroke-width=".8"/><text x="${l-5}" y="12" text-anchor="end">0 m</text><text x="${l-5}" y="${H-b}" text-anchor="end">${mx.toFixed(0)} m</text><text x="${l}" y="${H-3}">0 km</text><text x="${W-6}" y="${H-3}" text-anchor="end">${lenKm(st.area).toFixed(1)} km</text></svg>`;
  }
  function seabedHtml(){
    const d=st.depth, s=st.sed; let h="";
    if (!d) h+=`<span class="hint">Reading water depth…</span>`; else if(d.error) h+=`<span class="hint">The depth service is not reachable right now.</span>`; else if(d.none) h+=`<span class="hint">No sea depth here. The area may be on land.</span>`;
    else h+=`<div class="tiles"><div class="tile"><div class="v">${d.min.toFixed(0)}–${d.max.toFixed(0)} m</div><div class="k">Water depth</div></div><div class="tile"><div class="v">${d.mean.toFixed(0)} m</div><div class="k">Mean</div></div></div>${d.line?profileSvg(d):`<span class="hint">Sampled along four lines through the area, not a full survey.</span>`}`;
    if (!s) h+=`<span class="hint">Reading seabed sediment…</span>`; else if(s.error) h+=`<span class="hint">The sediment service is not reachable here. The map layer “Seabed sediment” still works.</span>`;
    else if(!Object.keys(s.n).length) h+=`<span class="hint">No public sediment data for this area.</span>`;
    else h+=Object.entries(s.n).sort((a,b)=>b[1]-a[1]).map(([c,n])=>`<div class="find"><b>${SED[c].label} <span class="mono hint">${n} of ${s.total} points</span></b><span>${SED[c].note}</span></div>`).join("")+`<span class="hint">General guidance from the 1:250,000 sediment map, not a burial depth. Burial must be measured on site.</span>`;
    return h;
  }
  const evRow=({e,d},i,p)=>`<div class="evrow" data-sr="${p}${i}"><div class="d">${esc(e.dateLabel||e.date)}<br><span class="mono">${p}${i+1}</span></div><div class="t"><span class="p">${esc(e.place)}${e._r?` <span class="pill" style="color:var(--warn)">± ${e._r} km</span>`:""}</span><span class="s">${esc(e.summary)}</span><span class="meta-line"><span class="pill" style="color:${TYPES[e._t].ink}">${esc(TYPES[e._t].label)}</span><span class="mono">${p==="P"?"overlaps the area":d>0?d.toFixed(1)+" km away":"inside"}</span>${chip(e)}${e.sea&&e._id&&!e.id&&(KHM.isOwner||e._mine)?`<button class="btn" data-sdel="${esc(e._id)}">Delete</button>`:""}</span></div></div>`;
  function report(){
    const r=$("#seareport"); if(!r||!st.on) return; const a=st.area;
    if (!a){ r.innerHTML=`<div class="head"><span class="lbl">Offshore Study Desk</span><h2>Choose a study area</h2></div><div class="sec"><span>Draw a wind farm area or a cable route, load a client file, or tap a wind farm on the map. The report then lists sea events, likely munitions and recorded finds, with sources.</span><span class="lbl">Start with an example</span><div class="row">${PILOTS.map((x,i)=>`<button class="btn" data-pilot2="${i}">${x[0]}</button>`).join("")}</div></div>`;
      r.querySelectorAll("[data-pilot2]").forEach(b=>b.onclick=()=>{ const x=PILOTS[+b.dataset.pilot2]; setArea({...x[1],name:x[0]}); }); return; }
    const x=study(), A=assess(x), loaded=st.state.finds==="ok", cmp=compare(A,loaded), top=r.scrollTop;
    const size=a.type==="line"?`${lenKm(a).toFixed(1)} km route`:`${areaKm2(a).toFixed(0)} km²`;
    const mines=new Map(); [...x.near,...x.poss].forEach(({e})=>{ if(e.mines) mines.set(e.group||e._id,e.mines); }); const nm=[...mines.values()].reduce((s,v)=>s+v,0);
    const lim=st.showAll?1e9:80, load=Object.keys(WFS).some(k=>st.state[k]==="loading"), bad=Object.keys(WFS).filter(k=>st.state[k]==="error").map(k=>LY[k].toLowerCase());
    r.innerHTML=`<div class="head"><span class="lbl">Offshore desk study <span class="de">Historische Recherche See</span></span><h2>${esc(areaName(a))}</h2><div class="meta">${size} · ${st.buf} km buffer · ${x.near.length+x.poss.length} sea events · ${loaded?x.finds.length+" recorded finds":st.state.finds==="error"?"finds not available":"finds loading"}</div>
      <div class="row"><button class="btn" data-sj="s1">Events</button><button class="btn" data-sj="s2">Munitions</button><button class="btn" data-sj="s3">Finds</button><button class="btn" data-sj="s4">Seabed</button></div>
      <div class="row"><button class="btn" id="se-pdf">Report PDF</button><button class="btn" id="se-csv">Table CSV</button><button class="btn" id="se-geo">GeoJSON for GIS</button><button class="btn" id="se-png">Map PNG</button></div></div>
      ${bad.length?`<div class="sec"><div class="find" style="border-left:3px solid var(--warn)"><b>Some data is missing</b><span>Not reachable right now: ${esc(bad.join(", "))}. The report does not include it.</span></div></div>`:""}
      <div class="sec" id="s1"><h3><span class="n">1</span>Sequence of events <span class="de">Ereignischronologie</span></h3>
        <span class="lbl">In the area and buffer (${x.near.length})</span>${x.near.slice(0,lim).map((n,i)=>evRow(n,i,"S")).join("")||`<div class="empty">No recorded sea event has its position here.</div>`}${x.near.length>lim?`<button class="btn" id="se-all">Show all ${x.near.length}</button>`:""}
        <span class="lbl">Possible, the source names only a wider sea area (${x.poss.length})</span>${x.poss.map((n,i)=>evRow(n,i,"P")).join("")||`<div class="empty">None.</div>`}
        ${x.landRaids?`<span class="hint">${x.landRaids} other bomber raids on land targets lie within the buffer. Bombs that missed can lie in the water; open the land map for details.</span>`:""}</div>
      <div class="sec" id="s2"><h3><span class="n">2</span>Munitions used <span class="de">Eingesetzte Kampfmittel</span></h3>${nm?`<span>The sources give <b>${nm.toLocaleString("en-GB")} mines</b> for these operations, spread over whole sea areas, not only this one.</span>`:""}
        ${A.types.size?[...A.types].map(t=>LEAVES[t].items.map(m=>`<div class="find" style="border-left:4px solid ${TYPES[t].col}"><b>${esc(m[0])}</b><span>${esc(m[1])}</span><span class="hint">Because of: ${esc(TYPES[t].label.toLowerCase())}</span></div>`).join("")).join(""):`<div class="empty">Appears once events are recorded here.</div>`}
        ${x.military.length?`<div class="find" style="border-left:4px solid #f1e2a0"><b>Practice munitions</b><span>${x.military.length} military area${x.military.length>1?"s":""} in use today: ${esc([...new Set(x.military.map(f=>ok(f.properties.type_1)||"type not given"))].slice(0,6).join(", "))}.</span></div>`:""}
        <span class="hint">Typical munitions for each event type. The sources rarely name the exact type.</span></div>
      <div class="sec" id="s3"><h3><span class="n">3</span>What could be found <span class="de">Fundmöglichkeiten</span></h3>
        <div class="risk ${A.level==="none"?"":A.level}"><span class="lvl">${LV[A.level]}</span></div>
        <span class="hint">High: a minelaying operation or dump site in the area and buffer, a mapped dump or mine risk area, or at least 5 recorded finds. Moderate: any find, at least 3 other events, or a possible event. ${load?"Data is still loading.":""}</span>
        <div class="tiles"><div class="tile"><div class="v">${loaded?x.finds.length:"—"}</div><div class="k">Recorded finds</div></div><div class="tile"><div class="v">${loaded?A.open:"—"}</div><div class="k">Not marked as cleared</div></div><div class="tile"><div class="v">${st.state.wrecks==="ok"?x.wrecks.length:"—"}</div><div class="k">Wrecks</div></div></div>
        ${x.dumps.map(f=>`<div class="find" style="border-left:3px solid var(--crit)"><b>${esc(ok(f.properties.munition_type)||"Munition")} area touches the study area</b><span>${esc(f.properties.description||"")}</span></div>`).join("")}
        <span class="lbl">Archive says / survey found</span>${cmp.length?`<table class="ord seacmp"><thead><tr><th>Munition</th><th>Archive says</th><th>Finds</th><th>Reading</th></tr></thead><tbody>${cmp.map(c=>`<tr><td><b>${esc(CATS[c.c].label)}</b></td><td>${esc(c.e||"nothing loaded")}</td><td class="mono">${loaded?c.n:"—"}</td><td><span style="color:var(--${c.cls||"muted"})">${esc(c.txt)}</span></td></tr>`).join("")}</tbody></table>`:`<div class="empty">Nothing to compare yet.</div>`}
        ${loaded&&x.finds.length?`<details class="seasub"><summary>Most frequent finds</summary><div class="group">${tops(x.finds).map(([w,n])=>`<div class="row" style="justify-content:space-between;flex-wrap:nowrap"><span>${esc(w)}</span><span class="mono">${n}</span></div>`).join("")}</div></details>`:""}</div>
      <div class="sec" id="s4"><h3><span class="n">4</span>Depth and seabed <span class="de">Wassertiefe und Sediment</span></h3>${seabedHtml()}
        <span class="lbl">Next steps</span><ul class="steps"><li>Check the war diaries and minefield charts for the dates above. The panel “Documents to add” lists where to find them.</li><li>Compare old and current nautical charts for “unrein (Munition)” areas.</li><li>Plan the survey from the seabed type: sonar for exposed objects, magnetometer for buried ones.</li><li>Ask the responsible state ordnance service (Kampfmittelbeseitigungsdienst) for its records.</li></ul>
        <div class="disc">This is a desk-study aid, not a clearance certificate. Positions at sea are approximate, and an area without records is not free of munitions. Sources: documents loaded in KAMI; EMODnet Human Activities, Bathymetry and Geology; UK Hydrographic Office (wrecks).</div></div>`;
    r.scrollTop=top; wireChips(r);
    r.querySelectorAll("[data-sj]").forEach(b=>b.onclick=()=>{ r.scrollTop=document.getElementById(b.dataset.sj).offsetTop-r.querySelector(".head").offsetHeight; });
    r.querySelectorAll("[data-sr]").forEach(w=>w.onclick=ev=>{ if(ev.target.closest("button,a")) return; const l=w.dataset.sr[0]==="S"?x.near:x.poss, e=l[+w.dataset.sr.slice(1)].e; if(isPhone()) mview("map"); if(e._r) map.fitBounds(L.latLng(e.lat,e.lon).toBounds(e._r*2000)); else map.flyTo([e.lat,e.lon],11); });
    r.querySelectorAll("[data-sdel]").forEach(b=>b.onclick=()=>confirmDlg("Delete this sea event?",()=>S.db.doc("events/"+b.dataset.sdel).delete()));
    if ($("#se-all")) $("#se-all").onclick=()=>{ st.showAll=true; report(); };
    $("#se-csv").onclick=()=>csv(x); $("#se-geo").onclick=()=>geo(x); $("#se-pdf").onclick=()=>pdf(x,A,cmp,size,loaded,nm);
    $("#se-png").onclick=async()=>{ const b=$("#se-png"); b.disabled=true; b.textContent="Preparing…"; try{ const c=await seaCanvas(); c.toBlob(bl=>saveBlob(bl,expName(areaName(a))+".png")); b.textContent="Downloaded"; }catch{ b.textContent="Export failed"; } setTimeout(()=>{ b.textContent="Map PNG"; b.disabled=false; },1600); };
    const mb=document.querySelector('[data-mv="report"]'); if(mb) mb.innerHTML=`<b>▤</b>Report (${x.near.length+x.poss.length})`;
  }
  const tops=l=>{ const n={}; l.forEach(({f})=>n[f.what]=(n[f.what]||0)+1); return Object.entries(n).sort((a,b)=>b[1]-a[1]).slice(0,12); };

  /* ---------- exports ---------- */
  async function seaCanvas(){
    let m; const keep=n=>!(n.classList&&["leaflet-control","mapmode","leaflet-control-attribution","leaflet-seaBathy-pane","leaflet-seaSed-pane","leaflet-seaCont-pane","leaflet-relief-pane"].some(k=>n.classList.contains(k)));
    const late=new Promise((_,no)=>setTimeout(()=>no(new Error("timeout")),20000));
    try{ m=await Promise.race([late,htmlToImage.toCanvas($("#map"),{pixelRatio:2,backgroundColor:css("--bg"),filter:n=>!(n.classList&&["leaflet-control"].some(k=>n.classList.contains(k)))})]); }
    catch{ m=await snap($("#map"),{filter:keep}); } // depth pictures blocked by the data server: export without them
    const c=document.createElement("canvas"), p=2; c.width=m.width; c.height=m.height+96*p; const g=c.getContext("2d");
    g.fillStyle="#fff"; g.fillRect(0,0,c.width,c.height); g.drawImage(m,0,52*p); g.fillStyle="#1d232a"; g.textBaseline="middle"; g.font=`600 ${20*p}px Arial,sans-serif`; g.fillText(`Offshore desk study: ${areaName(st.area)}`,16*p,20*p); g.font=`${12*p}px Arial,sans-serif`; g.fillStyle="#5b6672"; g.fillText(`${st.buf} km buffer · dashed circles: position uncertain`,16*p,40*p);
    g.font=`${10.5*p}px Arial,sans-serif`; g.fillText("KAMI Kampfmittel Atlas · Positions approximate, not a clearance certificate",16*p,m.height+66*p); g.fillText("Data: EMODnet Human Activities, Bathymetry, Geology; UK Hydrographic Office; Natural Earth"+({osm:"; © OpenStreetMap contributors",topo:"; © OpenTopoMap, OpenStreetMap contributors",sat:"; imagery © Esri, Maxar",atlas:"; relief © Esri"}[S.mapStyle]||""),16*p,m.height+84*p); return c;
  }
  function rows(x){ return [...x.near.map((n,i)=>["S"+(i+1),"in area or buffer",n]),...x.poss.map((n,i)=>["P"+(i+1),"possible",n])]; }
  function csv(x){
    const h=["No","Match","Date","Type","Place","Latitude","Longitude","Uncertainty_km","Distance_km","Mines","Aircraft","Force","Summary","Source"], out=rows(x).map(([n,m,{e,d}])=>[n,m,e.dateLabel||e.date,TYPES[e._t].label,e.place,e.lat.toFixed(4),e.lon.toFixed(4),e._r||"",d.toFixed(1),e.mines||"",e.aircraftCount||"",e.force||"",e.summary,srcName(e)]);
    x.finds.forEach(({f,d},i)=>out.push(["F"+(i+1),"recorded find","",CATS[f.cat].label,"",exact()?f.lat.toFixed(5):"",exact()?f.lon.toFixed(5):"","",d.toFixed(1),"","","",f.desc,"EMODnet "+f.id]));
    saveBlob(new Blob(["\ufeff"+[h,...out].map(r=>r.map(csvCell).join(";")).join("\r\n")],{type:"text/csv;charset=utf-8"}),expName(areaName(st.area))+"_offshore.csv");
  }
  function geo(x){
    const a=st.area, P=(lon,lat,p)=>({type:"Feature",geometry:{type:"Point",coordinates:[lon,lat]},properties:p});
    const af={type:"Feature",geometry:a.type==="circle"?{type:"Point",coordinates:[a.lon,a.lat]}:a.type==="line"?{type:"LineString",coordinates:a.pts}:{type:"MultiPolygon",coordinates:a.polys},properties:{layer:"study_area",name:areaName(a),radius_km:a.r||null,buffer_km:st.buf}};
    const fs=[af,...rows(x).map(([n,m,{e,d}])=>P(e.lon,e.lat,{layer:"sea_event",no:n,match:m,date:e.dateLabel||e.date,type:e._t,place:e.place,uncertainty_km:e._r||0,distance_km:+d.toFixed(1),summary:e.summary,source:srcName(e)}))];
    if (exact()) x.finds.forEach(({f})=>fs.push(P(f.lon,f.lat,{layer:"find",category:f.cat,description:f.desc,emodnet_id:f.id})));
    saveBlob(new Blob([JSON.stringify({type:"FeatureCollection",features:fs})],{type:"application/geo+json"}),expName(areaName(a))+"_offshore.geojson");
  }
  async function pdf(x,A,cmp,size,loaded,nm){
    const w=window.open("","_blank"); if(!w){ $("#se-pdf").textContent="Allow pop-ups"; return; } w.document.write("<p style='font:15px sans-serif;padding:24px'>Preparing the report…</p>");
    let img=""; try{ img=(await seaCanvas()).toDataURL("image/jpeg",.9); }catch{}
    const d=st.depth, s=st.sed, t=(h,b)=>`<table><tr>${h.map(q=>`<th>${q}</th>`).join("")}</tr>${b.map(r=>`<tr>${r.map(q=>`<td>${q}</td>`).join("")}</tr>`).join("")}</table>`;
    w.document.open(); w.document.write(`<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${esc(areaName(st.area))} – Offshore desk study</title><style>@page{size:A4;margin:14mm 12mm}*{box-sizing:border-box}body{font:10.5pt/1.45 Arial,sans-serif;color:#1d232a;max-width:900px;margin:auto;padding:24px}h1{font-size:19pt;margin:0 0 2px}h2{font-size:12.5pt;margin:20px 0 6px;border-bottom:2px solid #c7b8ea;padding-bottom:3px;break-after:avoid}.meta{color:#5b6672;font-size:9.5pt}img{max-width:100%;border:1px solid #dde1e5;margin:8px 0}table{width:100%;border-collapse:collapse;font-size:8.6pt}th,td{border-bottom:1px solid #e3e6ea;padding:3px 5px;text-align:left;vertical-align:top}th{background:#e8f0fa}tr{break-inside:avoid}.lv{display:inline-block;margin:10px 0 4px;padding:4px 10px;border-left:4px solid #a9c9f0;background:#f1f5fb;font-weight:600}.disc{border:1.5px solid #f4b6a8;padding:8px 10px;margin-top:16px;font-size:9pt}@media print{.bar{display:none}body{padding:0}}</style></head><body><div class="bar"><button onclick="print()">Print / save as PDF</button></div>
    <h1>Offshore desk study: ${esc(areaName(st.area))}</h1><div class="meta">${size} · ${st.buf} km buffer · exported ${new Date().toLocaleDateString("de-DE")}</div><div class="lv">${LV[A.level]}</div>${img?`<img src="${img}">`:""}
    <h2>1 Sequence of events</h2>${rows(x).length?t(["No","Date","Type","Place","Event","Source"],rows(x).map(([n,m,{e}])=>[n,esc(e.dateLabel||e.date),esc(TYPES[e._t].label),esc(e.place)+(e._r?` (± ${e._r} km${m==="possible"?", possible":""})`:""),esc(e.summary),esc(srcName(e))])):"<p>No recorded sea events.</p>"}
    <h2>2 Munitions used</h2>${nm?`<p>The sources give ${nm} mines for these operations, spread over whole sea areas.</p>`:""}${A.types.size?t(["Munition","Notes","Because of"],[...A.types].flatMap(q=>LEAVES[q].items.map(i=>[esc(i[0]),esc(i[1]),esc(TYPES[q].label)]))):"<p>None derived.</p>"}
    <h2>3 What could be found</h2><p>${loaded?`${x.finds.length} recorded finds, ${A.open} not marked as moved or neutralised.`:"Recorded finds were not available for this export."} ${x.dumps.length} mapped dump or mine risk area${x.dumps.length===1?"":"s"}, ${st.state.wrecks==="ok"?x.wrecks.length+" wrecks":"wrecks not available"}.</p>${cmp.length?t(["Munition","Archive says","Finds","Reading"],cmp.map(c=>[esc(CATS[c.c].label),esc(c.e||"nothing loaded"),loaded?c.n:"—",esc(c.txt)])):""}
    <h2>4 Depth and seabed</h2><p>${d&&d.max?`Water depth ${d.min.toFixed(0)}–${d.max.toFixed(0)} m, mean ${d.mean.toFixed(0)} m (sampled).`:"Water depth not available."} ${s&&s.n&&Object.keys(s.n).length?"Sediment: "+Object.entries(s.n).map(([c,n])=>`${SED[c].label} (${n} of ${s.total} points)`).join(", ")+".":"Sediment not available."}</p>${d&&d.line?profileSvg(d).replace(/var\(--sel\)/g,"#3b5f9a").replace(/var\(--muted\)/g,"#5b6672"):""}
    <div class="disc"><b>Treat with caution.</b> This is a desk-study aid, not a clearance certificate. Positions at sea are approximate and the sources are incomplete. An area without records is not free of munitions. Always check with the responsible Kampfmittelbeseitigungsdienst and a qualified specialist.</div><p class="meta">Data: documents loaded in KAMI; EMODnet Human Activities, Bathymetry and Geology; UK Hydrographic Office (wrecks).</p>
    <script>window.onload=()=>setTimeout(()=>print(),500)<\/script></body></html>`); w.document.close();
  }

  /* ---------- open and close ---------- */
  async function open(){
    if (st.on||!KHM.isOwner) return; /* the offshore desk is for the owner only */ if(document.body.classList.contains("reviewing")) document.querySelector(".tabs button").click();
    st.on=true; document.body.classList.add("offshore"); st.prev=S.mapStyle; mapStyle(st.style); map.closePopup(); $("#seareport").hidden=false; $("#p-sea").hidden=false;
    st.hidden=[evLayer,selLayer].filter(l=>map.hasLayer(l)); st.hidden.forEach(l=>map.removeLayer(l)); drawEvents(); window.POI&&drawGuide(); syncBtns();
    st.view=[map.getCenter(),map.getZoom()]; panel(); report(); setTimeout(()=>{ map.invalidateSize(); if(st.area) setArea(st.area); else map.fitBounds([[53.4,6.2],[55.2,14.2]]); },60);
    if (!st.ready){ st.ready=true;
      const [ev,src]=await Promise.all([fetch(V("data/sea/events.json")).then(r=>r.json()).catch(()=>({events:[]})),fetch(V("data/sea/sources.json")).then(r=>r.json()).catch(()=>[])]);
      st.docs=ev.events.map(e=>({...e,_id:e.id})); st.src=src; if(st.on){ panel(); report(); }
    }
    Object.keys(LY).forEach(k=>{ drawLayer(k); }); drawEv(); legend();
    ["finds","dumps","wind","military","wrecks"].forEach(k=>{ if(st.ly[k]||st.area) ensure(k,REGION).then(()=>st.on&&report()); });
  }
  function close(){
    if (!st.on) return; if(st.tool) stopTool(); st.pick=null; st.tok++; st.on=false; document.body.classList.remove("offshore"); shore(false); if(st.prev&&st.prev!==S.mapStyle) setMapStyle(st.prev); map.closePopup(); $("#seareport").hidden=true; $("#p-sea").hidden=true; $("#map").style.cursor="";
    Object.values(G).forEach(g=>map.removeLayer(g)); Object.values(tiles).forEach(t=>map.removeLayer(t)); legend(); bar();
    st.hidden.forEach(l=>l.addTo(map)); drawEvents(); window.POI&&drawGuide(); syncBtns(); if(st.view) map.setView(...st.view,{animate:false}); render(); setTimeout(()=>map.invalidateSize(),60);
  }
  function syncBtns(){ document.querySelectorAll("[data-sea]").forEach(b=>{ b.setAttribute("aria-pressed",st.on); b.classList.toggle("on",st.on); const l=b.querySelector("[data-seal]"); if(l) l.textContent=st.on?b.dataset.close:b.dataset.open; }); }
  document.querySelectorAll("[data-sea]").forEach(b=>b.onclick=()=>{ st.on?close():open(); if(isPhone()) mview("map"); });
  let link=/[?&#]offshore\b/.test(location.search+location.hash);
  const auth=()=>{ if(KHM.isOwner&&link){ link=false; setTimeout(open,300); } }; auth();
  return {refresh(){ st.dbVer++; if(st.on){ drawEv(); panel(); report(); } }, open, close, auth, get on(){ return st.on; }, _t:{st,gridCell,distArea,find,seaTypeOf,study,setArea}};
})();
