/* KAMI Atlas – print layout manager (like the QGIS layout manager).
   A page (A4 or A3, landscape or portrait) with items you switch on, drag, resize and edit: map, title, legend,
   scale bar, north arrow, summary, table of events, sources, notes, disclaimer, logo. Two templates (map sheet,
   report page) and four export styles (1, 3, 5, 10 of the palette set). Exports PNG or PDF (via print).
   Positions are kept per template in this browser. Loaded after the main script, uses snap(), saveBlob(), EASY. */
"use strict";
var LAYOUT=(()=>{
  const STYLES={
    "1":{name:"Archive ink",pal:{heavy:"#8e2b1f",medium:"#c27a28",ground:"#3f5b3a",other:"#6b5f52",halo:"#ffffff",text:"#2b241c",cl:"#f7f0e0"},
         paper:"#f7f0e0",ink:"#2b241c",sub:"#6b5f52",accent:"#8e2b1f",rule:"#2b241c",soft:"#e9dfc8",head:"Georgia,'Times New Roman',serif",body:"'Source Sans 3',Arial,sans-serif",frame:"0.5mm solid #2b241c",dark:false},
    "3":{name:"Swiss signal",pal:{heavy:"#e3271b",medium:"#f29400",ground:"#1d4ed8",other:"#6b6b6b",halo:"#ffffff",text:"#111111",cl:"#ffffff"},
         paper:"#ffffff",ink:"#111111",sub:"#555555",accent:"#e3271b",rule:"#111111",soft:"#f0f0f0",head:"'Source Sans 3',Arial,sans-serif",body:"'Source Sans 3',Arial,sans-serif",frame:"0.7mm solid #111111",dark:false},
    "5":{name:"Cartographer blue",pal:{heavy:"#d1495b",medium:"#edae49",ground:"#00798c",other:"#66707a",halo:"#ffffff",text:"#16202b",cl:"#ffffff"},
         paper:"#ffffff",ink:"#16202b",sub:"#5b6773",accent:"#30638e",rule:"#30638e",soft:"#eef3f8",head:"'Source Sans 3',Arial,sans-serif",body:"'Source Sans 3',Arial,sans-serif",frame:"0.35mm solid #9fb3c8",dark:false},
    "10":{name:"Tactical dark",pal:{heavy:"#ff5d5d",medium:"#ffc15e",ground:"#5de0a6",other:"#aab4bf",halo:"#101418",text:"#f1f5f9",cl:"#182028"},
         paper:"#101418",ink:"#f1f5f9",sub:"#aab4bf",accent:"#5ec8ff",rule:"#2c3946",soft:"#18212b",head:"'Source Sans 3',Arial,sans-serif",body:"'Source Sans 3',Arial,sans-serif",frame:"0.35mm solid #2c3946",dark:true}};
  const PAPER={a4:[297,210],a3:[420,297]};
  const NAMES={title:"Title",subtitle:"Subtitle",map:"Map",legend:"Legend",scale:"Scale bar",north:"North arrow",summary:"Summary",table:"Table of events",sources:"Sources",notes:"Notes",disclaimer:"Disclaimer",logo:"Logo",meta:"Date and credits"};
  const TEXT=new Set(["title","subtitle","notes","disclaimer"]);
  /* default positions as fractions of the page: [x, y, w, h, on] */
  const DEF={
    map:{land:{title:[.034,.035,.70,.07,1],subtitle:[.034,.10,.70,.04,1],map:[.034,.15,.68,.73,1],north:[.665,.17,.035,.08,1],scale:[.045,.82,.22,.04,1],legend:[.74,.15,.226,.36,1],summary:[.74,.53,.226,.18,1],sources:[.74,.73,.226,.15,1],table:[.034,.15,.68,.3,0],notes:[.74,.53,.226,.1,0],disclaimer:[.034,.905,.68,.06,1],logo:[.74,.905,.226,.04,1],meta:[.74,.948,.226,.03,1]},
         port:{title:[.05,.03,.9,.05,1],subtitle:[.05,.08,.9,.03,1],map:[.05,.12,.9,.5,1],north:[.89,.13,.05,.05,1],scale:[.065,.585,.3,.025,1],legend:[.05,.64,.43,.2,1],summary:[.52,.64,.43,.1,1],sources:[.52,.75,.43,.09,1],table:[.05,.64,.9,.2,0],notes:[.05,.64,.43,.1,0],disclaimer:[.05,.86,.9,.05,1],logo:[.05,.93,.43,.03,1],meta:[.52,.93,.43,.03,1]}},
    report:{land:{title:[.034,.035,.93,.07,1],subtitle:[.034,.10,.93,.04,1],map:[.034,.15,.45,.42,1],north:[.44,.165,.03,.07,1],scale:[.045,.52,.18,.035,1],summary:[.51,.15,.456,.2,1],legend:[.51,.365,.22,.215,1],sources:[.745,.365,.22,.215,1],table:[.034,.60,.932,.29,1],notes:[.51,.30,.22,.1,0],disclaimer:[.034,.905,.6,.06,1],logo:[.66,.905,.306,.04,1],meta:[.66,.948,.306,.03,1]},
            port:{title:[.05,.03,.9,.05,1],subtitle:[.05,.08,.9,.03,1],map:[.05,.12,.9,.34,1],north:[.89,.13,.05,.05,1],scale:[.065,.42,.3,.025,1],summary:[.05,.48,.9,.07,1],legend:[.05,.56,.43,.13,1],sources:[.52,.56,.43,.13,1],table:[.05,.70,.9,.16,1],notes:[.05,.56,.43,.1,0],disclaimer:[.05,.875,.9,.045,1],logo:[.05,.93,.43,.03,1],meta:[.52,.93,.43,.03,1]}}};
  const FS={title:20,subtitle:9.5,legend:7.5,summary:9,table:7,sources:7,notes:9,disclaimer:7,logo:10,meta:6.5};
  let st=null, ctx=null, mapImg=null, mapInfo=null, dlg=null, drag=null;
  const key=()=>"khm-layout-"+st.tpl;
  function fresh(tpl,paper="a4",orient="land",style="3"){
    const d=DEF[tpl][orient], items={}; for(const [k,v] of Object.entries(d)) items[k]={x:v[0],y:v[1],w:v[2],h:v[3],on:!!v[4],fs:FS[k]||9,text:null};
    return {tpl,paper,orient,style,items,sel:null};
  }
  function load(tpl){ try{ const s=JSON.parse(localStorage.getItem("khm-layout-"+tpl)||"null"); if(s&&s.items&&DEF[tpl]) { const f=fresh(tpl,s.paper,s.orient,s.style); for(const k in f.items) if(s.items[k]) Object.assign(f.items[k],s.items[k]); return f; } }catch{} return fresh(tpl); }
  function save(){ try{ localStorage.setItem(key(),JSON.stringify({paper:st.paper,orient:st.orient,style:st.style,items:st.items})); }catch{} }
  const dims=()=>{ const [a,b]=PAPER[st.paper]; return st.orient==="land"?[a,b]:[b,a]; };
  const S0=()=>STYLES[st.style];

  /* ---------- map picture, drawn in the chosen style ---------- */
  async function shoot(){
    const s=S0(), was=EASY.on, oldPal={...EASY.pal}, el=$("#map");
    EASY.setPal(s.pal); if(!was){ EASY.set(true); } else drawEvents();
    el.classList.toggle("lydark",s.dark);
    await new Promise(r=>setTimeout(r,350));
    try{ const c=await snap(el,{pixelRatio:2,backgroundColor:s.dark?"#101418":"#ffffff"}); mapImg=c.toDataURL("image/jpeg",.92);
      const b=el.getBoundingClientRect(), z=map.getZoom(), lat=map.getCenter().lat; mapInfo={w:b.width,h:b.height,mpp:40075016.686*Math.cos(lat*Math.PI/180)/Math.pow(2,z+8)}; }
    catch(e){ console.warn(e); mapImg=null; }
    el.classList.remove("lydark"); EASY.setPal(oldPal); if(!was) EASY.set(false); else drawEvents();
  }

  /* ---------- items ---------- */
  const W=()=>dims()[0], H=()=>dims()[1];
  function scaleBar(it){
    const m=st.items.map, mw=m.w*W(), mh=m.h*H(); if(!mapInfo) return "";
    const s=Math.max(mw/mapInfo.w,mh/mapInfo.h), want=it.w*W()*0.75, metres=want/s*mapInfo.mpp, p=Math.pow(10,Math.floor(Math.log10(metres))), nice=[1,2,5,10].map(f=>f*p).filter(v=>v<=metres).pop()||p, mm=nice/mapInfo.mpp*s;
    const lab=nice>=1000?(nice/1000)+" km":nice+" m", c=S0().ink, h=1.6;
    return `<div style="display:flex;flex-direction:column;gap:.8mm"><div style="display:flex;width:${mm}mm;height:${h}mm;border:.3mm solid ${c}"><span style="flex:1;background:${c}"></span><span style="flex:1"></span><span style="flex:1;background:${c}"></span><span style="flex:1"></span></div><div style="display:flex;justify-content:space-between;width:${mm+4}mm;font-size:6.5pt;color:${c}"><span>0</span><span>${lab}</span></div></div>`;
  }
  function legendHtml(fs){
    const s=S0(), p=s.pal, sh=(k,z,a)=>`<span style="display:inline-flex;width:6mm;justify-content:center">${EASY.shape(k,z,a,p[k],p.halo)}</span>`;
    const row=(i,t)=>`<div style="display:flex;align-items:center;gap:1.6mm">${i}<span>${t}</span></div>`;
    const poi=c=>`<svg width="13" height="13" viewBox="0 0 24 24" aria-hidden="true"><rect x="1.5" y="1.5" width="21" height="21" rx="5" fill="#fff" stroke="${c}" stroke-width="2"/><path d="M7 17V11l4 2.5V11l4 2.5V7h2.5v10z" fill="none" stroke="${c}" stroke-width="1.6"/></svg>`;
    return `<div style="font-size:${fs}pt;display:flex;flex-direction:column;gap:1.2mm"><b style="font-family:${s.head};font-size:${fs+1.5}pt">Legend</b>
      ${row(sh("heavy",11,"solid")+sh("heavy",17,"solid"),"Heavy bombers, size = tonnage")}${row(sh("medium",13,"solid"),"Medium and fighter-bombers")}${row(sh("ground",13,"solid"),"Ground fighting")}${row(sh("other",11,"solid"),"Other events")}
      ${row(`<span style="display:inline-flex;width:6mm;justify-content:center">${poi("#a8483c")}</span>`,"1944 target (Bomber's Baedeker)")}
      <span style="color:${s.sub};margin-top:.6mm">Outline: solid ±1–2 km · hollow town ±3 km · dashed uncertain</span>
      <span style="color:${s.sub}">Numbers: several events close together</span></div>`;
  }
  function summaryHtml(fs){
    const A=ctx.A, s=S0(), f=n=>Math.round(n||0).toLocaleString("de-DE"), LV={high:"High indication",medium:"Medium indication",low:"Low indication",none:"No recorded events"};
    return `<div style="font-size:${fs}pt;display:flex;flex-direction:column;gap:1mm;height:100%;overflow:hidden"><b style="font-family:${s.head};font-size:${fs+1.5}pt">Summary</b>
      <span style="display:inline-block;align-self:flex-start;padding:.6mm 2mm;border-left:1mm solid ${s.accent};background:${s.soft};font-weight:600">${LV[A.level]||A.level||""}</span>
      <span>${A.attacks||0} bombing attacks${A.heavyAttacks?`, ${A.heavyAttacks} by heavy bombers`:""}.</span>
      ${A.tonnageEvents?`<span>${f(A.tHE)} t high explosive, ${f(A.tIC)} t incendiaries, ${f(A.tFR)} t fragmentation recorded.</span>`:""}
      ${A.ground?`<span>${A.ground} ground actions by ${(A.units||[]).length} units.</span>`:""}
      <span style="color:${s.sub}">${ctx.evs.length} recorded events from ${new Set(ctx.evs.map(e=>e.sourceId)).size} sources.</span></div>`;
  }
  function tableHtml(it){
    const s=S0(), fs=it.fs, rows=Math.max(1,-1+Math.floor((it.h*H()-(fs+3)*0.353*1.4-6)/(fs*0.353*1.3+1.25))), evs=ctx.evs, l=evs.slice(0,rows);
    const td=`style="padding:.5mm 1mm;border-bottom:.2mm solid ${s.rule}33;vertical-align:top"`, tdx=`style="padding:.5mm 1mm;border-bottom:.2mm solid ${s.rule}33;vertical-align:top;overflow:hidden;white-space:nowrap;text-overflow:ellipsis"`;
    return `<div style="font-size:${fs}pt;line-height:1.3;height:100%;display:flex;flex-direction:column;overflow:hidden"><b style="font-family:${s.head};font-size:${fs+3}pt;margin-bottom:1mm">Sequence of events</b><table style="border-collapse:collapse;width:100%;table-layout:fixed"><colgroup><col style="width:8%"><col style="width:13%"><col style="width:18%"><col><col style="width:22%"></colgroup>
      <tr style="text-align:left;border-bottom:.4mm solid ${s.rule}"><th ${td}>No</th><th ${td}>Date</th><th ${td}>Place</th><th ${td}>Event</th><th ${td}>Source</th></tr>
      ${l.map((e,i)=>`<tr><td ${td}>E${i+1}</td><td ${td}>${esc(e.date)}</td><td ${td}>${esc(e.place||"")}</td><td ${tdx}>${esc(e.summary||"")}</td><td ${tdx}>${esc((S.sources[e.sourceId]?.title||e.sourceId||"").slice(0,48))}</td></tr>`).join("")}</table>
      ${evs.length>rows?`<span style="color:${s.sub};margin-top:auto">and ${evs.length-rows} more events: see the full table (CSV) or make this box taller.</span>`:""}</div>`;
  }
  function sourcesHtml(fs){ const s=S0(), ids=[...new Set(ctx.evs.map(e=>e.sourceId))];
    return `<div style="font-size:${fs}pt;display:flex;flex-direction:column;gap:.6mm;overflow:hidden;height:100%"><b style="font-family:${s.head};font-size:${fs+2}pt">Sources</b>${ids.map(id=>`<span>${esc(S.sources[id]?.title||id)}</span>`).join("")}</div>`; }
  function defaultText(k){
    const sel=S.sel, c=sel.type==="radius"?`${sel.lat.toFixed(4)}° N, ${sel.lon.toFixed(4)}° E · `:"";
    return {title:"Historisch-genetische Rekonstruktion: "+ctx.area.replace(/&amp;/g,"&"),subtitle:`${c}Period ${S.from} – ${S.to}`,notes:"Notes",
      disclaimer:"Desk-study aid, not a clearance certificate. Locations are approximate and the sources incomplete; areas without recorded events are not free of ordnance. Check with the responsible Kampfmittelbeseitigungsdienst."}[k]||"";
  }
  function content(k,it){
    const s=S0();
    if (TEXT.has(k)){ const t=it.text??defaultText(k);
      return `<div style="font-size:${it.fs}pt;${k==="title"?`font-family:${s.head};font-weight:700;line-height:1.1`:k==="disclaimer"?`border:.35mm solid ${s.accent};padding:1.2mm 2mm;color:${s.ink}`:`color:${k==="subtitle"?s.sub:s.ink}`};white-space:pre-wrap;height:100%;box-sizing:border-box;overflow:hidden">${k==="disclaimer"?"<b>Treat with caution.</b> ":""}${esc(t)}</div>`; }
    if (k==="map") return mapImg?`<img src="${mapImg}" alt="" style="width:100%;height:100%;object-fit:cover;display:block;border:${s.frame};box-sizing:border-box">`:`<div style="height:100%;display:flex;align-items:center;justify-content:center;border:${s.frame};color:${s.sub}">Map picture could not be made</div>`;
    if (k==="legend") return `<div style="height:100%;box-sizing:border-box;overflow:hidden;padding:2mm;background:${s.paper};border:.3mm solid ${s.rule}55">${legendHtml(it.fs)}</div>`;
    if (k==="summary") return summaryHtml(it.fs);
    if (k==="table") return tableHtml(it);
    if (k==="sources") return sourcesHtml(it.fs);
    if (k==="scale") return scaleBar(it);
    if (k==="north") return `<svg viewBox="0 0 20 28" style="width:100%;height:100%" aria-label="North"><path d="M10 1L18 21L10 16L2 21Z" fill="${s.ink}" stroke="${s.paper}" stroke-width="1"/><text x="10" y="27.5" text-anchor="middle" font-size="7" font-weight="700" fill="${s.ink}" font-family="Arial">N</text></svg>`;
    if (k==="logo") return `<div style="display:flex;align-items:center;gap:2mm;height:100%;font-size:${it.fs}pt"><svg viewBox="0 0 40 40" style="height:100%;width:auto" aria-hidden="true"><rect x="3" y="3" width="34" height="34" rx="2" fill="none" stroke="${s.ink}" stroke-width="2.6"/><path d="M14.3 3v34M25.7 3v34M3 14.3h34M3 25.7h34" stroke="${s.sub}" stroke-width="1.4"/><circle cx="25.7" cy="14.3" r="4.6" fill="${s.accent}"/></svg><b style="font-family:${s.head}">KAMI</b><span style="color:${s.sub}">Kampfmittel Atlas</span></div>`;
    if (k==="meta") return `<div style="font-size:${it.fs}pt;color:${s.sub}">Exported ${new Date().toLocaleDateString("de-DE")} · ${esc(location.host||"")} · Basemap: Natural Earth, OpenStreetMap contributors</div>`;
    return "";
  }
  function pageHtml(){
    const [w,h]=dims(), s=S0();
    return `<div class="lypage" style="width:${w}mm;height:${h}mm;background:${s.paper};color:${s.ink};font-family:${s.body};position:relative;overflow:hidden">${Object.entries(st.items).filter(([,it])=>it.on).map(([k,it])=>
      `<div class="lyitem${st.sel===k?" sel":""}" data-ly="${k}" style="position:absolute;left:${it.x*w}mm;top:${it.y*h}mm;width:${it.w*w}mm;height:${it.h*h}mm;z-index:${k==="map"?1:k==="north"||k==="scale"?3:2}">${content(k,it)}<span class="lyhandle" data-lyh="${k}" aria-hidden="true"></span></div>`).join("")}</div>`;
  }

  /* ---------- the window ---------- */
  function ui(){
    if (dlg) return dlg;
    const css=document.createElement("style"); css.textContent=`
    .lymodal{position:fixed;inset:0;z-index:5000;background:rgba(20,24,28,.55);display:flex}
    .lywrap{margin:auto;width:min(1500px,96vw);height:min(940px,94vh);background:var(--panel);color:var(--ink);border-radius:10px;display:flex;overflow:hidden;box-shadow:0 20px 60px rgba(0,0,0,.35)}
    .lystage{flex:1;min-width:0;background:#8a9199;display:flex;align-items:center;justify-content:center;overflow:hidden;position:relative}
    .lyscale{transform-origin:center center;box-shadow:0 6px 30px rgba(0,0,0,.35)}
    .lyitem{cursor:move;outline:1px dashed transparent}.lyitem:hover{outline-color:#1f5fbf88}.lyitem.sel{outline:1.5px solid #1f5fbf}
    .lyhandle{position:absolute;right:-5px;bottom:-5px;width:10px;height:10px;background:#1f5fbf;border:1.5px solid #fff;border-radius:2px;cursor:nwse-resize;display:none}.lyitem.sel .lyhandle{display:block}
    .lypage.exporting .lyitem{outline:0!important}.lypage.exporting .lyhandle{display:none!important}
    .lyside{width:330px;flex:none;border-left:1px solid var(--line);padding:16px;overflow:auto;display:flex;flex-direction:column;gap:14px}
    .lyside h3{margin:0;font-size:15px}.lyrow{display:flex;gap:6px;flex-wrap:wrap;align-items:center}
    .lyside .seg .btn[aria-pressed="true"],.lystyle[aria-pressed="true"]{background:var(--ink);color:var(--panel)}
    .lystyle{display:flex;align-items:center;gap:8px;justify-content:flex-start}.lystyle i{display:inline-flex;gap:2px}.lystyle i b{width:10px;height:14px;border-radius:2px;display:block}
    .lyitems{display:flex;flex-direction:column;gap:2px}.lyitems label{display:flex;align-items:center;gap:8px;padding:4px 6px;border-radius:6px}.lyitems label.on{background:var(--line)}
    .lyprops{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.lyprops label{display:flex;flex-direction:column;font-size:12px;gap:2px}.lyprops input{width:100%;box-sizing:border-box}
    #map.lydark .leaflet-tile-pane,#map.lydark .leaflet-land-pane,#map.lydark .leaflet-urban-pane,#map.lydark .leaflet-water-pane,#map.lydark .leaflet-lines-pane,#map.lydark .leaflet-admin-pane,#map.lydark .leaflet-labels-pane{filter:invert(.92) hue-rotate(180deg) saturate(.6) brightness(.85)}`;
    document.head.appendChild(css);
    dlg=document.createElement("div"); dlg.className="lymodal"; dlg.hidden=true; dlg.setAttribute("role","dialog"); dlg.setAttribute("aria-modal","true"); dlg.setAttribute("aria-label","Export layout");
    dlg.innerHTML=`<div class="lywrap"><div class="lystage" id="ly-stage"><div class="lyscale" id="ly-scale"></div></div><div class="lyside" id="ly-side"></div></div>`;
    document.body.appendChild(dlg);
    dlg.addEventListener("pointerdown",down); window.addEventListener("pointermove",move); window.addEventListener("pointerup",()=>{ if(drag){ drag=null; save(); side(); } });
    dlg.addEventListener("keydown",keys); dlg.addEventListener("click",e=>{ if(e.target===dlg) close(); });
    window.addEventListener("resize",()=>{ if(!dlg.hidden) fit(); });
    return dlg;
  }
  function fit(){ const sc=$("#ly-scale"), stg=$("#ly-stage"), p=sc.firstElementChild; if(!p) return;
    const r=Math.min((stg.clientWidth-40)/p.offsetWidth,(stg.clientHeight-40)/p.offsetHeight); sc.style.transform=`scale(${r})`; sc.dataset.r=r; }
  function paint(){ $("#ly-scale").innerHTML=pageHtml(); fit(); }
  function side(){
    const s=st, it=s.sel&&s.items[s.sel], b=(v,cur,attr,t)=>`<button class="btn" ${attr}="${v}" aria-pressed="${cur===v}">${t}</button>`;
    $("#ly-side").innerHTML=`<div class="lyrow" style="justify-content:space-between"><h3>Export layout</h3><button class="btn" id="ly-x" aria-label="Close">Close</button></div>
      <div><span class="lbl">Template</span><div class="seg lyrow">${b("map",s.tpl,"data-lt","Map sheet")}${b("report",s.tpl,"data-lt","Report page")}</div></div>
      <div><span class="lbl">Paper</span><div class="seg lyrow">${b("a4",s.paper,"data-lp","A4")}${b("a3",s.paper,"data-lp","A3")}${b("land",s.orient,"data-lo","Landscape")}${b("port",s.orient,"data-lo","Portrait")}</div></div>
      <div><span class="lbl">Style</span><div class="lyitems">${Object.entries(STYLES).map(([k,v])=>`<button class="btn lystyle" data-ls="${k}" aria-pressed="${s.style===k}"><i>${[v.paper,v.pal.heavy,v.pal.medium,v.pal.ground,v.accent].map(c=>`<b style="background:${c};outline:1px solid #8885"></b>`).join("")}</i>${k} · ${v.name}</button>`).join("")}</div></div>
      <div><span class="lbl">Items</span><div class="lyitems">${Object.keys(s.items).map(k=>`<label class="${s.sel===k?"on":""}"><input type="checkbox" data-lv="${k}" ${s.items[k].on?"checked":""}><button class="btn" data-lsel="${k}" style="flex:1;text-align:left;border:0;background:none;padding:2px 0">${NAMES[k]}</button></label>`).join("")}</div></div>
      ${it?`<div><span class="lbl">${NAMES[s.sel]} · position in mm</span><div class="lyprops">${["x","y","w","h"].map(p=>`<label>${p.toUpperCase()}<input type="number" step="1" data-lpp="${p}" value="${Math.round(it[p]*(p==="x"||p==="w"?W():H()))}"></label>`).join("")}</div>
        ${FS[s.sel]?`<label style="display:flex;gap:8px;align-items:center;margin-top:8px;font-size:13px">Text size (pt)<input type="number" step="0.5" min="5" max="40" id="ly-fs" value="${it.fs}" style="width:70px"></label>`:""}
        ${TEXT.has(s.sel)?`<label style="display:flex;flex-direction:column;gap:4px;margin-top:8px;font-size:13px">Text<textarea id="ly-text" rows="3">${esc(it.text??defaultText(s.sel))}</textarea></label>`:""}
        <span class="hint">Drag the box on the page to move it, the blue corner to resize. Arrow keys move it by 1 mm, with Shift by 5 mm.</span></div>`:`<span class="hint">Click an item on the page or in the list to move, resize or edit it.</span>`}
      <div class="lyrow"><button class="btn" id="ly-snap" title="Take the map picture again from what the map shows now">Use current map view</button><button class="btn" id="ly-reset">Reset layout</button></div>
      <div class="lyrow"><button class="btn primary" id="ly-png">Export PNG</button><button class="btn primary" id="ly-pdf">Export PDF</button><span class="hint" id="ly-msg" role="status"></span></div>`;
    const S_=$("#ly-side");
    $("#ly-x").onclick=close;
    S_.querySelectorAll("[data-lt]").forEach(x=>x.onclick=()=>{ if(x.dataset.lt===st.tpl) return; save(); const keep={paper:st.paper,orient:st.orient,style:st.style}; st=load(x.dataset.lt); if(st.orient!==keep.orient){ const f=fresh(st.tpl,keep.paper,keep.orient,keep.style); for(const k in f.items){ f.items[k].on=st.items[k].on; f.items[k].fs=st.items[k].fs; f.items[k].text=st.items[k].text; } st=f; } Object.assign(st,keep); save(); refreshAll(); });
    S_.querySelectorAll("[data-lp]").forEach(x=>x.onclick=()=>{ st.paper=x.dataset.lp; save(); paint(); side(); });
    S_.querySelectorAll("[data-lo]").forEach(x=>x.onclick=()=>{ if(st.orient===x.dataset.lo) return; const keep=st.sel; const f=fresh(st.tpl,st.paper,x.dataset.lo,st.style); for(const k in f.items){ f.items[k].on=st.items[k].on; f.items[k].fs=st.items[k].fs; f.items[k].text=st.items[k].text; } st=f; st.sel=keep; save(); paint(); side(); });
    S_.querySelectorAll("[data-ls]").forEach(x=>x.onclick=async()=>{ st.style=x.dataset.ls; save(); side(); $("#ly-msg").textContent="Drawing the map in this style…"; await shoot(); paint(); $("#ly-msg").textContent=""; });
    S_.querySelectorAll("[data-lv]").forEach(x=>x.onchange=()=>{ st.items[x.dataset.lv].on=x.checked; if(x.checked) st.sel=x.dataset.lv; save(); paint(); side(); });
    S_.querySelectorAll("[data-lsel]").forEach(x=>x.onclick=()=>{ st.sel=x.dataset.lsel; if(!st.items[st.sel].on) st.items[st.sel].on=true; paint(); side(); });
    S_.querySelectorAll("[data-lpp]").forEach(x=>x.onchange=()=>{ const p=x.dataset.lpp, v=+x.value; if(!Number.isFinite(v)) return; it[p]=Math.max(0,v/(p==="x"||p==="w"?W():H())); save(); paint(); });
    $("#ly-fs")&&($("#ly-fs").onchange=e=>{ it.fs=Math.max(5,+e.target.value||it.fs); save(); paint(); });
    $("#ly-text")&&($("#ly-text").oninput=e=>{ it.text=e.target.value; save(); paint(); });
    $("#ly-snap").onclick=async()=>{ close(true); $("#ly-msg").textContent=""; await new Promise(r=>setTimeout(r,60)); await shoot(); dlg.hidden=false; paint(); };
    $("#ly-reset").onclick=()=>confirmDlg("Put every item back where it started?",()=>{ st=fresh(st.tpl,st.paper,st.orient,st.style); save(); paint(); side(); });
    $("#ly-png").onclick=()=>exportIt("png"); $("#ly-pdf").onclick=()=>exportIt("pdf");
  }
  function refreshAll(){ paint(); side(); }
  /* drag and resize */
  function down(e){
    const h=e.target.closest("[data-lyh]"), el=e.target.closest(".lyitem"); if(!el||!dlg.contains(el)) return;
    const k=el.dataset.ly, r=+$("#ly-scale").dataset.r||1, pxmm=el.parentElement.getBoundingClientRect().width/W();
    st.sel=k; drag={k,mode:h?"size":"move",x0:e.clientX,y0:e.clientY,it:{...st.items[k]},pxmm}; e.preventDefault();
    document.querySelectorAll(".lyitem").forEach(x=>x.classList.toggle("sel",x.dataset.ly===k));
    void r;
  }
  function move(e){
    if(!drag) return; const it=st.items[drag.k], dx=(e.clientX-drag.x0)/drag.pxmm, dy=(e.clientY-drag.y0)/drag.pxmm, w=W(), h=H();
    if (drag.mode==="move"){ it.x=Math.round(drag.it.x*w+dx)/w; it.y=Math.round(drag.it.y*h+dy)/h; }
    else { it.w=Math.max(5,Math.round(drag.it.w*w+dx))/w; it.h=Math.max(4,Math.round(drag.it.h*h+dy))/h; }
    const el=dlg.querySelector(`.lyitem[data-ly="${drag.k}"]`);
    if (el){ el.style.left=it.x*w+"mm"; el.style.top=it.y*h+"mm"; el.style.width=it.w*w+"mm"; el.style.height=it.h*h+"mm";
      if(drag.mode==="size"&&(drag.k==="table"||drag.k==="scale")){ el.innerHTML=content(drag.k,it)+`<span class="lyhandle" data-lyh="${drag.k}" aria-hidden="true"></span>`; } }
    if (drag.mode==="size"&&drag.k==="map"&&st.items.scale.on){ const s=dlg.querySelector('.lyitem[data-ly="scale"]'); if(s) s.innerHTML=content("scale",st.items.scale)+`<span class="lyhandle" data-lyh="scale" aria-hidden="true"></span>`; }
  }
  function keys(e){
    if (e.key==="Escape"){ close(); return; }
    if (!st.sel||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key]; if(!d) return;
    e.preventDefault(); const it=st.items[st.sel], f=e.shiftKey?5:1; it.x+=d[0]*f/W(); it.y+=d[1]*f/H(); save(); paint(); side();
  }
  /* export */
  async function exportIt(kind){
    const msg=$("#ly-msg"), p=$("#ly-scale .lypage"); if(!p) return; msg.textContent="Preparing…";
    const sel=st.sel; st.sel=null; paint(); const page=$("#ly-scale .lypage"); page.classList.add("exporting");
    const sc=$("#ly-scale"), tr=sc.style.transform; sc.style.transform="none";
    const name=expName(ctx.area)+"_"+st.tpl+"-"+st.paper+"-style"+st.style;
    try{
      let c; const o={pixelRatio:2.1,cacheBust:false,backgroundColor:S0().paper};
      try{ c=await htmlToImage.toCanvas(page,o); }catch{ c=await htmlToImage.toCanvas(page,{...o,skipFonts:true}); }
      if (kind==="png"){ c.toBlob(b=>saveBlob(b,name+".png"),"image/png"); msg.textContent="Downloaded."; }
      else {
        const w=window.open("","_blank"); if(!w){ msg.textContent="Allow pop-ups for this site to export the PDF."; }
        else { const [mw,mh]=dims(), img=c.toDataURL("image/jpeg",.93);
          w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(name)}</title><style>@page{size:${st.paper.toUpperCase()} ${st.orient==="land"?"landscape":"portrait"};margin:0}html,body{margin:0}img{width:${mw}mm;height:${mh}mm;display:block}.bar{padding:10px;font:14px sans-serif}@media print{.bar{display:none}}</style></head><body><div class="bar"><button onclick="print()">Print / save as PDF</button> Choose “Save as PDF” and paper ${st.paper.toUpperCase()} ${st.orient==="land"?"landscape":"portrait"}, margins none.</div><img src="${img}" alt=""><script>window.onload=()=>setTimeout(()=>print(),400)<\/script></body></html>`); w.document.close(); msg.textContent="Opened for printing."; }
      }
    }catch(e){ console.warn(e); msg.textContent="Export failed: "+(e.message||e); }
    sc.style.transform=tr; page.classList.remove("exporting"); st.sel=sel; paint();
  }
  function close(keep){ if(dlg) dlg.hidden=true; if(!keep) document.body.style.overflow=""; }
  async function open(evs,A,area){
    ctx={evs,A,area}; ui(); if(!st) st=load("map");
    dlg.hidden=false; $("#ly-scale").innerHTML=`<div style="padding:40px;color:#fff;font:15px sans-serif">Drawing the map…</div>`; side();
    dlg.hidden=true; await shoot(); dlg.hidden=false; paint(); side(); setTimeout(()=>dlg.querySelector("#ly-x")?.focus(),30);
  }
  return {open,STYLES};
})();
