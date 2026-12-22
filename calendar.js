"use strict";
const $=id=>document.getElementById(id);
const form=$("bookingForm"),result=$("bookingResult"),mode=$("modeNotice"),dialog=$("bookingDialog");
const WA="https://wa.me/593980277935";
let month=todayEC().slice(0,7),selected="",selectedTime="",availability={},loading=false,generation=0,submitting=false,paymentSettings={},connected=false,finished=false;
function isManual(){return !demo&&!connected}
function onlineMode(){return $("modalidadPaciente").value==="Consulta online"}
function isAssisted(){return isManual()||(!demo&&connected&&onlineMode()&&!paymentSettings.onlineEnabled)}
function setNotice(text){mode.textContent=text;mode.hidden=!text}
function updateStatus(){
 if(demo){setNotice("Demostración · Citas ficticias, sin cobros ni mensajes.");const link=element("a"," Ver agenda privada de ejemplo.");link.href="consulta-privada.html?demo=1";mode.append(link)}
 else if(loading)setNotice("Consultando la disponibilidad del consultorio…");
 else if(!connected)setNotice("Reserva asistida por WhatsApp. Selecciona tu fecha y hora de preferencia para consultar disponibilidad directamente con la doctora.");
 else if(paymentSettings.testMode)setNotice("Entorno de prueba · Sin pagos reales ni avisos.");
 else setNotice("");
}
function fieldsVisible(visible){$("patientFields").hidden=!visible;$("patientFields").querySelectorAll("input").forEach(e=>{e.disabled=!visible;e.required=visible})}
function validPreference(){return Boolean(selected&&/^\d{2}:\d{2}$/.test(selectedTime)&&new Date(selected+"T"+selectedTime+":00-05:00")>new Date())}
function canChoose(){return !loading&&Boolean(selectedTime)&&Boolean(selected)&&(isManual()?validPreference():availability[selected]?.some(s=>s.time===selectedTime&&s.status==="free"))}
function updateSummary(){
 const chosen=canChoose(),online=onlineMode(),assisted=isAssisted();
 $("selectionSummary").textContent=selected?(dayLabel(selected)+(selectedTime?" · "+selectedTime:" · Elige una hora")):"Selecciona una fecha y un horario.";
 $("selectionHint").textContent=chosen?(isManual()?"Preferencia seleccionada. Ahora elige la modalidad y consulta disponibilidad.":"Horario libre consultado. Elige la modalidad para continuar."):"Primero, selecciona una fecha y una hora.";
 $("selectionHint").hidden=finished;
 $("bookingDetails").disabled=!chosen||submitting;
 fieldsVisible(!demo&&!paymentSettings.testMode&&!assisted&&chosen);
 let title,copy;
 if(online){title="Consulta en línea · PayPal";copy=demo?"El pago será simulado sin ningún cargo.":assisted?"Primero confirma la disponibilidad por WhatsApp. El consultorio te enviará el enlace de PayPal; la cita queda confirmada después del pago.":(paymentSettings.testMode?"Pago de prueba PayPal Sandbox: US$ ":"Pago anticipado: US$ ")+paymentSettings.price+". Reserva el horario y completa el pago para confirmar."}
 else{title="Presencial · Pago en consultorio";copy="No debes pagar por internet. Confirma tu asistencia por WhatsApp y llega 10 minutos antes de tu cita."}
 $("paymentNote").replaceChildren(element("strong",title),element("p",copy));
 $("reserveBtn").disabled=!chosen||submitting||finished;
 $("reserveBtn").textContent=assisted?"Consultar disponibilidad":online?"Revisar y pagar por PayPal":"Revisar y reservar";
 document.querySelectorAll(".agenda-progress span").forEach((s,i)=>s.classList.toggle("current",i===(finished?2:chosen?1:0)));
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
  b.setAttribute("aria-label",dayLabel(d)+", "+label);b.setAttribute("aria-pressed",String(d===selected));if(d===selected)b.classList.add("selected");if(d===todayEC())b.classList.add("today");b.onclick=()=>{if(finished)return;selected=d;selectedTime="";$("preferredTime").value="";render()};grid.append(b);
 }
 $("selectedDate").textContent=selected?dayLabel(selected):"Selecciona una fecha";
 const times=$("timeSlots");times.replaceChildren();const list=availability[selected]||[];
 $("preferredTimeWrap").hidden=loading||!isManual()||!selected; $("preferredTime").disabled=finished||loading||!isManual()||!selected;
 $("availabilityStatus").textContent=loading?"Consultando disponibilidad…":!selected?"Selecciona el día que prefieres.":isManual()?"Indica la hora que deseas consultar. Ningún horario se muestra como libre sin confirmación.":!list.length?"No hay horarios publicados para esta fecha.":list.some(s=>s.status==="free")?"Los horarios libres se pueden seleccionar; los ocupados están bloqueados.":"No quedan horarios libres para esta fecha.";
 for(const s of list){const b=element("button",s.time,"time-slot");b.type="button";if(s.status!=="free"||finished){b.disabled=true}b.append(element("small",s.status==="busy"?"Ocupado":s.status==="free"?"Disponible":"No disponible"));if(s.status==="free")b.onclick=()=>{selectedTime=s.time;render()};if(s.time===selectedTime)b.classList.add("selected");b.setAttribute("aria-pressed",String(s.time===selectedTime));times.append(b)}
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
function stepMonth(n){if(finished)return;const d=dayDate(month+"-01");d.setUTCMonth(d.getUTCMonth()+n);month=dateKey(d).slice(0,7);selected="";$("preferredTime").value="";load()}
$("prevMonth").onclick=()=>stepMonth(-1);$("nextMonth").onclick=()=>stepMonth(1);
$("todayBtn").onclick=()=>{if(finished)return;selected=todayEC();month=selected.slice(0,7);$("preferredTime").value="";load()};
$("modalidadPaciente").onchange=updateSummary;
$("preferredTime").addEventListener("input",e=>{selectedTime=e.target.value;updateSummary()});
function whatsAppLink(message,label){const a=element("a",label,"btn btn-primary");a.href=WA+"?text="+encodeURIComponent(message);a.target="_blank";a.rel="noopener noreferrer";a.referrerPolicy="no-referrer";return a}
function instructionList(online,assisted=false){
 const list=element("ol",undefined,"dialog-list");
 const lines=online?(assisted?["Envía tu solicitud de disponibilidad a la doctora por WhatsApp.","Cuando te confirme el horario, solicita el enlace de PayPal y realiza el pago.","Confirma el pago y tu asistencia en el mismo chat. Prepárate 10 minutos antes de la consulta."]:["Tu horario se reserva temporalmente antes de abrir PayPal (15 minutos).","Completa el pago. Tu cita se confirma únicamente cuando se verifica el cobro.","Confirma tu asistencia por WhatsApp y prepárate 10 minutos antes de la consulta."]):(assisted?["Consulta si la fecha y hora están disponibles por WhatsApp.","Confirma la cita con la doctora. No debes pagar en esta página.","Acude 10 minutos antes y realiza el pago en el consultorio."]:["Registra tu reserva sin pagar en línea.","Confirma tu asistencia por WhatsApp con la doctora.","Llega 10 minutos antes. Realiza el pago en el consultorio."]);
 for(const line of lines)list.append(element("li",line));return list
}
function showDialog(title,summary,body,actions){
 $("dialogTitle").textContent=title;$("dialogSummary").textContent=summary||"";$("dialogSummary").hidden=!summary;$("dialogBody").replaceChildren(...body);$("dialogActions").replaceChildren(...actions);if(!dialog.open)dialog.showModal()
}
function closeDialog(){if(dialog.open)dialog.close()}
$("dialogClose").onclick=closeDialog;
function actionButton(label,fn,secondary=false){const b=element("button",label,"btn "+(secondary?"btn-secondary":"btn-primary"));b.type="button";b.onclick=fn;return b}
$("instructionsBtn").onclick=()=>showDialog(onlineMode()?"Consulta en línea":"Consulta presencial",null,[instructionList(onlineMode(),isAssisted())],[actionButton("Entendido",closeDialog)]);
function confirmationMessage(r){return "Hola, doctora. Quisiera confirmar mi asistencia a la cita del "+dayLabel(r.date)+" a las "+r.time+" (hora de Ecuador), modalidad "+(r.location==="Consulta online"?"en línea":"presencial en Guayaquil")+". "+(r.location==="Consulta online"?"El pago fue completado en la plataforma.":"Realizaré el pago en el consultorio y llegaré 10 minutos antes.")+" Por favor, confírmeme la recepción. Gracias."}
function requestMessage(r){return "Hola, doctora. Me gustaría consultar si tiene disponibilidad para "+(r.location==="Consulta online"?"una consulta en línea":"una cita presencial en Guayaquil")+" el "+dayLabel(r.date)+" a las "+r.time+" (hora Ecuador). "+(r.location==="Consulta online"?"Si el horario está disponible, ¿podría indicarme el valor y enviarme el enlace de PayPal para confirmar la cita?":"Si tiene disponibilidad, por favor indíqueme cómo confirmar la cita y el valor a pagar en el consultorio. Llegaré 10 minutos antes.")+" Muchas gracias."}
function showResult(r,confirmed=true){
 finished=true;form.hidden=true;result.hidden=false;if(availability[r.date]){const slot=availability[r.date].find(s=>s.time===r.time);if(slot)slot.status="busy"}render();
 const test=demo||paymentSettings.testMode||r.testMode,online=r.location==="Consulta online";
 result.replaceChildren(element("h3",confirmed?(test?"Cita ficticia confirmada":"Reserva registrada"):"Reserva pendiente"),element("p",dayLabel(r.date)+" · "+r.time),element("p",r.location));
 result.append(element("p",test?"Esta cita es de prueba. No se envió ningún aviso ni se realizó un cobro.":online?"Pago verificado. Confirma tu asistencia por WhatsApp y prepárate 10 minutos antes.":"No necesitas pagar por internet. Confirma ahora tu asistencia por WhatsApp, llega 10 minutos antes y paga en el consultorio."));
 if(confirmed){
  if(!test){const confirm=whatsAppLink(confirmationMessage(r),"Confirmar asistencia por WhatsApp");result.append(confirm,element("p","Envía el mensaje preparado y espera la respuesta del consultorio.","muted"))}
  result.append(calendarActions(r))
 }
 const restart=element("a","Volver a la agenda","btn btn-secondary");restart.href="agenda.html"+(demo?"?demo=1":"");result.append(restart);
 if(demo){const link=element("a","Ver la cita en la agenda privada de ejemplo","btn btn-primary");link.href="consulta-privada.html?demo=1&date="+encodeURIComponent(r.date);result.append(link)}
 $("selectionSummary").textContent=dayLabel(r.date)+" · "+r.time;
 document.querySelectorAll(".agenda-progress span").forEach((s,i)=>s.classList.toggle("current",i===2));
 if(confirmed)showDialog(test?"Cita de prueba registrada":online?"Pago verificado":"Reserva registrada",dayLabel(r.date)+" · "+r.time,[element("p",test?"Esta es una demostración sin cobros ni mensajes reales.":online?"Tu pago está verificado. Confirma tu asistencia por WhatsApp y prepárate 10 minutos antes.":"Confirma tu asistencia por WhatsApp; llega 10 minutos antes y paga en el consultorio.")],test?[actionButton("Entendido",closeDialog)]:[whatsAppLink(confirmationMessage(r),"Confirmar asistencia por WhatsApp"),actionButton("Ver mi reserva",closeDialog,true)]);
}
function assistedFlow(r){
 const online=r.location==="Consulta online";
 showDialog("Consulta disponibilidad con la doctora",dayLabel(r.date)+" · "+r.time+" · "+(online?"En línea":"Presencial en Guayaquil"),[element("p","No se está reservando ni cobrando nada todavía. Envía la solicitud y espera a que el consultorio confirme el horario."),instructionList(online,true)],[whatsAppLink(requestMessage(r),"Abrir WhatsApp y consultar"),actionButton("Cambiar fecha u hora",closeDialog,true)]);
}
async function submitReservation(payload){
 closeDialog();submitting=true;updateSummary();status("bookingStatus","Procesando…");
 try{
  if(demo){
   const r={...payload,id:crypto.randomUUID(),name:"Paciente de ejemplo",email:"ejemplo@invalid.example",phone:"0000000000",state:"confirmed"};
   if(demoAvailability(month)[selected]?.find(s=>s.time===selectedTime)?.status!=="free")throw Error("Horario ocupado.");
   if(payload.location==="Consulta online"){
    form.hidden=true;result.hidden=false;result.replaceChildren(element("h3","Pago de demostración"),element("p","No se realizará ningún cargo."));
    const b=element("button","Simular pago aprobado","btn btn-primary");b.onclick=()=>{saveDemo([...demoRecords(),r]);showResult(r)};const c=element("a","Cancelar demostración","btn btn-secondary");c.href="agenda.html?demo=1";result.append(b,c)
   }else{saveDemo([...demoRecords(),r]);showResult(r)}
   return
  }
  const data=await api("reserve",payload);if(data.state==="confirmed"){showResult(data.appointment);return}
  sessionStorage.setItem("checkout-reservation",JSON.stringify({id:data.id,token:data.token}));
  if(!data.approvalUrl)throw Error("No se pudo iniciar PayPal.");
  const url=new URL(data.approvalUrl);if(url.protocol!=="https:"||!["www.paypal.com","www.sandbox.paypal.com"].includes(url.hostname))throw Error("Enlace de pago no válido.");
  location.assign(url.href);
 }catch(e){status("bookingStatus",e.message,"error");await load()}finally{submitting=false;if(!finished)updateSummary()}
}
form.onsubmit=e=>{
 e.preventDefault();if(submitting||!canChoose()||finished)return;
 const payload={date:selected,time:selectedTime,location:$("modalidadPaciente").value,type:$("tipoConsultaPaciente").value};
 if(isAssisted()){assistedFlow(payload);return}
 Object.assign(payload,{name:$("nombrePaciente").value.trim(),email:$("correoPaciente").value.trim(),phone:$("telefonoPaciente").value.trim(),consent:paymentSettings.testMode||$("consentimientoPaciente").checked});
 const online=payload.location==="Consulta online";
 showDialog(online?"Revisa tu cita antes de pagar":"Revisa tu cita presencial",dayLabel(payload.date)+" · "+payload.time,[instructionList(online,false)],[actionButton(online?(demo?"Continuar al pago de prueba":"Continuar a PayPal"):"Registrar reserva",()=>submitReservation(payload)),actionButton("Volver",closeDialog,true)]);
};
async function checkoutReturn(){
 const q=new URLSearchParams(location.search),action=q.get("checkout");if(!action||demo||!configured)return;
 form.hidden=true;result.hidden=false;result.replaceChildren(element("h3","Verificando tu reserva…"));
 let ref;try{ref=JSON.parse(sessionStorage.getItem("checkout-reservation")||"null")}catch{}
 if(!ref){result.replaceChildren(element("p","No pudimos identificar la reserva. Contacta a la doctora antes de realizar otro pago."),whatsAppLink("Hola, doctora. Necesito verificar el estado de mi reserva y pago.","Consultar por WhatsApp"));return}
 try{
  const data=await api(action==="cancel"?"cancel":"capture",{...ref,order:q.get("token")||""});
  if(action==="cancel"){sessionStorage.removeItem("checkout-reservation");result.replaceChildren(element("h3","Pago cancelado"),element("p","No se confirmó la cita."));const a=element("a","Elegir otro horario","btn btn-primary");a.href="agenda.html";result.append(a);return}
  if(data.state!=="confirmed")throw Error("El pago está en revisión. No vuelvas a pagar; contacta a la doctora.");
  sessionStorage.removeItem("checkout-reservation");history.replaceState(null,"",location.pathname);showResult(data.appointment)
 }catch(e){result.replaceChildren(element("h3","No pudimos verificar el pago"),element("p",e.message),element("p","No realices otro pago hasta verificar esta reserva."));result.append(whatsAppLink("Hola, doctora. Necesito verificar el estado de mi reserva y pago.","Consultar por WhatsApp"),actionButton("Volver a verificar",checkoutReturn,true))}
}
load().then(checkoutReturn);
