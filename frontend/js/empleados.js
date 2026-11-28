
const API_EMPLEADOS = '/api/empleados';

let empleados = [];
let sucursales = [];

const tablaEmpleados = document.getElementById('tablaEmpleados');
const buscarEmpleado = document.getElementById('buscarEmpleado');
const filtroEstado = document.getElementById('filtroEstado');
const contadorEmpleados = document.getElementById('contadorEmpleados');
const mensajeEmpleados = document.getElementById('mensajeEmpleados');

const btnNuevoEmpleado = document.getElementById('btnNuevoEmpleado');
const btnActualizar = document.getElementById('btnActualizar');
const btnCerrarSesion = document.getElementById('btnCerrarSesion');

const modalEmpleadoElemento = document.getElementById('modalEmpleado');
const modalEmpleado = new bootstrap.Modal(modalEmpleadoElemento);

const formEmpleado = document.getElementById('formEmpleado');
const listaSucursales = document.getElementById('listaSucursales');
const mensajeFormulario = document.getElementById('mensajeFormulario');
const btnGuardarEmpleado = document.getElementById('btnGuardarEmpleado');


// Escapar texto para evitar insertar HTML proveniente de la base de datos
function escaparHTML(valor) {
    return String(valor ?? '')
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}


// Mostrar mensaje general
function mostrarMensaje(mensaje, tipo = 'info') {
    mensajeEmpleados.innerHTML = `
        <div class="alert alert-${tipo} py-2">
            ${escaparHTML(mensaje)}
        </div>
    `;
}


// Verificar sesión
async function verificarSesion() {
    try {
        const respuesta = await fetch('/api/auth/me');

        if (!respuesta.ok) {
            window.location.href = 'login.html';
            return false;
        }

        return true;

    } catch (error) {
        console.error('Error al verificar sesión:', error);
        window.location.href = 'login.html';
        return false;
    }
}


// Cerrar sesión
if (btnCerrarSesion) {
    btnCerrarSesion.addEventListener('click', async () => {
        try {
            await fetch('/api/auth/logout', {
                method: 'POST',
                credentials: 'same-origin'
            });
        } catch (error) {
            console.error('Error al cerrar sesión:', error);
        }

        window.location.href = 'login.html';
    });
}


// Cargar sucursales disponibles
async function cargarSucursales() {
    try {
        const respuesta = await fetch(`${API_EMPLEADOS}/sucursales`);

        if (!respuesta.ok) {
            throw new Error('No se pudieron cargar las sucursales.');
        }

        sucursales = await respuesta.json();

        mostrarSucursales();

    } catch (error) {
        console.error('Error al cargar sucursales:', error);

        listaSucursales.innerHTML = `
            <div class="text-danger">
                No fue posible cargar las sucursales.
            </div>
        `;
    }
}


// Mostrar sucursales como casillas
function mostrarSucursales() {
    if (sucursales.length === 0) {
        listaSucursales.innerHTML = `
            <div class="text-secondary">
                No hay sucursales activas disponibles.
            </div>
        `;
        return;
    }

    listaSucursales.innerHTML = sucursales.map(sucursal => `
        <div class="form-check mb-2">
            <input class="form-check-input"
                   type="checkbox"
                   name="sucursales"
                   value="${sucursal.id_sucursal}"
                   id="sucursal_${sucursal.id_sucursal}">

            <label class="form-check-label"
                   for="sucursal_${sucursal.id_sucursal}">
                ${escaparHTML(sucursal.nombre)}
            </label>
        </div>
    `).join('');
}


// Cargar empleados
async function cargarEmpleados() {
    tablaEmpleados.innerHTML = `
        <tr>
            <td colspan="5" class="text-center text-secondary">
                Cargando empleados...
            </td>
        </tr>
    `;

    try {
        const respuesta = await fetch(API_EMPLEADOS);

        if (!respuesta.ok) {
            throw new Error('No se pudieron consultar los empleados.');
        }

        empleados = await respuesta.json();

        mostrarEmpleados();

    } catch (error) {
        console.error('Error al cargar empleados:', error);

        tablaEmpleados.innerHTML = `
            <tr>
                <td colspan="5" class="text-center text-danger">
                    No fue posible cargar los empleados.
                </td>
            </tr>
        `;

        contadorEmpleados.textContent = 'Error al cargar empleados';
    }
}


// Mostrar listado con búsqueda y filtro
function mostrarEmpleados() {
    const texto = buscarEmpleado.value.trim().toLowerCase();
    const estadoSeleccionado = filtroEstado.value;

    const filtrados = empleados.filter(empleado => {
        const nombreCompleto =
            `${empleado.nombre} ${empleado.apellidos}`.toLowerCase();

        const coincideTexto =
            nombreCompleto.includes(texto) ||
            empleado.correo.toLowerCase().includes(texto);

        const coincideEstado =
            estadoSeleccionado === 'TODOS' ||
            empleado.estado_laboral === estadoSeleccionado;

        return coincideTexto && coincideEstado;
    });

    contadorEmpleados.textContent =
        `Mostrando ${filtrados.length} de ${empleados.length} empleados`;

    if (filtrados.length === 0) {
        tablaEmpleados.innerHTML = `
            <tr>
                <td colspan="5" class="text-center text-secondary">
                    No se encontraron empleados.
                </td>
            </tr>
        `;
        return;
    }

    tablaEmpleados.innerHTML = filtrados.map(empleado => {

        const nombreCompleto =
            `${empleado.nombre} ${empleado.apellidos}`;

        const sucursalesEmpleado = Array.isArray(empleado.sucursales)
            ? empleado.sucursales
            : [];

        const nombresSucursales = sucursalesEmpleado.length > 0
            ? sucursalesEmpleado.map(s => escaparHTML(s.nombre)).join(', ')
            : 'Sin sucursales activas';

        const activo = empleado.estado_laboral === 'ACTIVO';

        const badgeEstado = activo
            ? '<span class="badge text-bg-success">Activo</span>'
            : '<span class="badge text-bg-secondary">Inactivo</span>';

        const textoBoton = activo ? 'Desactivar' : 'Activar';
        const claseBoton = activo
            ? 'btn-outline-danger'
            : 'btn-outline-success';

        const nuevoEstado = activo ? 'INACTIVO' : 'ACTIVO';

        return `
            <tr>
                <td>
                    <strong>${escaparHTML(nombreCompleto)}</strong>
                </td>

                <td>${escaparHTML(empleado.correo)}</td>

                <td>${nombresSucursales}</td>

                <td>${badgeEstado}</td>

                <td>
                    <button class="btn btn-sm ${claseBoton}"
                            data-id="${empleado.id_empleado}"
                            data-estado="${nuevoEstado}"
                            data-nombre="${escaparHTML(nombreCompleto)}"
                            onclick="cambiarEstadoEmpleado(this)">
                        ${textoBoton}
                    </button>
                </td>
            </tr>
        `;
    }).join('');
}


// Abrir formulario nuevo
btnNuevoEmpleado.addEventListener('click', () => {
    formEmpleado.reset();

    mensajeFormulario.innerHTML = '';
    btnGuardarEmpleado.disabled = false;
    btnGuardarEmpleado.textContent = 'Registrar empleado';

    mostrarSucursales();

    modalEmpleado.show();
});


// Registrar empleado
formEmpleado.addEventListener('submit', async event => {
    event.preventDefault();

    mensajeFormulario.innerHTML = '';

    const sucursalesSeleccionadas = [
        ...document.querySelectorAll(
            'input[name="sucursales"]:checked'
        )
    ].map(input => Number(input.value));

    if (sucursalesSeleccionadas.length === 0) {
        mensajeFormulario.innerHTML = `
            <div class="alert alert-warning">
                Selecciona al menos una sucursal.
            </div>
        `;
        return;
    }

    const datosEmpleado = {
        nombre: document.getElementById('nombre').value.trim(),
        apellidos: document.getElementById('apellidos').value.trim(),
        correo: document.getElementById('correo').value.trim(),
        contrasena: document.getElementById('contrasena').value,
        sucursales: sucursalesSeleccionadas
    };

    btnGuardarEmpleado.disabled = true;
    btnGuardarEmpleado.textContent = 'Registrando...';

    try {
        const respuesta = await fetch(API_EMPLEADOS, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(datosEmpleado)
        });

        const resultado = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(
                resultado.mensaje || 'No fue posible registrar el empleado.'
            );
        }

        modalEmpleado.hide();

        formEmpleado.reset();

        mostrarMensaje(
            resultado.mensaje || 'Empleado registrado correctamente.',
            'success'
        );

        await cargarEmpleados();

    } catch (error) {
        console.error('Error al registrar empleado:', error);

        mensajeFormulario.innerHTML = `
            <div class="alert alert-danger">
                ${escaparHTML(error.message)}
            </div>
        `;

    } finally {
        btnGuardarEmpleado.disabled = false;
        btnGuardarEmpleado.textContent = 'Registrar empleado';
    }
});


// Activar o desactivar empleado
async function cambiarEstadoEmpleado(boton) {
    const idEmpleado = Number(boton.dataset.id);
    const nuevoEstado = boton.dataset.estado;
    const nombreEmpleado = boton.dataset.nombre;

    const accion = nuevoEstado === 'ACTIVO'
        ? 'activar'
        : 'desactivar';

    const confirmar = confirm(
        `¿Deseas ${accion} al empleado ${nombreEmpleado}?`
    );

    if (!confirmar) return;

    boton.disabled = true;

    try {
        const respuesta = await fetch(
            `${API_EMPLEADOS}/${idEmpleado}/estado`,
            {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    estado_laboral: nuevoEstado
                })
            }
        );

        const resultado = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(
                resultado.mensaje || 'No fue posible cambiar el estado.'
            );
        }

        mostrarMensaje(resultado.mensaje, 'success');

        await cargarEmpleados();

    } catch (error) {
        console.error('Error al cambiar estado:', error);

        mostrarMensaje(error.message, 'danger');

        boton.disabled = false;
    }
}


// Eventos de búsqueda y filtros
buscarEmpleado.addEventListener('input', mostrarEmpleados);
filtroEstado.addEventListener('change', mostrarEmpleados);
btnActualizar.addEventListener('click', cargarEmpleados);


// Avisos de módulos pendientes
document.querySelectorAll('.module-link').forEach(enlace => {
    enlace.addEventListener('click', event => {
        event.preventDefault();
        alert('Este módulo todavía está en desarrollo.');
    });
});


// Inicializar módulo
async function inicializarModulo() {
    const sesionValida = await verificarSesion();

    if (!sesionValida) return;

    await cargarSucursales();
    await cargarEmpleados();
}

inicializarModulo();
