
document.addEventListener('DOMContentLoaded', () => {

    // =================================
    // INICIO DE SESION
    // =================================

    const loginForm = document.getElementById('loginForm');

    if (loginForm) {

        // Si ya existe una sesión, ir al panel
        fetch('/api/auth/me')
            .then(response => {
                if (response.ok) {
                    window.location.href = '/index.html';
                }
            })
            .catch(error => {
                console.error('Error al comprobar sesión:', error);
            });

        loginForm.addEventListener('submit', async (event) => {

            event.preventDefault();

            const correo = document.getElementById('correo').value;
            const contrasena = document.getElementById('contrasena').value;

            const mensaje = document.getElementById('mensaje');
            const btnLogin = document.getElementById('btnLogin');

            btnLogin.disabled = true;
            btnLogin.textContent = 'Verificando...';

            mensaje.className = 'alert d-none';

            try {

                const respuesta = await fetch('/api/auth/login', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        correo,
                        contrasena
                    })
                });

                const datos = await respuesta.json();

                if (!respuesta.ok) {
                    throw new Error(datos.mensaje);
                }

                mensaje.textContent = datos.mensaje;
                mensaje.className = 'alert alert-success';

                window.location.href = '/index.html';

            } catch (error) {

                mensaje.textContent = error.message;
                mensaje.className = 'alert alert-danger';

            } finally {

                btnLogin.disabled = false;
                btnLogin.textContent = 'Iniciar sesión';

            }

        });
    }

    // =================================
    // CERRAR SESION
    // =================================

    const btnLogout = document.getElementById('btnLogout');

    if (btnLogout) {

        btnLogout.addEventListener('click', async () => {

            try {
                await fetch('/api/auth/logout', {
                    method: 'POST'
                });

            } finally {
                window.location.href = '/login.html';
            }

        });
    }

});
