# Activación de la agenda (cuenta de la doctora)

La página estática no puede custodiar información médica ni confirmar pagos por sí sola. La versión pública queda cerrada a reservas reales hasta que se configure el servidor. El enlace `agenda.html?demo=1` usa únicamente registros ficticios de la pestaña (sessionStorage); no envía mensajes ni cobra. No introducir datos reales en esa versión. El panel de ejemplo es público y no contiene datos privados.

## Configuración
1. Desde la cuenta de Google administrada por la doctora, crear una hoja privada con pestaña **Reservas** y encabezado A1 **Registro JSON**. No compartirla con público, ni con el desarrollador si no debe ver citas.
2. En un proyecto de Apps Script de esa misma cuenta, copiar Code.gs. Establecer zona horaria America/Guayaquil. En Configuración del proyecto > Propiedades de secuencia de comandos definir:
   - SPREADSHEET_ID: ID de la hoja.
   - SITE_URL: URL HTTPS publicada, sin barra final.
   - OPEN_DAYS: días acordados, 0=domingo, 1=lunes, ..., 6=sábado; ejemplo `1,2,3,4,5,6`.
   - START_HOUR y END_HOUR: horario acordado (enteros de 0 a 24, intervalos de 30 min). No asumir disponibilidad sin aprobación. El panel se adapta al horario configurado.
   - DOCTOR_AUTH_SALT: valor aleatorio de al menos 32 caracteres.
   - DOCTOR_AUTH_HASH: SHA-256 hexadecimal en minúsculas del texto `salt:clavePrivada:PIN` (sin espacios ni salto de línea). La clave privada debe ser aleatoria y de al menos 16 caracteres y el PIN de 4 dígitos se acuerda fuera del código. Generar el hash en un entorno local confiable, no en un sitio de hash público. El PIN no es suficiente como única autenticación.
   - EMAIL_ENABLED: true solo con autorización para enviar correo a pacientes y tras probar entrega.
   - DEPLOYMENT_MODE: test para pruebas sin avisos reales, production para citas reales. Usar hojas y proyectos separados para prueba y producción.
   - BOOKING_ENABLED: false hasta terminar configuración y verificación.
3. Implementar como aplicación web, ejecutar como la doctora, acceso a cualquiera para disponibilidad y reserva. Las operaciones privadas requieren clave y PIN verificados en servidor; el panel usa token efímero de 15 minutos y bloquea intentos fallidos. Revisar permisos y política de privacidad aplicable antes de usar con pacientes. No enviar detalles clínicos por WhatsApp ni incluirlos en el formulario.
4. Copiar la URL /exec en booking-config.js. El backend usa POST text/plain y GET para disponibilidad, no JSONP. Probar desde la URL real, con datos de prueba, incluido CORS, duplicados y autorización. Activar BOOKING_ENABLED solo al finalizar.
5. El calendario web es la fuente de reservas. El panel permite bloquear horas y agregar citas a calendarios externos (Google Calendar o archivo .ics). Las citas externas no se sincronizan automáticamente de vuelta; bloquear los horarios correspondientes en la web. La duración actual es 30 min. La hoja no es un historial clínico.

## PayPal
Configurar en propiedades privadas: DEPLOYMENT_MODE=test y PAYPAL_MODE=sandbox en un proyecto de pruebas separado, PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_MERCHANT_ID de la cuenta receptora de prueba y ONLINE_PRICE (USD con dos decimales). La cuenta live debe pertenecer a la doctora. Solo habilitar PAYPAL_LIVE_APPROVED=true tras revisión de extremo a extremo y autorización expresa. La cita online retiene el horario 15 min; la reserva solo se confirma tras comprobar captura COMPLETED, importe, moneda, identificador y comercio receptor. No transmitir secretos al navegador. Sin configuración no se puede pagar.
Probar cancelación, expiración, aprobación, retorno doble y pérdida de conexión en sandbox. Revisar el resultado y destinatario antes de pasar a live. En caso de estado "checking", no liberar horario ni cobrar nuevamente hasta conciliar en PayPal. El retorno usa sessionStorage; si el paciente cierra la pestaña o PayPal no vuelve, la conciliación precisa revisión manual. Para producción se recomienda webhook firmado y conciliación periódica antes de aceptar cobros reales. **El modo sandbox no debe publicarse como cobro real**.

## WhatsApp de la doctora
Configurar WA_TOKEN, WA_PHONE_ID, WA_GRAPH_VERSION (versión vigente), WA_TEMPLATE, WA_LANGUAGE y DOCTOR_WHATSAPP=593980277935 en propiedades privadas. Tener consentimiento de la destinataria y una plantilla de utilidad aprobada por Meta, con tres parámetros: fecha, hora y enlace al acceso privado. Ejemplo: "Nueva cita confirmada para {{1}} a las {{2}} (hora Ecuador). Revisa tu agenda privada: {{3}}". No enviar nombres, motivos o teléfonos de pacientes por WhatsApp. El enlace lleva a consulta-privada.html?date=YYYY-MM-DD y exige acceso antes de mostrar detalles. Verificar envío y recepción con una cita ficticia; la aceptación de Meta no implica entrega. Si un aviso falla, la cita permanece visible en el panel con estado del aviso; revisar manualmente.
Sin credenciales de Meta no hay envío automático; un enlace wa.me por sí solo no envía mensajes.
