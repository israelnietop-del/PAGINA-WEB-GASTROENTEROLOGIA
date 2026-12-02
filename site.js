// Pega aquí la URL /exec de la aplicación web de Google Apps Script.
const BOOKING_API_URL = "";

function setStatus(target, type, message) { target.className = `status-box ${type}`; target.textContent = message; }
function setAvailabilityStatus(message, type = "") { const target = document.getElementById("availabilityStatus"); target.className = `availability-note ${type}`; target.textContent = message; }

function initBookingPage() {
    const form = document.getElementById("bookingForm");
    if (!form) return;
    const dateInput = document.getElementById("fechaPaciente");
    const timeInput = document.getElementById("horarioPaciente");
    const bookingStatus = document.getElementById("bookingStatus");
    dateInput.min = new Date().toISOString().split("T")[0];
    const setTimes = (times) => { timeInput.innerHTML = '<option value="">Selecciona un horario</option>'; times.forEach((time) => { const option = new Option(time, time); timeInput.appendChild(option); }); timeInput.disabled = !times.length; };
    dateInput.addEventListener("change", async () => {
        setTimes([]);
        if (!BOOKING_API_URL) return setAvailabilityStatus("La agenda está siendo configurada. Puedes escribirnos por WhatsApp para reservar.", "warning");
        setAvailabilityStatus("Consultando horarios disponibles...");
        try {
            const response = await fetch(`${BOOKING_API_URL}?action=availability&date=${encodeURIComponent(dateInput.value)}`);
            const data = await response.json();
            if (!response.ok || !data.ok) throw new Error(data.message || "No se pudo consultar la agenda.");
            setTimes(data.slots || []);
            setAvailabilityStatus(data.slots.length ? "Elige uno de los horarios disponibles." : "No hay horarios disponibles para esta fecha.", data.slots.length ? "success" : "warning");
        } catch (error) { setAvailabilityStatus(error.message || "No fue posible consultar la agenda.", "warning"); }
    });
    form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!BOOKING_API_URL) return setStatus(bookingStatus, "error", "La reserva en línea aún no está configurada. Contáctanos por WhatsApp.");
        if (!timeInput.value) return setStatus(bookingStatus, "error", "Selecciona un horario disponible.");
        const payload = { name: document.getElementById("nombrePaciente").value.trim(), phone: document.getElementById("telefonoPaciente").value.trim(), email: document.getElementById("correoPaciente").value.trim(), location: document.getElementById("modalidadPaciente").value, date: dateInput.value, time: timeInput.value, reason: document.getElementById("motivoPaciente").value.trim(), consultationType: document.getElementById("tipoConsultaPaciente").value };
        setStatus(bookingStatus, "success", "Guardando tu solicitud de cita...");
        try {
            const response = await fetch(BOOKING_API_URL, { method: "POST", body: JSON.stringify(payload) });
            const data = await response.json();
            if (!response.ok || !data.ok) throw new Error(data.message || "No fue posible registrar la cita.");
            form.reset(); setTimes([]); setAvailabilityStatus("Reserva registrada. Te confirmaremos por correo.", "success"); setStatus(bookingStatus, "success", "Tu solicitud fue registrada correctamente. Recibirás confirmación a tu correo.");
        } catch (error) { setStatus(bookingStatus, "error", error.message || "No fue posible registrar la cita. Inténtalo nuevamente."); }
    });
}

function initCatalogButtons() { document.querySelectorAll("#catalogoServiciosBtn, #catalogoPlanesBtn").forEach((button) => button.addEventListener("click", (event) => { if (button.getAttribute("href") === "#") { event.preventDefault(); alert("Este catálogo estará disponible próximamente."); } })); }
document.addEventListener("DOMContentLoaded", () => { initBookingPage(); initCatalogButtons(); });
