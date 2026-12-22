"use strict";
const $=id=>document.getElementById(id);
let month=todayEC().slice(0,7), selected=todayEC(), selectedTime="", availability={}, loading=false, generation=0, submitting=false, paymentSettings={};
const mode=$("modeNotice"), form=$("bookingForm"), result=$("bookingResult");
if(demo){
 mode.textContent="Demostración · Citas ficticias, no se procesan pagos ni se envían mensajes. No introduzcas datos personales.";
 $("patientFields").hidden=true;
 $("patientFields").querySelectorAll("input").forEach(e=>{e.disabled=true;e.required=false});
 const link=element("a"," Ver agenda privada de ejemplo.");link.href="consulta-privada.html?demo=1";mode.append(link);
}else if(!configured){
 mode.textContent="La reserva automática aún está en configuración. Puedes solicitar tu cita por WhatsApp.";
 const link=element("a"," Ver demostración del calendario.");link.href="agenda.html?demo=1";mode.append(link);
 $("patientFields").hidden=true;$("patientFields").querySelectorAll("input").forEach(e=>{e.disabled=true;e.required=false});
}
function updateSummary(){
 $("selectionSummary").textContent=selectedTime?dayLabel(selected)+" · "+selectedTime:"Selecciona una fecha y un horario.";
 const online=$("modalidadPaciente").value==="Consulta online";
 $("paymentNote").textContent=online?(demo?"En la demostración, el pago será simulado.":paymentSettings.onlineEnabled?(paymentSettings.testMode?"Pago de prueba PayPal Sandbox por US$ ":"Completa el pago de US$ ")+paymentSettings.price+" después de reservar el horario.":"El pago en línea aún no está habilitado; contacta a la doctora."):"La cita presencial no requiere pago en este sitio.";
 $("reserveBtn").disabled=submitting||!selectedTime||!((demo||configured)&&(!online||demo||paymentSettings.onlineEnabled));
 $("reserveBtn").textContent=online?"Reservar y continuar al pago":"Confirmar cita";
}
function render(){
 const first=dayDate(month+"-01"), pad=(first.getUTCDay()+6)%7, grid=$("calendarDays");grid.replaceChildren();
 $("monthLabel").textContent=new Intl.DateTimeFormat("es-EC",{month:"long",year:"numeric",timeZone:"UTC"}).format(first);
 $("prevMonth").disabled=month<=todayEC().slice(0,7);$("nextMonth").disabled=month>=addDays(todayEC(),90).slice(0,7);
 for(let j=0;j<pad;j++)grid.append(element("span"));
 for(let d=month+"-01";d.startsWith(month);d=addDays(d,1)){
  const b=element("button",String(Number(d.slice(-2))),"day");b.type="button";const data=availability[d];const past=d<todayEC()||d>addDays(todayEC(),90)||(demo&&dayDate(d).getUTCDay()===0);
  let label="Disponibilidad sin confirmar";if(past||(data&&data.length===0)){b.disabled=true;label="No disponible"}else if(data?.some(s=>s.status==="free")){label="Disponible"}else if(data?.some(s=>s.status==="busy")){b.classList.add("occupied");label="Ocupado"}else{b.classList.add("unknown")}
  b.setAttribute("aria-label",dayLabel(d)+", "+label);b.setAttribute("aria-pressed",String(d===selected));if(d===selected)b.classList.add("selected");if(d===todayEC())b.classList.add("today");b.onclick=()=>{selected=d;selectedTime="";render()};grid.append(b);
 }
 $("selectedDate").textContent=dayLabel(selected);const times=$("timeSlots");times.replaceChildren();let list=availability[selected]||[];
 $("availabilityStatus").textContent=loading?"Consultando disponibilidad…":!demo&&!configured?"Los horarios reales se mostrarán cuando se active la conexión.":!list.length?"No hay horarios publicados para esta fecha.":list.some(s=>s.status==="free")?"Elige uno de los horarios disponibles.":"No quedan horarios libres para esta fecha.";
 for(const s of list){const b=element("button",s.time,"time-slot");b.type="button";if(s.status!=="free"){b.disabled=true;b.append(element("small",s.status==="busy"?"Ocupado":"No disponible"))}else{b.append(element("small","Disponible"));b.onclick=()=>{selectedTime=s.time;render()}}if(s.time===selectedTime)b.classList.add("selected");b.setAttribute("aria-pressed",String(s.time===selectedTime));times.append(b)}
 updateSummary();
}
async function load(){
 const id=++generation;availability={};selectedTime="";loading=demo||configured;render();
 try{if(demo)availability=demoAvailability(month);else if(configured){const data=await api("availability",{month},true);if(id!==generation)return;availability=data.days;paymentSettings=data.payment||{};if(paymentSettings.testMode){mode.textContent="Entorno de prueba · Usa únicamente datos ficticios. No se envían avisos reales."; $("patientFields").hidden=true; $("patientFields").querySelectorAll("input").forEach(e=>{e.disabled=true;e.required=false})}}}
 catch(e){if(id!==generation)return;mode.textContent="No se pudo consultar la agenda. Intenta actualizar o contacta por WhatsApp."}
 if(id===generation){loading=false;render()}
}
function stepMonth(n){const d=dayDate(month+"-01");d.setUTCMonth(d.getUTCMonth()+n);month=dateKey(d).slice(0,7);selected=month+"-01";load()}
$("prevMonth").onclick=()=>stepMonth(-1);$("nextMonth").onclick=()=>stepMonth(1);$("todayBtn").onclick=()=>{selected=todayEC();month=selected.slice(0,7);load()};$("modalidadPaciente").onchange=updateSummary;
function showResult(r,confirmed=true){
 form.hidden=true;result.hidden=false;result.replaceChildren(element("h3",confirmed?(demo||paymentSettings.testMode?"Cita ficticia confirmada":"Cita confirmada"):"Reserva pendiente"),element("p",dayLabel(r.date)+" · "+r.time),element("p",r.location));
 result.append(element("p",demo?"Este resultado es una demostración. No se envió ningún aviso ni se realizó un cobro.":confirmed?(paymentSettings.testMode?"Reserva de prueba; no se enviaron avisos.":"Guarda esta fecha en tu calendario."):"La confirmación depende de la verificación del pago."));
 if(confirmed)result.append(calendarActions(r));
 const restart=element("a","Volver a la agenda","btn btn-secondary");restart.href="agenda.html"+(demo?"?demo=1":"");result.append(restart);
 if(demo){const link=element("a","Ver la cita en la agenda privada de ejemplo","btn btn-primary");link.href="consulta-privada.html?demo=1&date="+encodeURIComponent(r.date);result.append(link)}
 document.querySelectorAll(".agenda-progress span").forEach((s,i)=>s.classList.toggle("current",i===2));load();
}
form.onsubmit=async e=>{
 e.preventDefault();if(submitting||!selectedTime)return;
 const payload={date:selected,time:selectedTime,location:$("modalidadPaciente").value,type:$("tipoConsultaPaciente").value};
 submitting=true;updateSummary();status("bookingStatus","Procesando…");
 try{
  if(demo){const r={...payload,id:crypto.randomUUID(),name:"Paciente de ejemplo",email:"ejemplo@invalid.example",phone:"0000000000",state:"confirmed"};if(demoAvailability(month)[selected].find(s=>s.time===selectedTime)?.status!=="free")throw Error("Horario ocupado.");if(payload.location==="Consulta online"){form.hidden=true;result.hidden=false;result.replaceChildren(element("h3","Pago de demostración"),element("p","No se realizará ningún cargo. El horario se confirma solo al simular el pago."));const b=element("button","Simular pago aprobado","btn btn-primary");b.onclick=()=>{saveDemo([...demoRecords(),r]);showResult(r)};const c=element("a","Cancelar demostración","btn btn-secondary");c.href="agenda.html?demo=1";result.append(b,c)}else{saveDemo([...demoRecords(),r]);showResult(r)}return}
  Object.assign(payload,{name:$("nombrePaciente").value.trim(),email:$("correoPaciente").value.trim(),phone:$("telefonoPaciente").value.trim(),consent:paymentSettings.testMode||$("consentimientoPaciente").checked});
  const data=await api("reserve",payload);if(data.state==="confirmed"){showResult(data.appointment);return}
  // Only an opaque reservation token is retained, never patient details.
  sessionStorage.setItem("checkout-reservation",JSON.stringify({id:data.id,token:data.token}));
  if(!data.approvalUrl)throw Error("No se pudo iniciar PayPal.");
  const url=new URL(data.approvalUrl);if(url.protocol!=="https:"||!["www.paypal.com","www.sandbox.paypal.com"].includes(url.hostname))throw Error("Enlace de pago no válido.");
  location.assign(url.href);
 }catch(e){status("bookingStatus",e.message,"error");await load()}finally{submitting=false;updateSummary()}
};
async function checkoutReturn(){
 const q=new URLSearchParams(location.search),action=q.get("checkout");if(!action||demo||!configured)return;
 form.hidden=true;result.hidden=false;result.replaceChildren(element("h3","Verificando tu reserva…"));
 let ref;try{ref=JSON.parse(sessionStorage.getItem("checkout-reservation")||"null")}catch{}
 if(!ref){result.replaceChildren(element("p","No pudimos identificar la reserva. Contacta a la doctora antes de realizar otro pago."));return}
 try{
  const data=await api(action==="cancel"?"cancel":"capture",{...ref,order:q.get("token")||""});
  if(action==="cancel"){sessionStorage.removeItem("checkout-reservation");result.replaceChildren(element("h3","Pago cancelado"),element("p","No se confirmó la cita."));const a=element("a","Elegir otro horario","btn btn-primary");a.href="agenda.html";result.append(a);return}
  if(data.state!=="confirmed")throw Error("El pago está en revisión. No vuelvas a pagar; contacta a la doctora.");
  sessionStorage.removeItem("checkout-reservation");history.replaceState(null,"",location.pathname);showResult(data.appointment);
 }catch(e){result.replaceChildren(element("h3","No pudimos verificar el pago"),element("p",e.message),element("p","No realices otro pago hasta verificar esta reserva."));const b=element("button","Volver a verificar","btn btn-secondary");b.onclick=checkoutReturn;result.append(b)}
}
load();checkoutReturn();
