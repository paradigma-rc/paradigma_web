// Build a GitHub Pages branch-based artifact in docs/. Source remains in public/ and scripts/.
import {cp,readFile,writeFile,rm,readdir,mkdir} from 'node:fs/promises';
import {existsSync} from 'node:fs';
import {dirname,relative,sep} from 'node:path';
import {execFileSync} from 'node:child_process';
if (existsSync('.env')) process.loadEnvFile('.env');
const release = process.env.PAGES_PUBLIC_RELEASE === 'true';
const env={...process.env};
if (!release) {
  env.SITE_URL='https://paradigma-rc.github.io';
  env.SITE_BASE_PATH='/paradigma_web';
  // A public design preview must not connect to the live database.
  env.SUPABASE_URL='';env.SUPABASE_PUBLISHABLE_KEY='';env.SUPABASE_ANON_KEY='';
} else {
  env.SITE_URL=env.SITE_URL || 'https://paradigma-rc.com';
  env.SITE_BASE_PATH=env.SITE_BASE_PATH ?? '';
}
execFileSync(process.execPath,['scripts/build.mjs'],{env,stdio:'inherit'});
const cname=release&&existsSync('docs/CNAME')?await readFile('docs/CNAME','utf8'):null;
await rm('docs',{recursive:true,force:true});await mkdir('docs',{recursive:true});await cp('dist','docs',{recursive:true});
if(cname)await writeFile('docs/CNAME',cname);
// In a root-domain release, make internal assets and navigation relative to each
// generated page. The identical static artifact can be viewed on the old GitHub
// project URL before the custom domain is configured.
if(release && env.SITE_BASE_PATH===''){
 async function portable(dir){for(const e of await readdir(dir,{withFileTypes:true})){
  const p=dir+'/'+e.name;
  if(e.isDirectory())await portable(p);
  else if(p.endsWith('.html') && p!=='docs/404.html'){
   const depth=relative('docs',dirname(p)).split(sep).filter(Boolean).length;
   const prefix=depth?'../'.repeat(depth):'./';
   const html=await readFile(p,'utf8');
   await writeFile(p,html.replace(/(href|src)="\/([^"]*)"/g,(_,attr,target)=>attr+'="'+prefix+target+'"'));
  }
 }}
 await portable('docs');
}

if(!release){
 async function mark(dir){for(const e of await readdir(dir,{withFileTypes:true})){const p=dir+'/'+e.name;if(e.isDirectory())await mark(p);else if(p.endsWith('.html'))await writeFile(p,(await readFile(p,'utf8')).replace('content="index,follow"','content="noindex,nofollow"'));}}
 await mark('docs');
}
console.log('GitHub Pages artifact generated in docs/. Review and commit the generated files.');
