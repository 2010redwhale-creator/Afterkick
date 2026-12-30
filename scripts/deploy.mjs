import {readFile,writeFile,rm} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';

const {CLOUDFLARE_ACCOUNT_ID: account,CLOUDFLARE_API_TOKEN: token}=process.env;
if(!account || !token) throw Error('Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN in GitHub Actions secrets.');
const config=JSON.parse(await readFile('wrangler.json','utf8'));
const db=config.d1_databases[0];
async function databases(query, body) {
  const url='https://api.cloudflare.com/client/v4/accounts/'+encodeURIComponent(account)+'/d1/database';
  const res=await fetch(url+query,{
    method:body?'POST':'GET',
    headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
    body:JSON.stringify(body)
  });
  const data=await res.json();
  if(!res.ok || !data.success) throw Error('Cloudflare D1: '+JSON.stringify(data.errors));
  return data.result;
}
const name=db.database_name;
const existing=await databases('?name='+encodeURIComponent(name));
const database=existing.find(row=>row.name===name) ?? await databases('',{name,primary_location_hint:'apac'});
if(!database.uuid) throw Error('Missing D1 database ID');
db.database_id=database.uuid;
const path='wrangler.remote.json';
function run(...args) {
  execFileSync('wrangler',[...args,'--config',path],{stdio:'inherit'});
}
try {
  await writeFile(path,JSON.stringify(config));
  run('d1','migrations','apply',db.binding,'--remote');
  run('deploy');
} finally {
  await rm(path,{force:true});
}
