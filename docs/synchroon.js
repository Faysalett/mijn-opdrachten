/* Houdt toestellen gelijk via een privémap op GitHub. Alles wordt op het toestel zelf versleuteld; GitHub ziet enkel onleesbare bestanden. */
(()=>{
const MAP='gegevens/',SLOT=MAP+'slot.json',enc=new TextEncoder(),dec=new TextDecoder(),sub=crypto.subtle;
const B=b=>{const u=new Uint8Array(b);let t='';for(let i=0;i<u.length;i+=32768)t+=String.fromCharCode(...u.subarray(i,i+32768));return btoa(t)},U=t=>Uint8Array.from(atob(String(t).replace(/\s/g,'')),c=>c.charCodeAt(0)),toeval=n=>crypto.getRandomValues(new Uint8Array(n));
const obj=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const vast=v=>JSON.stringify(v,(k,x)=>obj(x)?Object.fromEntries(Object.keys(x).sort().map(y=>[y,x[y]])):x),gelijk=(a,b)=>a===b||vast(a??null)===vast(b??null);
const fout=(code,m)=>Object.assign(new Error(m),{code});

/* samenvoegen met drie kanten: b = laatst gelijke stand, l = hier, r = op GitHub. Wie iets wijzigde, krijgt gelijk; wijzigden beide hetzelfde vak, dan telt de laatste. */
const isLijst=x=>Array.isArray(x)&&x.every(o=>obj(o)&&(o.dn||o.id));
function meng(b,l,r,hier){
  if(gelijk(l,r))return l;if(gelijk(l,b))return r;if(gelijk(r,b))return l;
  if(l==null||r==null)return l??r; // hier gewist, daar gewijzigd (of omgekeerd): niets verliezen
  if(obj(l)&&obj(r)){const B0=obj(b)?b:{},u={};for(const k of new Set([...Object.keys(r),...Object.keys(l)])){const x=mengVeld(B0,l,r,k,hier);if(x!==undefined)u[k]=x}return u}
  if(isLijst(l)&&isLijst(r)){const s=o=>o.dn?'d'+o.dn:'i'+o.id,m=L=>new Map((isLijst(L)?L:[]).map(o=>[s(o),o])),X=m(b),L=m(l),R=m(r),uit=[],ids=new Set();
    for(const k of new Set([...R.keys(),...L.keys()])){let o=meng(X.get(k),L.get(k),R.get(k),hier);if(o==null)continue;if(ids.has(o.id)){let n=2;while(ids.has(o.id+'-'+n))n++;o={...o,id:o.id+'-'+n}}ids.add(o.id);uit.push(o)}
    return uit.every(o=>/^\d\d:\d\d/.test(o.start||''))?uit.map((o,i)=>[o,i]).sort((a,c)=>a[0].start.localeCompare(c[0].start)||a[1]-c[1]).map(a=>a[0]):uit}
  return hier?l:r}
function mengVeld(b,l,r,k,hier){const inL=k in l,inR=k in r,inB=k in b;
  if(!inL&&!inR)return undefined;if(!inL)return inB&&gelijk(r[k],b[k])?undefined:r[k];if(!inR)return inB&&gelijk(l[k],b[k])?undefined:l[k];
  if(l[k]===null||r[k]===null)return gelijk(l[k],r[k])||(inB&&gelijk(r[k],b[k]))?l[k]:inB&&gelijk(l[k],b[k])?r[k]:hier?l[k]:r[k];
  return meng(inB?b[k]:undefined,l[k],r[k],hier)}
function mengDag(b,l,r,hier){const m=meng(b,l,r,hier);return m&&Array.isArray(m.ritten)&&!m.ritten.length?null:m}

/* versleutelen */
const pers=async(d,S)=>new Uint8Array(await new Response(new Blob([d]).stream().pipeThrough(S)).arrayBuffer());
const sleutelVan=async(ww,zout,iter)=>sub.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:zout,iterations:iter},await sub.importKey('raw',enc.encode(ww.normalize('NFKC')),'PBKDF2',false,['deriveKey']),{name:'AES-GCM',length:256},true,['encrypt','decrypt']);
const dicht=async(k,naam,o)=>{const iv=toeval(12),c=new Uint8Array(await sub.encrypt({name:'AES-GCM',iv,additionalData:enc.encode(naam)},k,await pers(enc.encode(JSON.stringify(o)),new CompressionStream('gzip')))),u=new Uint8Array(12+c.length);u.set(iv);u.set(c,12);return u};
const open=async(k,naam,u)=>JSON.parse(dec.decode(await pers(await sub.decrypt({name:'AES-GCM',iv:u.slice(0,12),additionalData:enc.encode(naam)},k,u.slice(12)),new DecompressionStream('gzip'))));

const PADOK=/^(dagen\/\d{4}-\d\d-\d\d|instellingen\/(app|kluis))$/,bestand=p=>p.startsWith('dagen/')?p.slice(6,13)+'.bin':p.slice(13)+'.bin',NAAM=/^(\d{4}-\d\d|app|kluis)\.bin$/;
const goed=(p,d)=>d===null||obj(d)&&(!p.startsWith('dagen/')||d.datum===p.slice(6)&&Array.isArray(d.ritten));

/* o: {doc:Map, pas(lijst), lees(naam), zet(naam,waarde), http(m,pad,sleutel,body)->{status,body}, gemeld()} */
window.maakSynchroon=o=>{
  let A=null,S=null,sl=null,nu=null,t1=null,laden=null; // A: aanmelding {map,token,sleutel}
  const api={stand:{bezig:false,fout:'',om:''},vrij:()=>true},meld=()=>{dispatchEvent(new Event('synchroon'))};
  const leeg=()=>({bestand:{},basis:{},tijd:{},om:''});
  const begin=()=>laden??=(async()=>{A=await o.leesGeheim();S=await o.lees('stand')||leeg();if(A){sl=await sub.importKey('raw',U(A.sleutel),'AES-GCM',false,['encrypt','decrypt']);if(S.map!==A.map)S={...leeg(),map:A.map};api.stand.om=S.om}meld()})();
  const vraag=async(m,pad,token,body)=>{let r;try{r=await o.http(m,pad,token,body)}catch(e){throw e.message==='offline'||e.message==='tijd'||e instanceof TypeError?fout('offline','Geen verbinding.'):e}
    let j=null;try{j=JSON.parse(r.body)}catch{}const w=String(j?.message||'');
    if(r.status===401)throw fout('sleutel','De GitHub-sleutel klopt niet of is verlopen. Maak een nieuwe en koppel opnieuw.');
    if(r.status===429||r.status===403&&/rate limit|abuse/i.test(w))throw fout('druk','GitHub vraagt om even te wachten. Ik probeer het straks opnieuw.');
    if(r.status===403)throw fout('recht','De sleutel mag niet in de map schrijven. Zet bij de sleutel Contents op Read and write.');
    if(r.status>=500)throw fout('druk','GitHub is even niet bereikbaar.');return{s:r.status,j,w}};
  const pad=(map,r='')=>'/repos/'+map+r;
  const blob=async(a,sha)=>{const r=await vraag('GET',pad(a.map,'/git/blobs/'+sha),a.token);if(r.s!==200||r.j?.encoding!=='base64')throw fout('lees','Een bestand op GitHub is niet leesbaar.');return U(r.j.content)};
  const lijst=async a=>{const r=await vraag('GET',pad(a.map,'/contents/'+MAP.slice(0,-1)),a.token);if(r.s===404||r.s===409)return new Map();if(r.s!==200||!Array.isArray(r.j))throw fout('lees','De map op GitHub is niet leesbaar.');return new Map(r.j.filter(f=>f.type==='file').map(f=>[f.name,f.sha]))};
  const schrijf=(a,naam,u,sha)=>vraag('PUT',pad(a.map,'/contents/'+MAP+naam),a.token,{message:'bijgewerkt',content:B(u),...(sha?{sha}:{})});
  const bewaarS=()=>o.zet('stand',S);

  async function ronde(){
    const a=A,F=await lijst(a);if(A!==a)return;
    if(!F.has('slot.json')&&Object.keys(S.bestand).length)throw fout('slot','De gegevens op GitHub zijn weg. Ontkoppel en koppel opnieuw.');
    const binnen=new Map();
    for(const[n,sha]of F){if(!NAAM.test(n)||S.bestand[n]?.sha===sha)continue;let x;try{x=await open(sl,n,await blob(a,sha))}catch(e){if(e.code)throw e;throw fout('slot','Een bestand op GitHub past niet bij je wachtwoord. Er is niets gewijzigd.')}
      if(x?.v!==1||!obj(x.doc)||!Object.entries(x.doc).every(([p,d])=>PADOK.test(p)&&bestand(p)===n&&obj(d)&&goed(p,d.d)))throw fout('lees','Een bestand op GitHub heeft een onbekende vorm. Werk eerst de app bij.');
      if(x.nr<(S.bestand[n]?.nr||0))continue; // GitHub gaf nog een oudere stand
      binnen.set(n,{sha,x})}
    if(A!==a)return;if(!api.vrij())throw fout('bezet','');
    // vanaf hier tot en met overnemen zonder onderbreking
    const over=[];
    for(const[n,{sha,x}]of binnen){for(const[p,r]of Object.entries(x.doc)){const heeft=p in S.basis,b=heeft?S.basis[p]:undefined,l=o.doc.get(p)??null,hier=heeft&&(S.tijd[p]||0)>(r.t||0);
        const m=!heeft&&l===null?r.d:(p.startsWith('dagen/')?mengDag:meng)(b,l,r.d,hier)??null;if(!gelijk(m,l))over.push([p,m]);S.basis[p]=r.d;S.op??={};S.op[p]=r.t||0;if(gelijk(m,r.d))delete S.tijd[p]}
      S.bestand[n]={sha,nr:x.nr}}
    try{if(over.length)await o.pas(over);if(binnen.size)await bewaarS()}catch(e){S=await o.lees('stand')||{...leeg(),map:a.map};throw e}
    const dagen=[...o.doc.keys()].filter(p=>p.startsWith('dagen/')).length,had=Object.entries(S.basis).filter(([p,d])=>d&&p.startsWith('dagen/')).length;
    if(!dagen&&had>3)throw fout('leeg','Dit toestel is leeg, dus er is niets naar GitHub gestuurd. Ontkoppel en koppel opnieuw om alles op te halen.');
    const weg=new Set();for(const p of new Set([...o.doc.keys(),...Object.keys(S.basis)]))if(PADOK.test(p)&&!gelijk(o.doc.get(p)??null,S.basis[p]??null))weg.add(bestand(p));
    for(const n of Object.keys(S.bestand))if(!F.has(n))weg.add(n);
    for(const n of[...weg].sort()){if(A!==a)return;const D={},T=Date.now();for(const p of new Set([...o.doc.keys(),...Object.keys(S.basis)]))if(PADOK.test(p)&&bestand(p)===n){const d=o.doc.get(p)??null;D[p]={d:d&&JSON.parse(JSON.stringify(d)),t:gelijk(d,S.basis[p]??null)?S.op?.[p]||0:S.tijd[p]||T}}
      const nr=(S.bestand[n]?.nr||0)+1,sha=F.get(n),r=await schrijf(a,n,await dicht(sl,n,{v:1,nr,doc:D}),sha);
      if(r.s===409||r.s===422)return true; // een ander toestel was net voor: opnieuw
      if(r.s!==200&&r.s!==201)throw fout('schrijf','Schrijven naar GitHub lukte niet ('+r.s+').');
      S.op??={};for(const[p,x]of Object.entries(D)){S.basis[p]=x.d;S.op[p]=x.t;if((S.tijd[p]||0)<=x.t)delete S.tijd[p]}S.bestand[n]={sha:r.j.content.sha,nr};await bewaarS()}
    return false}

  api.nu=()=>nu??=(async()=>{await begin();if(!A)return false;clearTimeout(t1);api.stand.bezig=true;meld();let straks=0;
    try{if(!api.vrij())throw fout('bezet','');let k=0;while(await ronde()){if(++k>4)throw fout('druk','Een ander toestel is tegelijk aan het bewaren. Ik probeer het zo opnieuw.');await new Promise(r=>setTimeout(r,600*k+Math.random()*500))}
      S.om=api.stand.om=new Date().toISOString();api.stand.fout='';await bewaarS();return true}
    catch(e){if(e.code==='bezet')straks=6e3;else{api.stand.fout=e.code?e.message:'Er ging iets mis: '+(e?.message||'onbekende fout')+'.';api.stand.code=e.code||'';if(/^(offline|druk)$/.test(e.code))straks=6e4}return false}
    finally{api.stand.bezig=false;nu=null;meld();if(straks)api.straks(straks)}})();
  api.straks=(ms=4e3)=>{if(!A)return;clearTimeout(t1);t1=setTimeout(()=>api.nu(),ms)};
  api.gewijzigd=p=>{if(!PADOK.test(p))return;begin().then(()=>{if(!A)return;S.tijd[p]=Date.now();api.straks()})};
  api.aan=()=>!!A;api.klaar=begin;api.map=()=>A?.map||'';
  /* koppelen: geeft 'nieuw' terug als er nog geen wachtwoord is en het eerst herhaald moet worden */
  api.koppel=async(map,token,ww,herhaal)=>{await begin();await nu;map=map.trim().replace(/^https:\/\/github\.com\//,'').replace(/(\.git)?\/*$/,'');token=token.trim();
    if(!/^[\w.-]+\/[\w.-]+$/.test(map))throw fout('vorm','Vul de map in als naam/map.');if(!token)throw fout('vorm','Vul de sleutel in.');if(!/^[\x21-\x7e]+$/.test(token))throw fout('vorm','De sleutel bevat vreemde tekens. Kopieer hem opnieuw.');
    const r=await vraag('GET',pad(map),token);if(r.s!==200)throw fout('map','De map is niet gevonden, of de sleutel geldt niet voor deze map.');
    if(r.j.private!==true)throw fout('open','Deze map is openbaar. Maak ze eerst privé, anders bewaar ik er niets in.');map=r.j.full_name||map;
    const a={map,token},F=await lijst(a),n=F.get('slot.json');let k;
    if(n){const d=JSON.parse(dec.decode(await blob(a,n)));if(d?.v!==1||!(d.iter>=1e5&&d.iter<=5e6))throw fout('lees','De map op GitHub heeft een onbekende vorm.');k=await sleutelVan(ww,U(d.zout),d.iter);try{await open(k,'proef',U(d.proef))}catch{throw fout('ww','Dit wachtwoord hoort niet bij deze map.')}}
    else{if([...F.keys()].some(x=>NAAM.test(x)))throw fout('lees','De map op GitHub is niet volledig. Gebruik een nieuwe, lege map.');if(ww.length<10)throw fout('kort','Kies een wachtwoord van minstens 10 tekens.');if(herhaal==null)return'nieuw';if(herhaal!==ww)throw fout('gelijk','De twee wachtwoorden zijn niet gelijk.');
      const zout=toeval(16),iter=600000;k=await sleutelVan(ww,zout,iter);const s=await vraag('PUT',pad(map,'/contents/'+SLOT),token,{message:'start',content:btoa(JSON.stringify({v:1,iter,zout:B(zout),proef:B(await dicht(k,'proef',{ok:1}))}))});
      if(s.s===409||s.s===422)throw fout('druk','Een ander toestel koppelde net. Probeer opnieuw.');if(s.s===404)throw fout('recht','De sleutel mag niet in de map schrijven. Zet bij de sleutel Contents op Read and write.');if(s.s!==201&&s.s!==200)throw fout('schrijf','Schrijven naar GitHub lukte niet ('+s.s+').')}
    const nieuw={map,token,sleutel:B(await sub.exportKey('raw',k))};S={...leeg(),map};await bewaarS();await o.zetGeheim(nieuw);A=nieuw;sl=await sub.importKey('raw',U(A.sleutel),'AES-GCM',false,['encrypt','decrypt']);api.stand.fout='';api.stand.om='';meld();return'ok'};
  api.ontkoppel=async()=>{await begin();const w=nu;A=null;clearTimeout(t1);await w?.catch?.(()=>{});sl=null;await o.zetGeheim(null);S=leeg();await bewaarS();api.stand={bezig:false,fout:'',om:''};meld()};
  /* link voor een ander toestel: de GitHub-sleutel zit er versleuteld in, met het wachtwoord */
  api.link=async(basis,ww)=>{await begin();const F=await lijst(A),d=JSON.parse(dec.decode(await blob(A,F.get('slot.json')))),k=await sleutelVan(ww,U(d.zout),d.iter);try{await open(k,'proef',U(d.proef))}catch{throw fout('ww','Dit wachtwoord klopt niet.')}
    const zout=toeval(16),j=JSON.stringify({z:B(zout),d:B(await dicht(await sleutelVan(ww,zout,600000),'link',{map:A.map,token:A.token}))});return basis+'#koppel='+btoa(j).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,'')};
  api.vanLink=async(t,ww)=>{let j;try{j=JSON.parse(atob(t.replace(/-/g,'+').replace(/_/g,'/')))}catch{throw fout('link','Deze koppellink is niet volledig.')}let x;try{x=await open(await sleutelVan(ww,U(j.z),600000),'link',U(j.d))}catch{throw fout('ww','Dit wachtwoord klopt niet.')}return api.koppel(x.map,x.token,ww)};
  api._meng=meng;api._mengDag=mengDag;
  document.addEventListener('visibilitychange',()=>{if(A)api.nu()});addEventListener('online',()=>api.straks(1500));setInterval(()=>{if(A&&!document.hidden)api.nu()},6e4);
  return api};
/* kleine sleutel-waarde-opslag voor de stand */
let dbp;const idb=()=>dbp??=new Promise((ok,nee)=>{const r=indexedDB.open('synchroon',1);r.onupgradeneeded=()=>{r.result.createObjectStore('kv');r.result.createObjectStore('doc')};r.onsuccess=()=>ok(r.result);r.onerror=()=>nee(r.error)});
const doe=async(w,s,f)=>{const d=await idb();return new Promise((ok,nee)=>{const t=d.transaction(w,s),q=f(t.objectStore(w));t.oncomplete=()=>ok(q?.result);t.onabort=t.onerror=()=>nee(t.error||new Error('opslag'))})};
window.synOpslag={lees:n=>doe('kv','readonly',s=>s.get(n)),zet:(n,v)=>doe('kv','readwrite',s=>v==null?s.delete(n):s.put(v,n)),
  docs:async()=>{const k=await doe('doc','readonly',s=>s.getAllKeys()),v=await doe('doc','readonly',s=>s.getAll());return new Map(k.map((p,i)=>[p,v[i]]))},zetDocs:L=>doe('doc','readwrite',s=>{for(const[p,d]of L)d===null?s.delete(p):s.put(d,p)}),wisDocs:()=>doe('doc','readwrite',s=>s.clear())};
})();
