/* KAMI Atlas – cross-check: every source of one attack side by side.
   Rows are KAMI's own records of the attack (THOR, chronologies, your documents) and, once the research agent has checked it,
   the outside sources it opened (their "claims"). Columns are the details a source can state. Each cell says whether the
   source agrees with the event as KAMI shows it, gives a different value, or says nothing. Loaded after the main script. */
"use strict";
var XC=(()=>{
  const COLS=[["date","Date"],["place","Place"],["force","Air force / army"],["aircraft","Aircraft"],["tons","Bombs (t)"],["target","Target"]];
  const TT={"city area":"city area","marshalling yard":"rail","rail":"rail","industry":"industry","oil":"oil","airfield":"airfield","bridge":"bridge","harbour":"harbour","depot":"depot","troops":"troops","ground combat":"ground combat","military installation":"military"};
  const ORD={first:1,second:2,third:3,seventh:7,eighth:8,ninth:9,twelfth:12,fifteenth:15};
  /* "Eighth AF", "USAAF 8 AF" and "8th Air Force" are the same; "RAF Bomber Command" and "Bomber Command" too */
  function forceKey(s){
    s=norm(s).replace(/\b(first|second|third|seventh|eighth|ninth|twelfth|fifteenth)\b/g,m=>ORD[m]).replace(/(\d+)(st|nd|rd|th)\b/g,"$1").replace(/air force|airforce/g,"af");
    const k=new Set(); (s.match(/\d+\s*(af|tac)/g)||[]).forEach(x=>k.add(x.replace(/\s/g,"")));
    if (/\braf\b|bomber command|royal air force/.test(s)) k.add("raf");
    (s.match(/\d+\s*army|(us|british|french|canadian)\s+\d+\s*army/g)||[]).forEach(x=>k.add(x.replace(/\s/g,"")));
    if (!k.size && /usaaf|us army air|american/.test(s)) k.add("usaaf");
    return k;
  }
  const near=(a,b,p=.2)=>a===b||Math.abs(a-b)<=p*Math.max(a,b);
  const tons=x=>x==null?null:typeof tonsOf==="function"?tonsOf(x)||null:null;
  const placeKey=s=>norm(String(s||"").replace(/\(.*?\)/g,"").split(/[,/;]/)[0]).replace(/[^a-z0-9]+/g," ").trim().split(" ")[0];

  /* the values one row states */
  function fromRecord(m,ref){
    return {date:m.date, place:m.placeAsWritten||m.place, lat:m.lat, lon:m.lon, force:m.force||null,
      aircraftCount:+m.aircraftCount||null, aircraft:m.aircraft||null, tons:tons(m), target:m.targetType&&m.targetType!=="other"?m.targetType:null};
  }
  function fromClaim(c){ c=c||{}; return {date:c.date||null, place:c.place||null, lat:typeof c.lat==="number"?c.lat:null, lon:typeof c.lon==="number"?c.lon:null,
    force:c.force||null, aircraftCount:+c.aircraftCount||null, aircraft:c.aircraft||null, tons:+c.tons||null, target:c.target||null}; }

  /* ok: agrees · diff: other value · null: not stated */
  function judge(col,v,ref){
    switch(col){
      case "date": return v.date?(v.date===ref.date?"ok":"diff"):null;
      case "place": { if(!v.place&&v.lat==null) return null;
        if (v.lat!=null&&ref.lat!=null){ const d=km(v.lat,v.lon,ref.lat,ref.lon); return d<=6?"ok":"diff"; }
        const a=placeKey(v.place), b=placeKey(ref.place); return a&&b&&(a===b||a.startsWith(b)||b.startsWith(a))?"ok":"diff"; }
      case "force": { if(!v.force) return null; const a=forceKey(v.force), b=forceKey(ref.force); if(!a.size||!b.size) return "ok";
        for (const x of a) if (b.has(x)) return "ok"; if ((a.has("usaaf")&&[...b].some(x=>/^\d+(af|tac)$/.test(x)))||(b.has("usaaf")&&[...a].some(x=>/^\d+(af|tac)$/.test(x)))) return "ok"; return "diff"; }
      case "aircraft": return v.aircraftCount?(ref.aircraftCount&&!near(v.aircraftCount,ref.aircraftCount)?"diff":"ok"):null;
      case "tons": return v.tons?(ref.tons&&!near(v.tons,ref.tons,.25)?"diff":"ok"):null;
      case "target": { if(!v.target) return null; const a=TT[norm(v.target)]||norm(v.target), b=TT[norm(ref.target)]||norm(ref.target);
        return !b||a===b||a.includes(b)||b.includes(a)?"ok":"diff"; }
    }
  }
  function cellText(col,v,ref){
    switch(col){
      case "date": return v.date||"";
      case "place": { const d=v.lat!=null&&ref.lat!=null?km(v.lat,v.lon,ref.lat,ref.lon):null; return (v.place||"")+(d!=null&&d>=.5?` · ${d<10?d.toFixed(1):Math.round(d)} km off`:""); }
      case "force": return v.force||"";
      case "aircraft": return v.aircraftCount?v.aircraftCount+(v.aircraft?" "+v.aircraft:""):(v.aircraft||"");
      case "tons": return v.tons?(v.tons<10?v.tons.toFixed(1):Math.round(v.tons)).toString():"";
      case "target": return v.target||"";
    }
  }

  /* the attack this record belongs to, built from all records of the day, whatever the filters */
  function attackOf(e){
    if (!e||e.date==null) return e;
    const day=S.events.filter(x=>x.date===e.date&&x.lat!=null);
    return buildAttacks(day).find(a=>(a._members||[a]).some(m=>m._id===e._id))||e;
  }
  const short=id=>{ const s=S.sources[id]; return s?(s.short||s.title.split(/[,(—–:]/)[0].trim().slice(0,28)):id==="research-agent"?"Research":String(id||"source"); };

  function table(e,research){
    const A=attackOf(e), M=A._members||[A];
    const ref={date:A.date,place:A.place,lat:A.lat,lon:A.lon,force:A.force,aircraftCount:+A.aircraftCount||null,tons:tons(A),target:A.targetType};
    const rows=M.map(m=>({kind:"kami",label:short(m.sourceId),sub:m.page?"p. "+m.page:(m.sourceRef||""),id:m._id,v:fromRecord(m)}));
    const R=(research&&research.sources)||[];
    R.forEach(s=>{ if(s.kami) return; // KAMI's own records are already rows
      rows.push({kind:"ext",label:s.title,sub:`${s.tier} · ${s.publisher||""}${s.page?", p. "+s.page:""}`,url:/^https?:\/\//.test(s.url||"")?s.url:null,tier:s.tier,origin:s.origin,v:fromClaim(s.claims),noClaims:!s.claims,supports:s.supports}); });
    if (rows.length<2&&!R.length) return "";
    const tally={}; COLS.forEach(([c])=>tally[c]={ok:0,diff:0});
    const body=rows.map(r=>`<tr class="${r.kind}">
      <th scope="row">${r.url?`<a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.label)}</a>`:r.id?`<button class="src" data-xc="${esc(r.id)}">${esc(r.label)}</button>`:esc(r.label)}<span class="hint">${esc(r.sub||"")}</span></th>
      ${r.noClaims?`<td colspan="${COLS.length}" class="hint">${esc(r.supports||"")} <i>(details not yet compared – the next research run fills them in)</i></td>`:
        COLS.map(([c])=>{ const j=judge(c,r.v,ref); if(j) tally[c][j]++; const t=cellText(c,r.v,ref);
          return `<td class="xc-${j||"na"}" title="${j==="ok"?"agrees":j==="diff"?"differs from the event":"not stated"}">${j==="ok"?"✓":j==="diff"?"≠":"–"} ${esc(t)}</td>`; }).join("")}</tr>`).join("");
    const diffs=COLS.filter(([c])=>tally[c].diff).map(([c,l])=>`${l.toLowerCase()} (${tally[c].ok} agree, ${tally[c].diff} differ)`);
    const indep=new Set([...M.map(m=>typeof originOf==="function"?originOf(m.sourceId):m.sourceId),...R.filter(s=>!s.kami&&s.tier!=="D").map(s=>s.origin||s.title)]).size;
    return `<div class="find xc"><b>Cross-check · ${rows.length} source${rows.length>1?"s":""} <span class="hint">${indep} independent</span></b>
      <span class="hint">Compared with the event as KAMI shows it: ${esc(ref.date)} · ${esc(ref.place||"")}${ref.aircraftCount?` · ${ref.aircraftCount} aircraft`:""}${ref.tons?` · ${Math.round(ref.tons)} t`:""}. ✓ agrees, ≠ different value, – not stated.</span>
      <div class="xcwrap"><table class="xctab"><thead><tr><th>Source</th>${COLS.map(([,l])=>`<th>${l}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>
      <span>${diffs.length?`<b style="color:var(--crit)">Sources disagree on</b> ${esc(diffs.join("; "))}.`:rows.length>1?`<b style="color:var(--ok)">No disagreement</b> among the details the sources state.`:""}</span>
      ${R.length?"":`<span class="hint">${KHM.isOwner?"Outside sources appear here once the nightly research run has checked this attack.":"Outside sources appear here once the owner has published research for this attack."}</span>`}</div>`;
  }
  function render(e,research){
    const box=$("#xc-ev"); if(!box) return;
    const A=attackOf(e); box.innerHTML=table(e,research||e.research||(A._members||[A]).map(m=>m.research).find(Boolean));
    box.querySelectorAll("[data-xc]").forEach(b=>b.onclick=()=>openSource(S.events.find(x=>x._id===b.dataset.xc)));
  }
  return {render,table,attackOf,judge,forceKey};
})();
