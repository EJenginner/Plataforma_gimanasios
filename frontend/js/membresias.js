
document.addEventListener('DOMContentLoaded', async () => {

    const tabla = document.getElementById('tablaMembresias');
    const formulario = document.getElementById('membresiaForm');

    const modalElemento = document.getElementById('membresiaModal');
    const modal = bootstrap.Modal.getOrCreateInstance(modalElemento);

    const historialElemento = document.getElementById('historialModal');
    const modalHistorial = bootstrap.Modal.getOrCreateInstance(historialElemento);

    const mensajeMembresias = document.getElementById('mensajeMembresias');
    const mensajeFormulario = document.getElementById('mensajeFormulario');
    const mensajeHistorial = document.getElementById('mensajeHistorial');

    const busqueda = document.getElementById('busqueda');
    const filtroEstado = document.getElementById('filtroEstado');
    const totalMembresias = document.getElementById('totalMembresias');

    const selectorCliente = document.getElementById('idCliente');
    const selectorTipo = document.getElementById('idTipoMembresia');
    const selectorSucursal = document.getElementById('idSucursalVenta');

    const informacionTipo = document.getElementById('informacionTipo');
    const informacionSucursal = document.getElementById('informacionSucursal');

    let membresias = [];
    let clientes = [];
    let tipos = [];
    let sucursales = [];

    // --------------------------------------------------
    // ESCAPAR TEXTO PARA EVITAR INSERTAR HTML NO CONFIABLE
    // --------------------------------------------------

    function escapar(texto) {
        return String(texto ?? '').replace(/[&<>"']/g, caracter => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        })[caracter]);
    }

    // --------------------------------------------------
    // MOSTRAR MENSAJES
    // --------------------------------------------------

    function mostrarMensaje(elemento, texto, tipo) {
        elemento.textContent = texto;
        elemento.className = `alert alert-${tipo}`;
    }

    
    // --------------------------------------------------
    // VERIFICAR SESIÓN Y PERMISO
    // --------------------------------------------------

    let permisosUsuario = [];

    try {
        const sesion = await fetch('/api/auth/me');

        if (!sesion.ok) {
            window.location.href = '/login.html';
            return;
        }

        const datosSesion = await sesion.json();

        permisosUsuario = datosSesion.usuario.permisos || [];

        // Solo pueden entrar quienes tengan permiso de consulta.
        if (!permisosUsuario.includes('MEMBRESIAS_VER')) {
            window.location.href = '/index.html';
            return;
        }

    } catch (error) {
        console.error('Error al verificar sesión:', error);
        window.location.href = '/login.html';
        return;
    }

    // --------------------------------------------------
    // FORMATEAR FECHAS
    // --------------------------------------------------

    function formatearFecha(fecha) {

        if (!fecha) return 'No disponible';

        // PostgreSQL devuelve DATE como una fecha ISO.
        // Tomamos directamente la parte YYYY-MM-DD
        // para evitar cambios de día por zona horaria.

        const fechaTexto = String(fecha).split('T')[0];
        const partes = fechaTexto.split('-');

        if (partes.length !== 3) return fechaTexto;

        const [anio, mes, dia] = partes;

        return `${dia}/${mes}/${anio}`;
    }

    // --------------------------------------------------
    // FORMATEAR PRECIO
    // --------------------------------------------------

    function formatearPrecio(precio) {
        return Number(precio).toLocaleString('es-MX', {
            style: 'currency',
            currency: 'MXN'
        });
    }

    // --------------------------------------------------
    // FORMATEAR ESTADO
    // --------------------------------------------------

    function formatearEstado(estado) {

        const estados = {
            ACTIVA: '<span class="badge text-bg-success">Activa</span>',
            VENCIDA: '<span class="badge text-bg-secondary">Vencida</span>',
            CANCELADA: '<span class="badge text-bg-danger">Cancelada</span>'
        };

        return estados[estado] ||
            '<span class="badge text-bg-secondary">Desconocido</span>';
    }

    // --------------------------------------------------
    // CONSULTAR CLIENTES ACTIVOS
    // --------------------------------------------------

    async function cargarClientes() {

        const respuesta = await fetch('/api/membresias/clientes');

        if (!respuesta.ok) {
            throw new Error('No se pudieron consultar los clientes.');
        }

        clientes = await respuesta.json();

        selectorCliente.innerHTML = `
            <option value="">Selecciona un cliente</option>
            ${clientes.map(cliente => `
                <option value="${cliente.id_cliente}">
                    ${escapar(cliente.nombre)} ${escapar(cliente.apellidos)}
                    (${escapar(cliente.correo)})
                </option>
            `).join('')}
        `;

        if (clientes.length === 0) {
            selectorCliente.innerHTML = `
                <option value="">No hay clientes activos disponibles</option>
            `;
        }
    }

    // --------------------------------------------------
    // CONSULTAR TIPOS DE MEMBRESÍA ACTIVOS
    // --------------------------------------------------

    async function cargarTipos() {

        const respuesta = await fetch('/api/membresias/tipos-membresia');

        if (!respuesta.ok) {
            throw new Error('No se pudieron consultar los tipos de membresía.');
        }

        tipos = await respuesta.json();

        selectorTipo.innerHTML = `
            <option value="">Selecciona un tipo de membresía</option>
            ${tipos.map(tipo => `
                <option value="${tipo.id_tipo_membresia}">
                    ${escapar(tipo.nombre)} -
                    ${formatearPrecio(tipo.precio)}
                </option>
            `).join('')}
        `;

        if (tipos.length === 0) {
            selectorTipo.innerHTML = `
                <option value="">No hay tipos de membresía activos</option>
            `;
        }
    }

    // --------------------------------------------------
    // CONSULTAR SUCURSALES ACTIVAS
    // --------------------------------------------------

    async function cargarSucursales() {

        const respuesta = await fetch(
            '/api/membresias/sucursales',
            {
                cache: 'no-store'
            }
        );

        if (!respuesta.ok) {
            throw new Error('No se pudieron consultar las sucursales.');
        }

        sucursales = await respuesta.json();

        selectorSucursal.innerHTML = `
            <option value="">Selecciona una sucursal</option>
            ${sucursales.map(sucursal => `
                <option value="${sucursal.id_sucursal}">
                    ${escapar(sucursal.nombre)}
                </option>
            `).join('')}
        `;

        if (sucursales.length === 0) {
            selectorSucursal.innerHTML = `
                <option value="">No hay sucursales activas disponibles</option>
            `;
        }
    }

    // --------------------------------------------------
    // CONSULTAR MEMBRESÍAS
    // --------------------------------------------------

    async function cargarMembresias() {

        tabla.innerHTML = `
            <tr>
                <td colspan="8" class="text-center">
                    Cargando membresías...
                </td>
            </tr>
        `;

        try {

            const respuesta = await fetch('/api/membresias');

            if (!respuesta.ok) {
                throw new Error('No se pudieron consultar las membresías.');
            }

            membresias = await respuesta.json();

            aplicarFiltros();

        } catch (error) {

            mostrarMensaje(
                mensajeMembresias,
                error.message,
                'danger'
            );

            tabla.innerHTML = '';
        }
    }

    // --------------------------------------------------
    // DIBUJAR TABLA
    // --------------------------------------------------

    function mostrarMembresias(lista) {

        totalMembresias.textContent =
            `${lista.length} membresía(s) encontradas`;

        if (lista.length === 0) {

            tabla.innerHTML = `
                <tr>
                    <td colspan="8" class="text-center text-secondary">
                        No hay membresías que coincidan con la búsqueda.
                    </td>
                </tr>
            `;

            return;
        }

        tabla.innerHTML = lista.map(membresia => {

            const nombreCliente =
                `${membresia.nombre_cliente} ${membresia.apellidos_cliente}`;

            return `
                <tr>
                    <td>${membresia.id_membresia}</td>

                    <td>${escapar(nombreCliente)}</td>

                    <td>${escapar(membresia.nombre_tipo_membresia)}</td>

                    <td>${escapar(membresia.nombre_sucursal)}</td>

                    <td>
                        <div>${formatearFecha(membresia.fecha_inicio)}</div>
                        <small class="text-secondary">
                            al ${formatearFecha(membresia.fecha_fin)}
                        </small>
                    </td>

                    <td>${formatearPrecio(membresia.precio_total)}</td>

                    <td>${formatearEstado(membresia.estado)}</td>

                    <td>
                        <button class="btn btn-sm btn-outline-primary"
                                data-action="historial"
                                data-id="${membresia.id_cliente}">
                            Historial
                        </button>
                    </td>
                </tr>
            `;

        }).join('');
    }

    // --------------------------------------------------
    // APLICAR BUSCADOR Y FILTROS
    // --------------------------------------------------

    function aplicarFiltros() {

        const termino = busqueda.value.toLowerCase().trim();
        const estadoSeleccionado = filtroEstado.value;

        const filtrados = membresias.filter(membresia => {

            const nombreCliente =
                `${membresia.nombre_cliente} ${membresia.apellidos_cliente}`
                    .toLowerCase();

            const nombreTipo =
                (membresia.nombre_tipo_membresia || '').toLowerCase();

            const nombreSucursal =
                (membresia.nombre_sucursal || '').toLowerCase();

            const coincideTexto =
                nombreCliente.includes(termino) ||
                nombreTipo.includes(termino) ||
                nombreSucursal.includes(termino) ||
                String(membresia.id_membresia).includes(termino);

            const coincideEstado =
                !estadoSeleccionado ||
                membresia.estado === estadoSeleccionado;

            return coincideTexto && coincideEstado;
        });

        mostrarMembresias(filtrados);
    }

    busqueda.addEventListener('input', aplicarFiltros);
    filtroEstado.addEventListener('change', aplicarFiltros);

    // --------------------------------------------------
    // ACTUALIZAR INFORMACIÓN DEL TIPO SELECCIONADO
    // --------------------------------------------------

    function actualizarInformacionTipo() {

        const tipo = tipos.find(
            item => String(item.id_tipo_membresia) === selectorTipo.value
        );

        if (!tipo) {

            informacionTipo.textContent =
                'Selecciona un tipo para consultar sus características.';

            informacionSucursal.textContent =
                'Selecciona dónde se realizará la asignación.';

            selectorSucursal.disabled = false;

            return;
        }

        const unidades = {
            DIA: tipo.duracion_valor === 1 ? 'día' : 'días',
            MES: tipo.duracion_valor === 1 ? 'mes' : 'meses',
            ANIO: tipo.duracion_valor === 1 ? 'año' : 'años'
        };

        const duracion =
            `${tipo.duracion_valor} ${unidades[tipo.unidad_duracion] || tipo.unidad_duracion}`;

        informacionTipo.textContent =
            `Duración: ${duracion}. Precio: ${formatearPrecio(tipo.precio)}.`;

        if (tipo.alcance === 'GENERAL') {

            informacionSucursal.textContent =
                'Esta membresía puede utilizarse en cualquier sucursal de la organización.';

            selectorSucursal.disabled = false;

        } else {

            informacionSucursal.textContent =
                `Esta membresía está limitada a la sucursal: ${tipo.nombre_sucursal || 'No disponible'}.`;

            selectorSucursal.value = tipo.id_sucursal_alcance ?? '';

            // La sucursal de venta debe coincidir con el alcance.
            selectorSucursal.disabled = true;
        }
    }

    selectorTipo.addEventListener('change', actualizarInformacionTipo);

    // --------------------------------------------------
    // LIMPIAR FORMULARIO
    // --------------------------------------------------

    function limpiarFormulario() {

        formulario.reset();

        mensajeFormulario.className = 'd-none';

        document.getElementById('tituloModal').textContent =
            'Asignar membresía';

        document.getElementById('btnGuardar').textContent =
            'Asignar membresía';

        selectorSucursal.disabled = false;

        actualizarInformacionTipo();
    }

    // --------------------------------------------------
    // ABRIR FORMULARIO PARA NUEVA MEMBRESÍA
    // --------------------------------------------------

    document.getElementById('btnNuevaMembresia')
        .addEventListener('click', () => {

            limpiarFormulario();

        });

    // --------------------------------------------------
    // ASIGNAR MEMBRESÍA
    // --------------------------------------------------

    formulario.addEventListener('submit', async (event) => {

        event.preventDefault();

        const boton = document.getElementById('btnGuardar');

        const datos = {
            id_cliente: Number(selectorCliente.value),
            id_tipo_membresia: Number(selectorTipo.value),
            id_sucursal_venta: Number(selectorSucursal.value)
        };

        if (
            !datos.id_cliente ||
            !datos.id_tipo_membresia ||
            !datos.id_sucursal_venta
        ) {
            mostrarMensaje(
                mensajeFormulario,
                'Debes seleccionar un cliente, un tipo de membresía y una sucursal.',
                'danger'
            );

            return;
        }

        boton.disabled = true;
        boton.textContent = 'Asignando...';

        try {

            const respuesta = await fetch('/api/membresias', {
                method: 'POST',

                headers: {
                    'Content-Type': 'application/json'
                },

                body: JSON.stringify(datos)
            });

            const resultado = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(resultado.mensaje);
            }

            modal.hide();

            limpiarFormulario();

            mostrarMensaje(
                mensajeMembresias,
                resultado.mensaje,
                'success'
            );

            await cargarMembresias();

        } catch (error) {

            mostrarMensaje(
                mensajeFormulario,
                error.message,
                'danger'
            );

        } finally {

            boton.disabled = false;
            boton.textContent = 'Asignar membresía';

        }

    });

    // --------------------------------------------------
    // ACCIONES DE LA TABLA
    // --------------------------------------------------

    tabla.addEventListener('click', async (event) => {

        const boton = event.target.closest('button[data-action]');

        if (!boton) return;

        const idCliente = Number(boton.dataset.id);

        if (boton.dataset.action === 'historial') {

            await consultarHistorial(idCliente);

        }

    });

    // --------------------------------------------------
    // CONSULTAR HISTORIAL DE UN CLIENTE
    // --------------------------------------------------

    async function consultarHistorial(idCliente) {

        const cliente = clientes.find(
            item => item.id_cliente === idCliente
        );

        document.getElementById('nombreClienteHistorial').textContent =
            cliente
                ? `${cliente.nombre} ${cliente.apellidos}`
                : '';

        document.getElementById('tituloHistorial').textContent =
            'Historial de membresías';

        tablaHistorial.innerHTML = `
            <tr>
                <td colspan="7" class="text-center">
                    Consultando historial...
                </td>
            </tr>
        `;

        mensajeHistorial.className = 'd-none';

        modalHistorial.show();

        try {

            const respuesta = await fetch(
                `/api/membresias/cliente/${idCliente}`
            );

            const resultado = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(resultado.mensaje);
            }

            mostrarHistorial(resultado);

        } catch (error) {

            mostrarMensaje(
                mensajeHistorial,
                error.message,
                'danger'
            );

            tablaHistorial.innerHTML = '';
        }
    }

    // --------------------------------------------------
    // DIBUJAR HISTORIAL
    // --------------------------------------------------

    const tablaHistorial = document.getElementById('tablaHistorial');

    function mostrarHistorial(lista) {

        if (lista.length === 0) {

            tablaHistorial.innerHTML = `
                <tr>
                    <td colspan="7" class="text-center text-secondary">
                        Este cliente todavía no tiene membresías registradas.
                    </td>
                </tr>
            `;

            return;
        }

        tablaHistorial.innerHTML = lista.map(membresia => `

            <tr>
                <td>${membresia.id_membresia}</td>

                <td>${escapar(membresia.nombre_tipo_membresia)}</td>

                <td>${escapar(membresia.nombre_sucursal)}</td>

                <td>${formatearFecha(membresia.fecha_inicio)}</td>

                <td>${formatearFecha(membresia.fecha_fin)}</td>

                <td>${formatearPrecio(membresia.precio_total)}</td>

                <td>${formatearEstado(membresia.estado)}</td>
            </tr>

        `).join('');
    }

    // --------------------------------------------------
    // CARGAR DATOS INICIALES
    // --------------------------------------------------

    try {

        await Promise.all([
            cargarClientes(),
            cargarTipos(),
            cargarSucursales()
        ]);

        await cargarMembresias();

    } catch (error) {

        mostrarMensaje(
            mensajeMembresias,
            error.message,
            'danger'
        );

        tabla.innerHTML = `
            <tr>
                <td colspan="8" class="text-center text-danger">
                    No se pudieron cargar los datos del módulo.
                </td>
            </tr>
        `;
    }

});
