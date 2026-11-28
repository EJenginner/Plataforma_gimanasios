
document.addEventListener('DOMContentLoaded', async () => {

    const tabla = document.getElementById('tablaClientes');
    const formulario = document.getElementById('clienteForm');
    const modalElemento = document.getElementById('clienteModal');
    const modal = bootstrap.Modal.getOrCreateInstance(modalElemento);

    const mensajeClientes = document.getElementById('mensajeClientes');
    const mensajeFormulario = document.getElementById('mensajeFormulario');

    const busqueda = document.getElementById('busqueda');
    const totalClientes = document.getElementById('totalClientes');

    let clientes = [];

    // Escapar texto antes de insertarlo en HTML
    function escapar(texto) {
        return String(texto ?? '').replace(/[&<>"']/g, caracter => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        })[caracter]);
    }

    // Mostrar mensajes
    function mostrarMensaje(elemento, texto, tipo) {
        elemento.textContent = texto;
        elemento.className = `alert alert-${tipo}`;
    }

    // Consultar sesión
    try {
        const sesion = await fetch('/api/auth/me');

        if (!sesion.ok) {
            window.location.href = '/login.html';
            return;
        }

        const datosSesion = await sesion.json();

        /*if (!datosSesion.usuario.roles.includes('ADMIN')) {
            window.location.href = '/index.html';
            return;
        }*/

    } catch (error) {
        window.location.href = '/login.html';
        return;
    }

    // Consultar clientes
    async function cargarClientes() {

        tabla.innerHTML = `
            <tr>
                <td colspan="6" class="text-center">
                    Cargando clientes...
                </td>
            </tr>
        `;

        try {
            const respuesta = await fetch('/api/clientes');

            if (!respuesta.ok) {
                throw new Error('No se pudieron consultar los clientes.');
            }

            clientes = await respuesta.json();

            mostrarClientes(clientes);

        } catch (error) {
            mostrarMensaje(mensajeClientes, error.message, 'danger');
            tabla.innerHTML = '';
        }
    }

    // Dibujar tabla
    function mostrarClientes(lista) {

        totalClientes.textContent =
            `${lista.length} cliente(s) encontrados`;

        if (lista.length === 0) {
            tabla.innerHTML = `
                <tr>
                    <td colspan="6" class="text-center text-secondary">
                        No hay clientes registrados.
                    </td>
                </tr>
            `;
            return;
        }

        tabla.innerHTML = lista.map(cliente => {

            const nombreCompleto =
                `${cliente.nombre} ${cliente.apellidos}`;

            const estado = cliente.estado === 'ACTIVO'
                ? '<span class="badge text-bg-success">Activo</span>'
                : '<span class="badge text-bg-secondary">Inactivo</span>';

            const botonEditar = `
                <button class="btn btn-sm btn-outline-primary"
                        data-action="editar"
                        data-id="${cliente.id_cliente}">
                    Editar
                </button>
            `;

            const botonDesactivar = cliente.estado === 'ACTIVO'
                ? `
                    <button class="btn btn-sm btn-outline-danger"
                            data-action="desactivar"
                            data-id="${cliente.id_cliente}">
                        Desactivar
                    </button>
                  `
                : '';


            const botonActivar = cliente.estado === 'INACTIVO'
                ? `
                    <button class="btn btn-sm btn-outline-success"
                            data-action="activar"
                            data-id="${cliente.id_cliente}">
                        Activar
                </button>
                `
                : '';


            return `
                <tr>
                    <td>${cliente.id_cliente}</td>
                    <td>${escapar(nombreCompleto)}</td>
                    <td>${escapar(cliente.correo)}</td>
                    <td>${escapar(cliente.telefono || 'No registrado')}</td>
                    <td>${estado}</td>
                    <td>
                        <div class="d-flex gap-1">
                            ${botonEditar}
                            ${botonDesactivar}
                            ${botonActivar}
                        </div>
                    </td>
                </tr>
            `;

        }).join('');
    }

    // Limpiar formulario
    function limpiarFormulario() {
        formulario.reset();

        document.getElementById('idCliente').value = '';

        document.getElementById('tituloModal').textContent =
            'Registrar cliente';

        document.getElementById('btnGuardar').textContent =
            'Guardar cliente';

        mensajeFormulario.className = 'd-none';
    }

    // Abrir formulario para nuevo cliente
    document.getElementById('btnNuevoCliente')
        .addEventListener('click', limpiarFormulario);

    // Registrar o actualizar
    formulario.addEventListener('submit', async (event) => {

        event.preventDefault();

        const id = document.getElementById('idCliente').value;

        const datos = {
            nombre: document.getElementById('nombre').value,
            apellidos: document.getElementById('apellidos').value,
            correo: document.getElementById('correo').value,
            fecha_nacimiento:
                document.getElementById('fechaNacimiento').value || null,
            telefono: document.getElementById('telefono').value
        };

        const boton = document.getElementById('btnGuardar');

        boton.disabled = true;
        boton.textContent = 'Guardando...';

        try {

            const respuesta = await fetch(
                id ? `/api/clientes/${id}` : '/api/clientes',
                {
                    method: id ? 'PUT' : 'POST',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify(datos)
                }
            );

            const resultado = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(resultado.mensaje);
            }

            modal.hide();

            limpiarFormulario();

            mostrarMensaje(
                mensajeClientes,
                resultado.mensaje,
                'success'
            );

            await cargarClientes();

        } catch (error) {

            mostrarMensaje(
                mensajeFormulario,
                error.message,
                'danger'
            );

        } finally {

            boton.disabled = false;
            boton.textContent = 'Guardar cliente';

        }
    });

    // Acciones de la tabla
    tabla.addEventListener('click', async (event) => {

        const boton = event.target.closest('button[data-action]');

        if (!boton) return;

        const id = Number(boton.dataset.id);
        const accion = boton.dataset.action;

        const cliente = clientes.find(
            item => item.id_cliente === id
        );

        if (!cliente) return;

        // Editar
        if (accion === 'editar') {

            limpiarFormulario();

            document.getElementById('idCliente').value = id;
            document.getElementById('nombre').value = cliente.nombre;
            document.getElementById('apellidos').value = cliente.apellidos;
            document.getElementById('correo').value = cliente.correo;

            document.getElementById('fechaNacimiento').value =
                cliente.fecha_nacimiento
                    ? String(cliente.fecha_nacimiento).slice(0, 10)
                    : '';

            document.getElementById('telefono').value =
                cliente.telefono || '';

            document.getElementById('tituloModal').textContent =
                'Editar cliente';

            document.getElementById('btnGuardar').textContent =
                'Guardar cambios';

            modal.show();
        }

        // Desactivar
        if (accion === 'desactivar') {

            const confirmar = confirm(
                `¿Deseas desactivar a ${cliente.nombre} ${cliente.apellidos}?`
            );

            if (!confirmar) return;

            try {

                const respuesta = await fetch(
                    `/api/clientes/${id}/desactivar`,
                    { method: 'PATCH' }
                );

                const resultado = await respuesta.json();

                if (!respuesta.ok) {
                    throw new Error(resultado.mensaje);
                }

                mostrarMensaje(
                    mensajeClientes,
                    resultado.mensaje,
                    'success'
                );

                await cargarClientes();

            } catch (error) {

                mostrarMensaje(
                    mensajeClientes,
                    error.message,
                    'danger'
                );

            }
        }


        // Activar
        if (accion === 'activar') {

            const confirmar = confirm(
                `¿Deseas activar a ${cliente.nombre} ${cliente.apellidos}?`
            );

            if (!confirmar) return;

            try {

                const respuesta = await fetch(
                    `/api/clientes/${id}/activar`,
                    { method: 'PATCH' }
                );

                const resultado = await respuesta.json();

                if (!respuesta.ok) {
                    throw new Error(resultado.mensaje);
                }

                mostrarMensaje(
                    mensajeClientes,
                    resultado.mensaje,
                    'success'
                );

                await cargarClientes();

            } catch (error) {

                mostrarMensaje(
                    mensajeClientes,
                    error.message,
                    'danger'
                );

            }
        }

    });

    // Buscador
    busqueda.addEventListener('input', () => {

        const termino = busqueda.value.toLowerCase().trim();

        const filtrados = clientes.filter(cliente => {

            const nombre =
                `${cliente.nombre} ${cliente.apellidos}`.toLowerCase();

            return nombre.includes(termino) ||
                   cliente.correo.toLowerCase().includes(termino);

        });

        mostrarClientes(filtrados);
    });

    // Cargar datos al entrar
    await cargarClientes();

});
