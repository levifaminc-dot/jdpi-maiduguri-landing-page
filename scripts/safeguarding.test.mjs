import assert from 'node:assert/strict';
import test from 'node:test';
import handler,{validateReport} from '../api/safeguarding.mjs';

const valid={concern:'A clear safeguarding concern with enough detail for review.',location:'Maiduguri',name:'',email:'',phone:'',contactPermission:'unspecified',website:''};
const request=(body,headers={})=>({method:'POST',headers:{origin:'https://jdpi.example',host:'jdpi.example','content-type':'application/json',...headers},body});
function response(){return {headers:{},statusCode:0,setHeader(key,value){this.headers[key]=value;},end(value){this.body=JSON.parse(value);}};}

test('accepts anonymous reports and rejects incomplete or invalid contact choices',()=>{
  assert.ok(validateReport(valid));
  assert.equal(validateReport({...valid,concern:'short'}),null);
  assert.equal(validateReport({...valid,contactPermission:'yes'}),null);
  assert.equal(validateReport({...valid,email:'invalid',contactPermission:'no'}),null);
  assert.ok(validateReport({...valid,email:'person@example.org',contactPermission:'yes'}));
});

test('rejects cross-origin and oversized requests before contacting mail service',async()=>{
  const crossOrigin=response();
  await handler(request(valid,{origin:'https://unrelated.example'}),crossOrigin);
  assert.equal(crossOrigin.statusCode,403);
  const tooLarge=response();
  await handler(request({...valid,concern:'A'.repeat(12001)}),tooLarge);
  assert.equal(tooLarge.statusCode,413);
});

test('does not accept a report as sent when mail integration is inactive',async()=>{
  const prior=process.env.SAFEGUARDING_MAIL_ENABLED;
  delete process.env.SAFEGUARDING_MAIL_ENABLED;
  try{
    const res=response();
    await handler(request(valid),res);
    assert.equal(res.statusCode,503);
    assert.equal(res.body.error,'reporting_unavailable');
    assert.equal(res.headers['Cache-Control'],'no-store, max-age=0');
  }finally{
    if(prior===undefined)delete process.env.SAFEGUARDING_MAIL_ENABLED;
    else process.env.SAFEGUARDING_MAIL_ENABLED=prior;
  }
});

test('sends only to the safeguarding mailbox when the restricted service is ready',async()=>{
  const names=['SAFEGUARDING_MAIL_ENABLED','SAFEGUARDING_TENANT_ID','SAFEGUARDING_CLIENT_ID','SAFEGUARDING_CLIENT_SECRET','SAFEGUARDING_SENDER'];
  const previous=Object.fromEntries(names.map(name=>[name,process.env[name]]));
  const originalFetch=globalThis.fetch;
  const calls=[];
  Object.assign(process.env,{
    SAFEGUARDING_MAIL_ENABLED:'true',
    SAFEGUARDING_TENANT_ID:'2b64e4e5-af74-4b92-baab-b3621aef964d',
    SAFEGUARDING_CLIENT_ID:'e791c5a6-57d4-439f-94da-30d0163ac06f',
    SAFEGUARDING_CLIENT_SECRET:'test-only',
    SAFEGUARDING_SENDER:'safeguarding@jdpimaiduguri.org',
  });
  globalThis.fetch=async(url,options)=>{
    calls.push({url,options});
    return calls.length===1 ? {ok:true,json:async()=>({access_token:'test-token'})} : {status:202};
  };
  try{
    const res=response();
    await handler(request(valid),res);
    assert.equal(res.statusCode,200);
    assert.equal(calls.length,2);
    assert.match(calls[1].url,/\/users\/safeguarding%40jdpimaiduguri\.org\/sendMail$/);
    const mail=JSON.parse(calls[1].options.body);
    assert.deepEqual(mail.message.toRecipients,[{emailAddress:{address:'safeguarding@jdpimaiduguri.org'}}]);
    assert.equal(mail.saveToSentItems,false);
    assert.match(mail.message.body.content,/A clear safeguarding concern/);
    assert.equal(res.headers['Cache-Control'],'no-store, max-age=0');
  }finally{
    globalThis.fetch=originalFetch;
    for(const name of names){
      if(previous[name]===undefined)delete process.env[name];
      else process.env[name]=previous[name];
    }
  }
});

test('refuses to send from another mailbox even when the integration is enabled',async()=>{
  const names=['SAFEGUARDING_MAIL_ENABLED','SAFEGUARDING_TENANT_ID','SAFEGUARDING_CLIENT_ID','SAFEGUARDING_CLIENT_SECRET','SAFEGUARDING_SENDER'];
  const previous=Object.fromEntries(names.map(name=>[name,process.env[name]]));
  Object.assign(process.env,{
    SAFEGUARDING_MAIL_ENABLED:'true',
    SAFEGUARDING_TENANT_ID:'2b64e4e5-af74-4b92-baab-b3621aef964d',
    SAFEGUARDING_CLIENT_ID:'e791c5a6-57d4-439f-94da-30d0163ac06f',
    SAFEGUARDING_CLIENT_SECRET:'test-only',
    SAFEGUARDING_SENDER:'another@example.org',
  });
  try{
    const res=response();
    await handler(request(valid),res);
    assert.equal(res.statusCode,503);
  }finally{
    for(const name of names){
      if(previous[name]===undefined)delete process.env[name];
      else process.env[name]=previous[name];
    }
  }
});

test('upstream failures stay private while logging only stage and status',async()=>{
  const names=['SAFEGUARDING_MAIL_ENABLED','SAFEGUARDING_TENANT_ID','SAFEGUARDING_CLIENT_ID','SAFEGUARDING_CLIENT_SECRET','SAFEGUARDING_SENDER'];
  const previous=Object.fromEntries(names.map(name=>[name,process.env[name]]));
  const originalFetch=globalThis.fetch;
  const originalWarn=console.warn;
  const warnings=[];
  Object.assign(process.env,{
    SAFEGUARDING_MAIL_ENABLED:'true',
    SAFEGUARDING_TENANT_ID:'2b64e4e5-af74-4b92-baab-b3621aef964d',
    SAFEGUARDING_CLIENT_ID:'e791c5a6-57d4-439f-94da-30d0163ac06f',
    SAFEGUARDING_CLIENT_SECRET:'test-only',
    SAFEGUARDING_SENDER:'safeguarding@jdpimaiduguri.org',
  });
  globalThis.fetch=async()=>({ok:false,status:401});
  console.warn=(...args)=>warnings.push(args);
  try{
    const res=response();
    await handler(request(valid),res);
    assert.equal(res.statusCode,503);
    assert.deepEqual(warnings,[['Safeguarding mail unavailable','token',401]]);
    assert.doesNotMatch(JSON.stringify({response:res.body,warnings}),/A clear safeguarding concern|test-only/);
  }finally{
    globalThis.fetch=originalFetch;
    console.warn=originalWarn;
    for(const name of names){
      if(previous[name]===undefined)delete process.env[name];
      else process.env[name]=previous[name];
    }
  }
});
