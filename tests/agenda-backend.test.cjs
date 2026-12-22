const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const rows=['Registro JSON'],properties=new Map(Object.entries({BOOKING_ENABLED:'true',OPEN_DAYS:'0,1,2,3,4,5,6',START_HOUR:'8',END_HOUR:'17',DEPLOYMENT_MODE:'test',PAYPAL_MODE:'sandbox',PAYPAL_CLIENT_ID:'fake',PAYPAL_CLIENT_SECRET:'fake',PAYPAL_MERCHANT_ID:'test-merchant',ONLINE_PRICE:'40.00',SITE_URL:'https://example.test'})),cache=new Map();
const props={getProperty:k=>properties.get(k)||null,setProperty:(k,v)=>properties.set(k,v),deleteProperty:k=>properties.delete(k)};
const sheet={getLastRow:()=>rows.length,getRange:(r,c,n)=>({getValues:()=>rows.slice(r-1,r-1+n).map(x=>[x]),setValue:v=>rows[r-1]=v}),appendRow:r=>rows.push(r[0])};
let fakeOrder,wrongMerchant=false;
const mockResponse=data=>({getContentText:()=>JSON.stringify(data),getResponseCode:()=>200});
const mock={console,Date,JSON,Math,Number,String,Error,Array,Object,RegExp,encodeURIComponent,
 PropertiesService:{getScriptProperties:()=>props},SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet}),flush(){}},
 LockService:{getScriptLock:()=>({waitLock(){},releaseLock(){}})},
 ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})},
 CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)})},
 Utilities:{formatDate:d=>new Date(d.getTime()-5*3600000).toISOString().slice(0,10),getUuid:()=>crypto.randomUUID(),computeDigest:(a,s)=>[...crypto.createHash('sha256').update(s).digest()],DigestAlgorithm:{SHA_256:'SHA256'},Charset:{UTF_8:'utf8'},base64Encode:s=>Buffer.from(s).toString('base64')},
 UrlFetchApp:{fetch:(url,opt)=>{
  if(url.endsWith('/token'))return mockResponse({access_token:'test-token'});
  if(url.endsWith('/v2/checkout/orders')){const pu=JSON.parse(opt.payload).purchase_units[0];fakeOrder={id:'ORDER',status:'APPROVED',purchase_units:[pu],links:[{rel:'payer-action',href:'https://www.sandbox.paypal.com/checkoutnow?token=ORDER'}]};return mockResponse(fakeOrder)}
  if(url.endsWith('/capture')){fakeOrder.status='COMPLETED';const unit=fakeOrder.purchase_units[0];unit.payee.merchant_id=wrongMerchant?'wrong':'test-merchant';unit.payments={captures:[{id:'CAP',status:'COMPLETED',amount:{currency_code:'USD',value:'40.00'}}]};return mockResponse(fakeOrder)}
  if(url.endsWith('/ORDER'))return mockResponse(fakeOrder);
  throw Error('unexpected external activity');
 }}
};
vm.createContext(mock);vm.runInContext(fs.readFileSync('google-apps-script/Code.gs','utf8'),mock);
const post=(action,p={})=>mock.doPost({postData:{contents:JSON.stringify({...p,action})}});
const date=vm.runInContext("addDays_(dateKey_(new Date()),1)",mock);
const request={date,time:'09:00',location:'Presencial en Guayaquil',type:'Control',name:'Nombre prueba',email:'prueba@invalid.example',phone:'00000000',consent:true};
assert.equal(post('adminList',{date}).ok,false);
assert.equal(post('reserve',request).state,'confirmed');
assert.equal(post('reserve',request).ok,false);
const avail=mock.doGet({parameter:{action:'availability',month:date.slice(0,7)}});
assert.equal(avail.days[date].find(x=>x.time==='09:00').status,'busy');
assert(!JSON.stringify(avail).includes('Paciente ficticio'));
assert.equal(post('reserve',{...request,time:'12:15'}).ok,false);
assert.equal(post('reserve',{...request,time:'09:30',consent:false}).ok,false);
const online=post('reserve',{...request,time:'10:00',location:'Consulta online'});
assert.equal(online.state,'held');
assert.equal(post('reserve',{...request,time:'10:00'}).ok,false);
assert.equal(post('capture',{id:online.id,token:'wrong',order:'ORDER'}).ok,false);
assert.equal(post('capture',{id:online.id,token:online.token,order:'ORDER'}).state,'confirmed');
assert.equal(post('capture',{id:online.id,token:online.token,order:'ORDER'}).state,'confirmed');
const second=post('reserve',{...request,time:'11:00',location:'Consulta online'});
wrongMerchant=true;assert.equal(post('capture',{id:second.id,token:second.token,order:'ORDER'}).ok,false);assert.equal(post('reserve',{...request,time:'11:00'}).ok,false);
const key='fake-long-key-for-unit-test',pin='1234',salt='test-salt';
properties.set('DOCTOR_AUTH_SALT',salt);properties.set('DOCTOR_AUTH_HASH',crypto.createHash('sha256').update(salt+':'+key+':'+pin).digest('hex'));
const login=post('login',{key,pin});assert(login.ok);const token=login.token;
assert(post('adminList',{token,date}).appointments.some(r=>r.name==='Paciente ficticio'));
assert(post('block',{token,date,time:'14:00'}).ok);assert.equal(post('reserve',{...request,time:'14:00'}).ok,false);
assert(post('unblock',{token,date,time:'14:00'}).ok);assert(post('reserve',{...request,time:'14:00'}).ok);
assert(post('logout',{token}).ok);assert.equal(post('adminList',{token,date}).ok,false);
for(let i=0;i<5;i++)assert.equal(post('login',{key:'invalid-long-key-for-test',pin}).ok,false);
assert.equal(post('login',{key,pin}).ok,false);
console.log('OK: availability privacy, duplicate rejection, invalid slot, payment capture and retry, wrong merchant, blocked slot, authentication, logout, lockout. External services mocked.');
