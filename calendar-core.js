"use strict";
const TZ = "America/Guayaquil";
const fmtDate = new Intl.DateTimeFormat("en-CA", {timeZone:TZ,year:"numeric",month:"2-digit",day:"2-digit"});
function todayEC(){const p=Object.fromEntries(fmtDate.formatToParts(new Date()).map(x=>[x.type,x.value]));return p.year+"-"+p.month+"-"+p.day}
function dateKey(d){return d.toISOString().slice(0,10)}
function dayDate(key){return new Date(key+"T12:00:00Z")}
function addDays(key,n){const d=dayDate(key);d.setUTCDate(d.getUTCDate()+n);return dateKey(d)}
function dayLabel(key){return new Intl.DateTimeFormat("es-EC",{timeZone:"UTC",weekday:"long",day:"numeric",month:"long",year:"numeric"}).format(dayDate(key))}
const demo = new URLSearchParams(location.search).get("demo")==="1";
const configured = Boolean(window.BOOKING_API_URL);
const slots = Array.from({length:18},(_,i)=>String(8+Math.floor(i/2)).padStart(2,"0")+":"+(i%2?"30":"00"));
const DEMO_KEY="demo-citas-v6";
function demoRecords(){try{return JSON.parse(localStorage.getItem(DEMO_KEY)||"[]")}catch{return []}}
function saveDemo(records){localStorage.setItem(DEMO_KEY,JSON.stringify(records))}
function activeDemo(r){return ["confirmed","cash_pending","blocked","checking"].includes(r.state)||(r.state==="held"&&r.expires>Date.now())}
function demoTransaction(fn){return navigator.locks?navigator.locks.request(DEMO_KEY,fn):Promise.resolve().then(fn)}
function demoAvailability(month){
 const t=todayEC(), result={};
 for(let d=month+"-01";d.startsWith(month);d=addDays(d,1)){
  if(d<t||d>addDays(t,90)||dayDate(d).getUTCDay()===0){result[d]=[];continue}
  result[d]=slots.map((time,i)=>({time,status:new Date(d+"T"+time+":00-05:00")<=new Date()?"closed":demoRecords().some(r=>r.date===d&&r.time===time&&activeDemo(r)) || (i+d.charCodeAt(9))%5===0?"busy":"free"}));
 }
 return result;
}
async function api(action,payload={},get=false){
 if(!configured)throw Error("La agenda aún no está conectada.");
 const url=new URL(window.BOOKING_API_URL);
 const options={cache:"no-store",credentials:"omit"};
 if(get){url.searchParams.set("action",action);Object.entries(payload).forEach(([k,v])=>url.searchParams.set(k,v))}
 else{options.method="POST";options.body=JSON.stringify({...payload,action});options.headers={"Content-Type":"text/plain;charset=utf-8"}}
 const response=await fetch(url,options);
 if(!response.ok)throw Error("No se pudo comunicar con la agenda.");
 const result=await response.json();if(!result.ok)throw Error(result.message||"No fue posible completar la acción.");return result;
}
function element(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e}
function status(id,text,type=""){const e=document.getElementById(id);e.textContent=text;e.className="status-box "+type}
function calendarURL(r){const start=new Date(r.date+"T"+r.time+":00-05:00"),end=new Date(start.getTime()+1800000);const format=d=>d.toISOString().replace(/[-:]/g,"").replace(".000","");const u=new URL("https://calendar.google.com/calendar/render");Object.entries({action:"TEMPLATE",text:"Cita médica",dates:format(start)+"/"+format(end),ctz:TZ}).forEach(([k,v])=>u.searchParams.set(k,v));return u.href}
function downloadICS(r){const start=new Date(r.date+"T"+r.time+":00-05:00"),end=new Date(start.getTime()+1800000),format=d=>d.toISOString().replace(/[-:]/g,"").replace(".000","");const content=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//Agenda Clinica//ES","BEGIN:VEVENT","UID:"+r.id+"@agenda-medica","DTSTAMP:"+format(new Date()),"DTSTART:"+format(start),"DTEND:"+format(end),"SUMMARY:Cita médica","END:VEVENT","END:VCALENDAR",""].join("\r\n");const a=element("a");a.href=URL.createObjectURL(new Blob([content],{type:"text/calendar;charset=utf-8"}));a.download="cita-"+r.date+".ics";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)}
function calendarActions(r){const wrap=element("div",undefined,"appt-actions");const a=element("a","Google Calendar","small-btn");a.href=calendarURL(r);a.target="_blank";a.rel="noopener noreferrer";const b=element("button","Apple / Outlook (.ics)","small-btn");b.type="button";b.onclick=()=>downloadICS(r);wrap.append(a,b);return wrap}
function receiptCard(r){
 const rec=r.receipt,wrap=element("div",undefined,"receipt-box");if(!rec)return wrap;
 wrap.append(element("strong",r.testMode||demo?"Comprobante de prueba":"Comprobante de registro de pago"),element("p","USD "+rec.amount+" · "+rec.channel),element("p","Referencia: "+rec.reference),element("p","Fecha de pago: "+new Intl.DateTimeFormat("es-EC",{timeZone:TZ,dateStyle:"medium",timeStyle:"short"}).format(new Date(rec.paidAt))),element("p","Registro interno; no sustituye la factura fiscal."));
 const b=element("button","Descargar comprobante (.txt)","small-btn");b.type="button";b.onclick=()=>{const body=["Dra. Michelle Cedeño",demo||r.testMode?"COMPROBANTE DE PRUEBA (sin cobro real)":"COMPROBANTE DE REGISTRO DE PAGO (no factura fiscal)","Cita: "+r.date+" "+r.time+" (Ecuador)","Modalidad: "+r.location,"Servicio: "+(r.service||"Consulta"),"Importe: USD "+rec.amount,"Canal: "+rec.channel,"Referencia: "+rec.reference,"Fecha de pago: "+rec.paidAt,"Reserva: "+rec.booking].join("\n");const a=element("a");a.href=URL.createObjectURL(new Blob([body],{type:"text/plain;charset=utf-8"}));a.download="comprobante-"+r.date+".txt";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)};wrap.append(b);return wrap
}
