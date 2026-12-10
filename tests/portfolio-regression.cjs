const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
test('signing configuration is external and B2B remains disabled', () => {
  const config = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
  assert.equal(config.env.ENABLE_B2B_ADMIN, 'false');
  assert.equal(config.env.ENABLE_B2B_INSTITUTES, 'false');
  assert.equal(Object.hasOwn(config.env, 'INSTITUTES_JWT_SECRET'), false);
});
test('operator helper is outside the static web root', () => {
  assert.equal(fs.existsSync('public/scripts/bootstrap-creator.js'), false);
  assert.equal(fs.existsSync('scripts/bootstrap-creator.js'), true);
  assert.equal(fs.existsSync(path.resolve('scripts', '../lib/_supabase.js')), true);
});
test('serverless source parses without contacting services', () => {
  for (const dir of ['api', 'lib']) {
    for (const entry of fs.readdirSync(dir)) {
      if (!entry.endsWith('.js')) continue;
      new Function(fs.readFileSync(path.join(dir, entry), 'utf8'));
    }
  }
});

const vm = require('node:vm');
const crypto = require('node:crypto');
const {OAuth2Client} = require('google-auth-library');
const TOKEN_A='00000000-0000-4000-8000-000000000001';
const TOKEN_B='00000000-0000-4000-8000-000000000002';
const {privateKey,publicKey}=crypto.generateKeyPairSync('rsa',{modulusLength:2048});
const publicPem=publicKey.export({type:'spki',format:'pem'});
class OfflineGoogleClient extends OAuth2Client {
  async getFederatedSignonCertsAsync(){return {certs:{'synthetic-key':publicPem},format:'PEM'};}
}
function signedIdentity(extra={},badSignature=false){
 const now=Math.floor(Date.now()/1000);
 const data={iss:'https://accounts.google.com',aud:'portfolio-test-client',sub:'synthetic-a',email:'candidate-a@example.invalid',email_verified:true,iat:now-10,exp:now+300,...extra};
 const encoded=[{alg:'RS256',kid:'synthetic-key'},data].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.');
 const signature=badSignature?Buffer.from('invalid'):crypto.sign('RSA-SHA256',Buffer.from(encoded),privateKey);
 return encoded+'.'+signature.toString('base64url');
}
function database(){
 const db={users:[{id:'user-a',google_id:'synthetic-a',email:'candidate-a@example.invalid',token:TOKEN_A,payment_id:'synthetic-payment',profile_complete:true},{id:'user-b',google_id:'synthetic-b',email:'candidate-b@example.invalid',token:TOKEN_B}],applications:[{id:'app-a',user_id:'user-a',company:'Synthetic A',role:'PM'},{id:'app-b',user_id:'user-b',company:'Synthetic B',role:'PM'}],writes:[]};
 db.from=table=>{
   const q={filters:[],op:'read',payload:null,
    select(){return this;},eq(key,value){this.filters.push([key,value]);return this;},
    order(){return this;},update(data){this.op='update';this.payload=data;return this;},
    insert(data){this.op='insert';this.payload=data;return this;},
    upsert(data){this.op='upsert';this.payload=data;return this;},
    async maybeSingle(){return this.execute();},async single(){return this.execute();},
    then(resolve,reject){return Promise.resolve(this.execute()).then(resolve,reject);},
    execute(){
      let rows=db[table]||[];
      let found=rows.find(row=>this.filters.every(([key,value])=>row[key]===value));
      if(this.op==='read')return {data:found||null,error:null};
      db.writes.push({table,op:this.op,filters:this.filters,payload:this.payload});
      if(this.op==='insert'){
       if(rows.some(x=>x.id===this.payload.id))return {data:null,error:{code:'23505',message:'duplicate'}};
       rows.push({...this.payload});return {data:rows.at(-1),error:null};
      }
      if(this.op==='update'){if(found)Object.assign(found,this.payload);return {data:found||null,error:null};}
      if(this.op==='upsert'){
        found=rows.find(x=>x.google_id===this.payload.google_id);if(found)Object.assign(found,this.payload);else rows.push(this.payload);
        return {data:found||this.payload,error:null};
      }
    }
   };return q;
 };return db;
}
function moduleLoader(db,env={}){
 const cache={};
 const environment={ENABLE_B2C_CORE:'true',GOOGLE_CLIENT_ID:'portfolio-test-client',SUPABASE_URL:'https://example.invalid',SUPABASE_SERVICE_ROLE_KEY:'synthetic-only',...env};
 function load(file){
  file=path.resolve(file);if(cache[file])return cache[file].exports;
  const mod={exports:{}};cache[file]=mod;
  const importer=name=>{
   if(name==='google-auth-library')return {OAuth2Client:OfflineGoogleClient};
   if(name==='razorpay')return class {constructor(){throw Error('Live payments forbidden');}};
   if(name.startsWith('.')){
    const target=path.resolve(path.dirname(file),name);
    if(target.endsWith('/lib/_supabase.js')||target.endsWith('/lib/_supabase'))return {supabaseAdmin:db};
    return load(target.endsWith('.js')?target:target+'.js');
   }
   return require(name);
  };
  const sandbox={console,Date,setTimeout,clearTimeout,fetch(){throw Error('External network forbidden');}};
  sandbox.global=sandbox;
  const run=vm.runInNewContext('(function(require,module,exports,process,Buffer){'+fs.readFileSync(file,'utf8')+'\n})',sandbox);
  run(importer,mod,mod.exports,{env:environment},Buffer);return mod.exports;
 }return load;
}
async function call(handler,req){
 let status=200,payload;
 const res={status(value){status=value;return this;},json(value){payload=value;return this;}};
 await handler({headers:{},query:{},...req},res);return {status,payload};
}
test('Google subject alone cannot authenticate and missing query is handled',async()=>{
 const db=database(),load=moduleLoader(db);
 const result=await load('lib/_users.js').findUserFromRequest({headers:{},query:{google_id:'synthetic-a'}});
 assert.equal(result.status,401);assert.equal(db.writes.length,0);
 assert.equal((await load('lib/_users.js').findUserFromRequest({body:{token:TOKEN_A}})).user.id,'user-a');
});
test('opaque sessions reject conflicting, malformed and cross-account hints',async()=>{
 const load=moduleLoader(database()),helper=load('lib/_users.js').findUserFromRequest;
 assert.equal((await helper({headers:{authorization:'Bearer '+TOKEN_A},query:{token:TOKEN_B}})).status,401);
 assert.equal((await helper({headers:{},query:{token:'invalid,google_id.eq.synthetic-a'}})).status,401);
 assert.equal((await helper({headers:{authorization:'Bearer '+TOKEN_A},query:{google_id:'synthetic-b'}})).status,403);
});
test('real Google verifier accepts locally signed synthetic identity without network',async()=>{
 const helper=moduleLoader(database())('lib/_identity.js').getProfileIdentity;
 assert.equal((await helper({headers:{'x-google-id-token':signedIdentity()},query:{}})).identity.google_id,'synthetic-a');
});
test('Google verifier rejects wrong audience, issuer, expiry, signature and unverified email',async()=>{
 const helper=moduleLoader(database())('lib/_identity.js').getProfileIdentity;
 for(const payload of [{aud:'different-client'},{iss:'https://example.invalid'},{exp:Math.floor(Date.now()/1000)-900},{email_verified:false}]){
  assert.equal((await helper({headers:{'x-google-id-token':signedIdentity(payload)},query:{}})).status,401);
 }
 assert.equal((await helper({headers:{'x-google-id-token':signedIdentity({},true)},query:{}})).status,401);
});
test('profile endpoint denies unauthenticated lookup and cross-account access',async()=>{
 const load=moduleLoader(database()),handler=load('api/get-user.js');
 assert.equal((await call(handler,{method:'GET',query:{google_id:'synthetic-a'}})).status,401);
 assert.equal((await call(handler,{method:'GET',headers:{authorization:'Bearer '+TOKEN_A},query:{google_id:'synthetic-b'}})).status,403);
 assert.equal((await call(handler,{method:'GET',headers:{'x-google-id-token':signedIdentity()},query:{google_id:'synthetic-a'}})).payload.found,true);
});
test('profile writes reject forged identity and permit authenticated onboarding update',async()=>{
 const db=database(),handler=moduleLoader(db)('api/create-user.js');
 assert.equal((await call(handler,{method:'POST',body:{google_id:'synthetic-a',email:'candidate-a@example.invalid'}})).status,401);
 assert.equal((await call(handler,{method:'POST',headers:{authorization:'Bearer '+TOKEN_A},body:{google_id:'synthetic-b',email:'candidate-b@example.invalid'}})).status,403);
 assert.equal(db.writes.length,0);
 const good=await call(handler,{method:'POST',headers:{authorization:'Bearer '+TOKEN_A},body:{google_id:'synthetic-a',email:'candidate-a@example.invalid',name:'Synthetic Candidate',profile_complete:true}});
 assert.equal(good.status,200);assert.equal(good.payload.token,TOKEN_A);
 assert.equal(db.users[0].name,'Synthetic Candidate');assert.equal(db.users[1].name,undefined);
});
test('application write cannot overwrite another owner and own update remains scoped',async()=>{
 const db=database(),handler=moduleLoader(db)('api/applications.js');
 const denied=await call(handler,{method:'POST',headers:{authorization:'Bearer '+TOKEN_A},body:{application:{id:'app-b',company:'Attempted overwrite',role:'PM'}}});
 assert.equal(denied.status,403);assert.equal(db.writes.length,0);
 const own=await call(handler,{method:'POST',headers:{authorization:'Bearer '+TOKEN_A},body:{application:{id:'app-a',company:'Synthetic update',role:'PM'}}});
 assert.equal(own.status,200);
 assert.ok(db.writes[0].filters.some(([key,val])=>key==='user_id'&&val==='user-a'));
 assert.equal(db.applications[1].company,'Synthetic B');
});
test('new application is inserted rather than unrestricted upsert',async()=>{
 const db=database(),handler=moduleLoader(db)('api/applications.js');
 const result=await call(handler,{method:'POST',headers:{authorization:'Bearer '+TOKEN_A},body:{application:{id:'app-new',company:'New synthetic',role:'PM'}}});
 assert.equal(result.status,200);assert.equal(db.writes[0].op,'insert');assert.equal(db.writes[0].payload.user_id,'user-a');
});
test('Gmail fails closed by default while state and push controls await review',()=>{
 const flags=moduleLoader(database())('lib/_feature_flags.js');assert.equal(flags.isB2CGmailEnabled(),false);
 assert.equal(JSON.parse(fs.readFileSync('vercel.json','utf8')).env.ENABLE_B2C_GMAIL,'false');
});

test('administrator signing key cannot fall back to or reuse institution material',()=>{
 const helper=moduleLoader(database(),{INSTITUTES_JWT_SECRET:'synthetic-institution'})('b2b-disabled-api/_admin_auth.js');
 assert.equal(helper.getAdminJwtSecret(),null);
 const reused=moduleLoader(database(),{INSTITUTES_JWT_SECRET:'synthetic-institution',ADMIN_JWT_SECRET:'synthetic-institution'})('b2b-disabled-api/_admin_auth.js');
 assert.equal(reused.getAdminJwtSecret(),null);
 const separate=moduleLoader(database(),{INSTITUTES_JWT_SECRET:'synthetic-institution',ADMIN_JWT_SECRET:'separate-synthetic-admin'})('b2b-disabled-api/_admin_auth.js');
 assert.equal(separate.getAdminJwtSecret(),'separate-synthetic-admin');
});
test('new verified account receives an opaque token and cannot claim a different identity',async()=>{
 const db=database(),handler=moduleLoader(db)('api/create-user.js');
 const auth={'x-google-id-token':signedIdentity({sub:'synthetic-new',email:'new@example.invalid'})};
 const denied=await call(handler,{method:'POST',headers:auth,body:{google_id:'synthetic-b',email:'candidate-b@example.invalid',allow_payment_pending:true}});
 assert.equal(denied.status,403);assert.equal(db.writes.length,0);
 const good=await call(handler,{method:'POST',headers:auth,body:{name:'Synthetic New',allow_payment_pending:true,profile_complete:true}});
 assert.equal(good.status,200);assert.match(good.payload.token,/^[0-9a-f-]{36}$/i);
 const row=db.users.find(x=>x.google_id==='synthetic-new');
 assert.equal(row.email,'new@example.invalid');assert.equal(row.profile_complete,false);
 assert.equal(db.users[1].name,undefined);
});
test('resume endpoint rejects unauthenticated multipart request before reading its body',async()=>{
 const handler=moduleLoader(database())('api/parse-resume.js');
 const result=await call(handler,{method:'POST',headers:{'content-type':'multipart/form-data; boundary=synthetic'},pipe(){throw Error('Unauthenticated body must not be read');}});
 assert.equal(result.status,401);
});

test('isolated browser preserves signup, onboarding requests and account boundaries',{skip:process.env.RUN_PORTFOLIO_BROWSER!=='1'},async()=>{
 const http=require('node:http');
 const {chromium}=require('playwright');
 const db=database();db.users[0].profile_complete=false;
 const loadModule=moduleLoader(db);
 const handlers={'/api/get-user':loadModule('api/get-user.js'),'/api/create-user':loadModule('api/create-user.js'),'/api/applications':loadModule('api/applications.js')};
 const server=http.createServer(async(req,res)=>{
  try{
   const url=new URL(req.url,'http://localhost');
   if(handlers[url.pathname]){
    let raw='';for await(const chunk of req)raw+=chunk;
    req.query=Object.fromEntries(url.searchParams);
    req.body=raw?JSON.parse(raw):{};
    res.status=function(code){this.statusCode=code;return this;};
    res.json=function(body){this.setHeader('Content-Type','application/json');this.end(JSON.stringify(body));return this;};
    return await handlers[url.pathname](req,res);
   }
   const resolved=path.resolve('public','.'+decodeURIComponent(url.pathname));
   if(!resolved.startsWith(path.resolve('public')+path.sep)||!fs.existsSync(resolved)||!fs.statSync(resolved).isFile()){res.writeHead(404).end();return;}
   const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.json':'application/json'};
   res.setHeader('Content-Type',types[path.extname(resolved)]||'application/octet-stream');
   res.end(fs.readFileSync(resolved));
  }catch(error){res.writeHead(500,{'Content-Type':'application/json'}).end(JSON.stringify({error:'synthetic_test_server'}));}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext();
  await context.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(origin+'/signup.html');
  await page.evaluate(credential=>window.handleGoogleCredential({credential}),signedIdentity());
  await page.waitForURL('**/onboarding.html?**');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('jobsprint_profile')||'{}').token);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('jobsprint_profile')).token),TOKEN_A);
  const saved=await page.evaluate(async()=>await apiJson('/api/create-user',{method:'POST',body:JSON.stringify({name:'Browser Synthetic Candidate',profile_complete:false})}));
  assert.equal(saved.success,true);assert.equal(db.users[0].name,'Browser Synthetic Candidate');
  const forbidden=await page.evaluate(async()=>{try{await apiJson('/api/create-user',{method:'POST',body:JSON.stringify({google_id:'synthetic-b',name:'Wrong owner'})});return false;}catch(e){return e.message==='identity_mismatch';}});
  assert.equal(forbidden,true);assert.equal(db.users[1].name,undefined);
  await page.evaluate(expired=>sessionStorage.setItem('jobsprint_google_id_token',expired),signedIdentity({exp:Math.floor(Date.now()/1000)-3600}));
  const resumed=await page.evaluate(async()=>await apiJson('/api/get-user?google_id=synthetic-a'));
  assert.equal(resumed.found,true);
  assert.equal(await page.evaluate(()=>sessionStorage.getItem('jobsprint_google_id_token')),null);
  const denied=await context.request.get(origin+'/api/get-user?google_id=synthetic-b');
  assert.equal(denied.status(),401);
  assert.deepEqual(errors,[]);
  console.log('PORTFOLIO_BROWSER_RESULT='+JSON.stringify({checks:['existing-user Google sign-in to onboarding','verified onboarding request','cross-account profile denial','expired Google cache falls back to valid session','subject-only HTTP denial'],externalServices:'blocked',data:'synthetic in-memory only'}));
 }finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
});

test('installed production SDKs and document parser support synthetic input',async()=>{
 const {createClient}=require('@supabase/supabase-js');
 const client=createClient('http://127.0.0.1:9','synthetic-only',{auth:{persistSession:false,autoRefreshToken:false}});
 assert.equal(typeof client.from,'function');assert.equal(typeof require('razorpay'),'function');
 const zip=new(require('jszip'))();
 zip.file('[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
 zip.file('_rels/.rels','<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
 zip.file('word/document.xml','<?xml version="1.0"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Synthetic resume only</w:t></w:r></w:p></w:body></w:document>');
 const result=await require('mammoth').extractRawText({buffer:await zip.generateAsync({type:'nodebuffer'})});
 assert.equal(result.value.trim(),'Synthetic resume only');
});
