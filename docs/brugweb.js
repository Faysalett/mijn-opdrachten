/* De webversie buiten Claude: gegevens in deze browser, gelijk gehouden met de tablet via synchroon.js. Ritten ophalen doet de tablet. */
(()=>{
const kloon=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v)),doc=new Map(),luister=new Set(),meta={fromCache:false};let tl,stuk=false;
const klaar=synOpslag.docs().then(m=>m.forEach((v,k)=>doc.set(k,v))).catch(()=>{stuk=true});
const seintje=()=>{clearTimeout(tl);tl=setTimeout(()=>luister.forEach(f=>f()),60)};
const schrijf=async(pad,d)=>{await synOpslag.zetDocs([[pad,d===null?null:kloon(d)]]);d===null?doc.delete(pad):doc.set(pad,kloon(d));seintje();syn.gewijzigd(pad)};
const dSnap=pad=>({id:pad.split('/').pop(),exists:doc.has(pad),data:()=>kloon(doc.get(pad)),metadata:meta});
const hoor=(maak,f)=>{const g=()=>f(maak());luister.add(g);setTimeout(g,0);return()=>luister.delete(g)};
const db={doc:pad=>({get:async()=>dSnap(pad),set:d=>schrijf(pad,d),delete:()=>schrijf(pad,null),onSnapshot:f=>hoor(()=>dSnap(pad),f)}),
  collection:c=>({orderBy(){return this},limit(){return this},onSnapshot:f=>hoor(()=>({docs:[...doc.keys()].filter(k=>k.startsWith(c+'/')).sort().reverse().map(dSnap),metadata:meta}),f)})};
const syn=window.synchroon=maakSynchroon({doc,lees:synOpslag.lees,zet:synOpslag.zet,
  pas:async L=>{for(const[p,d]of L)d===null?doc.delete(p):doc.set(p,kloon(d));await synOpslag.zetDocs(L.map(([p,d])=>[p,d===null?null:kloon(d)]));clearTimeout(tl);luister.forEach(f=>f())},
  leesGeheim:async()=>{await klaar;return await synOpslag.lees('github')||null},zetGeheim:a=>synOpslag.zet('github',a),
  http:async(m,pad,token,body)=>{const r=await fetch('https://api.github.com'+pad,{method:m,cache:'no-store',referrerPolicy:'no-referrer',credentials:'omit',headers:{Accept:'application/vnd.github+json',Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return{status:r.status,body:await r.text()}}});
syn.web=true;syn.wis=async()=>{await synOpslag.wisDocs();doc.clear();try{localStorage.clear()}catch{}};
const downloads={save:async({filename,data})=>{const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data])),a=document.createElement('a');a.href=u;a.download=filename;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),6e4)}};
window.claude={use:async n=>{await klaar;return({db:stuk?null:db,downloads})[n]}};
})();
