
// =====================================================
// CONTROL DE ACCESOS - GYMMANAGER
// =====================================================

const API_ACCESOS = '/api/accesos';

let accesos = [];

// =====================================================
// ELEMENTOS DEL DOM
// =====================================================

const formAcceso = document.getElementById('formAcceso');
const idSucursal = document.getElementById('idSucursal');
const correo = document.getElementById('correo');
const btnValidar = document.getElementById('btnValidar');
const btnActualizar = document.getElementById('btnActualizar');
const btnCerrarSesion = document.getElementById('btnCerrarSesion');

const resultadoAcceso = document.getElementById('resultadoAcceso');
const tablaAccesos = document.getElementById('tablaAccesos');
const buscarAcceso = document.getElementById('buscarAcceso');
const filtroResultado = document.getElementById('filtroResultado');
const contadorAccesos = document.getElementById('contadorAccesos');

// =====================================================
// FUNCIONES GENERALES
// =====================================================

// Evitar que datos recibidos del servidor se interpreten como HTML.
function escaparHTML(valor) {
    return String(valor ?? '').replace(/[&<>"']/g, caracter => {
        const entidades = {
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        };

        return entidades[caracter];
    });
}

// Formatear fecha y hora.
function formatearFechaHora(fecha) {
    if (!fecha) return 'No disponible';

    const fechaObjeto = new Date(fecha);

    if (Number.isNaN(fechaObjeto.getTime())) {
        return 'No disponible';
    }

    return fechaObjeto.toLocaleString('es-MX', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
    });
}

// Mostrar mensajes generales.
function mostrarResultado(mensaje, tipo) {
    const estilos = {
        PERMITIDO: 'alert-success',
        RECHAZADO: 'alert-danger',
        ERROR: 'alert-warning'
    };

    const iconos = {
        PERMITIDO: '✓',
        RECHAZADO: '✕',
        ERROR: '!'
    };

    resultadoAcceso.innerHTML = `
        <div class="alert ${estilos[tipo] || 'alert-secondary'} mb-0"
             role="alert">
            <h5 class="alert-heading">
                ${iconos[tipo] || 'i'}
                ${escaparHTML(tipo)}
            </h5>
            <p class="mb-0">${escaparHTML(mensaje)}</p>
        </div>
    `;
}

// =====================================================
// VERIFICAR SESIÓN
// =====================================================

async function verificarSesion() {
    try {
        const respuesta = await fetch('/api/auth/me', {
            credentials: 'same-origin'
        });

        if (!respuesta.ok) {
            window.location.href = 'login.html';
            return false;
        }

        return true;

    } catch (error) {
        console.error('Error al verificar la sesión:', error);
        window.location.href = 'login.html';
        return false;
    }
}

// =====================================================
// CERRAR SESIÓN
// =====================================================

if (btnCerrarSesion) {
    btnCerrarSesion.addEventListener('click', async () => {
        try {
            await fetch('/api/auth/logout', {
                method: 'POST',
                credentials: 'same-origin'
            });

            window.location.href = 'login.html';

        } catch (error) {
            console.error('Error al cerrar sesión:', error);
            window.location.href = 'login.html';
        }
    });
}

// =====================================================
// CARGAR SUCURSALES
// =====================================================

async function cargarSucursales() {
    try {
        const respuesta = await fetch(`${API_ACCESOS}/sucursales`);

        if (!respuesta.ok) {
            throw new Error('No se pudieron consultar las sucursales.');
        }

        const sucursales = await respuesta.json();

        idSucursal.innerHTML = `
            <option value="">Selecciona una sucursal</option>
        `;

        sucursales.forEach(sucursal => {
            const opcion = document.createElement('option');

            opcion.value = sucursal.id_sucursal;
            opcion.textContent = sucursal.nombre;

            idSucursal.appendChild(opcion);
        });

        if (sucursales.length === 0) {
            idSucursal.innerHTML = `
                <option value="">No hay sucursales activas</option>
            `;
        }

    } catch (error) {
        console.error('Error al cargar sucursales:', error);

        idSucursal.innerHTML = `
            <option value="">Error al cargar sucursales</option>
        `;
    }
}

// =====================================================
// REGISTRAR Y VALIDAR ACCESO
// =====================================================

formAcceso.addEventListener('submit', async (evento) => {
    evento.preventDefault();

    const sucursalSeleccionada = idSucursal.value;
    const correoPresentado = correo.value.trim();

    if (!sucursalSeleccionada) {
        mostrarResultado(
            'Debes seleccionar una sucursal.',
            'ERROR'
        );
        return;
    }

    btnValidar.disabled = true;
    btnValidar.textContent = 'Validando...';

    resultadoAcceso.innerHTML = '';

    try {
        const respuesta = await fetch(`${API_ACCESOS}/validar`, {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            credentials: 'same-origin',
            body: JSON.stringify({
                correo: correoPresentado,
                id_sucursal: Number(sucursalSeleccionada)
            })
        });

        const datos = await respuesta.json();

        if (!respuesta.ok) {
            throw new Error(
                datos.mensaje || 'No se pudo procesar el intento.'
            );
        }

        const acceso = datos.acceso;

        mostrarResultado(
            acceso.resultado === 'PERMITIDO'
                ? 'El cliente puede ingresar al gimnasio.'
                : acceso.motivo_rechazo || 'El acceso fue rechazado.',
            acceso.resultado
        );

        // Limpiar el correo para el siguiente intento.
        correo.value = '';
        correo.focus();

        // Actualizar historial para mostrar el registro recién creado.
        await cargarHistorial();

    } catch (error) {
        console.error('Error al validar acceso:', error);

        mostrarResultado(error.message, 'ERROR');

    } finally {
        btnValidar.disabled = false;
        btnValidar.textContent = 'Validar acceso';
    }
});

// =====================================================
// CARGAR HISTORIAL
// =====================================================

async function cargarHistorial() {
    tablaAccesos.innerHTML = `
        <tr>
            <td colspan="6" class="text-center text-muted">
                Cargando historial...
            </td>
        </tr>
    `;

    try {
        const respuesta = await fetch(API_ACCESOS);

        if (!respuesta.ok) {
            throw new Error('No se pudo consultar el historial.');
        }

        accesos = await respuesta.json();

        mostrarAccesos();

    } catch (error) {
        console.error('Error al cargar historial:', error);

        tablaAccesos.innerHTML = `
            <tr>
                <td colspan="6" class="text-center text-danger">
                    ${escaparHTML(error.message)}
                </td>
            </tr>
        `;

        contadorAccesos.textContent = '';
    }
}

// =====================================================
// MOSTRAR HISTORIAL Y APLICAR FILTROS
// =====================================================

function mostrarAccesos() {
    const textoBusqueda = buscarAcceso.value
        .trim()
        .toLowerCase();

    const resultadoFiltro = filtroResultado.value;

    const accesosFiltrados = accesos.filter(acceso => {
        const cliente = acceso.nombre_cliente || 'Sin identificar';
        const correoPresentado =
            acceso.identificador_presentado || '';

        const sucursal = acceso.nombre_sucursal || '';

        const textoCompleto = [
            cliente,
            correoPresentado,
            sucursal,
            acceso.resultado,
            acceso.motivo_rechazo,
            acceso.nombre_empleado
        ].join(' ').toLowerCase();

        const coincideBusqueda =
            textoCompleto.includes(textoBusqueda);

        const coincideResultado =
            !resultadoFiltro ||
            acceso.resultado === resultadoFiltro;

        return coincideBusqueda && coincideResultado;
    });

    if (accesosFiltrados.length === 0) {
        tablaAccesos.innerHTML = `
            <tr>
                <td colspan="6" class="text-center text-muted">
                    No se encontraron registros.
                </td>
            </tr>
        `;
    } else {
        tablaAccesos.innerHTML = accesosFiltrados.map(acceso => {
            const permitido = acceso.resultado === 'PERMITIDO';

            const claseResultado = permitido
                ? 'bg-success'
                : 'bg-danger';

            const nombreCliente = acceso.nombre_cliente
                || 'Sin identificar';

            const identificador =
                acceso.identificador_presentado
                || 'Sin dato';

            const nombreEmpleado = acceso.nombre_empleado
                || 'No disponible';

            const motivo = acceso.motivo_rechazo
                || '—';

            return `
                <tr>
                    <td>
                        ${escaparHTML(
                            formatearFechaHora(acceso.fecha_hora)
                        )}
                    </td>

                    <td>
                        <strong>
                            ${escaparHTML(nombreCliente)}
                        </strong>
                        <br>
                        <small class="text-muted">
                            ${escaparHTML(identificador)}
                        </small>
                    </td>

                    <td>
                        ${escaparHTML(acceso.nombre_sucursal)}
                    </td>

                    <td>
                        <span class="badge ${claseResultado}">
                            ${escaparHTML(acceso.resultado)}
                        </span>
                    </td>

                    <td>
                        ${escaparHTML(nombreEmpleado)}
                    </td>

                    <td>
                        <small>
                            ${escaparHTML(motivo)}
                        </small>
                    </td>
                </tr>
            `;
        }).join('');
    }

    contadorAccesos.textContent =
        `Mostrando ${accesosFiltrados.length} de ${accesos.length} registros.`;
}

// =====================================================
// EVENTOS DE FILTROS Y ACTUALIZACIÓN
// =====================================================

buscarAcceso.addEventListener('input', mostrarAccesos);

filtroResultado.addEventListener('change', mostrarAccesos);

btnActualizar.addEventListener('click', cargarHistorial);

// =====================================================
// INICIALIZACIÓN
// =====================================================

async function inicializarModulo() {
    const sesionValida = await verificarSesion();

    if (!sesionValida) return;

    await cargarSucursales();
    await cargarHistorial();
}

inicializarModulo();
