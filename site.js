document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("#catalogoServiciosBtn, #catalogoPlanesBtn").forEach(button => button.addEventListener("click", event => {
        if (button.getAttribute("href") === "#") { event.preventDefault(); alert("Este catálogo estará disponible próximamente."); }
    }));
});
