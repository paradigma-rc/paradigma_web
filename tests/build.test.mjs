import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync,existsSync} from 'node:fs';
const env={...process.env,SITE_URL:'https://paradigma-rc.com',SITE_BASE_PATH:'',SUPABASE_URL:'',SUPABASE_PUBLISHABLE_KEY:'',SUPABASE_ANON_KEY:''};
test('build, bilingual HTML, canonical links and safe unconfigured mode',()=>{
 execFileSync(process.execPath,['scripts/build.mjs'],{env,stdio:'pipe'});
 for(const lang of ['', 'en/'])for(const page of ['', 'research/','events/','news/','about/','membership/','contact/','calendar/','online/','account/','admin/']){
  const p='dist/'+lang+page+'index.html';assert.ok(existsSync(p),p);const h=readFileSync(p,'utf8');
  assert.equal((h.match(/<h1>/g)||[]).length,1,p);assert.ok(h.includes('rel="canonical" href="https://paradigma-rc.com/'+lang+page+'"'),p);
  assert.ok(h.includes('lang="'+(lang?'en':'ar')+'"'),p);assert.ok(h.includes('Content-Security-Policy'),p);
  if(['account/','admin/'].includes(page))assert.ok(h.includes('noindex,nofollow'));
 }
 assert.ok(existsSync('dist/.nojekyll'));assert.ok(readFileSync('dist/sitemap.xml','utf8').includes('/en/research/'));
});
test('reject secret key at build time',()=>{
 assert.throws(()=>execFileSync(process.execPath,['scripts/build.mjs'],{env:{...env,SUPABASE_URL:'https://example.supabase.co',SUPABASE_PUBLISHABLE_KEY:'sb_secret_not-a-real-key'},stdio:'pipe'}),/secret key/i);
});
