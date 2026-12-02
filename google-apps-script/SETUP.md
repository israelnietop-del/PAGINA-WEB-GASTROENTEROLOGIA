# Agenda con Google Calendar y Sheets

La cuenta que cree este Apps Script será la propietaria técnica del calendario y del Sheet. Usa la cuenta profesional de la doctora o una cuenta institucional dedicada; desde esa cuenta se verán y administrarán las citas.

1. Crea un Google Sheet privado y una pestaña llamada `Citas`. Crea los encabezados: `Creada en`, `Paciente`, `Teléfono`, `Correo`, `Modalidad`, `Fecha`, `Hora`, `Tipo`, `Motivo`, `Estado`, `ID calendario`.
2. Copia el ID de la hoja, crea un calendario exclusivo para citas (o usa el principal) y copia su ID.
3. Abre [script.google.com](https://script.google.com), crea un proyecto y pega `Code.gs`.
4. Pega los IDs en `CONFIG`, ajusta horario si hace falta y despliega como **Aplicación web**: ejecutar como **tu cuenta**, acceso **Cualquier persona**. Autoriza Calendar y Sheets.
5. Copia la URL que termina en `/exec` y pégala en `BOOKING_API_URL` dentro de `site.js`.

La página pública muestra solo horarios libres; nunca expone nombres ni detalles de las demás citas. No publiques los IDs de la hoja ni credenciales.
