// Deploy as a web app owned by the doctor. No patient data or secrets in GitHub.
// Public availability has no identifying information. Every write is serialized.
const TZ = 'America/Guayaquil';
const LOCATIONS = ['Presencial en Guayaquil','Consulta online'];
const SERVICES = ['Consulta gastroenterológica','Endoscopía y colonoscopía (valoración)','Balón gástrico (valoración)','Nutrición y metabolismo clínico'];
const METHODS = ['paypal','card','cash'];
const TYPES = ['Primera vez','Control','Valoración de procedimiento','Nutrición y metabolismo clínico'];
const HOLD_MS = 15 * 60 * 1000;
function props_(){return PropertiesService.getScriptProperties()}
function prop_(n){return props_().getProperty(n)||''}
function json_(x){return ContentService.createTextOutput(JSON.stringify(x)).setMimeType(ContentService.MimeType.JSON)}
function fail_(message){throw new Error(message)}
function respond_(fn){try{return json_({ok:true,...fn()})}catch(e){return json_({ok:false,message:e && e.publicMessage||'No se pudo completar la operación. Intenta de nuevo o contacta a la doctora.'})}}
function publicError_(message){const e=new Error(message);e.publicMessage=message;throw e}
function locked_(fn){const lock=LockService.getScriptLock();lock.waitLock(30000);try{return fn()}finally{lock.releaseLock()}}
function enabled_(){if(prop_('BOOKING_ENABLED')!=='true'||!['test','production'].includes(prop_('DEPLOYMENT_MODE')))publicError_('La agenda aún no está habilitada.')}
function sheet_(){const s=SpreadsheetApp.openById(prop_('SPREADSHEET_ID')).getSheetByName('Reservas');if(!s)fail_('Sheet missing');return s}
function records_(){const s=sheet_(),n=s.getLastRow();return n<2?[]:s.getRange(2,1,n-1,1).getValues().map((v,i)=>({...JSON.parse(v[0]),row:i+2}))}
function put_(r){const s=sheet_(),copy={...r};delete copy.row;if(r.row)s.getRange(r.row,1).setValue(JSON.stringify(copy));else{s.appendRow([JSON.stringify(copy)]);r.row=s.getLastRow()}SpreadsheetApp.flush();return r}
function dateKey_(d){return Utilities.formatDate(d,TZ,'yyyy-MM-dd')}
function parseDate_(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s)||isNaN(new Date(s+'T12:00:00-05:00'))||dateKey_(new Date(s+'T12:00:00-05:00'))!==s)publicError_('Fecha inválida.');return new Date(s+'T12:00:00-05:00')}
function day_(s){return parseDate_(s).getUTCDay()}
function addDays_(s,n){return dateKey_(new Date(parseDate_(s).getTime()+n*86400000))}
function inHorizon_(date){const today=dateKey_(new Date());return date>=today&&date<=addDays_(today,90)}
function slots_(){const start=Number(prop_('START_HOUR')),end=Number(prop_('END_HOUR'));if(!prop_('START_HOUR')||!prop_('END_HOUR')||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>24||end<=start)fail_('Hours not configured');const a=[];for(let i=start*2;i<end*2;i++)a.push(String(Math.floor(i/2)).padStart(2,'0')+':'+(i%2?'30':'00'));return a}
function openDay_(date){return inHorizon_(date)&&prop_('OPEN_DAYS').split(',').includes(String(day_(date)))}
function start_(date,time){return new Date(date+'T'+time+':00-05:00')}
function active_(r){return ['confirmed','cash_pending','blocked','checking','hosted_review'].includes(r.state)||(['held','hosted_held'].includes(r.state)&&r.expires>Date.now())}
function isFree_(rows,date,time){return openDay_(date)&&slots_().includes(time)&&start_(date,time)>new Date()&&!rows.some(r=>r.date===date&&r.time===time&&active_(r))}
function receipt_(r){return r.paymentStatus==='paid'&&r.capture?{reference:r.capture,amount:r.price,currency:'USD',paidAt:r.paidAt,channel:r.paymentMethod==='cash'?'Efectivo registrado por el consultorio':r.paymentVerifiedManually?'PayPal · verificado por consultorio':'PayPal',booking:r.id}:null}
function publicAppointment_(r){return {id:r.id,date:r.date,time:r.time,location:r.location,service:r.service,type:r.type,state:r.state,paymentMethod:r.paymentMethod,paymentStatus:r.paymentStatus,price:r.price,receipt:receipt_(r),notificationStatus:r.notificationStatus||'pending',testMode:testMode_()}}
function price_(location){const p=prop_(location==='Consulta online'?'ONLINE_PRICE':'IN_PERSON_PRICE');return /^\d{1,5}\.\d{2}$/.test(p)&&Number(p)>0?p:''}
function testMode_(){return prop_('DEPLOYMENT_MODE')==='test'}
function paypalReady_(){const mode=prop_('PAYPAL_MODE');if(testMode_()?mode!=='sandbox':mode!=='live'||prop_('PAYPAL_LIVE_APPROVED')!=='true')return false;return Boolean(prop_('PAYPAL_CLIENT_ID')&&prop_('PAYPAL_CLIENT_SECRET')&&prop_('SITE_URL')&&prop_('PAYPAL_MERCHANT_ID'))}
function hostedURL_(){const url=prop_('HOSTED_PAYPAL_URL');if(prop_('HOSTED_PAYPAL_APPROVED')!=='true')return '';return (testMode_()?/^https:\/\/www\.sandbox\.paypal\.com\/ncp\/payment\/[A-Za-z0-9]+$/:/^https:\/\/www\.paypal\.com\/ncp\/payment\/[A-Za-z0-9]+$/).test(url)?url:''}
function paymentSettings_(){const onlinePrice=price_('Consulta online'),inPersonPrice=price_('Presencial en Guayaquil'),hosted=Boolean(hostedURL_());return {onlineEnabled:paypalReady_()&&!!onlinePrice,inPersonEnabled:paypalReady_()&&!!inPersonPrice,hostedOnlineEnabled:hosted&&!!onlinePrice,hostedInPersonEnabled:hosted&&!!inPersonPrice,cashEnabled:!!inPersonPrice&&prop_('CASH_ENABLED')==='true',onlinePrice,inPersonPrice,mode:prop_('PAYPAL_MODE'),testMode:testMode_()}}
function availability_(month){
 if(!/^\d{4}-\d{2}$/.test(month||''))publicError_('Mes inválido.');
 parseDate_(month+'-01');const rows=records_(),days={};
 for(let d=month+'-01';d.startsWith(month);d=addDays_(d,1)){
  days[d]=!openDay_(d)?[]:slots_().map(time=>({time,status:start_(d,time)<=new Date()?'closed':rows.some(r=>r.date===d&&r.time===time&&active_(r))?'busy':'free'}));
 }
 return {days,payment:paymentSettings_()};
}
function doGet(e){return respond_(()=>{enabled_();if(e.parameter.action!=='availability')publicError_('Solicitud inválida.');return locked_(()=>availability_(e.parameter.month))})}
function clean_(v,max){if(typeof v!=='string'||!v.trim()||v.trim().length>max)publicError_('Revisa los datos ingresados.');return v.trim()}
function validate_(p){
 parseDate_(p.date);if(!LOCATIONS.includes(p.location)||!TYPES.includes(p.type)||!SERVICES.includes(p.service)||!METHODS.includes(p.paymentMethod)||(p.location==='Consulta online'&&p.paymentMethod==='cash')||p.consent!==true)publicError_('Revisa la modalidad y el consentimiento.');
 const name=testMode_()?'Paciente ficticio':clean_(p.name,100),phone=testMode_()?'0000000000':clean_(p.phone,25),email=testMode_()?'prueba@invalid.example':clean_(p.email,120);
 if(!/^[+\d() .-]{7,25}$/.test(phone)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))publicError_('Revisa tu teléfono y correo.');
 return {date:p.date,time:p.time,location:p.location,service:p.service,type:p.type,paymentMethod:p.paymentMethod,name,phone,email};
}
function uuid_(){return Utilities.getUuid()}
function hash_(s){return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,s,Utilities.Charset.UTF_8).map(x=>('0'+((x+256)%256).toString(16)).slice(-2)).join('')}
function equal_(a,b){if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let v=0;for(let i=0;i<a.length;i++)v|=a.charCodeAt(i)^b.charCodeAt(i);return v===0}
function login_(p){
 // Global lockout is intentional: Apps Script does not expose a trustworthy client IP.
 return locked_(()=>{
  const store=props_(),now=Date.now(),until=Number(prop_('LOGIN_LOCK_UNTIL'))||0;
  if(now<until)publicError_('Acceso temporalmente bloqueado. Intenta en 15 minutos.');
  const salt=prop_('DOCTOR_AUTH_SALT'),expected=prop_('DOCTOR_AUTH_HASH');
  const good=salt&&expected&&typeof p.key==='string'&&p.key.length>=16&&p.key.length<=200&&typeof p.pin==='string'&&/^\d{4}$/.test(p.pin)&&equal_(hash_(salt+':'+p.key+':'+p.pin),expected);
  if(!good){let attempts=Number(prop_('LOGIN_ATTEMPTS'))||0;attempts++;if(attempts>=5){store.setProperty('LOGIN_LOCK_UNTIL',String(now+900000));attempts=0}store.setProperty('LOGIN_ATTEMPTS',String(attempts));publicError_('Clave o PIN incorrectos.')}
  store.deleteProperty('LOGIN_ATTEMPTS');store.deleteProperty('LOGIN_LOCK_UNTIL');
  const token=uuid_()+uuid_();CacheService.getScriptCache().put('auth:'+hash_(token),'doctor',900);return {token};
 })
}
function auth_(p){if(typeof p.token!=='string'||p.token.length!==72||CacheService.getScriptCache().get('auth:'+hash_(p.token))!=='doctor')publicError_('Sesión vencida. Ingresa nuevamente.')}
function adminList_(p){auth_(p);parseDate_(p.date);return {slots:slots_(),testMode:testMode_(),appointments:records_().filter(r=>r.date===p.date).map(r=>({...publicAppointment_(r),name:r.name,phone:r.phone,email:r.email,state:['held','hosted_held'].includes(r.state)&&r.expires<=Date.now()?'expired':r.state,reportedReference:r.reportedReference||'',notice:r.notice||''}))}}
function block_(p,remove){auth_(p);parseDate_(p.date);const rows=records_();if(remove){const r=rows.find(r=>r.date===p.date&&r.time===p.time&&r.state==='blocked');if(!r)publicError_('Bloqueo no encontrado.');r.state='cancelled';put_(r)}else{if(!isFree_(rows,p.date,p.time))publicError_('El horario no está disponible.');put_({id:uuid_(),date:p.date,time:p.time,state:'blocked'})}return {}}
function reservation_(p){const r=records_().find(r=>r.id===p.id);if(!r||typeof p.token!=='string'||!r.tokenHash||!equal_(r.tokenHash,hash_(p.token)))publicError_('No se encontró la reserva.');return r}
function paypalBase_(){const mode=prop_('PAYPAL_MODE');if(mode==='sandbox')return 'https://api-m.sandbox.paypal.com';if(mode==='live')return 'https://api-m.paypal.com';fail_('Invalid mode')}
function fetchJSON_(url,options){const res=UrlFetchApp.fetch(url,{...options,muteHttpExceptions:true});let data;try{data=JSON.parse(res.getContentText())}catch(e){fail_('API invalid response')}if(res.getResponseCode()<200||res.getResponseCode()>=300)fail_('API error');return data}
function paypalToken_(){return fetchJSON_(paypalBase_()+'/v1/oauth2/token',{method:'post',headers:{Authorization:'Basic '+Utilities.base64Encode(prop_('PAYPAL_CLIENT_ID')+':'+prop_('PAYPAL_CLIENT_SECRET'))},payload:'grant_type=client_credentials',contentType:'application/x-www-form-urlencoded'}).access_token}
function paypal_(path,method,body,requestId){const headers={Authorization:'Bearer '+paypalToken_(),Prefer:'return=representation'};if(requestId)headers['PayPal-Request-Id']=requestId;const opt={method,headers};if(method==='post'){opt.contentType='application/json';opt.payload=JSON.stringify(body||{})}return fetchJSON_(paypalBase_()+path,opt)}
function siteURL_(){const url=prop_('SITE_URL').replace(/\/$/,'');if(!/^https:\/\/[a-z0-9.-]+(?:\/[a-zA-Z0-9._/-]*)?$/.test(url))fail_('Site URL invalid');return url}
function reserve_(p){
 const data=validate_(p),rows=records_();
 if(!isFree_(rows,data.date,data.time))publicError_('Ese horario ya no está libre. Selecciona otro.');
 const cash=data.paymentMethod==='cash',settings=paymentSettings_(),price=price_(data.location);
 const auto=data.location==='Consulta online'?settings.onlineEnabled:settings.inPersonEnabled,hosted=!cash&&!auto&&(data.location==='Consulta online'?settings.hostedOnlineEnabled:settings.hostedInPersonEnabled);
 if(cash?!settings.cashEnabled:!auto&&!hosted)publicError_('Este método de pago aún no está habilitado. Consulta al consultorio.');
 const r={...data,id:uuid_(),state:cash?'cash_pending':hosted?'hosted_held':'held',paymentStatus:cash?'pending_cash':'pending_payment',price,created:Date.now()};
 if(cash){put_(r);return {state:r.state,appointment:publicAppointment_(r),notify:r}}
 const token=uuid_()+uuid_();r.tokenHash=hash_(token);r.expires=Date.now()+HOLD_MS;if(hosted){r.expires=Date.now()+30*60000;put_(r);return {state:r.state,id:r.id,token,price:r.price,approvalUrl:hostedURL_()}}r.mode=prop_('PAYPAL_MODE');r.captureRequestId=uuid_();put_(r);
 try{
  const experience_context={user_action:'PAY_NOW',shipping_preference:'NO_SHIPPING',return_url:siteURL_()+'/agenda.html?checkout=return',cancel_url:siteURL_()+'/agenda.html?checkout=cancel'};
  if(data.paymentMethod==='card')experience_context.landing_page='GUEST_CHECKOUT';
  const order=paypal_('/v2/checkout/orders','post',{intent:'CAPTURE',purchase_units:[{reference_id:r.id,custom_id:r.id,amount:{currency_code:'USD',value:r.price},payee:{merchant_id:prop_('PAYPAL_MERCHANT_ID')}}],payment_source:{paypal:{experience_context}}},r.id);
  const link=(order.links||[]).find(l=>l.rel==='payer-action'||l.rel==='approve');if(!order.id||!link)fail_('Order missing');
  r.order=order.id;put_(r);return {state:'held',id:r.id,token,approvalUrl:link.href};
 }catch(e){r.state='cancelled';r.paymentStatus='not_paid';put_(r);publicError_('No fue posible abrir PayPal. No se confirmó tu cita.')}
}
function orderMatches_(order,r){
 const units=order.purchase_units||[],u=units[0]||{};
 return order.id===r.order&&units.length===1&&u.reference_id===r.id&&u.custom_id===r.id&&u.payee&&u.payee.merchant_id===prop_('PAYPAL_MERCHANT_ID')&&u.amount&&u.amount.currency_code==='USD'&&Number(u.amount.value)===Number(r.price);
}
function capture_(p){
 const r=reservation_(p);
 if(!r.order||p.order!==r.order||r.mode!==prop_('PAYPAL_MODE'))publicError_('La reserva de pago no es válida.');
 if(r.state==='confirmed'&&r.paymentStatus==='paid')return {state:'confirmed',appointment:publicAppointment_(r)};
 if(!['held','checking'].includes(r.state))publicError_('La reserva de pago no es válida.');
 if(r.state==='held'&&r.expires<=Date.now()){r.state='expired';r.paymentStatus='not_paid';put_(r);publicError_('La reserva venció antes del pago. Elige otra fecha.')}
 // Preserve the slot during uncertain captures and retry with the same idempotency key.
 r.state='checking';if(!r.captureRequestId)r.captureRequestId=uuid_();put_(r);
 let order;
 try{
  order=paypal_('/v2/checkout/orders/'+encodeURIComponent(r.order),'get');
  // Do not charge an order whose account, price or reference does not match the reservation.
  if(!orderMatches_(order,r))publicError_('No se pudo validar la orden. No vuelvas a pagar; contacta a la doctora.');
  if(order.status==='APPROVED')order=paypal_('/v2/checkout/orders/'+encodeURIComponent(r.order)+'/capture','post',{},r.captureRequestId);
 }catch(e){publicError_('No se pudo verificar el pago. No vuelvas a pagar; contacta a la doctora.')}
 const units=order.purchase_units||[],u=units[0]||{},caps=u.payments&&u.payments.captures||[],c=caps[0]||{};
 const valid=orderMatches_(order,r)&&order.status==='COMPLETED'&&caps.length===1&&c.status==='COMPLETED'&&c.amount&&c.amount.currency_code==='USD'&&Number(c.amount.value)===Number(r.price)&&c.id&&!records_().some(x=>x.id!==r.id&&x.capture===c.id);
 if(!valid)publicError_('El pago está pendiente de verificación. No vuelvas a pagar.');
 r.capture=c.id;r.paidAt=c.create_time||new Date().toISOString();r.paymentStatus='paid';r.state='confirmed';put_(r);return {state:'confirmed',appointment:publicAppointment_(r),notify:r}
}
function reportHostedPayment_(p){
 const r=reservation_(p),reference=typeof p.reference==='string'?p.reference.trim().toUpperCase():'';
 if(!/^[A-Z0-9 ._-]{5,80}$/.test(reference))publicError_('Introduce la referencia de la transacción.');
 if(r.state==='hosted_review'&&r.reportedReference===reference)return {state:r.state,appointment:publicAppointment_(r)};
 if(r.state!=='hosted_held')publicError_('La solicitud ya no está disponible. No vuelvas a pagar; contacta al consultorio.');
 if(records_().some(x=>x.id!==r.id&&(String(x.capture||'').toUpperCase()===reference||x.reportedReference===reference)))publicError_('Esta referencia ya está asociada a otra solicitud. Contacta al consultorio.');
 // An expired hold may be recovered only if its slot is still available.
 if(r.expires<=Date.now()&&!isFree_(records_().filter(x=>x.id!==r.id),r.date,r.time))publicError_('El turno venció o ya está ocupado. No vuelvas a pagar; envía el comprobante a la doctora para reprogramar o gestionar el pago.');
 r.state='hosted_review';r.paymentStatus='pending_review';r.reportedReference=reference;r.notificationStatus='pending';put_(r);return {state:r.state,appointment:publicAppointment_(r),notify:r};
}
function approveHostedPayment_(p,cancel){
 auth_(p);const r=records_().find(x=>x.id===p.id);
 if(!r||r.state!=='hosted_review')publicError_('La solicitud no está pendiente de revisión.');
 if(cancel){if(p.confirmResolved!==true)publicError_('Confirma que no existe un cobro pendiente o que el reembolso fue gestionado.');r.state='cancelled';r.paymentStatus='not_paid';put_(r);return {}}
 if(p.confirmReceived!==true)publicError_('Verifica en PayPal el importe, moneda, destino y estado del pago antes de aprobar.');
 if(records_().some(x=>x.id!==r.id&&x.capture===r.reportedReference))publicError_('Esta transacción ya fue registrada.');
 r.state='confirmed';r.paymentStatus='paid';r.capture=r.reportedReference;r.paidAt=new Date().toISOString();r.paymentVerifiedManually=true;r.notificationStatus='pending';put_(r);return {appointment:publicAppointment_(r),notify:r}
}
function cashAction_(p,cancel){
 auth_(p);const r=records_().find(x=>x.id===p.id);
 if(!r||r.state!=='cash_pending'||r.paymentMethod!=='cash')publicError_('La reserva en efectivo no está pendiente.');
 if(cancel){r.state='cancelled';r.paymentStatus='not_paid';put_(r);return {}}
 if(p.confirmReceived!==true)publicError_('Confirma que el consultorio ha recibido el importe completo.');
 r.state='confirmed';r.paymentStatus='paid';r.capture='EF-'+uuid_();r.paidAt=new Date().toISOString();put_(r);return {appointment:publicAppointment_(r),notify:r}
}
function cancel_(p){const r=reservation_(p);if(r.state==='held'){r.state='cancelled';r.paymentStatus='not_paid';put_(r);return {state:'cancelled'}}if(r.state==='cancelled'||r.state==='expired')return {state:r.state};publicError_('La reserva requiere verificación. Contacta a la doctora.')}
function appointmentLink_(r){return siteURL_()+'/consulta-privada.html?date='+encodeURIComponent(r.date)+'&booking='+encodeURIComponent(r.id)}
function notify_(r){
 if(testMode_())return 'test';
 let wa='WhatsApp no configurado',mail='correo no enviado',notificationStatus='pending';
 try{
  if(prop_('WA_TOKEN')&&prop_('WA_PHONE_ID')&&prop_('WA_GRAPH_VERSION')&&prop_('WA_PAYMENT_TEMPLATE')&&prop_('WA_LANGUAGE')&&prop_('DOCTOR_WHATSAPP')){
   const link=appointmentLink_(r);
   const summary=r.location+' · '+(r.paymentStatus==='paid'?'Pago verificado USD '+r.price+' · '+(r.paymentMethod==='cash'?'efectivo':r.paymentMethod==='card'?'tarjeta vía PayPal':'PayPal')+' · Ref. '+r.capture:r.paymentStatus==='pending_review'?'Comprobante reportado · pendiente de verificación · Ref. '+r.reportedReference:'Reserva presencial · efectivo pendiente en consultorio');
   const paymentTemplate=prop_('WA_PAYMENT_TEMPLATE');const parameters=[{type:'text',text:r.date},{type:'text',text:r.time}];parameters.push({type:'text',text:summary});parameters.push({type:'text',text:link});
   if(!/^v\d+\.\d+$/.test(prop_('WA_GRAPH_VERSION'))||!/^\d+$/.test(prop_('WA_PHONE_ID')))fail_('WhatsApp config');
   fetchJSON_('https://graph.facebook.com/'+prop_('WA_GRAPH_VERSION')+'/'+prop_('WA_PHONE_ID')+'/messages',{method:'post',contentType:'application/json',headers:{Authorization:'Bearer '+prop_('WA_TOKEN')},payload:JSON.stringify({messaging_product:'whatsapp',to:prop_('DOCTOR_WHATSAPP'),type:'template',template:{name:paymentTemplate,language:{code:prop_('WA_LANGUAGE')},components:[{type:'body',parameters}]}})});wa='WhatsApp aceptado por Meta (entrega no verificada)';notificationStatus='accepted';
  }
 }catch(e){wa='WhatsApp requiere revisión'}
 try{if(prop_('EMAIL_ENABLED')==='true'){
  const receipt=receipt_(r),details=receipt?'\nComprobante de registro: USD '+receipt.amount+' · '+receipt.channel+' · Ref. '+receipt.reference+' · '+receipt.paidAt:r.paymentStatus==='pending_review'?'\nComprobante reportado. Pendiente de revisión por el consultorio. No vuelvas a pagar.':'\nEfectivo pendiente, paga en el consultorio.';
  MailApp.sendEmail(r.email,r.paymentStatus==='paid'?'Cita confirmada':r.paymentStatus==='pending_review'?'Comprobante recibido · cita pendiente de revisión':'Reserva presencial pendiente de pago','Tu cita: '+r.date+' a las '+r.time+' (hora Ecuador). '+r.location+'. '+details+(r.paymentStatus==='pending_review'?'\nEspera la validación del consultorio.': '\nNo necesitas confirmar tu cita nuevamente. Llega o prepárate 10 minutos antes.'));mail='correo al paciente enviado';
 }}catch(e){mail='correo al paciente requiere revisión'}
 try{if(prop_('DOCTOR_EMAIL')){
  const receipt=receipt_(r),body='Cita: '+r.date+' '+r.time+' · '+r.location+' · '+r.service+' · '+r.type+'\n'+(receipt?'Pago recibido: USD '+receipt.amount+' · '+receipt.channel+' · Ref. '+receipt.reference+' · '+receipt.paidAt:r.paymentStatus==='pending_review'?'Referencia reportada: '+r.reportedReference+' (pendiente de verificación en PayPal).':'Efectivo pendiente de cobro.')+'\nVer detalles en la agenda privada: '+appointmentLink_(r);
  const options={to:prop_('DOCTOR_EMAIL'),subject:receipt?'Cita y comprobante de pago':r.paymentStatus==='pending_review'?'Comprobante pendiente de validación':'Reserva presencial pendiente',body};
  if(receipt)options.attachments=[Utilities.newBlob('Registro interno de pago (no factura fiscal)\n'+body,'text/plain','comprobante-'+r.id+'.txt')];
  MailApp.sendEmail(options);mail+='; correo a doctora enviado';
 }}catch(e){mail+='; correo a doctora requiere revisión'}
 try{locked_(()=>{const latest=records_().find(x=>x.id===r.id);if(latest){latest.notice=wa+'; '+mail;latest.notificationStatus=notificationStatus;put_(latest)}})}catch(e){}
 return notificationStatus;
}
function doPost(e){return respond_(()=>{
 enabled_();const text=e.postData&&e.postData.contents;if(!text||text.length>5000)publicError_('Solicitud inválida.');
 const p=JSON.parse(text);let result;
 switch(p.action){
  case 'login':return login_(p);
  case 'logout':auth_(p);CacheService.getScriptCache().remove('auth:'+hash_(p.token));return {};
  case 'adminList':return locked_(()=>adminList_(p));
  case 'block':return locked_(()=>block_(p,false));
  case 'unblock':return locked_(()=>block_(p,true));
  case 'reserve':result=locked_(()=>reserve_(p));break;
  case 'capture':result=locked_(()=>capture_(p));break;
  case 'reportHostedPayment':result=locked_(()=>reportHostedPayment_(p));break;
  case 'approveHostedPayment':result=locked_(()=>approveHostedPayment_(p,false));break;
  case 'cancelHostedPayment':result=locked_(()=>approveHostedPayment_(p,true));break;
  case 'cancel':return locked_(()=>cancel_(p));
  case 'markCashPaid':result=locked_(()=>cashAction_(p,false));break;
  case 'cancelCash':return locked_(()=>cashAction_(p,true));
  default:publicError_('Solicitud inválida.');
 }
 if(result.notify){const r=result.notify;delete result.notify;const notificationStatus=notify_(r);if(result.appointment)result.appointment.notificationStatus=notificationStatus}return result;
})}
