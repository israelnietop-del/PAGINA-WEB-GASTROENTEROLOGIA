const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const rows=['Registro JSON'],properties=new Map(Object.entries({BOOKING_ENABLED:'true',OPEN_DAYS:'0,1,2,3,4,5,6',START_HOUR:'8',END_HOUR:'17',DEPLOYMENT_MODE:'test',PAYPAL_MODE:'sandbox',PAYPAL_CLIENT_ID:'fake',PAYPAL_CLIENT_SECRET:'fake',PAYPAL_MERCHANT_ID:'test-merchant',ONLINE_PRICE:'40.00',IN_PERSON_PRICE:'50.00',CASH_ENABLED:'true',SITE_URL:'https://example.test'})),cache=new Map(),orders=new Map();
const props={getProperty:k=>properties.get(k)||null,setProperty:(k,v)=>properties.set(k,v),deleteProperty:k=>properties.delete(k)};
let locked=false,captures=0,notifications=0,emails=[],captureTimeout=false,captureWrongAmount=false;
const write=()=>assert.equal(locked,true,'writes must hold shared server lock');
const sheet={getLastRow:()=>rows.length,getRange:(r,c,n)=>({getValues:()=>rows.slice(r-1,r-1+n).map(x=>[x]),setValue:v=>{write();rows[r-1]=v}}),appendRow:r=>{write();rows.push(r[0])}};
const mockResponse=data=>({getContentText:()=>JSON.stringify(data),getResponseCode:()=>200});
const mock={console,Date,JSON,Math,Number,String,Error,Array,Object,RegExp,encodeURIComponent,
 PropertiesService:{getScriptProperties:()=>props},SpreadsheetApp:{openById:()=>({getSheetByName:()=>sheet}),flush(){}},
 LockService:{getScriptLock:()=>({waitLock(){assert(!locked);locked=true},releaseLock(){assert(locked);locked=false}})},
 ContentService:{MimeType:{JSON:'json'},createTextOutput:s=>({setMimeType:()=>JSON.parse(s)})},
 CacheService:{getScriptCache:()=>({get:k=>cache.get(k),put:(k,v)=>cache.set(k,v),remove:k=>cache.delete(k)})},
 MailApp:{sendEmail:(...args)=>emails.push(args)},
 Utilities:{formatDate:d=>new Date(d.getTime()-5*3600000).toISOString().slice(0,10),getUuid:()=>crypto.randomUUID(),computeDigest:(a,s)=>[...crypto.createHash('sha256').update(s).digest()],DigestAlgorithm:{SHA_256:'SHA256'},Charset:{UTF_8:'utf8'},base64Encode:s=>Buffer.from(s).toString('base64'),newBlob:(...x)=>x},
 UrlFetchApp:{fetch:(url,opt)=>{
  if(url.startsWith('https://graph.facebook.com/')){notifications++;return mockResponse({messages:[{id:'test-message'}]})}
  if(url.endsWith('/token'))return mockResponse({access_token:'test-token'});
  if(url.endsWith('/v2/checkout/orders')){const pu=JSON.parse(opt.payload).purchase_units[0],id='ORDER-'+crypto.randomUUID();const order={id,status:'APPROVED',purchase_units:[pu],links:[{rel:'payer-action',href:'https://www.sandbox.paypal.com/checkoutnow?token='+id}]};orders.set(id,order);return mockResponse(order)}
  const id=url.split('/').at(url.endsWith('/capture')?-2:-1),order=orders.get(id);assert(order,'known order');
  if(url.endsWith('/capture')){captures++;order.status='COMPLETED';const unit=order.purchase_units[0];unit.payments={captures:[{id:'CAP-'+id,status:'COMPLETED',amount:{currency_code:'USD',value:captureWrongAmount?'1.00':unit.amount.value},create_time:new Date().toISOString()}]};if(captureTimeout){captureTimeout=false;throw Error('network interrupted after capture')}return mockResponse(order)}
  return mockResponse(order);
 }}
};
vm.createContext(mock);vm.runInContext(fs.readFileSync('google-apps-script/Code.gs','utf8'),mock);
const post=(action,p={})=>mock.doPost({postData:{contents:JSON.stringify({...p,action})}});
const date=vm.runInContext("addDays_(dateKey_(new Date()),1)",mock);
const request={date,time:'09:00',location:'Presencial en Guayaquil',service:'Consulta gastroenterológica',type:'Control',paymentMethod:'cash',name:'Nombre prueba',email:'prueba@invalid.example',phone:'00000000',consent:true};
const availability=()=>mock.doGet({parameter:{action:'availability',month:date.slice(0,7)}});
const stateAt=time=>availability().days[date].find(x=>x.time===time).status;
const online=(time,other={})=>post('reserve',{...request,time,location:'Consulta online',paymentMethod:'paypal',...other});
const orderOf=r=>new URL(r.approvalUrl).searchParams.get('token');
const pay=(r,extras={})=>post('capture',{id:r.id,token:r.token,order:orderOf(r),...extras});
const passed=[];
function test(name,fn){fn();passed.push(name);console.log('✓ '+name)}
const key='fake-long-key-for-unit-test',pin='1234',salt='test-salt';
properties.set('DOCTOR_AUTH_SALT',salt);properties.set('DOCTOR_AUTH_HASH',crypto.createHash('sha256').update(salt+':'+key+':'+pin).digest('hex'));
let cash,paidCash,hold,admin;
test('Disponibilidad inicialmente libre; panel privado sin autorización rechazado',()=>{assert.equal(stateAt('09:00'),'free');assert.equal(post('adminList',{date}).ok,false);admin=post('login',{key,pin}).token;assert(admin)});
test('Efectivo: reserva compartida, no se marca pagada ni genera comprobante',()=>{cash=post('reserve',request);assert.equal(cash.state,'cash_pending');assert.equal(cash.appointment.receipt,null);assert.equal(stateAt('09:00'),'busy');assert.equal(post('reserve',{...request,name:'Segundo paciente'}).ok,false)});
test('Solo doctora puede registrar efectivo completo',()=>{assert.equal(post('markCashPaid',{id:cash.appointment.id,confirmReceived:true}).ok,false);assert.equal(post('markCashPaid',{token:admin,id:cash.appointment.id}).ok,false);paidCash=post('markCashPaid',{token:admin,id:cash.appointment.id,confirmReceived:true});assert.equal(paidCash.appointment.paymentStatus,'paid');assert(paidCash.appointment.receipt.reference.startsWith('EF-'));assert.equal(stateAt('09:00'),'busy')});
test('Cancelar reserva en efectivo libera el turno',()=>{const r=post('reserve',{...request,time:'09:30'});assert.equal(r.state,'cash_pending');assert(post('cancelCash',{token:admin,id:r.appointment.id}).ok);assert.equal(stateAt('09:30'),'free')});
test('Rechaza efectivo online, servicio inválido, hora inexistente y falta de consentimiento',()=>{assert.equal(online('10:00',{paymentMethod:'cash'}).ok,false);assert.equal(post('reserve',{...request,time:'10:00',service:'Otro'}).ok,false);assert.equal(post('reserve',{...request,time:'12:15'}).ok,false);assert.equal(post('reserve',{...request,time:'10:00',consent:false}).ok,false)});
test('PayPal retiene antes del pago; dos clientes no obtienen la misma hora',()=>{assert.equal(stateAt('10:00'),'free');hold=online('10:00',{price:'0.01'});assert.equal(hold.state,'held');assert.equal(stateAt('10:00'),'busy');assert.equal(post('reserve',{...request,time:'10:00'}).ok,false);assert.equal(orders.get(orderOf(hold)).purchase_units[0].amount.value,'40.00')});
test('Token inválido rechazado, pago verificado, retorno doble sin recobro',()=>{assert.equal(pay(hold,{token:'wrong'}).ok,false);let c=captures;const paid=pay(hold);assert.equal(paid.state,'confirmed');assert.equal(paid.appointment.receipt.amount,'40.00');assert.equal(pay(hold).appointment.receipt.reference,paid.appointment.receipt.reference);assert.equal(captures,c+1);assert.equal(stateAt('10:00'),'busy')});
test('Tarjeta presencial vía PayPal cobra precio presencial y confirma',()=>{const r=post('reserve',{...request,time:'10:30',paymentMethod:'card'});assert.equal(r.state,'held');assert.equal(pay(r).appointment.receipt.amount,'50.00')});
test('Recuperación de caída de conexión después de captura sin doble cobro',()=>{const r=online('11:00');captureTimeout=true;let c=captures;assert.equal(pay(r).ok,false);assert.equal(stateAt('11:00'),'busy');assert.equal(pay(r).state,'confirmed');assert.equal(captures,c+1)});
test('Orden de comercio distinto rechazada antes de capturar',()=>{const r=online('11:30');orders.get(orderOf(r)).purchase_units[0].payee.merchant_id='wrong';let c=captures;assert.equal(pay(r).ok,false);assert.equal(captures,c);assert.equal(stateAt('11:30'),'busy')});
test('Importe incorrecto de captura nunca confirma',()=>{const r=online('12:00');captureWrongAmount=true;assert.equal(pay(r).ok,false);captureWrongAmount=false;assert.equal(stateAt('12:00'),'busy')});
test('Pago no aprobado se mantiene en revisión sin cobrar',()=>{const r=online('12:30');orders.get(orderOf(r)).status='CREATED';let c=captures;assert.equal(pay(r).ok,false);assert.equal(captures,c);assert.equal(stateAt('12:30'),'busy')});
test('Cancelar y vencer retención libera turno; no permite captura tardía',()=>{const r=online('13:00');assert(post('cancel',{id:r.id,token:r.token}).ok);assert.equal(stateAt('13:00'),'free');const e=online('13:00');const i=rows.findIndex(x=>x.includes(e.id));const x=JSON.parse(rows[i]);x.expires=Date.now()-1;rows[i]=JSON.stringify(x);assert.equal(stateAt('13:00'),'free');assert.equal(pay(e).ok,false);assert.equal(post('reserve',{...request,time:'13:00'}).state,'cash_pending')});
test('Vista pública no filtra nombres, contactos, comprobantes ni tokens; privada sí',()=>{const view=JSON.stringify(availability());for(const str of ['Paciente ficticio','prueba@invalid.example','0000000000','CAP-','tokenHash','receipt','payee'])assert(!view.includes(str));const priv=post('adminList',{token:admin,date});assert(priv.appointments.some(r=>r.name==='Paciente ficticio'&&r.receipt));assert(priv.appointments.some(r=>r.state==='checking'))});
test('Bloqueo manual y desbloqueo',()=>{assert(post('block',{token:admin,date,time:'14:00'}).ok);assert.equal(online('14:00').ok,false);assert(post('unblock',{token:admin,date,time:'14:00'}).ok);assert.equal(stateAt('14:00'),'free')});
test('Ningún aviso real en entorno de prueba',()=>{assert.equal(notifications,0);assert.equal(emails.length,0)});
test('Notificación simulada de producción solo tras pago validado, con enlace privado y comprobante',()=>{for(const [k,v] of Object.entries({DEPLOYMENT_MODE:'production',PAYPAL_MODE:'live',PAYPAL_LIVE_APPROVED:'true',WA_TOKEN:'fake',WA_PHONE_ID:'123',WA_GRAPH_VERSION:'v99.0',WA_PAYMENT_TEMPLATE:'test',WA_LANGUAGE:'es',DOCTOR_WHATSAPP:'0000000000',DOCTOR_EMAIL:'doctor@invalid.example',EMAIL_ENABLED:'true'}))properties.set(k,v);const r=online('14:30');assert.equal(r.state,'held');assert.equal(notifications,0);assert.equal(emails.length,0);const result=pay(r);assert.equal(result.state,'confirmed');assert.equal(notifications,1);assert.equal(emails.length,2);assert(emails[1][0].attachments.length===1);assert(emails[1][0].body.includes('consulta-privada.html'));pay(r);assert.equal(notifications,1);assert.equal(emails.length,2)});
test('Producción sin autorización live rechaza pago',()=>{properties.delete('PAYPAL_LIVE_APPROVED');assert.equal(online('15:00').ok,false)});
test('Cierre de sesión y bloqueo de intentos de acceso incorrectos',()=>{assert(post('logout',{token:admin}).ok);assert.equal(post('adminList',{token:admin,date}).ok,false);for(let i=0;i<5;i++)assert.equal(post('login',{key:'invalid-long-key-for-test',pin}).ok,false);assert.equal(post('login',{key,pin}).ok,false)});
console.log('\n'+passed.length+' casos aprobados. Servicios externos simulados: no se realizaron cargos ni envíos reales.');
