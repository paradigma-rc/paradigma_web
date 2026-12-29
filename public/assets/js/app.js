import {createClient} from '@supabase/supabase-js';
import {content} from '../../../scripts/content.mjs';
const config=__APP_CONFIG__;
const lang=document.documentElement.lang==='en'?'en':'ar';
const t=content[lang];
const page=document.body.dataset.page;
const runtimeBase=config.base||((location.pathname==='/paradigma_web'||location.pathname.startsWith('/paradigma_web/'))?'/paradigma_web':'');
const path=p=>runtimeBase+'/'+(lang==='en'?'en/':'')+(p?p+'/':'');
const $=(sel,root=document)=>root.querySelector(sel);
let db=null;
if(config.url && config.key){
 db=createClient(config.url,config.key,{auth:{flowType:'pkce',detectSessionInUrl:true,autoRefreshToken:true,persistSession:true,storage:{getItem:k=>(k.endsWith('-code-verifier')?localStorage:sessionStorage).getItem(k),setItem:(k,v)=>(k.endsWith('-code-verifier')?localStorage:sessionStorage).setItem(k,v),removeItem:k=>(k.endsWith('-code-verifier')?localStorage:sessionStorage).removeItem(k)}}});
}
const menu=$('#menu-toggle');
menu?.addEventListener('click',()=>{const open=menu.getAttribute('aria-expanded')!=='true';menu.setAttribute('aria-expanded',String(open));$('#navigation').classList.toggle('open',open);});
document.addEventListener('keydown',e=>{if(e.key==='Escape' && menu?.getAttribute('aria-expanded')==='true'){menu.click();menu.focus();}});
const element=(tag,text,cls)=>{const e=document.createElement(tag);if(text!=null)e.textContent=text;if(cls)e.className=cls;return e;};
const empty=(container,msg)=>container.replaceChildren(element('p',msg,'empty'));
const local=(row,key)=>row[key+'_'+lang]||row[key+'_'+(lang==='ar'?'en':'ar')]||'';
const date=value=>{if(!value)return '';const d=new Date(value);return Number.isNaN(+d)?'':new Intl.DateTimeFormat(lang==='ar'?'ar-LB':'en-GB',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Beirut'}).format(d);};
const safeURL=value=>{try{const u=new URL(value);return u.protocol==='https:'?u.href:null}catch{return null}};
const errorText=()=>t.error;
function record(row,table){
 const card=element('article',null,'record');
 card.append(element('h3',local(row,'title')));
 if(table==='events') card.append(element('small',date(row.starts_at)+' · '+(row.mode==='online'?t.onlineLabel:t.onsite)));
 if(table==='news' && row.created_at)card.append(element('small',date(row.created_at)));
 if(table==='research' && row.author)card.append(element('small',row.author));
 if(local(row,'summary')) card.append(element('p',local(row,'summary')));
 if(table==='research' && safeURL(row.document_url)){const a=element('a',t.download,'text-link');a.href=safeURL(row.document_url);a.target='_blank';a.rel='noopener noreferrer';card.append(a);}
 if(table==='events' && Date.parse(row.starts_at)>Date.now()){
   const b=element('button',t.book,'button primary');b.type='button';const status=element('p','');status.setAttribute('role','status');
   b.addEventListener('click',async()=>{b.disabled=true;try{const {data:{user}}=await db.auth.getUser();if(!user){location.assign(path('account'));return;}const {error}=await db.rpc('book_event',{event_id_input:row.id});if(error)throw error;status.textContent=t.success;}catch{status.textContent=t.error;b.disabled=false;}});card.append(b,status);
 }
 return card;
}
const emptyFor=table=>({research:t.emptyResearch,events:t.emptyEvents,news:t.emptyNews})[table];
async function loadList(container){
 const table=container.dataset.list;
 if(!db){empty(container,t.unavailable);return;}
 try{
 let q=db.from(table).select(table==='research'?'id,title_ar,title_en,summary_ar,summary_en,category,author,document_url,created_at':table==='events'?'id,title_ar,title_en,summary_ar,summary_en,starts_at,mode':'id,title_ar,title_en,summary_ar,summary_en,created_at').eq('published',true);
 if(table==='events'){q=q.gte('starts_at',new Date().toISOString()).order('starts_at');if(container.dataset.mode==='online')q=q.eq('mode','online');}
 else q=q.order('created_at',{ascending:false});
 const {data,error}=await q.limit(Number(container.dataset.limit||100));if(error)throw error;
 const rows=data||[];
 const search=$('#search'),type=$('#type');
 const render=()=>{const v=search?.value.toLocaleLowerCase().trim()||'', category=type?.value||'';const filtered=rows.filter(r=>(!category||r.category===category)&&(!v||[local(r,'title'),local(r,'summary'),r.author].filter(Boolean).join(' ').toLocaleLowerCase().includes(v)));if(filtered.length)container.replaceChildren(...filtered.map(r=>record(r,table)));else empty(container,rows.length?t.noResults:emptyFor(table));};
 if(type){const initial=new URLSearchParams(location.search).get('type');if(['research','papers','publications'].includes(initial))type.value=initial;type.addEventListener('change',render);}
 search?.addEventListener('input',render);render();
 }catch{empty(container,errorText());}
}
document.querySelectorAll('[data-list]').forEach(loadList);
async function getUser(){if(!db)return null;try{const {data,error}=await db.auth.getUser();return error?null:data.user;}catch{return null;}}
async function isAdmin(){if(!db)return false;const {data,error}=await db.rpc('is_admin');return !error&&data===true;}
function busy(form,fn){return async e=>{e.preventDefault();const b=form.querySelector('button[type=submit],button:not([type])');if(b)b.disabled=true;try{await fn(new FormData(form));}finally{if(b)b.disabled=false;}};}
async function account(){
 const form=$('#auth-form'),status=$('#auth-status'),panel=$('#auth-panel'),userPanel=$('#user-panel'),recovery=$('#recovery-panel');
 if(!db){status.textContent=t.unavailable;form.querySelectorAll('input,button').forEach(e=>e.disabled=true);document.querySelectorAll('[data-auth-mode]').forEach(e=>e.disabled=true);return;}
 let mode='signin', recoveryActive=false;
 const password=form.elements.password;
 function setMode(next){mode=next;document.querySelectorAll('[data-auth-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.authMode===mode)));password.closest('label').hidden=mode==='recover';password.required=mode!=='recover';password.autocomplete=mode==='signup'?'new-password':'current-password';form.querySelector('button[type=submit]').textContent=mode==='signup'?t.signUp:mode==='recover'?t.submit:t.signIn;status.textContent='';}
 document.querySelectorAll('[data-auth-mode]').forEach(b=>b.addEventListener('click',()=>setMode(b.dataset.authMode)));
 async function render(){if(recoveryActive)return;const user=await getUser();panel.hidden=!!user;userPanel.hidden=!user;if(!user)return;$('#user-email').textContent=user.email||'';$('#admin-link').hidden=!(await isAdmin());const [bookings,requests]=await Promise.all([db.from('bookings').select('id,status,events(title_ar,title_en,starts_at)').eq('user_id',user.id).limit(100),db.from('membership_requests').select('id,status,created_at').eq('user_id',user.id).limit(100)]);const fill=(el,r,none,fn)=>r.error?empty(el,t.error):r.data?.length?el.replaceChildren(...r.data.map(fn)):empty(el,none);fill($('#my-bookings'),bookings,t.noBookings,r=>{const c=element('article',null,'record');c.append(element('h3',r.events?local(r.events,'title'):t.bookings),element('small',r.status));return c;});fill($('#my-requests'),requests,t.noRequests,r=>{const c=element('article',null,'record');c.append(element('p',r.status),element('small',date(r.created_at)));return c;});}
 db.auth.onAuthStateChange((event)=>{if(event==='PASSWORD_RECOVERY'){recoveryActive=true;panel.hidden=true;userPanel.hidden=true;recovery.hidden=false;}});
 form.addEventListener('submit',busy(form,async data=>{status.textContent=t.loading;try{const email=String(data.get('email')),secret=String(data.get('password')||'');let result;if(mode==='recover'){result=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin+path('account')});status.textContent=t.recoverySent;}else if(mode==='signup'){result=await db.auth.signUp({email,password:secret,options:{emailRedirectTo:location.origin+path('account')}});status.textContent=t.confirm;}else{result=await db.auth.signInWithPassword({email,password:secret});status.textContent=t.success;}if(result.error)throw result.error;form.reset();await render();}catch{status.textContent=mode==='signin'?t.authError:mode==='recover'?t.recoverySent:t.error;}}));
 $('#recovery-form')?.addEventListener('submit',busy($('#recovery-form'),async data=>{const status=$('#recovery-panel .status');try{const {error}=await db.auth.updateUser({password:String(data.get('password'))});if(error)throw error;recoveryActive=false;recovery.hidden=true;await render();}catch{status.textContent=t.error;}}));
 $('#logout').addEventListener('click',async()=>{const {error}=await db.auth.signOut({scope:'local'});if(error){alert(t.error);return;}location.reload();});
 await render();
}
async function privateForm(){const form=$('#private-form'),gate=$('#login-gate'),status=$('#form-status');if(!db){status.textContent=t.unavailable;return;}const user=await getUser();if(!user)return;gate.hidden=true;form.hidden=false;form.addEventListener('submit',busy(form,async data=>{status.textContent=t.loading;try{const kind=form.dataset.kind;const payload=kind==='membership'?{user_id:user.id,reason:String(data.get('reason'))}:{user_id:user.id,subject:String(data.get('subject')),message:String(data.get('message'))};const {error}=await db.from(kind==='membership'?'membership_requests':'messages').insert(payload);if(error)throw error;status.textContent=t.success;form.reset();}catch{status.textContent=t.error;}}));}
async function admin(){const status=$('#admin-status');if(!db){status.textContent=t.unavailable;return;}if(!await getUser()||!await isAdmin()){status.textContent=t.adminDenied;return;}status.hidden=true;$('#admin-panel').hidden=false;const form=$('#admin-form'),result=$('#admin-panel .status');form.addEventListener('submit',busy(form,async data=>{try{const table=String(data.get('table'));if(!['research','news','events'].includes(table))throw Error();const payload={title_ar:String(data.get('title_ar')),title_en:String(data.get('title_en')),summary_ar:String(data.get('summary_ar')),summary_en:String(data.get('summary_en')),published:data.get('published')==='on'};if(table==='research')payload.category=data.get('category');if(table==='events'){if(!data.get('starts_at'))throw Error();payload.starts_at=new Date(String(data.get('starts_at'))).toISOString();payload.mode=data.get('mode');payload.capacity=Number(data.get('capacity')||1);}const {error}=await db.from(table).insert(payload);if(error)throw error;result.textContent=t.success;form.reset();}catch{result.textContent=t.error;}}));const list=$('#admin-requests');const {data,error}=await db.from('membership_requests').select('id,reason,status,created_at').order('created_at',{ascending:false}).limit(100);if(error){empty(list,t.error);return;}if(!data.length){empty(list,t.noRequests);return;}list.replaceChildren(...data.map(r=>{const card=element('article',null,'record');card.append(element('p',r.reason),element('small',r.status+' · '+date(r.created_at)));if(r.status==='pending')for(const s of ['approved','rejected']){const b=element('button',lang==='ar'?(s==='approved'?'قبول':'رفض'):s,'button secondary');b.addEventListener('click',async()=>{b.disabled=true;const {error}=await db.from('membership_requests').update({status:s}).eq('id',r.id);if(!error)location.reload();else{b.disabled=false;result.textContent=t.error;}});card.append(b);}return card;}));}
if(page==='account')account().catch(()=>{$('#auth-status').textContent=t.error;});
if(['membership','contact'].includes(page))privateForm().catch(()=>{$('#form-status').textContent=t.error;});
if(page==='admin')admin().catch(()=>{$('#admin-status').textContent=t.error;});
