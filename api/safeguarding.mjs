const RECIPIENT='safeguarding@jdpimaiduguri.org';
const MAX_BODY_BYTES=12000;

function reply(res,status,body){
  res.setHeader('Content-Type','application/json; charset=utf-8');
  res.setHeader('Cache-Control','no-store, max-age=0');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.statusCode=status;
  res.end(JSON.stringify(body));
}

function clean(value,max){
  return typeof value==='string' ? value.trim().slice(0,max) : '';
}

export function validateReport(input){
  if(!input||typeof input!=='object'||Array.isArray(input))return null;
  const report={
    concern:clean(input.concern,5001),
    location:clean(input.location,501),
    name:clean(input.name,121),
    email:clean(input.email,255),
    phone:clean(input.phone,41),
    contactPermission:clean(input.contactPermission,20),
    website:clean(input.website,200),
  };
  if(report.concern.length<20||report.concern.length>5000)return null;
  if(report.location.length>500||report.name.length>120||report.email.length>254||report.phone.length>40)return null;
  if(report.email&&!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(report.email))return null;
  if(!['yes','no','unspecified'].includes(report.contactPermission))return null;
  if(report.contactPermission==='yes'&&!report.email&&!report.phone)return null;
  return report;
}

function sameOrigin(req){
  try{
    const origin=new URL(req.headers.origin);
    return origin.host===req.headers.host && (origin.protocol==='https:'||origin.hostname==='localhost'||origin.hostname==='127.0.0.1');
  }catch{return false;}
}

export default async function handler(req,res){
  if(req.method!=='POST')return reply(res,405,{error:'method_not_allowed'});
  if(!sameOrigin(req))return reply(res,403,{error:'forbidden'});
  if(!req.headers['content-type']?.startsWith('application/json'))return reply(res,415,{error:'unsupported_media_type'});
  const raw=typeof req.body==='string' ? req.body : JSON.stringify(req.body ?? '');
  if(Buffer.byteLength(raw,'utf8')>MAX_BODY_BYTES)return reply(res,413,{error:'too_large'});
  let input;
  try{input=JSON.parse(raw);}catch{return reply(res,400,{error:'invalid_report'});}
  const report=validateReport(input);
  if(!report)return reply(res,400,{error:'invalid_report'});
  if(report.website)return reply(res,200,{ok:true});

  const {SAFEGUARDING_TENANT_ID:tenant,SAFEGUARDING_CLIENT_ID:clientId,SAFEGUARDING_CLIENT_SECRET:clientSecret,SAFEGUARDING_SENDER:sender,SAFEGUARDING_MAIL_ENABLED:enabled}=process.env;
  if(enabled!=='true'||!tenant||!clientId||!clientSecret||!sender)return reply(res,503,{error:'reporting_unavailable'});
  if(!/^[a-f0-9-]{36}$/i.test(tenant)||!/^[a-f0-9-]{36}$/i.test(clientId)||sender.toLowerCase()!==RECIPIENT)return reply(res,503,{error:'reporting_unavailable'});

  const body=[
    'Confidential safeguarding report submitted through the JDPI website',
    `Received (UTC): ${new Date().toISOString()}`,
    '',
    'Concern:',report.concern,
    '',
    'Where and when:',report.location||'Not provided',
    '',
    'Name:',report.name||'Not provided',
    'Email:',report.email||'Not provided',
    'Phone:',report.phone||'Not provided',
    'Permission to contact:',report.contactPermission,
  ].join('\n');

  let deliveryStage='token';
  let upstreamStatus=0;
  try{
    const tokenResponse=await fetch(`https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token`,{
      method:'POST',
      headers:{'Content-Type':'application/x-www-form-urlencoded'},
      body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,scope:'https://graph.microsoft.com/.default',grant_type:'client_credentials'}),
      signal:AbortSignal.timeout(8000),
    });
    upstreamStatus=tokenResponse.status;
    if(!tokenResponse.ok)throw new Error('mail token unavailable');
    const token=await tokenResponse.json();
    if(typeof token.access_token!=='string')throw new Error('mail token unavailable');
    deliveryStage='graph';
    upstreamStatus=0;
    const mailResponse=await fetch(`https://graph.microsoft.com/v1.0/users/${encodeURIComponent(sender)}/sendMail`,{
      method:'POST',
      headers:{Authorization:`Bearer ${token.access_token}`,'Content-Type':'application/json'},
      body:JSON.stringify({message:{subject:'Confidential safeguarding report — JDPI website',body:{contentType:'Text',content:body},toRecipients:[{emailAddress:{address:RECIPIENT}}]},saveToSentItems:false}),
      signal:AbortSignal.timeout(8000),
    });
    upstreamStatus=mailResponse.status;
    if(mailResponse.status!==202)throw new Error('mail not accepted');
    return reply(res,200,{ok:true});
  }catch{
    // Only log the upstream stage/status. Never log case details, tokens, secrets or provider bodies.
    console.warn('Safeguarding mail unavailable',deliveryStage,upstreamStatus);
    return reply(res,503,{error:'reporting_unavailable'});
  }
}
