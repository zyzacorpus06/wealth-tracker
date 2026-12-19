'use strict';
const $=s=>document.querySelector(s),uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const TYPES=['Cash on Hand','Savings Account','Checking Account','Digital Wallet','Emergency Fund','Travel Fund','Other Savings'];
const DEF={cur:'PHP',theme:'',acc:[],tx:[],log:[],rec:[],liab:[],cats:{
exp:['Food and Groceries','Transportation','Utilities','Housing','Healthcare','Personal Care','Shopping','Entertainment','Education','Subscriptions','Family Expenses','Travel','Miscellaneous'],
inc:['Primary Salary','Freelance Income','Side Hustle','Business Income','Investment Income','Dividends','Interest','Bonuses','Commissions','Gifts','Other Income'],
inv:['Stocks','Mutual Funds','UITF','Bonds','ETFs','Cryptocurrency','REITs','Time Deposits','Other Investments']}};
const ACT={expense:'Expense recorded',income:'Income recorded',deposit:'Money deposited',withdraw:'Money withdrawn',transfer:'Account transfer',contrib:'Investment added',divest:'Investment updated',value:'Investment updated'};
const TT={expense:'Expense',income:'Income',deposit:'Deposit',withdraw:'Withdraw',transfer:'Transfer',contrib:'Invest: contribute',divest:'Invest: withdraw to cash',value:'Invest: update market value'};
let S,db,tab='dash',per='month',ft='expense',fAcc='',fCat='',fFrom='',fTo='',q='',cType='all',lq='',lAct='';
const idb=()=>new Promise(r=>{const o=indexedDB.open('wealth',1);o.onupgradeneeded=()=>o.result.createObjectStore('kv');o.onsuccess=()=>r(o.result)});
const load=()=>new Promise(r=>{const o=db.transaction('kv').objectStore('kv').get('s');o.onsuccess=()=>r(o.result)});
const save=()=>new Promise(r=>{const t=db.transaction('kv','readwrite');t.objectStore('kv').put(S,'s');t.oncomplete=()=>{render();r()}});
const f=(n,c)=>{try{return new Intl.NumberFormat(undefined,{style:'currency',currency:c||S.cur}).format(n)}catch(e){return(c||'')+' '+n.toFixed(2)}};
function toast(m){const t=$('#toast');t.textContent=m;t.className='s';setTimeout(()=>t.className='',2200)}
function stamp(d=new Date()){const p=n=>String(n).padStart(2,'0'),o=-d.getTimezoneOffset(),off=(o<0?'-':'+')+p(Math.floor(Math.abs(o)/60))+':'+p(Math.abs(o)%60),tz=Intl.DateTimeFormat().resolvedOptions().timeZone;
return{iso:`${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}${off}`,date:d.toLocaleDateString(undefined,{dateStyle:'long'}),time:d.toLocaleTimeString([],{timeStyle:'short'}),tz:`${tz} (UTC${off})`}}
// ---- core calculations: balances are always derived from opening balance + non-deleted transactions
function calc(){const a={};S.acc.forEach(x=>a[x.id]={bal:x.inv?0:+x.open,cap:x.inv?+x.open:0,mv:x.inv?+x.open:0,real:0});
S.tx.filter(t=>!t.del).sort((p,q)=>p.ts-q.ts).forEach(t=>{const A=a[t.acc],B=a[t.to];if(!A)return;const m=t.amt;
if(t.type=='income'||t.type=='deposit')A.bal+=m;else if(t.type=='expense'||t.type=='withdraw')A.bal-=m;
else if(t.type=='transfer'&&B){A.bal-=m;B.bal+=m}
else if(t.type=='contrib'&&B){A.bal-=m;B.cap+=m;B.mv+=m}
else if(t.type=='divest'&&B){const p=A.mv>0?Math.min(1,m/A.mv)*A.cap:0;A.cap-=p;A.mv-=m;A.real+=m-p;B.bal+=m}
else if(t.type=='value')A.mv=m});return a}
const name=id=>(S.acc.find(a=>a.id==id)||{name:'?'}).name;
function bal(id){const x=S.acc.find(a=>a.id==id),c=calc()[id];return!x||!c?0:x.inv?c.mv:c.bal}
function pStart(){const d=new Date(),y=d.getFullYear(),m=d.getMonth();return(per=='month'?new Date(y,m,1):per=='quarter'?new Date(y,Math.floor(m/3)*3,1):new Date(y,0,1)).getTime()}
function totals(){const a=calc(),act=S.acc.filter(x=>!x.arch);let cash=0,inv=0,cap=0,real=0;
act.forEach(x=>{const c=a[x.id];if(x.inv){inv+=c.mv;cap+=c.cap}else cash+=c.bal;real+=c.real});
const s=pStart(),tx=S.tx.filter(t=>!t.del&&t.ts>=s),sum=k=>tx.filter(t=>t.type==k).reduce((p,t)=>p+t.amt,0),liab=S.liab.reduce((p,l)=>p+l.amt,0);
return{a,cash,inv,cap,real,unreal:inv-cap,inc:sum('income'),exp:sum('expense'),liab,assets:cash+inv,nw:cash+inv-liab}}
// ---- logging
function lg(action,x,p,n){S.log.push({id:uid(),txid:x.id,action,cat:x.cat||'',acc:name(x.acc)+(x.to?' → '+name(x.to):''),amt:x.amt,prev:p,next:n,...stamp(),desc:x.desc||''})}
function add(t,when){const x={id:uid(),ts:(when||new Date()).getTime(),...t,...stamp(when||new Date())},p=bal(t.acc);S.tx.push(x);lg(ACT[t.type],x,p,bal(t.acc));return x}
const nextD=(d,e)=>{const n=new Date(d);e=='weekly'?n.setDate(n.getDate()+7):n.setMonth(n.getMonth()+1);return n};
function runRec(){let n=0;S.rec.forEach(r=>{while(r.next<=Date.now()&&n<500){add({...r.t,desc:(r.t.desc||'')+' (recurring)'},new Date(r.next));r.next=nextD(r.next,r.every).getTime();n++}})}
// ---- chart (inline SVG, no libraries, works offline)
function chart(g){const W=Math.max(320,g.reduce((s,o)=>s+o.b.length*26+16,10)),m=Math.max(1,...g.flatMap(o=>o.b.map(y=>Math.abs(y.v))));let s='',x=10;
g.forEach(o=>{const x0=x;o.b.forEach(y=>{const h=Math.abs(y.v)/m*140;s+=`<rect x="${x}" y="${160-h}" width="22" height="${Math.max(h,1)}" rx="3" fill="${y.v<0?'var(--r)':y.c}" data-l="${esc(o.n+' · '+y.l+': '+f(y.v,y.cur))}" onclick="$('#tip').textContent=this.dataset.l"><title>${esc(y.l)}: ${f(y.v,y.cur)}</title></rect>`;x+=26});
s+=`<text x="${(x0+x-4)/2}" y="178" font-size="10" text-anchor="middle" fill="var(--m)">${esc(o.n.slice(0,11))}</text>`;x+=16});
return`<div class="sc"><svg width="${W}" height="190">${s}</svg></div>`}
function ieChart(){const k=t=>{const d=new Date(t.ts),y=d.getFullYear();return per=='year'?''+y:per=='quarter'?y+'-Q'+(Math.floor(d.getMonth()/3)+1):y+'-'+String(d.getMonth()+1).padStart(2,'0')},B={};
S.tx.filter(t=>!t.del&&(t.type=='income'||t.type=='expense')).forEach(t=>{const b=B[k(t)]??={i:0,e:0};t.type=='income'?b.i+=t.amt:b.e+=t.amt});
const g=Object.keys(B).sort().slice(-12).map(n=>({n,b:[{v:B[n].i,c:'var(--g)',l:'Income'},{v:B[n].e,c:'#f59e0b',l:'Expenses'}]}));return g.length?chart(g):'<p class="m">No income/expense data yet.</p>'}
// ---- views
const opts=(a,s)=>a.map(([v,l])=>`<option value="${esc(v)}"${v==s?' selected':''}>${esc(l)}</option>`).join('');
const catList=(k,type)=>{const t=totals(),s=pStart(),M={};S.tx.filter(x=>!x.del&&x.type==type&&x.ts>=s).forEach(x=>M[x.cat]=(M[x.cat]||0)+x.amt);const mx=Math.max(1,...Object.values(M));
return Object.entries(M).sort((a,b)=>b[1]-a[1]).map(([c,v])=>`<div class="row" style="display:block"><div class="f" style="justify-content:space-between"><span>${esc(c)}</span><b style="flex:0 0 auto">${f(v)}</b></div><div class="bar" style="width:${v/mx*100}%"></div></div>`).join('')||'<p class="m">Nothing recorded in this period.</p>'};
function dash(){const t=totals(),act=S.acc.filter(x=>!x.arch&&(cType=='all'||(cType=='inv'?x.inv:!x.inv)));
const items=act.map(x=>({n:x.name,b:[{v:x.inv?t.a[x.id].mv:t.a[x.id].bal,c:x.inv?'var(--inv)':'var(--a)',l:x.type+(x.inv?' (investment)':''),cur:x.cur}]}));
const C=(k,v,cl='')=>`<div class="card"><div class="k">${k}</div><div class="v ${cl}">${f(v)}</div></div>`;
return`<div class="f"><select onchange="per=this.value;render()">${opts([['month','This month'],['quarter','This quarter'],['year','This year']],per)}</select></div><br>
<div class="grid">${C('Cash & savings',t.cash)}${C('Investments',t.inv)}${C('Income',t.inc,'pos')}${C('Expenses',t.exp,'neg')}${C('Net worth',t.nw)}</div>
<div class="card"><h3>Financial summary</h3>${[['Total assets',t.assets],['Total savings (cash)',t.cash],['Total investments',t.inv],['Invested capital',t.cap],['Unrealized gain/loss',t.unreal],['Realized gain/loss',t.real],['Liabilities',t.liab],['Total income',t.inc],['Total expenses',t.exp],['Net cash flow',t.inc-t.exp],['Net worth',t.nw]].map(([k,v])=>`<div class="row"><span>${k}</span><b>${f(v)}</b></div>`).join('')}<div class="m">Investment return: ${t.cap?((t.unreal/t.cap)*100).toFixed(2)+'%':'—'}</div></div>
<div class="card"><h3>All accounts</h3><select onchange="cType=this.value;render()">${opts([['all','All accounts'],['cash','Cash / savings only'],['inv','Investments only']],cType)}</select>${items.length?chart(items):'<p class="m">Create an account to begin.</p>'}<div id="tip" class="m">Tap a bar for exact amount. <span style="color:var(--a)">■</span> cash <span style="color:var(--inv)">■</span> investment</div></div>
<div class="card"><h3>Income vs expenses</h3>${ieChart()}</div>
<div class="card"><h3>Expenses by category</h3>${catList('exp','expense')}</div><div class="card"><h3>Income by category</h3>${catList('inc','income')}</div>`}
function accs(){const t=totals();return`<div class="card"><h3>New account</h3><input id="an" placeholder="Account name"><div class="f"><select id="at"><optgroup label="Cash & savings">${opts(TYPES.map(x=>[x,x]))}</optgroup><optgroup label="Investments">${opts(S.cats.inv.map(x=>[x,x]))}</optgroup></select><input id="ac" placeholder="Currency" value="${S.cur}" maxlength="3"></div><input id="ao" type="number" step="any" placeholder="Opening balance / initial capital"><button class="p" onclick="mk()">Create account</button></div>
<div class="card"><h3>Accounts</h3>${S.acc.map(x=>{const c=t.a[x.id];return`<div class="row" style="${x.arch?'opacity:.5':''}"><div><b>${esc(x.name)}</b> <span class="m">${esc(x.type)}${x.arch?' · archived':''}</span><div class="m">${x.inv?`Capital ${f(c.cap,x.cur)} · Gain ${f(c.mv-c.cap,x.cur)} · Realized ${f(c.real,x.cur)}`:''}</div></div><div style="text-align:right"><b style="color:${x.inv?'var(--inv)':'inherit'}">${f(x.inv?c.mv:c.bal,x.cur)}</b><div class="f" style="justify-content:flex-end;margin-top:4px"><button onclick="fAcc='${x.id}';go('hist')">History</button><button onclick="ren('${x.id}')">Rename</button><button onclick="arch('${x.id}')">${x.arch?'Restore':'Archive'}</button></div></div></div>`}).join('')||'<p class="m">No accounts yet.</p>'}<p class="m">Combined active balance (cash/savings): <b>${f(t.cash)}</b></p></div>`}
function mk(){const n=$('#an').value.trim(),o=parseFloat($('#ao').value||0),type=$('#at').value;if(!n||isNaN(o))return toast('Name and a valid balance are required');
const x={id:uid(),name:n,type,cur:($('#ac').value||S.cur).toUpperCase(),open:o,inv:S.cats.inv.includes(type),arch:0};S.acc.push(x);lg('Account created',{id:x.id,acc:x.id,amt:o,cat:type,desc:'Opening balance'},0,o);save()}
function ren(id){const x=S.acc.find(a=>a.id==id),n=prompt('New name',x.name);if(!n)return;const p=bal(id),o=x.name;x.name=n.trim();lg('Account edited',{id,acc:id,amt:0,cat:x.type,desc:`Renamed "${o}" to "${x.name}"`},p,p);save()}
function arch(id){const x=S.acc.find(a=>a.id==id);if(!x.arch&&!confirm('Archive this account? It will be excluded from totals; history is kept.'))return;x.arch=x.arch?0:1;const p=bal(id);lg('Account edited',{id,acc:id,amt:0,cat:x.type,desc:x.arch?'Archived':'Restored'},p,p);save()}
function addV(){const cash=S.acc.filter(a=>!a.arch&&!a.inv),inv=S.acc.filter(a=>!a.arch&&a.inv),two=['transfer','contrib','divest'].includes(ft),cats=ft=='expense'?S.cats.exp:ft=='income'?S.cats.inc:null;
const from=ft=='divest'||ft=='value'?inv:cash,to=ft=='contrib'?inv:cash,m=a=>a.map(x=>[x.id,`${x.name} (${f(bal(x.id),x.cur)})`]);
return`<div class="card"><h3>Add record</h3><select onchange="ft=this.value;render()">${opts(Object.entries(TT),ft)}</select>
<label class="m">${two?'From':'Account'}</label><select id="fa">${opts(m(from))}</select>${two?`<label class="m">To</label><select id="fto">${opts(m(to))}</select>`:''}
${cats?`<label class="m">Category</label><select id="fc">${opts(cats.map(x=>[x,x]))}</select>`:''}
<input id="fm" type="number" step="any" min="0" placeholder="${ft=='value'?'Current market value':'Amount'}"><input id="fd" placeholder="Description / notes">
${cats?`<label class="m">Repeat</label><select id="fr">${opts([['none','Does not repeat'],['weekly','Weekly'],['monthly','Monthly']])}</select>`:''}
<button class="p" onclick="sub()">Save</button><p class="m">Time is recorded from this device automatically. Transfers and investment moves are never counted as income or expense.</p></div>`}
function sub(){const g=i=>$('#'+i)?.value,m=parseFloat(g('fm'));if(!(m>0||(ft=='value'&&m>=0)))return toast('Enter a valid amount');if(!g('fa'))return toast('Create/select an account first');
const t={type:ft,acc:g('fa'),amt:m,desc:g('fd')||''};t.cat=g('fc')||{transfer:'Transfer',contrib:'Investment',divest:'Investment',value:'Valuation',deposit:'Deposit',withdraw:'Withdrawal'}[ft];
if($('#fto')){t.to=g('fto');if(!t.to||t.to==t.acc)return toast('Choose two different accounts')}
if(['expense','withdraw','transfer','contrib'].includes(ft)&&bal(t.acc)<m&&!confirm('This exceeds the account balance. Continue?'))return;
const r=g('fr');if(r&&r!='none')S.rec.push({t:{...t},every:r,next:nextD(new Date(),r).getTime()});add(t);toast('Saved');save()}
const plus=['income','deposit'],minus=['expense','withdraw'];
function rows(){return S.tx.filter(t=>!t.del&&(!fAcc||t.acc==fAcc||t.to==fAcc)&&(!fCat||t.cat==fCat)&&(!fFrom||t.iso.slice(0,10)>=fFrom)&&(!fTo||t.iso.slice(0,10)<=fTo)&&(!q||JSON.stringify([t.desc,t.cat,t.amt,name(t.acc),name(t.to)]).toLowerCase().includes(q))).sort((a,b)=>b.ts-a.ts)}
function drawHist(){$('#hl').innerHTML=rows().map(t=>`<div class="row"><div><b>${esc(t.cat)}</b> <span class="m">${TT[t.type]}</span><div class="m">${esc(name(t.acc))}${t.to?' → '+esc(name(t.to)):''} · ${t.date}, ${t.time}</div><div class="m">${esc(t.desc)}</div></div><div style="text-align:right"><b class="${plus.includes(t.type)?'pos':minus.includes(t.type)?'neg':''}">${plus.includes(t.type)?'+':minus.includes(t.type)?'−':''}${f(t.amt)}</b><div class="f" style="margin-top:4px"><button onclick="edit('${t.id}')">Edit</button><button class="d" onclick="del('${t.id}')">Delete</button></div></div></div>`).join('')||'<p class="m">No matching transactions.</p>'}
function hist(){setTimeout(drawHist);const cats=[...new Set([...S.cats.exp,...S.cats.inc,'Transfer','Investment','Valuation','Deposit','Withdrawal'])];
return`<div class="card"><div class="f"><select onchange="fAcc=this.value;render()">${opts([['','All accounts'],...S.acc.map(a=>[a.id,a.name])],fAcc)}</select><select onchange="fCat=this.value;render()">${opts([['','All categories'],...cats.map(c=>[c,c])],fCat)}</select><input type="date" value="${fFrom}" onchange="fFrom=this.value;render()"><input type="date" value="${fTo}" onchange="fTo=this.value;render()"></div><input placeholder="Search…" value="${esc(q)}" oninput="q=this.value.toLowerCase();drawHist()"><div id="hl"></div></div>`}
function edit(id){const x=S.tx.find(t=>t.id==id),a=prompt('Amount',x.amt);if(a==null)return;const n=parseFloat(a);if(!(n>=0))return toast('Invalid amount');const d=prompt('Description',x.desc||''),p=bal(x.acc);x.amt=n;if(d!=null)x.desc=d;lg('Transaction edited',x,p,bal(x.acc));save()}
function del(id){const x=S.tx.find(t=>t.id==id);if(!confirm('Delete this transaction? Balances will be recalculated and an audit entry kept.'))return;const p=bal(x.acc);x.del=1;lg('Transaction deleted',x,p,bal(x.acc));save()}
function drawLog(){$('#ll').innerHTML=S.log.filter(l=>(!lAct||l.action==lAct)&&(!lq||JSON.stringify(l).toLowerCase().includes(lq))).slice().reverse().map(l=>`<div class="row" style="display:block"><b>${l.action}</b> · ${esc(l.cat)} · ${esc(l.acc)}<div class="m">ID ${l.id} · ${l.date} · ${l.time} · ${esc(l.tz)}</div><div class="m">Amount ${f(l.amt)} · Previous ${f(l.prev)} → Updated ${f(l.next)}</div><div class="m">${esc(l.desc)}</div></div>`).join('')||'<p class="m">No log entries.</p>'}
function logV(){setTimeout(drawLog);return`<div class="card"><div class="f"><select onchange="lAct=this.value;drawLog()">${opts([['','All actions'],...[...new Set(Object.values(ACT).concat(['Account created','Account edited','Transaction edited','Transaction deleted','Data exported','Data restored']))].map(a=>[a,a])],lAct)}</select><input placeholder="Search log…" oninput="lq=this.value.toLowerCase();drawLog()"></div><div id="ll"></div></div>`}
function more(){return`<div class="card"><h3>Settings</h3><button onclick="theme()">Toggle light/dark</button> <input id="cur" value="${S.cur}" maxlength="3" style="width:90px" onchange="S.cur=this.value.toUpperCase()||'PHP';save()"> <span class="m">default currency for totals</span></div>
<div class="card"><h3>Categories & liabilities</h3><div class="f"><button onclick="addCat('exp')">+ Expense category</button><button onclick="addCat('inc')">+ Income category</button><button onclick="addCat('inv')">+ Investment category</button><button onclick="addLiab()">+ Liability</button></div>${S.liab.map((l,i)=>`<div class="row"><span>${esc(l.name)}</span><span>${f(l.amt)} <button class="d" onclick="S.liab.splice(${i},1);save()">✕</button></span></div>`).join('')}</div>
<div class="card"><h3>Backup & export</h3><div class="f"><button class="p" onclick="backup()">Download JSON backup</button><button onclick="$('#imp').click()">Restore backup</button><button onclick="csv()">Export CSV (Excel)</button></div><input type="file" id="imp" accept=".json" hidden onchange="restore(this.files[0])"><p class="m">Data stays on this device (IndexedDB). Nothing is sent anywhere. CSV exports use the date filters on the History tab.</p></div>`}
function addCat(k){const n=prompt('Category name');if(n&&n.trim()&&!S.cats[k].includes(n.trim())){S.cats[k].push(n.trim());save()}}
function addLiab(){const n=prompt('Liability name (e.g. Loan)'),a=parseFloat(prompt('Amount owed'));if(n&&a>=0){S.liab.push({name:n,amt:a});save()}}
function dl(n,c,t){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([c],{type:t}));a.download=n;a.click()}
function backup(){dl(`wealth-backup-${stamp().iso.slice(0,10)}.json`,JSON.stringify({v:1,S}),'application/json');lg('Data exported',{id:uid(),acc:'',amt:0,cat:'Backup',desc:'JSON backup'},0,0);save()}
function csv(){const r=rows(),e=v=>'"'+String(v??'').replace(/"/g,'""')+'"';dl('transactions.csv','\ufeffDate,Time,Time zone,ISO,Type,Category,Account,To,Amount,Description\n'+r.map(t=>[t.date,t.time,t.tz,t.iso,TT[t.type],t.cat,name(t.acc),t.to?name(t.to):'',t.amt,t.desc].map(e).join(',')).join('\n'),'text/csv');lg('Data exported',{id:uid(),acc:'',amt:0,cat:'Report',desc:`CSV (${r.length} rows)`},0,0);save()}
function restore(file){if(!file)return;const r=new FileReader();r.onload=()=>{try{const d=JSON.parse(r.result).S;if(!d||!['acc','tx','log'].every(k=>Array.isArray(d[k]))||!d.cats||!d.acc.every(a=>a.id&&a.name&&!isNaN(a.open))||!d.tx.every(t=>t.id&&t.type&&t.amt>=0&&t.acc))throw 0;
if(!confirm('Replace ALL current data with this backup? Download a backup first if unsure.'))return;S={...DEF,...d,rec:d.rec||[],liab:d.liab||[]};lg('Data restored',{id:uid(),acc:'',amt:0,cat:'Backup',desc:`${d.acc.length} accounts, ${d.tx.length} transactions`},0,0);save()}catch(e){toast('Invalid backup file')}};r.readAsText(file)}
function theme(){S.theme=document.documentElement.dataset.t=='dark'?'light':'dark';save()}
const TABS=[['dash','Dashboard'],['acc','Accounts'],['add','Add'],['hist','History'],['log','Log'],['more','More']],V={dash,acc:accs,add:addV,hist,log:logV,more};
const go=t=>{tab=t;render()};
function render(){document.documentElement.dataset.t=S.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');
$('#nav').innerHTML=TABS.map(([k,l])=>`<button class="${k==tab?'on':''}" onclick="go('${k}')">${l}</button>`).join('');$('#app').innerHTML=V[tab]()}
(async()=>{db=await idb();S=Object.assign(structuredClone(DEF),await load()||{});runRec();await save();if('serviceWorker'in navigator)navigator.serviceWorker.register('service-worker.js').catch(()=>{})})();
