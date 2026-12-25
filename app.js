'use strict';
{
const $=s=>document.getElementById(s),esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const nrm=s=>String(s||'').toLowerCase().replace(/ß/g,'ss').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const ls={g(k){try{return localStorage.getItem(k)}catch{return null}},s(k,v){try{localStorage.setItem(k,v)}catch{}}};
const nf=n=>n.toLocaleString('it-CH'),mesi='gen feb mar apr mag giu lug ago set ott nov dic'.split(' ');
const day=d=>d?`${+d.slice(8,10)} ${mesi[+d.slice(5,7)-1]} ${d.slice(0,4)}`:'';
const oggi=()=>{const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const nome=a=>{const x=String(a||'').split(/,\s*/);return x.length===2&&!/&/.test(a)?x[1].trim()+' '+x[0]:String(a||'')||'Autore non indicato'};
/* stesso cognome e stessa iniziale, persone diverse */
const omonimi=new Set(['basile g','celestini a','conrad j','ferretti g','gaeta g','orelli g']);
const akey=a=>{a=String(a||'').split('&')[0];const [c,n]=a.split(',');const k=(nrm(c)+' '+(nrm(n)[0]||'')).trim();return omonimi.has(k)?nrm(c)+' '+nrm(n).split(' ')[0]:k};
const lingue={ita:'Italiano',eng:'Inglese',fra:'Francese',deu:'Tedesco',spa:'Spagnolo',por:'Portoghese',ise:'Altre'};
let base=[],over={},cal0=[],cal=[],C=new Map,R=[],byC=new Map,A=new Map,note=[],voti={},sch={},db=null,ai=null,dls=null,web=false,dbErr='',ready=false;
let view='letture',mode=ls.g('vista')||'copertine',stack=[],bozze={},form=null,sortN='anno',busy=new Map,errs={},shown={};

const corto=t=>nrm(String(t).split(/[:.(]/)[0]);
const anno=r=>r.an||C.get(r.c)?.y||'';
const pg=r=>{const b=C.get(r.c);return r.p||(!r.au&&(b?.p||b?.ps))||0};
/* breve: "251 p." oppure "~210 p." quando il numero è stimato dalla lunghezza dell'EPUB */
const stimate=r=>{const b=C.get(r.c);return !r.p&&!r.au&&!b?.p&&b?.ps&&!b.pf};
const pb=r=>r.au?', audio':pg(r)?`, ${stimate(r)?'~':''}${pg(r)} p.`:'';
const pd=(p,b)=>p?nf(p):b?.p?nf(b.p)+' (da Calibre)':b?.ps?(b.pf?nf(b.ps)+' (dal PDF)':'circa '+nf(b.ps)+' (stima dal file)'):'';
function build(){
  C=new Map(cal.map(b=>[b.i,b]));
  const byT=new Map,byS=new Map;for(const b of cal){const a='|'+akey(b.s),k=nrm(b.t)+a,c=corto(b.t)+a;if(!byT.has(k))byT.set(k,b.i);byS.set(c,byS.has(c)?0:b.i)}
  const trova=r=>{const a='|'+akey(r.a);return byT.get(nrm(r.t)+a)||(corto(r.t).length>3&&byS.get(corto(r.t)+a))||undefined};
  const all=base.map(r=>over[r.id]?{...r,...over[r.id]}:r);
  for(const [id,o] of Object.entries(over))if(id[0]==='n')all.push({id,...o});
  R=all.filter(r=>!r.del&&r.t&&/^\d{4}-\d\d-\d\d$/.test(r.d)).map(r=>r.c===undefined?{...r,c:trova(r)}:r);
  R.sort((x,y)=>x.d<y.d?1:x.d>y.d?-1:(x.id[0]==='r'&&y.id[0]==='r'?x.id.slice(1)-y.id.slice(1):x.id<y.id?1:-1));
  byC=new Map;A=new Map;const prima=new Set;
  for(const r of R){r.y=r.d.slice(0,4);if(r.c){if(!byC.has(r.c))byC.set(r.c,[]);byC.get(r.c).push(r)}
    const k=r.a?akey(r.a):'';if(k){if(!A.has(k))A.set(k,{k,a:r.a,l:[],ck:new Set([k])});const o=A.get(k);o.l.push(r);const b=C.get(r.c);if(b&&!r.sa&&!b.s.includes('&'))o.ck.add(akey(b.s))}}
  for(let i=R.length;i--;){const k=R[i].c?'c'+R[i].c:nrm(R[i].t)+akey(R[i].a);R[i].ril=prima.has(k);prima.add(k)}
  $('sum').textContent=`${nf(R.length)} letture dal ${R.length?R[R.length-1].y:''}, ${R.filter(r=>r.y===oggi().slice(0,4)).length} nel ${oggi().slice(0,4)}`;
  const y=$('ly').value;$('ly').innerHTML='<option value="">Tutti gli anni</option>'+[...new Set(R.map(r=>r.y))].map(v=>`<option>${esc(v)}</option>`).join('');$('ly').value=y;
}
const dcop=b=>{const d=b&&b.k==null&&cop.get(String(b.i));return d&&/^data:image\/webp;base64,[\w+/=]+$/.test(d)?d:''};
const cover=(b,t,a)=>dcop(b)?`<span class="cv" style="background-size:cover;background-image:url(${dcop(b)})"></span>`:b&&b.k!=null?(()=>{const s=Math.floor(b.k/80),j=b.k%80;const f=String(s).padStart(2,'0');Archivio.foglio(f);return `<span class="cv s${f}" style="background-position:${(j%10)/9*100}% ${Math.floor(j/10)/7*100}%"></span>`})():`<span class="cv no">${esc(t)}<small>${esc(nome(a))}</small></span>`;
const hasC=r=>note.some(n=>n.k===r.id||(r.c&&n.k==='c'+r.c));
/* la copertina di Calibre, altrimenti quella recuperata per la singola lettura */
const vis=r=>{const b=C.get(r.c);return b?.k!=null||r.k==null?b:r};
const card=(o,t,a,b,sub)=>`<button type="button" class="bk" data-o="${esc(o)}">${cover(b,t,a)}<b>${esc(t)}</b><i>${esc(sub)}</i></button>`;
const row=(o,t,a,b,sub)=>`<button type="button" class="rw" data-o="${esc(o)}">${cover(b,t,a)}<span><b>${esc(t)}</b><i>${esc(nome(a))}</i></span><span>${esc(sub)}</span></button>`;

/* Letture */
function rLetture(){
  const q=nrm($('lq').value).split(' ').filter(Boolean),y=$('ly').value,f=$('lf').value;
  const cset=f==='com'?new Set(R.filter(hasC).map(r=>r.id)):0;
  const L=R.filter(r=>(!y||r.y===y)&&(!f||(f==='audio'?r.au:f==='ril'?r.ril:f==='noc'?!r.c:f==='nop'?!r.au&&!pg(r):cset.has(r.id)))&&(!q.length||(s=>q.every(w=>s.includes(w)))(nrm(r.t+' '+r.a+' '+(C.get(r.c)?.o||'')))));
  const G=[];for(const r of L){if(!G.length||G[G.length-1].y!==r.y)G.push({y:r.y,l:[]});G[G.length-1].l.push(r)}
  $('lm').textContent=mode==='copertine'?'Vedi come elenco':'Vedi le copertine';
  let n=0,i=0;const key='l'+q+y+f;if(shown.k!==key)shown={k:key,n:90};
  const h=[];for(;i<G.length&&n<shown.n;i++){const g=G[i];n+=g.l.length;const p=g.l.reduce((s,r)=>s+pg(r),0);
    h.push(`<div class="yr"><h2>${esc(g.y)}<span>${g.l.length} ${g.l.length===1?'lettura':'letture'}${p?`, ${nf(p)} pagine`:''}</span></h2>`+(mode==='copertine'?`<div class="gr">${g.l.map(r=>card(r.id,r.t,r.a,vis(r),day(r.d).slice(0,-5)+pb(r))).join('')}</div>`:`<div class="ls">${g.l.map(r=>row(r.id,r.t,r.a,vis(r),day(r.d).slice(0,-5)+pb(r))).join('')}</div>`)+'</div>')}
  $('lout').innerHTML=(L.length?h.join(''):'<p class="none">Nessuna lettura corrisponde alla ricerca.</p>')+(i<G.length?`<div class="more"><button class="b" type="button" data-more="1">Anni precedenti</button></div>`:'');
}
/* Autori */
function rAutori(){
  const q=nrm($('aq').value),s=$('as').value,L=[...A.values()].filter(o=>nrm(o.a).includes(q));
  L.sort((x,y)=>s==='a'?x.a.localeCompare(y.a,'it'):s==='r'?(x.l[0].d<y.l[0].d?1:-1):y.l.length-x.l.length||x.a.localeCompare(y.a,'it'));
  $('aout').innerHTML=`<p class="m" style="margin-top:16px">${nf(L.length)} ${L.length===1?'autore':'autori'}</p><div class="ab">${L.map(o=>`<button type="button" data-o="a:${esc(o.k)}"><b>${esc(o.a)}</b><span>${s==='r'?day(o.l[0].d):o.l.length}</span></button>`).join('')}</div>`;
}
/* Calibre */
const letto=b=>byC.has(b.i)||b.r;
function rCalibre(){
  $('cd').textContent=`${nf(cal.length)} libri, di cui ${nf(cal.filter(b=>!letto(b)).length)} non ancora letti. Catalogo aggiornato il ${day(gl(calAt))}.`;
  const q=nrm($('cq').value).split(' ').filter(Boolean),f=$('cf').value,l=$('cl').value;
  if(f==='al'){rAccordo();return}
  const L=cal.filter(b=>(f===''||(f==='si'?letto(b):f==='dl'?b.dl&&!letto(b):!letto(b)))&&(!l||(b.l||'').includes(l))&&(!q.length||(s=>q.every(w=>s.includes(w)))(nrm([b.t,b.s,b.e,b.o,(b.g||[]).join(' ')].join(' ')))));
  L.sort((x,y)=>x.s.localeCompare(y.s,'it')||x.t.localeCompare(y.t,'it'));
  const key='c'+q+f+l;if(shown.k!==key)shown={k:key,n:120};
  $('cout').innerHTML=`<p class="m" style="margin-top:16px">${nf(L.length)} ${L.length===1?'libro':'libri'}</p><div class="gr">${L.slice(0,shown.n).map(b=>card('c'+b.i,b.t,b.s,b,nome(b.s))).join('')}</div>`+(L.length?'':'<p class="none">Nessun libro corrisponde alla ricerca.</p>')+(L.length>shown.n?`<div class="more"><button class="b" type="button" data-more="1">Mostra altri libri</button></div>`:'');
}
function rAccordo(){
  const a=R.filter(r=>r.sa&&akey(r.a)!==akey(r.sa)),b=cal.filter(x=>x.r&&!byC.has(x.i)),c=cal.filter(x=>!x.r&&byC.has(x.i));
  const sec=(t,s,h)=>`<div class="yr"><h2 style="font-size:26px">${t}</h2><p class="m" style="margin-top:6px;max-width:68ch">${s}</p><div class="ls">${h||'<p class="none">Tutto in ordine.</p>'}</div></div>`;
  $('cout').innerHTML=sec('Autori da controllare','L’elenco e Calibre attribuiscono questi titoli a persone diverse. Apri la scheda per correggere.',a.map(r=>row(r.id,r.t,r.a,C.get(r.c),'')).join(''))
   +sec('Letti in Calibre, assenti dall’elenco','Alcuni sono altre edizioni di opere già registrate.',b.map(x=>row('c'+x.i,x.t,x.s,x,x.rd?day(x.rd):'')).join(''))
   +sec('Nell’elenco, senza il segno «Letto» in Calibre','Qui la correzione va fatta in Calibre.',c.map(x=>row('c'+x.i,x.t,x.s,x,day(byC.get(x.i)[0].d))).join(''));
}
/* Numeri */
function rNumeri(){
  const Y={};for(const r of R){const o=Y[r.y]||={y:r.y,l:0,a:0,p:0};r.au?o.a++:o.l++;o.p+=pg(r)}
  const now=oggi(),L=Object.values(Y).map(o=>({...o,t:o.l+o.a,g:o.p/(o.y===now.slice(0,4)?Math.round((new Date(now+'T12:00')-new Date(o.y+'-01-01T12:00'))/864e5)+1:o.y%4?365:366)}));
  if(!L.length){$('nout').innerHTML='<p class="none">Nessuna lettura registrata.</p>';return}
  const top=[...L].sort((a,b)=>b.t-a.t)[0],cur=L.find(o=>o.y===now.slice(0,4)),mx=top.t,rank=cur?L.filter(o=>o.t>cur.t).length+1:0;
  L.sort((a,b)=>sortN==='anno'?b.y-a.y:sortN==='tot'?b.t-a.t:sortN==='letti'?b.l-a.l:sortN==='audio'?b.a-a.a:b.g-a.g);
  const th=(k,t)=>`<th scope="col"><button type="button" data-s="${k}" aria-pressed="${sortN===k}">${t}</button></th>`;
  $('nout').innerHTML=`<h2>Il ${top.y} resta l’anno più fitto, con ${top.t} letture</h2><div class="kp"><div><b>${nf(R.length)}</b>letture in tutto</div><div><b>${nf(R.filter(r=>r.au).length)}</b>audiolibri</div><div><b>${nf(R.reduce((s,r)=>s+pg(r),0))}</b>pagine note</div><div><b>${nf(A.size)}</b>autori</div>${cur?`<div><b>${cur.t}</b>nel ${cur.y}, ${rank}º posto</div>`:''}</div>
  <table><thead><tr>${th('anno','Anno')}<th scope="col"><span class="m">letti e audio</span></th>${th('letti','Letti')}${th('audio','Audio')}${th('tot','Totale')}${th('pg','Pag./giorno')}</tr></thead><tbody>${L.map(o=>`<tr><td><button type="button" data-y="${o.y}">${o.y}</button></td><td class="br"><span><i style="width:${o.l/mx*100}%"></i><i style="width:${o.a/mx*100}%"></i></span></td><td>${o.l}</td><td>${o.a||''}</td><td><b>${o.t}</b></td><td>${o.p?o.g.toFixed(1).replace('.',','):''}</td></tr>`).join('')}</tbody></table>
  <p class="m" style="margin:16px 0;max-width:68ch">Le pagine vengono dall’elenco e, dove lì mancano, da Calibre o dal PDF. In ultima istanza l’app le stima dalla lunghezza dell’EPUB, con uno scarto tipico del 16%, e le segna con ~. Per ${nf(R.filter(r=>!r.au&&!pg(r)).length)} letture il dato non c’è, quindi le medie degli anni lontani sono al ribasso. Gli audiolibri non contano pagine.</p>
  <div class="bs"><button class="b p" type="button" id="xls">Esporta in Excel</button></div>`;
}
const draw=()=>({letture:rLetture,autori:rAutori,calibre:rCalibre,numeri:rNumeri})[view]();
function route(){const h=location.hash.slice(1),v=['letture','autori','calibre','numeri'].includes(h)?h:'letture';view=v;shown={};
  for(const s of document.querySelectorAll('main>section'))s.hidden=s.id!=='v-'+v;
  for(const a of document.querySelectorAll('nav a'))a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
  if(ready)draw()}

/* File del libro nel OneDrive */
const tel=/Android|iPhone|iPad/i.test(navigator.userAgent);let od='';
function leggi(b){if(!b?.u||!/^https:\/\/[a-z0-9-]+\.sharepoint\.com\/personal\//.test(od))return '';
  const [sito,cart]=od.split('/Documents/'),via=new URL(sito).pathname+'/Documents/'+cart,f=via+b.u,est=b.u.split('.').pop().toUpperCase(),dir=f.slice(0,f.lastIndexOf('/'));
  return `<section class="ntc"><p><b>Leggi il libro</b></p><div class="bs"><a class="b p" target="_blank" rel="noopener" href="${esc(sito+'/_layouts/15/download.aspx?SourceUrl='+encodeURIComponent(f))}">${tel?'Scarica per ReadEra':'Scarica'} (${esc(est)})</a><a class="b" target="_blank" rel="noopener" href="${esc(sito+'/_layouts/15/onedrive.aspx?id='+encodeURIComponent(dir))}">Vedi in OneDrive</a></div><p class="m">${tel?'Il file arriva dal tuo OneDrive. A scaricamento finito toccalo e scegli ReadEra. Da lì in poi lo ritrovi nella biblioteca di ReadEra.':'Il file arriva dal tuo OneDrive.'}</p></section>`}

/* Scheda */
const links=q=>`<div class="bs"><a class="b" target="_blank" rel="noopener" href="https://it.wikipedia.org/w/index.php?search=${encodeURIComponent(q)}">Wikipedia</a><a class="b" target="_blank" rel="noopener" href="https://www.google.com/search?tbm=bks&q=${encodeURIComponent(q)}">Google Libri</a></div>`;
const stelle=(k,b)=>{const v=voti[k]??(b?.v?b.v/2:0);return db?`<div class="st" role="group" aria-label="Voto">${[1,2,3,4,5].map(i=>`<button type="button" data-v="${i}" class="${i<=v?'on':''}" aria-label="${i} su 5" aria-pressed="${i===v}">★</button>`).join('')}</div>`:''};
function md(t){let o='',u=0;for(let l of String(t).split('\n')){l=l.trim();if(!l)continue;const f=s=>esc(s).replace(/\*\*(.+?)\*\*/g,'<b>$1</b>').replace(/\*(.+?)\*/g,'<em>$1</em>');const li=/^[-•*]\s+(.*)/.exec(l),h=/^#+\s*(.*)/.exec(l);if(u&&!li){o+='</ul>';u=0}if(li){if(!u){o+='<ul>';u=1}o+=`<li>${f(li[1])}</li>`}else o+=h?`<h4>${f(h[1])}</h4>`:`<p>${f(l)}</p>`}return o+(u?'</ul>':'')}
const commenti=keys=>note.filter(n=>keys.includes(n.k)).sort((a,b)=>a.at<b.at?1:-1);
const comm=(k,keys)=>{const L=commenti(keys);
  return `<section><h3>Commenti</h3>${db?`<form data-f="com"><textarea id="com" rows="3" aria-label="Nuovo commento" placeholder="Un’impressione, una citazione, un’idea per la classe">${esc(bozze[k]||'')}</textarea><div><button class="b p">Salva il commento</button></div></form>`:`<p class="m">${esc(dbErr||'Apro i commenti…')}</p>`}<div id="coml" style="margin-top:14px">${comL(L)}</div></section>`};
const comL=L=>L.map(n=>`<div class="cm"><p>${esc(n.x)}</p><div><span class="m">${day(n.at)}</span><span><button type="button" data-ce="${esc(n.id)}">Modifica</button><button type="button" data-cx="${esc(n.id)}">Elimina</button></span></div></div>`).join('');
const sk=k=>k.replace(/[^A-Za-z0-9_-]/g,'_').slice(0,120);
const scheda=(k,cosa)=>{const s=sch[k];const bz=busy.get(k);
  return `<section id="sch"><h3>${cosa==='a'?'L’autore, in breve':'Il libro, in breve'}</h3>${s?`<div class="tx">${md(s.x)}</div>${(s.src||[]).length?`<ul class="src">${s.src.filter(u=>/^https?:\/\//.test(u.url)).slice(0,8).map(u=>`<li><a target="_blank" rel="noopener" href="${esc(u.url)}">${esc(u.title||u.url)}</a></li>`).join('')}</ul>`:''}${(s.qa||[]).map(q=>`<div class="cm"><p><b>${esc(q.q)}</b></p><div class="tx" style="display:block">${md(q.x)}</div></div>`).join('')}`:''}
  ${bz!==undefined?`<div class="tx" id="live" aria-live="polite">${bz?md(bz):'<p class="m">Claude sta scrivendo…</p>'}</div>`:ai?`${errs[k]?`<p class="m">${esc(errs[k])}</p>`:''}${s?`<form data-f="ask" style="margin-top:12px"><input id="ask" aria-label="Domanda" placeholder="${cosa==='a'?'Chiedi altro sull’autore':'Chiedi altro sul libro'}" value="${esc(bozze['?'+k]||'')}"><div class="bs"><button class="b p">Chiedi</button><button class="b" type="button" data-ai="1">Rifai la scheda</button></div></form>`:`<p class="m" style="margin-bottom:10px">Claude prepara una scheda ${web?'con fonti dal web ':''}e l’app la conserva.</p><button class="b p" type="button" data-ai="1">Prepara la scheda</button>`}`:fuori(k,s)}</section>`};
const wk=new Map;
const fuori=(k,s)=>`<div id="wiki" data-k="${esc(k)}">${wk.get(k)||''}</div><details ${s?'':'open'}><summary>${s?'Rifai la scheda con Claude':'Scheda con Claude'}</summary><p class="m" style="margin:10px 0">Il pulsante copia la richiesta e apre Claude in una nuova pagina. Incolla qui la risposta e l’app la conserva.</p><form data-f="sch"><div><button class="b p" type="button" data-cl="1">Chiedi a Claude</button></div><textarea id="isch" rows="3" aria-label="Scheda" placeholder="Incolla qui la scheda">${esc(bozze['!'+k]||'')}</textarea><div><button class="b">Conserva la scheda</button></div></form></details>`;
/* Voce di Wikipedia, mostrata solo se il titolo corrisponde davvero */
async function wiki(x){const k=x.sk;if(wk.has(k)||!navigator.onLine)return;const cerca=x.tipo==='a'?nome(x.a):corto(x.t)+' '+String(x.a||'').split(',')[0],cog=nrm(String(x.a||'').split(',')[0]).split(' ').pop();
  try{const u=new URL('https://it.wikipedia.org/w/api.php');u.search=new URLSearchParams({action:'query',generator:'search',gsrsearch:cerca,gsrlimit:5,prop:'extracts|info|pageprops',ppprop:'disambiguation',inprop:'url',exintro:1,explaintext:1,exlimit:5,format:'json',formatversion:2,origin:'*'});
    const L=((await (await fetch(u)).json()).query?.pages||[]).filter(p=>p.extract&&!p.pageprops).sort((a,b)=>a.index-b.index),ti=p=>nrm(p.title.replace(/\(.*\)/,''));
    const p=L.find(p=>x.tipo==='a'?cog&&ti(p).split(' ').includes(cog)&&ti(p).split(' ')[0]===nrm(nome(x.a)).split(' ')[0]:(ti(p)===nrm(x.t)||ti(p)===corto(x.t))&&(!cog||nrm(p.extract).includes(cog)));
    let t=p?p.extract:'';if(t.length>1100)t=t.slice(0,1100).replace(/\s\S*$/,'')+' […]';
    wk.set(k,p?`<div class="tx">${t.split('\n').filter(Boolean).map(l=>`<p>${esc(l)}</p>`).join('')}<p class="m">Da <a target="_blank" rel="noopener" href="${esc(/^https:\/\/it\.wikipedia\.org\//.test(p.fullurl)?p.fullurl:'https://it.wikipedia.org')}">Wikipedia</a>, licenza CC BY-SA</p></div>`:'');
    const e=$('wiki');if(e&&e.dataset.k===k)e.innerHTML=wk.get(k)}catch{}}
function info(k){ // chiave -> contesto
  if(k.startsWith('a:')){const o=A.get(k.slice(2));return o&&{tipo:'a',k,o,a:o.a,sk:sk('a-'+o.k),nk:['a-'+o.k],n0:'a-'+o.k}}
  if(k[0]==='c'){const b=C.get(+k.slice(1));return b&&{tipo:'c',k,b,t:b.t,a:b.s,sk:'c'+b.i,nk:['c'+b.i,...(byC.get(b.i)||[]).map(r=>r.id)],n0:'c'+b.i}}
  const r=R.find(x=>x.id===k);if(!r)return null;const b=C.get(r.c);return {tipo:'l',k,r,b,t:r.t,a:r.a,sk:b?'c'+b.i:r.id,nk:[...(b?['c'+b.i,...(byC.get(b.i)||[]).map(x=>x.id)]:[r.id])],n0:r.id}
}
async function sinossi(b){const el=$('sin');if(!el||!b)return;let x=b.x;if(!x&&b.z){try{const j=await Archivio.json(`sinossi-${Math.floor(b.i/200)}.json`);x=j[b.i];b.x=x}catch{x=''}}
  const e=$('sin');if(e&&e.dataset.i==b.i){if(x)e.innerHTML='<h3>Presentazione editoriale</h3><div class="tx">'+x.split('\n').map(p=>`<p>${esc(p)}</p>`).join('')+'</div>';else e.hidden=true}}
function dett(top=true){
  const k=stack[stack.length-1];if(!k){if($('dlg').open)$('dlg').close();return}
  if(k==='form'){rForm();return}
  const x=info(k);if(!x){stack.pop();return dett()}
  $('back').hidden=stack.length<2;let h='';
  if(x.tipo==='a'){const o=x.o,un=cal.filter(b=>!letto(b)&&b.s.split('&').some(s=>o.ck.has(akey(s))));
    h=`<div><h2 style="font-size:32px">${esc(nome(o.a))}</h2><p class="m" style="margin-top:8px">${o.l.length} ${o.l.length===1?'lettura':'letture'}${o.l[0].y!==o.l[o.l.length-1].y?`, dal ${o.l[o.l.length-1].y} al ${o.l[0].y}`:`, nel ${o.l[0].y}`}</p></div>
    <section><h3>Letti</h3><div class="gr">${o.l.map(r=>card(r.id,r.t,r.a,vis(r),day(r.d)+(r.au?', audio':''))).join('')}</div></section>${un.length?`<section><h3>In Calibre, ancora da leggere</h3><div class="gr">${un.slice(0,40).map(b=>card('c'+b.i,b.t,b.s,b,b.y||'')).join('')}</div></section>`:''}${scheda(x.sk,'a')}${comm(x.n0,x.nk)}<section><h3>Cerca altrove</h3>${links(nome(o.a))}</section>`;
  }else{const {r,b}=x,ak=akey(x.a),altre=(b&&byC.get(b.i)||[]).filter(q=>q!==r),D=[];
    if(r){D.push(['Letto il',day(r.d)]);if(r.au)D.push(['Formato','Audiolibro']);else D.push(['Pagine',pd(r.p,b)||'Non indicate, puoi aggiungerle con Modifica'])}else if(pd(0,b))D.push(['Pagine',pd(0,b)]);
    if(r?.an||b?.y)D.push(['Anno di pubblicazione',r?.an||b.y]);
    if(altre.length)D.push([r?'Altre letture':'Letture',altre.map(q=>day(q.d)).join(', ')]);
    if(b){if(b.o)D.push(['Titolo originale',b.o]);if(b.tr)D.push(['Traduzione',b.tr]);if(b.e)D.push(['Editore',b.e]);if(b.se)D.push(['Serie',b.se]);if(b.f)D.push(['File',b.f]);if(b.g)D.push(['Tag',b.g.slice(0,8).join(', ')])}
    h=`<div class="hd">${cover(r?vis(r):b,x.t,x.a)}<div><h2>${esc(x.t)}</h2>${A.has(ak)?`<button type="button" class="au" data-o="a:${esc(ak)}">${esc(nome(x.a))}</button>`:`<p style="margin:8px 0;font-weight:600">${esc(nome(x.a))}</p>`}${stelle(x.sk,b)}</div></div>
    ${r?.sa&&akey(r.a)!==akey(r.sa)&&db?`<div class="ntc"><p>Calibre attribuisce questo libro a <b>${esc(nome(r.sa))}</b>.</p><div class="bs"><button class="b" type="button" data-fix="1">Correggi l’autore</button><button class="b" type="button" data-keep="1">Lascia così</button></div></div>`:''}
    ${D.length?`<dl>${D.map(d=>`<dt>${d[0]}</dt><dd>${esc(d[1])}</dd>`).join('')}</dl>`:''}
    <div class="bs">${db?(r?`<button class="b" type="button" data-edit="1">Modifica</button><button class="b" type="button" data-del="1">Elimina</button>`:`<button class="b p" type="button" data-read="1">Registra la lettura</button>`):''}${b&&!tel?`<a class="b" href="calibre://show-book/calibre/${b.i}">Apri in Calibre</a><button class="b" type="button" data-cp="calibre://show-book/calibre/${b.i}">Copia il link</button>`:''}</div>${leggi(b)}
    ${comm(x.n0,x.nk)}${scheda(x.sk,'l')}${b?`<section id="sin" data-i="${b.i}"><p class="m">Cerco la presentazione…</p></section>`:''}<section><h3>Cerca altrove</h3>${links(x.t+' '+nome(x.a))}</section>`;
  }
  const y=$('dlg').scrollTop;$('dbody').innerHTML=h;if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=top?0:y;if(x.b)sinossi(x.b);wiki(x);
}
const apri=k=>{stack.push(k);dett()};
/* aggiorna la scheda aperta senza toccare ciò che si sta scrivendo */
function refresh(){if(!ready)return;draw();const k=stack[stack.length-1];if(!k||k==='form')return;if($('ce'))return;const a=document.activeElement,x=info(k);
  if(x&&a&&$('dbody').contains(a)&&/^(TEXTAREA|INPUT)$/.test(a.tagName)){if($('coml'))$('coml').innerHTML=comL(commenti(x.nk));const s=$('sch');if(s&&!s.contains(a))s.outerHTML=scheda(x.sk,x.tipo==='a'?'a':'l');attesa=true;return}
  attesa=false;dett(false)}
let attesa=false;document.addEventListener('focusout',e=>{if(attesa&&$('dbody').contains(e.target))later()});
let tmr;const later=()=>{clearTimeout(tmr);tmr=setTimeout(refresh,60)};
let mt;function say(t,undo){const m=$('msg');m.textContent=t;if(undo){const b=document.createElement('button');b.textContent='Annulla';b.onclick=()=>{m.hidden=true;undo()};m.append(b)}if($('dlg').open)$('dlg').append(m);else document.body.append(m);m.hidden=false;clearTimeout(mt);mt=setTimeout(()=>m.hidden=true,undo?8000:3500)}
const salva=async(f,ok)=>{try{await f();if(ok)say(ok);return true}catch(e){say(e?.code==='quota_exceeded'?'Lo spazio dell’app è pieno.':'Non sono riuscito a salvare. Riprova fra un momento.');return false}};

/* Modulo */
function apriForm(r,b){form=r?{id:r.id,a:r.a,t:r.t,d:r.d,p:r.p||'',an:r.an||'',au:!!r.au,c:r.c}:{id:'',a:'',t:b?.t||'',d:oggi(),p:'',an:'',au:false,c:undefined};form.auto={};stack.push('form');rForm();if(b)riempi(b)}
function rForm(){const f=form;$('back').hidden=stack.length<2;$('dbody').innerHTML=`<h2 style="font-size:28px">${f.id?'Modifica la lettura':'Nuova lettura'}</h2><form data-f="let"><label>Titolo<input id="ft" required autocomplete="off" value="${esc(f.t)}"></label><div class="hit" id="hit"></div><div id="fc" aria-live="polite"></div><label>Autore (cognome, nome)<input id="fa" list="al" autocomplete="off" value="${esc(f.a)}"></label><datalist id="al">${[...A.values()].map(o=>`<option value="${esc(o.a)}">`).join('')}</datalist><label>Finito il<input id="fd" type="date" required value="${esc(f.d)}"></label><div class="two"><label>Pagine<input id="fp" type="number" min="1" inputmode="numeric" value="${esc(f.p)}"></label><label>Anno di pubblicazione<input id="fan" type="number" min="1" max="2100" inputmode="numeric" value="${esc(f.an)}"></label></div><label class="ck"><input id="fu" type="checkbox" ${f.au?'checked':''}>Audiolibro</label><div class="bs"><button class="b p">Salva</button><button class="b" type="button" data-no="1">Annulla</button></div></form>`;fc();if(!$('dlg').open)$('dlg').showModal();$('dlg').scrollTop=0;if(!f.t)$('ft').focus()}
function fc(){const b=C.get(form.c);if(b){for(const [i,v] of [['fp',b.p||b.ps],['fan',b.y]])$(i).placeholder=v||''}else{$('fp').placeholder=$('fan').placeholder=''}
  const D=b?[['Editore',b.e],['Pubblicato nel',b.y],['Pagine',pd(0,b)],['Titolo originale',b.o],['Traduzione',b.tr],['Lingua',(b.l||'').split(',').map(l=>lingue[l]||l).join(', ')]].filter(d=>d[1]):[];
  $('fc').innerHTML=b?`<div class="ntc"><div class="hd" style="grid-template-columns:72px minmax(0,1fr)">${cover(b,b.t,b.s)}<div><p class="m">Dati presi da Calibre</p><p style="margin-bottom:8px"><b>${esc(b.t)}</b></p><dl>${D.map(d=>`<dt>${d[0]}</dt><dd>${esc(d[1])}</dd>`).join('')}</dl></div></div><div><button class="b" type="button" data-unl="1">Non è questo libro</button></div></div>`
  :form.c===0?'<p class="m">Nessun collegamento con Calibre.</p>':nrm($('ft').value).length>2&&!$('hit').children.length?'<p class="m">Nel catalogo non c’è ancora. Puoi salvare lo stesso. Quando il libro arriverà da Calibre con lo stesso titolo e autore, l’app completerà i dati.</p>':$('hit').children.length?'<p class="m">Scegli il libro tra i suggerimenti di Calibre oppure completa il titolo.</p>':'<p class="m">Scrivi il titolo. L’app cerca in Calibre autore, pagine, anno e copertina.</p>'}
/* I campi compilati da Calibre si riconoscono in form.auto e cedono a ciò che scrivi tu */
const comeMio=s=>{const m=A.get(akey(s))?.a,f=x=>nrm(x.split(',')[1]).split(' ')[0];return m&&!s.includes('&')&&f(m)===f(s)?m:s};
function riempi(b){const o=form.auto||{},n={fa:comeMio(b.s),fp:b.p||'',fan:b.y||''};for(const [i,v] of Object.entries(n)){const e=$(i);if(!e.value||e.value===String(o[i]??'\0'))e.value=v}form.auto=n;form.c=b.i;leggiForm();fc()}
function svuota(c){for(const [i,v] of Object.entries(form.auto||{}))if($(i).value===String(v))$(i).value='';form.auto={};form.c=c;leggiForm();fc()}
function leggiForm(){if(form&&$('ft'))Object.assign(form,{t:$('ft').value,a:$('fa').value,d:$('fd').value,p:$('fp').value,an:$('fan').value,au:$('fu').checked})}
function hits(){if(form.c===0&&form.no!==undefined&&form.no!==$('ft').value)form.c=undefined;const t=nrm($('ft').value),q=t.split(' ').filter(Boolean),au=nrm($('fa').value)&&$('fa').value!==String(form.auto?.fa??'\0')?akey($('fa').value):'';
  const L=t.length<3?[]:cal.filter(b=>{const s=nrm(b.t+' '+b.s);return q.every(w=>s.includes(w))}).sort((x,y)=>(nrm(y.t)===t)-(nrm(x.t)===t)||nrm(y.t).startsWith(t)-nrm(x.t).startsWith(t));
  const ug=L.filter(b=>(nrm(b.t)===t||corto(b.t)===t)&&(!au||akey(b.s)===au)),uno=ug.length===1?ug[0]:null,altri=L.filter(b=>b.i!==form.c&&b!==uno).slice(0,5);
  $('hit').innerHTML=altri.map(b=>`<button type="button" data-h="${b.i}">${cover(b,b.t,b.s)}<span><b>${esc(b.t)}</b><br><span class="m">${esc(nome(b.s))}${b.y?', '+b.y:''}</span></span></button>`).join('');
  if(form.id&&form.c!==undefined)return fc();
  if(form.c!==0&&uno){if(form.c!==uno.i||!form.auto?.fa)riempi(uno);form.scelto=false}else if(form.c&&form.scelto!==$('ft').value)svuota(undefined);else fc()}

/* Claude */
const stile='Scrivi in italiano curato e pacato, per un docente di lettere. Evita iperboli e formule enfatiche, evita il contrasto «non è X, è Y», evita i due punti quando non introducono un elenco o una citazione. Se un dato non ti è noto o è incerto, dillo. Non inventare citazioni, date o titoli. Non riportare brani di testi protetti. Non scrivere preamboli né commenti finali.';
function richiesta(x,q){
  const k=x.sk;
  const sog=x.tipo==='a'?`sull’autore ${nome(x.a)}`:`sul libro «${x.t}» di ${nome(x.a)}${x.b?.o?` (titolo originale ${x.b.o})`:''}${x.b?.e?`, edizione ${x.b.e}`:''}`;
  let p;if(q)p=`Rispondi a questa domanda ${sog}.\n\nDomanda: ${q}\n\nScheda già scritta:\n${(sch[k]?.x||'').slice(0,5000)}\n\nRisposta di 80-200 parole. ${stile}`;
  else if(x.tipo==='a')p=`Prepara una scheda di 280-380 parole ${sog}. Usa questi titoletti, ciascuno su una riga preceduta da ##: Vita, Opere, Temi e scrittura, Per la classe. In «Per la classe» suggerisci uno spunto di lavoro per studenti di maturità professionale. ${stile}`;
  else p=`Prepara una scheda di 280-380 parole ${sog}. Usa questi titoletti, ciascuno su una riga preceduta da ##: Contesto, Vicenda e argomento, Temi, Lingua e struttura, Per la classe. Per le opere narrative racconta l’avvio della vicenda senza svelare il finale. In «Per la classe» suggerisci uno spunto di lavoro per studenti di maturità professionale. ${stile}`;
  return p}
async function chiedi(x,q){
  const k=x.sk;if(busy.has(k)||!ai)return;busy.set(k,'');delete errs[k];later();
  const sog=x.tipo==='a'?`sull’autore ${nome(x.a)}`:`sul libro «${x.t}» di ${nome(x.a)}${x.b?.o?` (titolo originale ${x.b.o})`:''}${x.b?.e?`, edizione ${x.b.e}`:''}`;
  let p;if(q)p=`Rispondi a questa domanda ${sog}.\n\nDomanda: ${q}\n\nScheda già scritta:\n${(sch[k]?.x||'').slice(0,5000)}\n\nRisposta di 80-200 parole. ${stile}`;
  else if(x.tipo==='a')p=`Prepara una scheda di 280-380 parole ${sog}. Usa questi titoletti, ciascuno su una riga preceduta da ##: Vita, Opere, Temi e scrittura, Per la classe. In «Per la classe» suggerisci uno spunto di lavoro per studenti di maturità professionale. ${stile}`;
  else p=`Prepara una scheda di 280-380 parole ${sog}. Usa questi titoletti, ciascuno su una riga preceduta da ##: Contesto, Vicenda e argomento, Temi, Lingua e struttura, Per la classe. Per le opere narrative racconta l’avvio della vicenda senza svelare il finale. In «Per la classe» suggerisci uno spunto di lavoro per studenti di maturità professionale. ${stile}`;
  try{const o={modelTier:'default',onText:({text})=>{busy.set(k,text);const l=$('live'),c=info(stack[stack.length-1]||'');if(l&&c?.sk===k)l.innerHTML=md(text)}};if(web)o.webSearch=true;
    const r=await ai(p,o),src=(r.sources||[]).map(s=>({url:String(s.url),title:String(s.title||'')})),old=sch[k];
    const n=q?{...old,qa:[...(old?.qa||[]),{q,x:r.text}].slice(-20),src:[...(old?.src||[]),...src].filter((s,i,a)=>a.findIndex(t=>t.url===s.url)===i).slice(0,12)}:{x:r.text,src,qa:old?.qa||[],at:oggi()};
    sch={...sch,[k]:n};if(q)delete bozze['?'+k];if(db)await salva(()=>db.collection('schede').doc(k).set(n));
  }catch(e){errs[k]=e?.code==='rate_limited'?'Troppe richieste ravvicinate. Riprova fra qualche minuto.':e?.code==='not_granted'?'Per preparare le schede l’app ha bisogno del tuo consenso.':'La scheda non è arrivata. Riprova.'}
  busy.delete(k);later()}

/* Catalogo Calibre dal file */
let calAt='',at0='';const gl=t=>{const d=new Date(t);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const carica=u=>new Promise((s,n)=>{const e=document.createElement('script');e.src=u;e.onload=s;e.onerror=()=>n(new Error('lib'));document.head.append(e)});
function testo(h){const d=new DOMParser().parseFromString(String(h).replace(/<br\s*\/?>|<\/(p|div|li|h\d)>/gi,'$&\n'),'text/html');return d.body.textContent.replace(/[ \t\u00a0]+/g,' ').replace(/\s*\n\s*/g,'\n').trim().slice(0,6000)}
const loc=v=>{if(!v||v<'1000')return '';const d=new Date(v.replace(' ','T'));if(isNaN(d))return '';return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Zurich'}).format(d)};
async function daFile(file,dir){
  const st=t=>{$('cst').textContent=t;if(dir)$('ccal').textContent=t};st('Leggo il file…');
  try{if(!window.initSqlJs)await carica('lib/sql-asm.js');
  const S=await initSqlJs(),d=new S.Database(new Uint8Array(await file.arrayBuffer())),q=s=>{const r=d.exec(s);return r[0]?r[0].values:[]},mp=s=>new Map(q(s)),cc=mp('select label,id from custom_columns'),
    val=l=>cc.has(l)?mp(`select book,value from custom_column_${cc.get(l)}`):new Map,lk=l=>cc.has(l)?mp(`select l.book,group_concat(v.value,', ') from books_custom_column_${cc.get(l)}_link l join custom_column_${cc.get(l)} v on v.id=l.value group by l.book`):new Map;
  const au=mp("select l.book,group_concat(a.name,' & ') from books_authors_link l join authors a on a.id=l.author group by l.book"),e=mp('select l.book,p.name from books_publishers_link l join publishers p on p.id=l.publisher'),se=mp('select l.book,s.name from books_series_link l join series s on s.id=l.series'),v=mp('select l.book,r.rating from books_ratings_link l join ratings r on r.id=l.rating'),l=mp("select l.book,group_concat(g.lang_code,',') from books_languages_link l join languages g on g.id=l.lang_code group by l.book"),f=mp("select book,group_concat(format,', ') from data group by book"),u=new Map,p=val('pagine'),r=val('letto'),rd=val('letto_il'),dl=val('da_leggere'),o=lk('titolo_originale'),tr=lk('traduttore'),g=new Map,x=mp('select book,text from comments');
  for(const [b,t] of q('select l.book,t.name from books_tags_link l join tags t on t.id=l.tag order by l.id')){if(!g.has(b))g.set(b,[]);g.get(b).push(t)}
  {const O=['EPUB','AZW3','MOBI','AZW','PDF','DOCX','RTF','CHM','CBR','TXT'],best=new Map;for(const [b,via,n,F] of q('select d.book,b.path,d.name,d.format from data d join books b on b.id=d.book')){const k=O.indexOf(String(F).toUpperCase());if(k>=0&&!(best.get(b)<=k)){best.set(b,k);u.set(b,`${via}/${n}.${F.toLowerCase()}`)}}}
  const old=new Map(cal0.map(b=>[b.i,b])),N=[],vivi=[];
  for(const [i,t,s,pd] of q('select id,title,author_sort,pubdate from books')){vivi.push(i);const b={i,t,s:s||'',a:(au.get(i)||'').replace(/\|/g,',')},y=loc(pd).slice(0,4);
    for(const [k,w] of Object.entries({y:+y,p:p.get(i),e:e.get(i),se:se.get(i),v:v.get(i),l:l.get(i),f:f.get(i),o:o.get(i),tr:tr.get(i),g:g.get(i),r:r.get(i)?1:0,u:u.get(i),rd:loc(rd.get(i)),dl:dl.get(i)?1:0}))if(w)b[k]=w;
    const z=old.get(i),campi=['t','s','y','p','e','se','v','f','o','tr','r','rd','dl','g','u'];
    if(!z||campi.some(c=>JSON.stringify(z[c])!==JSON.stringify(b[c]))){if(z){if(z.k!=null)b.k=z.k;if(z.z)b.z=1;if(!b.p&&z.ps){b.ps=z.ps;if(z.pf)b.pf=1}}else{const s=x.get(i);if(s){const w=testo(s);if(w.length>20)b.x=w}}N.push(b)}}
  const pc=dir?q('select id,path from books'):[];d.close();const vs=new Set(vivi),via=cal0.filter(b=>!vs.has(b.i)).map(b=>b.i),parti=[[]],quando=new Date().toISOString();let n=0;
  for(const b of N){const s=JSON.stringify(b).length*1.2;if(n+s>180000){parti.push([]);n=0}parti[parti.length-1].push(b);n+=s}
  const prima=new Set(cal.map(b=>b.i)),nuovi=vivi.filter(i=>!prima.has(i)).length;
  st('Salvo le differenze…');for(let i=0;i<parti.length;i++)await db.collection('calibre').doc('d'+String(i).padStart(3,'0')).set({v:parti[i],via:i?[]:via,at:quando,n:parti.length});
  for(const id of delta.filter(id=>+id.slice(1)>=parti.length))await db.collection('calibre').doc(id).delete();
  if(dir)await copie(dir,pc,st);
  st(`Fatto. ${nf(vivi.length)} libri nel catalogo, ${nuovi} ${nuovi===1?'nuovo':'nuovi'} rispetto a prima.`);
  }catch(e){console.error(e);st(e?.message==='lib'?'Non riesco a caricare il lettore del catalogo. Controlla la connessione.':'Questo file non si legge come catalogo di Calibre. Il file giusto si chiama metadata.db.');return false}
  return true
}
let delta=[],cop=new Map,cart=null,leggo=false;
/* miniature delle copertine che non sono ancora nei fogli */
async function copie(dir,pc,st){const manca=pc.filter(([i])=>C.get(i)?.k==null&&!cop.has(String(i))).slice(0,400);let n=0;
  for(const [i,p] of manca){try{let h=dir;for(const s of p.split('/'))h=await h.getDirectoryHandle(s);const im=await createImageBitmap(await (await h.getFileHandle('cover.jpg')).getFile()),c=document.createElement('canvas');c.width=144;c.height=216;const z=Math.max(144/im.width,216/im.height),w=im.width*z,a=im.height*z,x=c.getContext('2d');x.imageSmoothingQuality='high';x.drawImage(im,(144-w)/2,(216-a)*.3,w,a);im.close();await db.collection('cop').doc(String(i)).set({d:c.toDataURL('image/webp',.62)});st(`Copertine, ${++n} di ${manca.length}`)}catch{}}}
/* Sul computer l'app tiene il collegamento con la cartella di Calibre e la rilegge quando cambia */
const puo=()=>'showDirectoryPicker' in window&&!tel;
const dico=(t,b)=>{$('ccal').textContent=t;$('cu').textContent=b||'Aggiorna da Calibre'};
async function collega(){try{const h=await showDirectoryPicker({id:'calibre',mode:'read'});await h.getFileHandle('metadata.db');cart=h;await Archivio.tieni('calibre',h);await leggiCalibre(true)}catch(e){if(e.name==='NotFoundError')dico('In questa cartella non c’è il catalogo. Scegli quella che contiene metadata.db.','Collega Calibre')}}
async function leggiCalibre(chiedi){if(!puo()||leggo||!db)return;leggo=true;try{cart||=await Archivio.tenuto('calibre');if(!cart){dico('Questo computer non è ancora collegato a Calibre.','Collega Calibre');return}
  if(await cart.queryPermission({mode:'read'})!=='granted'&&!(chiedi&&await cart.requestPermission({mode:'read'})==='granted')){dico('Chrome chiede di confermare l’accesso alla cartella di Calibre.','Riapri il collegamento');return}
  const f=await (await cart.getFileHandle('metadata.db')).getFile(),v=await Archivio.tenuto('calibreData');if(chiedi||v!==f.lastModified){dico('Leggo Calibre…');if(await daFile(f,cart))await Archivio.tieni('calibreData',f.lastModified);else{dico($('cst').textContent);return}}
  dico('Collegato a Calibre. L’app rilegge il catalogo da sola quando cambia.')}catch(e){console.warn(e);dico('La cartella di Calibre non si apre. Controlla che il disco sia collegato.')}finally{leggo=false}}
addEventListener('visibilitychange',()=>{if(ready&&document.visibilityState==='visible')leggiCalibre()});
function unisci(docs){delta=docs.map(d=>d.id);if(!docs.length||docs[0].data().at<=at0){cal=cal0;calAt=at0;return}const n=docs[0]?.data().n||0,M=new Map(cal0.map(b=>[b.i,b]));calAt='';for(const d of docs.slice(0,n)){const x=d.data();calAt=x.at;for(const i of x.via||[])M.delete(i);for(const b of x.v||[])M.set(b.i,{...b})}cal=[...M.values()]}

/* Excel */
async function excel(){const b=$('xls');b.disabled=true;try{if(!window.XLSX)await carica('lib/xlsx.js');
  const X=XLSX,wb=X.utils.book_new(),D=s=>({t:'n',v:Math.round((Date.parse(s+'T00:00:00Z')-Date.UTC(1899,11,30))/864e5),z:'dd\\.mm\\.yyyy'}),vd=r=>{const i=info(r.id);return voti[i.sk]??(i.b?.v?i.b.v/2:'')},cm=r=>{const i=info(r.id);return note.filter(n=>i.nk.includes(n.k)).map(n=>n.x).join('\n\n')};
  const s1=X.utils.aoa_to_sheet([['Autore','Titolo','Letto il','Anno','Pagine','Voto','Commenti','Anno di pubblicazione','Editore','Titolo originale','Traduzione'],...R.map(r=>[r.a,r.t,D(r.d),+r.y,r.au?'A':pg(r)||'',vd(r),cm(r).slice(0,32000),anno(r),C.get(r.c)?.e||'',C.get(r.c)?.o||'',C.get(r.c)?.tr||''])]);s1['!cols']=[28,48,12,8,8,6,60,20,24,36,28].map(w=>({wch:w}));s1['!autofilter']={ref:'A1:K'+(R.length+1)};
  const Y={};for(const r of R){const o=Y[r.y]||=[+r.y,0,0,0];o[r.au?2:1]++;o[3]++}const s2=X.utils.aoa_to_sheet([['ANNO','LETTI','AUDIO','TOT'],...Object.values(Y).sort((a,b)=>b[0]-a[0])]);
  X.utils.book_append_sheet(wb,s1,'ordine cronologico');X.utils.book_append_sheet(wb,s2,'lista annuale');
  await dls.save({filename:'libri_letti.xlsx',data:new Blob([X.write(wb,{type:'array',bookType:'xlsx'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'})})}catch(e){console.error(e);if(!/declin|cancel|denied/i.test(e?.code||''))say('L’esportazione non è riuscita.')}b.disabled=false}

/* Eventi */
document.addEventListener('click',async ev=>{const t=ev.target.closest('button,a');if(!t)return;const d=t.dataset,k=stack[stack.length-1],x=k&&k!=='form'?info(k):null;
  if(d.o)return apri(d.o);if(d.more){shown.n+=120;return draw()}if(d.s){sortN=d.s;return rNumeri()}
  if(d.y){$('ly').value=d.y;$('lq').value='';$('lf').value='';location.hash='letture';scrollTo(0,0);return}
  if(t.id==='xls')return dls?excel():say('Da qui l’esportazione non è disponibile.');
  if(d.h){const b=C.get(+d.h);$('ft').value=b.t;$('hit').innerHTML='';riempi(b);form.scelto=b.t;return}
  if(d.unl){form.no=$('ft').value;svuota(0);hits();return}if(d.no){stack.pop();form=null;return dett()}
  if(d.cp){try{await navigator.clipboard.writeText(d.cp);say('Link copiato')}catch{say(d.cp)}return}
  if(!x)return;
  if(d.cl){const p=richiesta(x);navigator.clipboard?.writeText(p).then(()=>say('Richiesta copiata'),()=>{});window.open('https://claude.ai/new?q='+encodeURIComponent(p),'_blank','noopener');return}
  if(d.edit)return apriForm(x.r);if(d.read)return apriForm(null,x.b);if(d.ai)return chiedi(x);
  if(!db)return;const L=db.collection('letture');
  if(d.del){const r=x.r,prev=over[r.id];stack.pop();dett();return salva(()=>L.doc(r.id).set({...(prev||{}),del:true})).then(ok=>ok&&say('Lettura eliminata',()=>salva(()=>prev?L.doc(r.id).set({...prev}):L.doc(r.id).delete())))}
  if(d.fix)return salva(()=>L.doc(x.r.id).set({...(over[x.r.id]||{}),a:x.r.sa,sa:''}),'Autore corretto');
  if(d.keep)return salva(()=>L.doc(x.r.id).set({...(over[x.r.id]||{}),sa:''}));
  if(d.v){const v=+d.v===voti[x.sk]?0:+d.v;return salva(()=>db.collection('voti').doc(x.sk).set({v}))}
  if(d.cx){const n=note.find(n=>n.id===d.cx);if(n){const {id,...b}=n;await salva(()=>db.collection('note').doc(id).delete());say('Commento eliminato',()=>salva(()=>db.collection('note').doc(id).set(b)))}return}
  if(d.ce){const n=note.find(n=>n.id===d.ce),p=t.closest('.cm');if(n){const f=document.createElement('form');f.dataset.f='ce';f.dataset.id=n.id;f.className='cm';f.innerHTML=`<textarea id="ce" rows="4" aria-label="Commento">${esc(n.x)}</textarea><div class="bs"><button class="b p">Salva</button></div>`;p.replaceWith(f);$('ce').focus()}}
});
document.addEventListener('submit',async ev=>{ev.preventDefault();const f=ev.target.dataset.f,k=stack[stack.length-1];
  if(f==='let'){leggiForm();const F=form,o={t:F.t.trim(),a:F.a.trim(),d:F.d,p:+F.p||0,an:+F.an||0,au:F.au?1:0};if(F.c!==undefined)o.c=F.c;{const b=C.get(F.c);if(b&&!F.id){if(o.p===b.p)o.p=0;if(o.an===b.y)o.an=0}}if(!o.t||!o.d||!db)return db?0:say('Le modifiche non sono disponibili in questo momento.');
    const id=F.id||'n'+Date.now(),bt=ev.target.querySelector('.p');bt.disabled=true;if(await salva(()=>db.collection('letture').doc(id).set(F.id?{...(over[id]||{}),...o}:o),'Lettura salvata')){stack.pop();form=null;if(!F.id)stack=[id];over={...over,[id]:{...(over[id]||{}),...o}};build();draw();dett()}else bt.disabled=false;return}
  const x=info(k);if(!x||!db&&f!=='ask')return;
  if(f==='com'){const v=$('com').value.trim();if(!v)return;const bt=ev.target.querySelector('button');bt.disabled=true;if(await salva(()=>db.collection('note').add({k:x.n0,x:v,at:oggi()}),'Commento salvato')){delete bozze[x.n0];sb();if($('com'))$('com').value=''}bt.disabled=false}
  if(f==='ce'){const v=$('ce').value.trim(),n=note.find(n=>n.id===ev.target.dataset.id);if(v&&n&&await salva(()=>db.collection('note').doc(n.id).set({k:n.k,at:n.at,x:v}),'Commento salvato')){ev.target.remove();later()}}
  if(f==='sch'){const v=$('isch').value.trim();if(v&&await salva(()=>db.collection('schede').doc(x.sk).set({x:v,src:[],qa:sch[x.sk]?.qa||[],at:oggi()}),'Scheda conservata')){delete bozze['!'+x.sk];sb();$('isch').blur();later()}}
  if(f==='ask'){const v=$('ask').value.trim();if(v)chiedi(x,v)}
});
const sb=()=>ls.s('bozze',JSON.stringify(bozze));
document.addEventListener('input',e=>{const i=e.target.id;if({lq:1,aq:1,cq:1}[i]){clearTimeout(tmr);tmr=setTimeout(draw,140)}
  if(i==='ft'||i==='fa')hits();if(i==='com'||i==='ask'||i==='isch'){const x=info(stack[stack.length-1]);if(x){bozze[i==='ask'?'?'+x.sk:i==='isch'?'!'+x.sk:x.n0]=e.target.value;sb()}}window.claude?.hot?.snapshot?.(foto)});
for(const i of ['ly','lf','as','cf','cl'])$(i).onchange=()=>{draw()};
$('lm').onclick=()=>{mode=mode==='copertine'?'elenco':'copertine';ls.s('vista',mode);rLetture()};
$('add').onclick=()=>db?apriForm():say(dbErr||'Un momento, sto aprendo l’archivio.');
$('cr').onclick=()=>{const L=cal.filter(b=>!letto(b)&&(!b.l||/ita|fra|eng/.test(b.l))&&!(b.g||[]).some(g=>/informatica|networking|web|tesi|manual/i.test(g))),D=L.filter(b=>b.dl),P=D.length&&Math.random()<.5?D:L;if(P.length)apri('c'+P[Math.floor(Math.random()*P.length)].i)};
$('cu').onclick=async()=>{if(!puo()){$('cbox').hidden=!$('cbox').hidden;return}if(cart||await Archivio.tenuto('calibre'))leggiCalibre(true);else collega()};
$('cfile').onchange=e=>{const f=e.target.files[0];if(f)db?daFile(f):$('cst').textContent='L’archivio dell’app non è ancora disponibile.'};
$('back').onclick=()=>{if(stack.pop()==='form')form=null;dett()};$('close').onclick=()=>$('dlg').close();
$('dlg').addEventListener('close',()=>{stack=[];form=null;document.body.append($('msg'))});$('dlg').onclick=e=>{if(e.target===$('dlg'))$('dlg').close()};
addEventListener('hashchange',()=>{route();scrollTo(0,0)});
const foto=()=>{leggiForm();return {stack,bozze,form,f:['lq','ly','lf','aq','as','cq','cf','cl'].map(i=>[i,$(i).value])}};
window.claude?.hot?.snapshot?.(foto);

/* Avvio */
async function start(st){
  try{bozze=JSON.parse(ls.g('bozze')||'{}')||{}}catch{}
  route();
  try{const [a,b,m]=await Promise.all(['letture.json','calibre.json','catalogo.json'].map(Archivio.json));base=a;cal0=cal=b;calAt=at0=m[0].at}
  catch{$('sum').textContent='Non riesco a caricare l’elenco. Ricarica la pagina.';return}
  $('cl').innerHTML+=[...new Set(cal.flatMap(b=>(b.l||'').split(',')).filter(Boolean))].sort().map(l=>`<option value="${esc(l)}">${esc(lingue[l]||l)}</option>`).join('');
  ready=true;build();if(st?.stack){bozze={...bozze,...st.bozze};form=st.form;for(const [i,v] of st.f||[])if($(i))$(i).value=v}draw();if(st?.stack?.length){stack=st.stack;dett()}
  const cl=window.claude;if(!cl?.use){dbErr='I commenti non si possono salvare.';return}
  cl.use('downloads').then(d=>dls=d,()=>{});
  cl.use('sample').then(async s=>{if(!s)return;ai=s;try{web=!!(await s.limits()).webSearch}catch{}later()},()=>{});
  const D=await cl.use('db').catch(()=>null);if(!D){dbErr='In questa vista i commenti non sono disponibili.';later();return}
  const T=setTimeout(()=>{if(!db){dbErr='L’archivio dei commenti non risponde ancora. Continuo a provare.';later()}},10000);
  const att=new Set(['letture','note']),ok=(n,s)=>{if(!s.metadata.fromCache){att.delete(n);if(!att.size&&!db){clearTimeout(T);db=D;dbErr='';leggiCalibre()}}later()},ko=()=>{clearTimeout(T);db=null;dbErr='L’archivio dell’app non è raggiungibile. Riapri la pagina più tardi.';later()};
  D.collection('letture').onSnapshot(s=>{over=Object.fromEntries(s.docs.map(d=>[d.id,d.data()]));build();ok('letture',s)},ko);
  D.collection('note').onSnapshot(s=>{note=s.docs.map(d=>({...d.data(),id:d.id}));ok('note',s)},ko);
  D.collection('voti').onSnapshot(s=>{voti=Object.fromEntries(s.docs.map(d=>[d.id,d.data().v]));later()},()=>{});
  D.collection('imp').onSnapshot(s=>{od=String(s.docs.find(d=>d.id==='onedrive')?.data().base||'');later()},()=>{});
  D.collection('cop').onSnapshot(s=>{cop=new Map(s.docs.map(d=>[d.id,d.data().d]));later()},()=>{});
  D.collection('schede').onSnapshot(s=>{sch={...sch,...Object.fromEntries(s.docs.map(d=>[d.id,d.data()]))};later()},()=>{});
  D.collection('calibre').onSnapshot(s=>{if(!s.docs.length&&!delta.length)return;const n=s.docs[0]?.data().n||0;if(s.docs.length<n)return;unisci(s.docs);build();later()},()=>{});
}
const hot=window.claude?.hot;hot?.ready?hot.ready(start):start(hot?.data);
}
