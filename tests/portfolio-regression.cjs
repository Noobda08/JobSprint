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
  const run=vm.runInNewContext('(function(require,module,exports,process,Buffer){'+fs.readFileSync(file,'utf8')+'\n})',{console,Date,setTimeout,clearTimeout,fetch(){throw Error('External network forbidden');}});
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
