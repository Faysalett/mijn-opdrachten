/* Vervangt wat Claude in de webversie levert: opslag, Driversnote en bestanden. */
(()=>{
const T=window.Toestel,open=new Map();let nr=0;
window.brugAntwoord=(id,ok,t)=>{const o=open.get(id);if(!o)return;open.delete(id);ok?o[0](t):o[1](new Error(t))};
const vraag=(f,...a)=>new Promise((ok,nee)=>{const id='v'+ ++nr;open.set(id,[ok,nee]);T[f](id,...a)});

/* opslag op het toestel */
const ruw=T.alles();let stuk=!ruw;const doc=new Map(Object.entries(ruw?JSON.parse(ruw):{}));
const kloon=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v)),luister=new Set();let tl;
const seintje=()=>{clearTimeout(tl);tl=setTimeout(()=>luister.forEach(f=>f()),60)};
const schrijf=(pad,data)=>{const f=T.zet(pad,data===null?null:JSON.stringify(data));if(f)throw new Error(f);data===null?doc.delete(pad):doc.set(pad,kloon(data));seintje();if(pad!=='instellingen/sync')autoStraks();syn?.gewijzigd(pad)};
let syn=null;
/* automatische kopie: een minuut na de laatste wijziging, bij het verlaten van de app en minstens een keer per dag */
let autoT,autoVuil=false,autoNu=null;const autoStraks=()=>{autoVuil=true;clearTimeout(autoT);autoT=setTimeout(()=>auto(),6e4)};
const dagNu=d=>new Date(d-d.getTimezoneOffset()*6e4).toISOString().slice(0,10),inhoud=d=>JSON.stringify({soort:'mijn-opdrachten',v:1,om:d.toISOString(),doc:Object.fromEntries(doc)});
/* de kopie op een gekozen plek is vervallen, want OneDrive laat dat niet toe: een eerdere keuze wordt losgelaten */
if(T.wolkPlek&&T.wolkPlek())T.wolkWeg();
const auto=()=>autoNu??=(async()=>{if(!T.stil||stuk||![...doc.keys()].some(k=>k.startsWith('dagen/')))return;const d=new Date();let l='';try{l=localStorage.autoKopie||''}catch{}
  if(!autoVuil&&l&&dagNu(new Date(l))===dagNu(d))return;autoVuil=false;clearTimeout(autoT);
  try{await vraag('stil',`Automatische kopie ${dagNu(d)}.json`,inhoud(d));try{localStorage.autoKopie=d.toISOString();delete localStorage.autoFout}catch{}}catch(e){autoVuil=true;try{localStorage.autoFout=e.message||'onbekend'}catch{}}
  dispatchEvent(new Event('autokopie'))})().finally(()=>autoNu=null);
addEventListener('load',()=>setTimeout(auto,8e3));document.addEventListener('visibilitychange',()=>{if(document.hidden&&autoVuil)auto()});
const meta={fromCache:false},dSnap=pad=>({id:pad.split('/').pop(),exists:doc.has(pad),data:()=>kloon(doc.get(pad)),metadata:meta});
const hoor=(maak,f)=>{const g=()=>f(maak());luister.add(g);setTimeout(g,0);return()=>luister.delete(g)};
const db={doc:pad=>({get:async()=>dSnap(pad),set:async d=>schrijf(pad,d),delete:async()=>schrijf(pad,null),onSnapshot:f=>hoor(()=>dSnap(pad),f)}),
  collection:c=>({orderBy(){return this},limit(){return this},onSnapshot:f=>hoor(()=>({docs:[...doc.keys()].filter(k=>k.startsWith(c+'/')).sort().reverse().map(dSnap),metadata:meta}),f)})};

/* Driversnote: OAuth met PKCE, daarna het MCP-adres */
const BASIS='https://www.driversnote.com/oauth/',MCP='https://mcp.driversnote.com/',BRON='https://mcp.driversnote.com',TERUG=`http://127.0.0.1:${T.poort()}/terug`;
let aan=null;try{aan=JSON.parse(T.geheim()||'null')}catch{}
const houd=a=>{aan=a;const f=T.zetGeheim(a?JSON.stringify(a):'');if(f)throw new Error(f)};
const fout=(code,m)=>Object.assign(new Error(m||''),{code});
const http=async(m,url,koppen,body)=>{try{return JSON.parse(await vraag('http',m,url,JSON.stringify({Accept:'application/json',...koppen}),body??null))}catch(e){throw e.message==='offline'?fout('offline'):e.message==='tijd'?fout('tijd','Driversnote antwoordt niet'):e}};
const json=t=>{try{return JSON.parse(t)}catch{return null}};
const reden=r=>{const j=json(r.body);return String(j?.error_description||j?.message||(typeof j?.error==='string'?j.error:'')||'').slice(0,160)+` (${r.status})`};
const b64u=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=/g,''),rnd=()=>b64u(crypto.getRandomValues(new Uint8Array(32)));
const ruil=v=>http('POST',BASIS+'token',{'Content-Type':'application/x-www-form-urlencoded'},new URLSearchParams({...v,resource:BRON}).toString());
const neem=(j,client,oud)=>houd({client,toegang:j.access_token,vernieuw:j.refresh_token||oud||'',tot:Date.now()+(+j.expires_in||3600)*1000});
let loginNu=null;
const login=()=>loginNu??=(async()=>{
  const r=await http('POST',BASIS+'register',{'Content-Type':'application/json'},JSON.stringify({client_name:'Mijn opdrachten',redirect_uris:[TERUG],grant_types:['authorization_code','refresh_token'],response_types:['code'],token_endpoint_auth_method:'none',scope:'full_access'}));
  const client=json(r.body)?.client_id;if(r.status>=300||!client)throw fout('aanmelden','Aanmelden van de app geweigerd: '+reden(r));
  const geheim=rnd(),staat=rnd(),proef=b64u(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(geheim)));
  let q;try{q=new URLSearchParams(await vraag('login',BASIS+'authorize?'+new URLSearchParams({response_type:'code',client_id:client,redirect_uri:TERUG,scope:'full_access',state:staat,code_challenge:proef,code_challenge_method:'S256',resource:BRON})))}
  catch(e){throw e.message==='tijd'?fout('aanmelden','Het inloggen duurde te lang.'):e.message==='poort'?fout('aanmelden','Sluit de app helemaal af en probeer opnieuw.'):e}
  if(q.get('state')!==staat)throw fout('aanmelden','Het antwoord hoorde niet bij deze aanvraag.');
  if(!q.get('code'))throw fout('aanmelden',q.get('error')==='access_denied'?'Je gaf geen toestemming.':q.get('error_description')||q.get('error')||'');
  const t=await ruil({grant_type:'authorization_code',code:q.get('code'),redirect_uri:TERUG,client_id:client,code_verifier:geheim}),j=json(t.body);
  if(t.status!==200||!j?.access_token)throw fout('aanmelden',reden(t));neem(j,client);sessie=null;
})().finally(()=>loginNu=null);
let verNu=null;
const vernieuw=()=>verNu??=(async()=>{
  if(!aan?.vernieuw){houd(null);throw fout('login')}
  const t=await ruil({grant_type:'refresh_token',refresh_token:aan.vernieuw,client_id:aan.client}),j=json(t.body);
  if(t.status===200&&j?.access_token)return neem(j,aan.client,aan.vernieuw);
  if(t.status===400||t.status===401){houd(null);throw fout('login')}
  throw Object.assign(fout('stoort',reden(t)),{retryable:true});
})().finally(()=>verNu=null);
let sessie=null,mId=0;
async function rpc(methode,params,melding){
  const zend=()=>http('POST',MCP,{'Content-Type':'application/json',Accept:'application/json, text/event-stream',Authorization:'Bearer '+aan.toegang,...(sessie?{'MCP-Protocol-Version':sessie.versie,...(sessie.id?{'Mcp-Session-Id':sessie.id}:{})}:{})},JSON.stringify({jsonrpc:'2.0',...(melding?{}:{id:++mId}),method:methode,...(params?{params}:{})}));
  if(Date.now()>aan.tot-60000)await vernieuw();
  let r=await zend();if(r.status===401){await vernieuw();r=await zend();if(r.status===401){houd(null);throw fout('login')}}
  if(r.status===404&&sessie?.id){sessie=null;throw Object.assign(fout('stoort'),{retryable:true})}
  if(r.status===429||r.status>=500)throw Object.assign(fout('stoort','Driversnote is even niet bereikbaar '+reden(r)),{retryable:true,retryAfterMs:Math.min((+r.wacht||0)*1000,30000)||0});
  if(r.status>=300)throw fout('stoort',reden(r));if(melding)return;
  const j=json(r.body);if(!j)throw fout('vorm');if(j.error)throw fout('stoort',String(j.error.message||'').slice(0,160));return{uit:j.result,id:r.sessie};
}
const mcp={async callTool(_s,naam,inp){
  if(!aan?.toegang)throw fout('login');
  if(!sessie){const r=await rpc('initialize',{protocolVersion:'2025-06-18',capabilities:{},clientInfo:{name:'mijn-opdrachten',version:'1.0'}});sessie={versie:r.uit?.protocolVersion||'2025-06-18',id:r.id};await rpc('notifications/initialized',null,true)}
  const{uit}=await rpc('tools/call',{name:naam,arguments:inp}),tekst=(uit?.content||[]).filter(c=>c.type==='text').map(c=>c.text).join('');
  if(uit?.isError)throw fout('stoort',tekst.slice(0,160));return{payload:uit?.structuredContent??json(tekst)}}};

/* bestanden */
const SOORT={pdf:'application/pdf',csv:'text/csv',json:'application/json'};
const b64=b=>new Promise((ok,nee)=>{const r=new FileReader();r.onload=()=>ok(r.result.slice(r.result.indexOf(',')+1));r.onerror=()=>nee(r.error);r.readAsDataURL(b)});
const bewaar=async(filename,data,deel=false)=>{await vraag('bewaar',filename,SOORT[filename.split('.').pop()]||'application/octet-stream',await b64(data instanceof Blob?data:new Blob([data])),deel)};
const downloads={save:({filename,data})=>bewaar(filename,data)};
/* gelijk lopen met de webversie; vraagt APK 2.0 */
if(T.geheimVan&&!stuk&&window.maakSynchroon){
  syn=window.synchroon=maakSynchroon({doc,lees:synOpslag.lees,zet:synOpslag.zet,
    pas:async L=>{for(const[p,d]of L){const f=T.zet(p,d===null?null:JSON.stringify(d));if(f)throw new Error(f);d===null?doc.delete(p):doc.set(p,kloon(d))}clearTimeout(tl);luister.forEach(f=>f());autoStraks()},
    leesGeheim:async()=>{try{return JSON.parse(T.geheimVan('github')||'null')}catch{return null}},zetGeheim:async a=>{const f=T.zetGeheimVan('github',a?JSON.stringify(a):'');if(f)throw new Error(f)},
    http:async(m,pad,token,body)=>JSON.parse(await vraag('http',m,'https://api.github.com'+pad,JSON.stringify({Accept:'application/vnd.github+json',Authorization:'Bearer '+token,...(body?{'Content-Type':'application/json'}:{})}),body?JSON.stringify(body):null))})}
window.claude={use:async n=>({db:stuk?null:db,mcp,downloads})[n]};

/* reservekopie */
const PADOK=/^(dagen\/\d{4}-\d\d-\d\d|instellingen\/(app|sync|kluis))$/;
window.toestel={kanAuto:!!T.stil,versie:()=>T.versie?T.versie():0,gezond:()=>T.gezond?.(),herlaad:()=>T.herlaad?T.herlaad():location.reload(),bijwerk:async()=>T.bijwerk?await vraag('bijwerk'):'actueel',login,uitloggen:()=>{houd(null);sessie=null},aangemeld:()=>!!aan?.toegang,
  kopie:async()=>{const d=new Date();await bewaar(`Mijn opdrachten reservekopie ${dagNu(d)}.json`,inhoud(d),true);try{localStorage.kopie=d.toISOString()}catch{}},
  lees:t=>{const j=json(t),o=j?.soort==='mijn-opdrachten'&&j.v===1&&j.doc;if(!o||typeof o!=='object')return null;for(const[k,v]of Object.entries(o)){if(!PADOK.test(k)||!v||typeof v!=='object'||(k.startsWith('dagen/')&&(v.datum!==k.slice(6)||!Array.isArray(v.ritten))))return null}return{doc:o,om:j.om,dagen:Object.keys(o).filter(k=>k.startsWith('dagen/')).length}},
  nu:()=>[...doc.keys()].filter(k=>k.startsWith('dagen/')).length,
  zetTerug:o=>{const f=T.vervang(JSON.stringify(o.doc));if(f)throw new Error(f);location.reload()}};
})();
