"use strict";
const $=id=>document.getElementById(id);
const form=$("bookingForm"),result=$("bookingResult"),mode=$("modeNotice"),dialog=$("bookingDialog");
const WA="https://wa.me/593980277935";
let month=todayEC().slice(0,7),selected="",selectedTime="",availability={},loading=false,generation=0,submitting=false,paymentSettings={},connected=false,finished=false,started=false,pendingDemo=false;
function isManual(){return !demo&&!connected}
function onlineMode(){return $("modalidadPaciente").value==="Consulta online"}
function method(){return $("paymentMethod").value}
function cashMode(){return method()==="cash"}
function methodEnabled(){return demo||connected&&(cashMode()?paymentSettings.cashEnabled:onlineMode()?paymentSettings.onlineEnabled:paymentSettings.inPersonEnabled)}
function isAssisted(){return !demo&&(isManual()||!methodEnabled())}
function hostedURL(){try{const u=new URL(window.PAYPAL_HOSTED_URL||"");return u.protocol==="https:"&&u.hostname==="www.paypal.com"&&/^\/ncp\/payment\/[A-Za-z0-9]+$/.test(u.pathname)&&!u.search&&!u.hash?u.href:""}catch{return ""}}
function hostedPrice(location){const p=window.PAYPAL_HOSTED_PRICES?.[location==="Consulta online"?"online":"inPerson"]||"";return /^\d{1,5}\.\d{2}$/.test(p)&&Number(p)>0?p:""}
function useHosted(){return !demo&&!configured&&!cashMode()&&Boolean(hostedURL())}
function useServerHosted(){return !demo&&connected&&!cashMode()&&!methodEnabled()&&Boolean(onlineMode()?paymentSettings.hostedOnlineEnabled:paymentSettings.hostedInPersonEnabled)}
function isHosted(){return useHosted()||useServerHosted()}
function methodOptions(){const old=method(),options=[new Option("Selecciona cómo deseas pagar",""),new Option("PayPal","paypal"),new Option("Tarjeta de débito o crédito mediante PayPal","card")];if(!onlineMode())options.push(new Option("Efectivo en el consultorio","cash"));$("paymentMethod").replaceChildren(...options);if(options.some(o=>o.value===old))$("paymentMethod").value=old}
const serviceFields=[$("servicioPaciente"),$("modalidadPaciente"),$("tipoConsultaPaciente")];
function updateService(){if(submitting||finished||pendingDemo)return;generation++;started=false;selected="";selectedTime="";availability={};$("calendarStage").hidden=true;$("checkAvailability").disabled=!$("servicioPaciente").value||!$("modalidadPaciente").value;methodOptions();document.querySelectorAll(".agenda-progress span").forEach((s,i)=>s.classList.toggle("current",i===0));}
serviceFields.forEach(e=>e.addEventListener("change",updateService));
$("checkAvailability").onclick=()=>{started=true;$("calendarStage").hidden=false;selected="";selectedTime="";$("preferredTime").value="";methodOptions();load();$("calendarStage").scrollIntoView({behavior:"smooth",block:"start"})};
$("paymentMethod").onchange=updateSummary;
function setNotice(text){mode.textContent=text;mode.hidden=!text}
function updateStatus(){
 if(demo){setNotice("Demostración · Citas ficticias compartidas entre pestañas de este navegador; sin cobros ni mensajes.");const link=element("a"," Ver agenda privada de ejemplo.");link.href="consulta-privada.html?demo=1";mode.append(link)}
 else if(loading)setNotice("Consultando la disponibilidad del consultorio…");
 else if(!connected)setNotice(!configured&&hostedURL()?"Pago mediante enlace PayPal. Elige fecha y hora de preferencia; aún no hay disponibilidad compartida. Después del pago, envía el comprobante al consultorio. La cita queda pendiente hasta validar el pago y el horario.":"La disponibilidad no está conectada. Solicita atención por WhatsApp; no se realizará ningún cobro automáticamente.");
 else if(paymentSettings.testMode)setNotice("Entorno de prueba · Sin pagos reales ni avisos.");
 else setNotice("");
}
function fieldsVisible(visible){$("patientFields").hidden=!visible;$("patientFields").querySelectorAll("input").forEach(e=>{e.disabled=!visible;e.required=visible})}
function validPreference(){return Boolean(selected&&/^\d{2}:\d{2}$/.test(selectedTime)&&new Date(selected+"T"+selectedTime+":00-05:00")>new Date())}
function canChoose(){return !loading&&Boolean(selectedTime)&&Boolean(selected)&&(isManual()?validPreference():availability[selected]?.some(s=>s.time===selectedTime&&s.status==="free"))}
function updateSummary(){
 const chosen=canChoose(),online=onlineMode(),assisted=isAssisted(),cash=cashMode(),hasMethod=Boolean(method());
 $("selectionSummary").textContent=selected?(dayLabel(selected)+(selectedTime?" · "+selectedTime:" · Elige una hora")):"Selecciona una fecha y un horario.";
 $("selectionHint").textContent=chosen?(isManual()?"Preferencia seleccionada. Elige tu método de pago.":"Horario libre consultado. Elige cómo pagar."):"Primero, selecciona una fecha y una hora.";
 $("selectionHint").hidden=finished;
 $("bookingDetails").disabled=!chosen||submitting;
 fieldsVisible(!demo&&!paymentSettings.testMode&&(!assisted||useServerHosted())&&chosen&&hasMethod);
 let title="Selecciona el método de pago",copy="Paga después de elegir un turno. La agenda no solicita datos de tu tarjeta.";
 if(hasMethod){
  if(cash){title="Efectivo en consultorio";copy=assisted?"Solicita el horario por WhatsApp. Paga en efectivo en el consultorio y llega 10 minutos antes.":"La reserva bloquea el horario y queda pendiente de pago. Llega 10 minutos antes y paga en el consultorio."}
  else{title=method()==="card"?"Tarjeta de débito o crédito vía PayPal":"Pago por PayPal";const price=online?paymentSettings.onlinePrice:paymentSettings.inPersonPrice;copy=demo?"Importe ficticio: USD "+(online?"40.00":"50.00")+". No se cobrará dinero real.":isHosted()?((useServerHosted()?price:hostedPrice($("modalidadPaciente").value))?"Importe de la consulta: USD "+(useServerHosted()?price:hostedPrice($("modalidadPaciente").value))+". ":"Utiliza únicamente el importe oficial ya acordado. Si no lo conoces, no pagues todavía. ")+"Abre PayPal y vuelve a esta página para enviar el comprobante. "+(useServerHosted()?"El horario queda retenido mientras pagas.":"La hora elegida es una preferencia, no una reserva confirmada."):assisted?"El pago electrónico no está disponible; contacta al consultorio.":("Total anticipado: USD "+price+". La cita se registra automáticamente al verificar el pago.");if(method()==="card")copy+=" La opción de tarjeta depende de la disponibilidad de PayPal."}
 }
 $("paymentNote").replaceChildren(element("strong",title),element("p",copy));
 $("reserveBtn").disabled=!chosen||!hasMethod||submitting||finished;
 if(hasMethod&&cash&&!assisted){const price=demo?"50.00":paymentSettings.inPersonPrice;copy="Importe "+(demo?"ficticio ":"")+"USD "+price+". "+copy;$("paymentNote").replaceChildren(element("strong",title),element("p",copy))}
 $("reserveBtn").textContent=isHosted()?"Ir al pago":assisted?(cash?"Solicitar reserva en efectivo":"Solicitar cita por WhatsApp"):cash?"Reservar cita":demo?"Ir al pago de prueba":"Ir al pago";
 document.querySelectorAll(".agenda-progress span").forEach((s,i)=>s.classList.toggle("current",i===(finished?3:!started?0:chosen?2:1)));

}
function render(){
 const first=dayDate(month+"-01"),pad=(first.getUTCDay()+6)%7,grid=$("calendarDays");grid.replaceChildren();
 $("monthLabel").textContent=new Intl.DateTimeFormat("es-EC",{month:"long",year:"numeric",timeZone:"UTC"}).format(first);
 $("prevMonth").disabled=month<=todayEC().slice(0,7);$("nextMonth").disabled=month>=addDays(todayEC(),90).slice(0,7);
 $("liveLegend").hidden=isManual()||loading;$("manualLegend").hidden=!isManual()||loading;
 for(let j=0;j<pad;j++)grid.append(element("span"));
 for(let d=month+"-01";d.startsWith(month);d=addDays(d,1)){
  const b=element("button",String(Number(d.slice(-2))),"day");b.type="button"; const data=availability[d],past=d<todayEC()||d>addDays(todayEC(),90)||(demo&&dayDate(d).getUTCDay()===0);
  let label="Disponibilidad por consultar";if(past||(!isManual()&&!loading&&data&&data.length===0)){b.disabled=true;label="No disponible"}else if(loading){b.disabled=true;b.classList.add("unknown");label="Consultando"}else if(data?.some(s=>s.status==="free")){label="Disponible"}else if(data?.some(s=>s.status==="busy")){b.classList.add("occupied");label="Ocupado"}else{b.classList.add("unknown")}
  b.setAttribute("aria-label",dayLabel(d)+", "+label);b.setAttribute("aria-pressed",String(d===selected));if(d===selected)b.classList.add("selected");if(d===todayEC())b.classList.add("today");b.onclick=()=>{if(finished||submitting||pendingDemo)return;selected=d;selectedTime="";$("preferredTime").value="";render()};grid.append(b);
 }
 $("selectedDate").textContent=selected?dayLabel(selected):"Selecciona una fecha";
 const times=$("timeSlots");times.replaceChildren();const list=availability[selected]||[];
 $("preferredTimeWrap").hidden=loading||!isManual()||!selected; $("preferredTime").disabled=finished||loading||!isManual()||!selected;
 $("availabilityStatus").textContent=loading?"Consultando disponibilidad…":!selected?"Selecciona el día que prefieres.":isManual()?"Indica la hora que prefieres. La disponibilidad real requiere validación; no se muestra ningún turno como libre.":!list.length?"No hay horarios publicados para esta fecha.":list.some(s=>s.status==="free")?"Los horarios libres se pueden seleccionar; los ocupados están bloqueados.":"No quedan horarios libres para esta fecha.";
 for(const s of list){const b=element("button",s.time,"time-slot");b.type="button";if(s.status!=="free"||finished||pendingDemo||submitting){b.disabled=true}b.append(element("small",s.status==="busy"?"Ocupado":s.status==="free"?"Disponible":"No disponible"));if(s.status==="free")b.onclick=()=>{if(pendingDemo||submitting||finished)return;selectedTime=s.time;render()};if(s.time===selectedTime)b.classList.add("selected");b.setAttribute("aria-pressed",String(s.time===selectedTime));times.append(b)}
 updateSummary();
}
async function load(){
 const id=++generation;availability={};selectedTime="";connected=false;paymentSettings={};loading=demo||configured;updateStatus();render();
 try{
  if(demo){availability=demoAvailability(month);connected=true}
  else if(configured){const data=await api("availability",{month},true);if(id!==generation)return;if(!data.days||typeof data.days!=="object")throw Error("Agenda no disponible");availability=data.days;paymentSettings=data.payment||{};connected=true}
 }catch(e){if(id!==generation)return;connected=false;availability={}}
 if(id===generation){loading=false;updateStatus();render()}
}
function stepMonth(n){if(finished||submitting||pendingDemo)return;const d=dayDate(month+"-01");d.setUTCMonth(d.getUTCMonth()+n);month=dateKey(d).slice(0,7);selected="";$("preferredTime").value="";load()}
$("prevMonth").onclick=()=>stepMonth(-1);$("nextMonth").onclick=()=>stepMonth(1);
$("todayBtn").onclick=()=>{if(finished||submitting||pendingDemo)return;selected=todayEC();month=selected.slice(0,7);$("preferredTime").value="";load()};

$("preferredTime").addEventListener("input",e=>{selectedTime=e.target.value;updateSummary()});
function whatsAppLink(message,label){const a=element("a",label,"btn btn-primary");a.href=WA+"?text="+encodeURIComponent(message);a.target="_blank";a.rel="noopener noreferrer";a.referrerPolicy="no-referrer";return a}
function instructionList(cash,assisted=false){
 const list=element("ol",undefined,"dialog-list");
 const lines=cash?(assisted?["Consulta si la fecha y hora están disponibles por WhatsApp.","Solicita que el consultorio reserve tu cita con pago en efectivo.","Acude 10 minutos antes. Paga en el consultorio; el cobro queda pendiente hasta que se registre."]:["Registra tu reserva sin pagar en línea. El turno se bloquea.","La cita queda registrada con efectivo pendiente. Se notifica al consultorio automáticamente.","Llega 10 minutos antes. Paga en el consultorio; allí se registra el efectivo."]):(assisted?["Envía la solicitud de disponibilidad por WhatsApp.","Cuando confirmen el horario, solicita el enlace de PayPal y paga con PayPal o tarjeta, si está disponible.","Comparte el comprobante en el mismo chat para que el consultorio registre la cita. Prepárate o llega 10 minutos antes."]:["El turno se bloquea durante 15 minutos antes de abrir PayPal.","Completa el pago por PayPal o tarjeta si PayPal la ofrece. La cita se confirma tras verificar el cobro.","La cita y el comprobante se registran automáticamente; no necesitas confirmarla otra vez. Prepárate o llega 10 minutos antes."]);
 for(const line of lines)list.append(element("li",line));return list
}
function showDialog(title,summary,body,actions){
 $("dialogTitle").textContent=title;$("dialogSummary").textContent=summary||"";$("dialogSummary").hidden=!summary;$("dialogBody").replaceChildren(...body);$("dialogActions").replaceChildren(...actions);if(!dialog.open)dialog.showModal()
}
function closeDialog(){if(dialog.open)dialog.close()}
$("dialogClose").onclick=closeDialog;
function actionButton(label,fn,secondary=false){const b=element("button",label,"btn "+(secondary?"btn-secondary":"btn-primary"));b.type="button";b.onclick=fn;return b}
$("instructionsBtn").onclick=()=>showDialog(onlineMode()?"Consulta en línea":"Consulta presencial",null,isHosted()?[element("p","Abre PayPal, paga únicamente el importe oficial y vuelve a esta página. Introduce la referencia y adjunta el comprobante por WhatsApp. La cita se registra al validar el pago y el horario.")]:[instructionList(cashMode(),isAssisted())],[actionButton("Entendido",closeDialog)]);
function requestMessage(r){return "Hola, doctora. Me gustaría consultar disponibilidad para "+(r.location==="Consulta online"?"una consulta en línea":"una cita presencial en Guayaquil")+" el "+dayLabel(r.date)+" a las "+r.time+" (hora Ecuador). Servicio solicitado: "+r.service+". "+(r.paymentMethod==="cash"?"Si está disponible, quisiera reservar y pagar en efectivo en el consultorio. Llegaré 10 minutos antes.":"Si el horario está disponible, ¿podría indicarme el valor y enviarme el enlace de PayPal para confirmar la cita?"+(r.paymentMethod==="card"?" Deseo pagar con tarjeta de débito o crédito, si está disponible.":""))+" Muchas gracias."}
function showResult(r){
 finished=true;serviceFields.forEach(e=>e.disabled=true);$("checkAvailability").disabled=true;form.hidden=true;result.hidden=false;
 selected=r.date;selectedTime=r.time;const test=demo||paymentSettings.testMode||r.testMode,paid=r.paymentStatus==="paid",cash=r.paymentStatus==="pending_cash";
 if(availability[r.date]){const slot=availability[r.date].find(s=>s.time===r.time);if(slot)slot.status="busy"}render();
 const title=test?(paid?"Pago de prueba verificado":"Reserva ficticia · efectivo pendiente"):paid?"Cita confirmada · pago verificado":"Reserva registrada · pago pendiente";
 const message=test?"Datos ficticios. No se cobró ni se envió ningún aviso real.":cash?"El horario está reservado. Paga en efectivo en el consultorio y llega 10 minutos antes. No necesitas confirmar de nuevo.":"Tu pago fue verificado y tu cita quedó registrada. No necesitas confirmar de nuevo. Llega o prepárate 10 minutos antes.";
 result.replaceChildren(element("h3",title),element("p",dayLabel(r.date)+" · "+r.time),element("p",[r.service,r.location].filter(Boolean).join(" · ")),element("p",message));
 if(!test)result.append(element("p",r.notificationStatus==="accepted"?"El servicio de WhatsApp aceptó el aviso para la doctora.":"Tu reserva permanece guardada. El aviso de WhatsApp está pendiente de verificación."));
 if(paid&&r.receipt)result.append(receiptCard(r));
 result.append(calendarActions(r));
 const restart=element("a","Volver a la agenda","btn btn-secondary");restart.href="agenda.html"+(demo?"?demo=1":"");result.append(restart);
 if(demo){const link=element("a","Ver la cita en la agenda privada de ejemplo","btn btn-primary");link.href="consulta-privada.html?demo=1&date="+encodeURIComponent(r.date);result.append(link)}
 $("selectionSummary").textContent=dayLabel(r.date)+" · "+r.time;document.querySelectorAll(".agenda-progress span").forEach((s,i)=>s.classList.toggle("current",i===3));
 closeDialog();result.scrollIntoView({behavior:"smooth",block:"start"});
}
const HOSTED_KEY="gastro-hosted-checkout-v1";
function hostedMessage(r,reference){return "Hola, doctora. Envío mi comprobante de pago para solicitar el registro de mi cita.\nServicio: "+r.service+"\nModalidad: "+r.location+"\nFecha: "+dayLabel(r.date)+"\nHora: "+r.time+" (Ecuador)\nMétodo: "+(r.paymentMethod==="card"?"Tarjeta vía PayPal":"PayPal")+"\nCódigo de solicitud: "+r.id+(reference?"\nReferencia de pago: "+reference:"")+"\nAdjunto el comprobante para que se verifiquen el pago y el horario. Gracias."}
function hostedCheckout(r,openPayment=false){
 const safeURL=new URL(r.approvalUrl);if(safeURL.protocol!=="https:"||!["www.paypal.com","www.sandbox.paypal.com"].includes(safeURL.hostname)||!/^\/ncp\/payment\/[A-Za-z0-9]+$/.test(safeURL.pathname)||safeURL.search||safeURL.hash)throw Error("Enlace de pago no válido.");
 closeDialog();finished=true;started=true;calendarStageOpen();serviceFields.forEach(e=>e.disabled=true);$("checkAvailability").disabled=true;form.hidden=true;result.hidden=false;
 selected=r.date;selectedTime=r.time;month=r.date.slice(0,7);if(r.server&&availability[r.date]){const slot=availability[r.date].find(s=>s.time===r.time);if(slot)slot.status="busy"}render();$("selectionSummary").textContent=dayLabel(r.date)+" · "+r.time;document.querySelectorAll(".agenda-progress span").forEach((s,i)=>s.classList.toggle("current",i===3));
 const amount=r.price?"Total: USD "+r.price:"Importe oficial acordado con el consultorio";
 result.replaceChildren(element("h3","Completa tu pago y envía el comprobante"),element("p",dayLabel(r.date)+" · "+r.time+" · "+r.location),element("p",r.service),element("strong",amount),element("p",r.server?"Tu turno está retenido temporalmente. El comprobante queda pendiente de validación.":"La hora elegida todavía no es una reserva. El consultorio debe validar el pago y confirmar disponibilidad. Si no conoces el valor oficial, no realices un pago."));
 const link=element("a","Abrir PayPal","btn btn-secondary");link.href=r.approvalUrl;link.target="_blank";link.rel="noopener noreferrer";link.referrerPolicy="no-referrer";result.append(link);
 const proof=element("form",undefined,"form");const label=element("label","Referencia de transacción PayPal");const input=element("input");input.type="text";input.maxLength=80;input.autocomplete="off";input.placeholder="Ej. referencia del comprobante";input.required=!!r.server;label.append(input);const hint=element("p","Después de pagar, abre WhatsApp y adjunta la captura o PDF del comprobante antes de enviarlo.");const button=element("button","Enviar comprobante por WhatsApp","btn btn-primary");button.type="submit";const info=element("p","","status-box");proof.append(label,hint,button,info);result.append(proof);
 const go=()=>{info.textContent="WhatsApp abrirá el mensaje; adjunta el comprobante antes de enviarlo. La cita aún no está confirmada.";location.assign(WA+"?text="+encodeURIComponent(hostedMessage(r,input.value.trim())))};
 proof.onsubmit=async e=>{e.preventDefault();if(submitting)return;const ref=input.value.trim();if(ref&&!/^[A-Za-z0-9 ._-]{5,80}$/.test(ref)){info.textContent="Introduce una referencia de transacción válida.";return}if(!r.server){go();return}submitting=true;button.disabled=true;info.textContent="Registrando referencia…";try{const v=await api("reportHostedPayment",{id:r.id,token:r.token,reference:ref});info.textContent="Comprobante reportado. El turno queda pendiente de validación; adjunta el comprobante por WhatsApp.";const wa=whatsAppLink(hostedMessage(r,ref),"Abrir WhatsApp y adjuntar comprobante");proof.replaceChildren(info,wa);try{sessionStorage.removeItem(HOSTED_KEY)}catch{}}catch(e){info.textContent=e.message+" No realices otro pago.";button.disabled=false;const fallback=whatsAppLink(hostedMessage(r,ref),"Enviar comprobante al consultorio");result.append(fallback)}finally{submitting=false}};
 result.append(element("p","Si ya pagaste, no vuelvas a pagar. Envía tu comprobante y espera la validación.", "muted"));const back=element("a","Volver al calendario","btn btn-secondary");back.href="agenda.html";back.onclick=()=>{try{sessionStorage.removeItem(HOSTED_KEY)}catch{}};result.append(back);result.scrollIntoView({behavior:"smooth",block:"start"});
 if(openPayment)window.open(r.approvalUrl,"_blank","noopener,noreferrer");
}
function calendarStageOpen(){$("calendarStage").hidden=false;}
function saveHosted(r){try{sessionStorage.setItem(HOSTED_KEY,JSON.stringify(r))}catch{}}
function startHosted(r){const data={...r,id:"SOL-"+crypto.randomUUID(),approvalUrl:hostedURL(),price:hostedPrice(r.location),server:false};saveHosted(data);hostedCheckout(data,true)}
function restoreHosted(){if(demo||new URLSearchParams(location.search).has("checkout"))return;try{const r=JSON.parse(sessionStorage.getItem(HOSTED_KEY)||"null");if(!r||!r.approvalUrl||!r.date||!r.time||!r.id)return;const u=new URL(r.approvalUrl);if(u.protocol!=="https:"||!["www.paypal.com","www.sandbox.paypal.com"].includes(u.hostname))return;for(const [id,value] of [["servicioPaciente",r.service],["modalidadPaciente",r.location],["tipoConsultaPaciente",r.type]])$(id).value=value;hostedCheckout(r,false)}catch{}}
function assistedFlow(r){
 // Sin backend no hay reserva ni pago verificable: enviar al chat, sin modal adicional.
 const link=WA+"?text="+encodeURIComponent(requestMessage(r));location.assign(link);
}
async function submitReservation(payload,paymentTab=null){
 closeDialog();submitting=true;serviceFields.forEach(e=>e.disabled=true);$("checkAvailability").disabled=true;updateSummary();status("bookingStatus","Procesando…");
 try{
  if(demo){
   const cash=payload.paymentMethod==="cash";
   const r={...payload,id:crypto.randomUUID(),name:"Paciente de ejemplo",email:"ejemplo@invalid.example",phone:"0000000000",state:cash?"cash_pending":"held",paymentStatus:cash?"pending_cash":"pending_payment",price:payload.location==="Consulta online"?"40.00":"50.00",testMode:true,expires:Date.now()+900000};
   await demoTransaction(()=>{if(demoAvailability(month)[r.date]?.find(s=>s.time===r.time)?.status!=="free")throw Error("Horario ocupado.");saveDemo([...demoRecords(),r])});
   if(!cash){
    pendingDemo=true;availability=demoAvailability(month);render();form.hidden=true;result.hidden=false;result.replaceChildren(element("h3","Pago de demostración"),element("p","Turno retenido durante 15 minutos. No se realizará ningún cargo."));
    const b=element("button","Simular pago aprobado","btn btn-primary");
    b.onclick=async()=>{b.disabled=true;try{await demoTransaction(()=>{const records=demoRecords(),i=records.findIndex(x=>x.id===r.id);if(i<0||records[i].state!=="held"||records[i].expires<=Date.now())throw Error("La reserva de prueba venció.");r.state="confirmed";r.paymentStatus="paid";r.receipt={reference:"PRUEBA-"+crypto.randomUUID(),amount:r.price,currency:"USD",paidAt:new Date().toISOString(),channel:"PayPal (simulado)",booking:r.id};records[i]=r;saveDemo(records)});pendingDemo=false;showResult(r)}catch(e){result.append(element("p",e.message));b.disabled=false}};
    const c=actionButton("Cancelar demostración",async()=>{await demoTransaction(()=>saveDemo(demoRecords().filter(x=>x.id!==r.id||x.state!=="held")));location.assign("agenda.html?demo=1")},true);result.append(b,c)
   }else showResult(r)
   return
  }
  const data=await api("reserve",payload);if(["confirmed","cash_pending"].includes(data.state)){if(paymentTab&&!paymentTab.closed)paymentTab.close();showResult(data.appointment);return}
  if(data.state==="hosted_held"){const r={id:data.id,token:data.token,date:payload.date,time:payload.time,location:payload.location,service:payload.service,type:payload.type,paymentMethod:payload.paymentMethod,price:data.price,approvalUrl:data.approvalUrl,server:true};saveHosted(r);hostedCheckout(r,false);if(paymentTab&&!paymentTab.closed)paymentTab.location.assign(r.approvalUrl);return}
  if(paymentTab&&!paymentTab.closed)paymentTab.close();sessionStorage.setItem("checkout-reservation",JSON.stringify({id:data.id,token:data.token}));
  if(!data.approvalUrl)throw Error("No se pudo iniciar PayPal.");
  const url=new URL(data.approvalUrl);if(url.protocol!=="https:"||!["www.paypal.com","www.sandbox.paypal.com"].includes(url.hostname))throw Error("Enlace de pago no válido.");
  location.assign(url.href);
 }catch(e){if(paymentTab&&!paymentTab.closed)paymentTab.close();status("bookingStatus",e.message,"error");await load()}finally{submitting=false;if(!finished&&!pendingDemo){serviceFields.forEach(e=>e.disabled=false);$("checkAvailability").disabled=false;updateSummary()}}
}
form.onsubmit=e=>{
 e.preventDefault();if(submitting||!canChoose()||!method()||finished)return;
 const payload={date:selected,time:selectedTime,location:$("modalidadPaciente").value,type:$("tipoConsultaPaciente").value,service:$("servicioPaciente").value,paymentMethod:method()};
 if(useHosted()){startHosted(payload);return}
 if(isAssisted()&&!useServerHosted()){assistedFlow(payload);return}
 Object.assign(payload,{name:$("nombrePaciente").value.trim(),email:$("correoPaciente").value.trim(),phone:$("telefonoPaciente").value.trim(),consent:paymentSettings.testMode||$("consentimientoPaciente").checked});
 let paymentTab=null;if(useServerHosted()){paymentTab=window.open("about:blank","_blank");if(paymentTab)paymentTab.opener=null}submitReservation(payload,paymentTab);
};
async function checkoutReturn(){
 const q=new URLSearchParams(location.search),action=q.get("checkout");if(!action||demo||!configured)return;
 started=true;$("calendarStage").hidden=false;serviceFields.forEach(e=>e.disabled=true);$("checkAvailability").disabled=true;form.hidden=true;result.hidden=false;result.replaceChildren(element("h3","Verificando tu reserva…"));
 let ref;try{ref=JSON.parse(sessionStorage.getItem("checkout-reservation")||"null")}catch{}
 if(!ref){result.replaceChildren(element("p","No pudimos identificar la reserva. Contacta a la doctora antes de realizar otro pago."),whatsAppLink("Hola, doctora. Necesito verificar el estado de mi reserva y pago.","Consultar por WhatsApp"));return}
 try{
  const data=await api(action==="cancel"?"cancel":"capture",{...ref,order:q.get("token")||""});
  if(action==="cancel"){sessionStorage.removeItem("checkout-reservation");result.replaceChildren(element("h3","Pago cancelado"),element("p","No se confirmó la cita."));const a=element("a","Elegir otro horario","btn btn-primary");a.href="agenda.html";result.append(a);return}
  if(data.state!=="confirmed")throw Error("El pago está en revisión. No vuelvas a pagar; contacta a la doctora.");
  sessionStorage.removeItem("checkout-reservation");history.replaceState(null,"",location.pathname);showResult(data.appointment)
 }catch(e){result.replaceChildren(element("h3","No pudimos verificar el pago"),element("p",e.message),element("p","No realices otro pago hasta verificar esta reserva."));result.append(whatsAppLink("Hola, doctora. Necesito verificar el estado de mi reserva y pago.","Consultar por WhatsApp"),actionButton("Volver a verificar",checkoutReturn,true))}
}
let refreshing=false;
async function refreshAvailability(){
 if(demo||!configured||!connected||!started||submitting||finished||pendingDemo||loading||refreshing||document.hidden||dialog.open)return;
 refreshing=true;const m=month,rev=generation;
 try{const data=await api("availability",{month:m},true);if(rev!==generation||m!==month||submitting||dialog.open||finished)return;availability=data.days;paymentSettings=data.payment||{};if(selectedTime&&!availability[selected]?.some(s=>s.time===selectedTime&&s.status==="free")){selectedTime="";status("bookingStatus","El turno cambió de disponibilidad. Selecciona otro.","error")}render()}catch{}finally{refreshing=false}
}
setInterval(refreshAvailability,30000);window.addEventListener("focus",refreshAvailability);
window.addEventListener("storage",e=>{if(demo&&e.key===DEMO_KEY&&started&&!finished){availability=demoAvailability(month);if(!pendingDemo&&selectedTime&&!availability[selected]?.some(x=>x.time===selectedTime&&x.status==="free"))selectedTime="";render()}});
updateService();updateStatus();if(new URLSearchParams(location.search).has("checkout"))load().then(checkoutReturn);

restoreHosted();
