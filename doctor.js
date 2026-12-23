"use strict";
const $=id=>document.getElementById(id);
let token="",active=false;
const notice=$("adminNotice");
const params=new URLSearchParams(location.search),linkedDate=params.get("date"),linkedBooking=params.get("booking");let openedLinkedBooking=false;$("adminDate").value=/^\d{4}-\d{2}-\d{2}$/.test(linkedDate||"")?linkedDate:todayEC();$("blockTime").replaceChildren(...slots.map(t=>new Option(t,t)));
if(demo){notice.textContent="Demostración: datos completamente ficticios de este navegador. No es la agenda clínica real.";$("doctorLogin").hidden=true;$("demoLogin").hidden=false;$("demoLogin").onclick=()=>openPanel()}
else if(!configured){notice.textContent="El acceso privado estará disponible después de conectar el servidor seguro. ";const a=element("a","Abrir ejemplo sin datos reales");a.href="consulta-privada.html?demo=1";notice.append(a);$("loginBtn").disabled=true}
$("doctorLogin").onsubmit=async e=>{e.preventDefault();$("loginBtn").disabled=true;try{const data=await api("login",{key:$("doctorKey").value,pin:$("doctorPin").value});token=data.token;e.target.reset();openPanel()}catch(e){status("loginStatus",e.message,"error")}finally{$("loginBtn").disabled=false}};
function openPanel(){active=true;$("loginCard").hidden=true;$("doctorPanel").hidden=false;loadList()}
function logout(){active=false;const old=token;token="";$("appointmentList").replaceChildren();$("doctorPanel").hidden=true;$("loginCard").hidden=false;if(old&&!demo)api("logout",{token:old}).catch(()=>{})}
$("logoutBtn").onclick=logout;
$("adminDate").onchange=loadList;$("refreshBtn").onclick=loadList;
function demoList(date){const records=demoRecords().filter(r=>r.date===date).map(r=>r.state==="held"&&r.expires<=Date.now()?{...r,state:"expired"}:r);return [...records,...(demoAvailability(date.slice(0,7))[date]||[]).filter(s=>s.status==="busy"&&!records.some(r=>r.time===s.time)).map(s=>({id:"sample-"+date+"-"+s.time,date,time:s.time,name:"Paciente ficticio",email:"ejemplo@invalid.example",phone:"0000000000",location:"Presencial en Guayaquil",type:"Control",state:"confirmed"}))]}
async function loadList(){
 if(!active)return;const date=$("adminDate").value, list=$("appointmentList");list.replaceChildren();$("adminStatus").textContent="Consultando…";
 try{
  let rows;if(demo)rows=demoList(date);else{const data=await api("adminList",{token,date});rows=data.appointments;$("blockTime").replaceChildren(...data.slots.map(t=>new Option(t,t)));if(data.testMode)notice.textContent="Entorno de prueba · Citas ficticias."}
  if(!active||date!==$("adminDate").value)return;
  $("adminStatus").textContent=rows.length?rows.length+" registros · "+dayLabel(date):"No hay citas registradas para esta fecha.";
  rows.sort((a,b)=>a.time.localeCompare(b.time)).forEach(r=>{
   const item=element("article",undefined,"appointment-item");if(r.id===linkedBooking){item.id="linked-booking";item.style.outline="2px solid #478c7b";}
   const time=element("div",r.time,"appt-time");const info=element("div");info.append(element("h3",r.state==="blocked"?"Horario bloqueado":r.name||"Reserva"),element("p",r.state==="blocked"?"No disponible para pacientes":[r.service,r.location,r.type].filter(Boolean).join(" · ")));
   const labels={confirmed:"Confirmada",cash_pending:"Reserva · efectivo pendiente",held:"Pendiente de pago",hosted_held:"Pago por enlace pendiente",hosted_review:"Comprobante reportado · verificar",checking:"Pago en revisión",blocked:"Bloqueado",expired:"Vencida",cancelled:"Cancelada"};info.append(element("p",labels[r.state]||r.state));if(r.state!=="blocked"){info.append(element("p",r.email||""),element("p",r.phone||""));if(r.price)info.append(element("p","Importe: USD "+r.price+" · "+(r.paymentMethod==="cash"?"Efectivo":r.paymentMethod==="card"?"Tarjeta vía PayPal":"PayPal")));if(r.reportedReference)info.append(element("p","Referencia reportada: "+r.reportedReference));if(r.receipt)info.append(receiptCard(r));if(r.notice)info.append(element("p","Avisos: "+r.notice))}
   item.append(time,info);
   if(r.state==="confirmed")item.append(calendarActions(r));else if(r.state==="cash_pending"){const actions=element("div",undefined,"cash-actions");const paid=element("button","Registrar efectivo recibido","small-btn");paid.onclick=()=>cashAction(r,false);const cancel=element("button","Cancelar y liberar horario","small-btn");cancel.onclick=()=>cashAction(r,true);actions.append(paid,cancel,calendarActions(r));item.append(actions)}else if(r.state==="hosted_review"){const a=element("div",undefined,"cash-actions");const accept=element("button","Registrar pago verificado y confirmar cita","small-btn");accept.onclick=()=>hostedReview(r,false);const cancel=element("button","Rechazar y liberar horario","small-btn");cancel.onclick=()=>hostedReview(r,true);a.append(accept,cancel);item.append(a)}else if(r.state==="blocked"){const b=element("button","Desbloquear","small-btn");b.onclick=()=>changeBlock("unblock",r.time);item.append(b)}list.append(item)
  });
  if(!openedLinkedBooking&&document.getElementById("linked-booking")){openedLinkedBooking=true;document.getElementById("linked-booking").scrollIntoView({behavior:"smooth",block:"center"})}
 }catch(e){$("adminStatus").textContent=e.message;if(e.message.includes("Sesión"))logout()}
}
async function changeBlock(action,time){const date=$("adminDate").value;try{if(demo){await demoTransaction(()=>{const records=demoRecords();if(action==="block"){if(demoAvailability(date.slice(0,7))[date]?.find(r=>r.time===time)?.status!=="free")throw Error("Horario no disponible.");saveDemo([...records,{id:crypto.randomUUID(),date,time,state:"blocked"}])}else saveDemo(records.filter(r=>!(r.state==="blocked"&&r.date===date&&r.time===time)))})}else await api(action,{token,date,time});loadList()}catch(e){$("adminStatus").textContent=e.message}}
$("blockForm").onsubmit=e=>{e.preventDefault();changeBlock("block",$("blockTime").value)};
document.addEventListener("visibilitychange",()=>{if(!demo&&document.hidden&&active){$("appointmentList").replaceChildren()}else if(active)loadList()});

async function cashAction(r,cancel){
 if(!window.confirm(cancel?"¿Cancelar la reserva en efectivo y liberar el horario?":"¿Confirmas que recibiste el importe completo de USD "+r.price+" en efectivo?"))return;
 try{
  if(demo)await demoTransaction(()=>{const records=demoRecords(),i=records.findIndex(x=>x.id===r.id&&x.state==="cash_pending");if(i<0)throw Error("Reserva no disponible.");const x=records[i];if(cancel){x.state="cancelled";x.paymentStatus="not_paid"}else{x.state="confirmed";x.paymentStatus="paid";x.receipt={reference:"EF-PRUEBA-"+crypto.randomUUID(),amount:x.price,currency:"USD",paidAt:new Date().toISOString(),channel:"Efectivo (simulado)",booking:x.id}}saveDemo(records)});
  else await api(cancel?"cancelCash":"markCashPaid",{token,id:r.id,confirmReceived:!cancel});
  loadList()
 }catch(e){$("adminStatus").textContent=e.message}
}
window.addEventListener("storage",e=>{if(demo&&e.key===DEMO_KEY&&active)loadList()});

async function hostedReview(r,cancel){if(!window.confirm(cancel?"¿Confirmas que no hay dinero pendiente o que gestionaste el reembolso, antes de liberar el horario?":"¿Verificaste dentro de PayPal que la referencia "+r.reportedReference+" corresponde a un pago completado de USD "+r.price+" a la cuenta de la doctora?"))return;try{await api(cancel?"cancelHostedPayment":"approveHostedPayment",{token,id:r.id,confirmReceived:!cancel,confirmResolved:cancel});loadList()}catch(e){$("adminStatus").textContent=e.message}}
