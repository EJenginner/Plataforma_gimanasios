
document.addEventListener('DOMContentLoaded', async () => {

    const tabla = document.getElementById('tablaTipos');
    const formulario = document.getElementById('tipoForm');
    const modalElemento = document.getElementById('tipoModal');
    const modal = bootstrap.Modal.getOrCreateInstance(modalElemento);

    const mensajeTipos = document.getElementById('mensajeTipos');
    const mensajeFormulario = document.getElementById('mensajeFormulario');

    const busqueda = document.getElementById('busqueda');
    const totalTipos = document.getElementById('totalTipos');

    const alcance = document.getElementById('alcance');
    const grupoSucursal = document.getElementById('grupoSucursal');
    const selectorSucursal = document.getElementById('idSucursal');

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
    // VERIFICAR SESIÓN Y ROL
    // --------------------------------------------------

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

    // --------------------------------------------------
    // CONSULTAR SUCURSALES ACTIVAS
    // --------------------------------------------------

    async function cargarSucursales() {

        try {
            const respuesta = await fetch(
                '/api/tipos-membresia/sucursales',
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

        } catch (error) {
            mostrarMensaje(
                mensajeFormulario,
                error.message,
                'danger'
            );
        }
    }

    // --------------------------------------------------
    // CONSULTAR TIPOS DE MEMBRESÍA
    // --------------------------------------------------

    async function cargarTipos() {

        tabla.innerHTML = `
            <tr>
                <td colspan="7" class="text-center">
                    Cargando tipos de membresía...
                </td>
            </tr>
        `;

        try {
            const respuesta = await fetch('/api/tipos-membresia');

            if (!respuesta.ok) {
                throw new Error(
                    'No se pudieron consultar los tipos de membresía.'
                );
            }

            tipos = await respuesta.json();

            mostrarTipos(tipos);

        } catch (error) {
            mostrarMensaje(
                mensajeTipos,
                error.message,
                'danger'
            );

            tabla.innerHTML = '';
        }
    }

    // --------------------------------------------------
    // FORMATEAR DURACIÓN
    // --------------------------------------------------

    function formatearDuracion(valor, unidad) {

        const unidades = {
            DIA: valor === 1 ? 'día' : 'días',
            MES: valor === 1 ? 'mes' : 'meses',
            ANIO: valor === 1 ? 'año' : 'años'
        };

        return `${valor} ${unidades[unidad] || unidad}`;
    }

    // --------------------------------------------------
    // DIBUJAR TABLA
    // --------------------------------------------------

    function mostrarTipos(lista) {

        totalTipos.textContent =
            `${lista.length} tipo(s) de membresía encontrados`;

        if (lista.length === 0) {
            tabla.innerHTML = `
                <tr>
                    <td colspan="7" class="text-center text-secondary">
                        No hay tipos de membresía registrados.
                    </td>
                </tr>
            `;

            return;
        }

        tabla.innerHTML = lista.map(tipo => {

            const estado = tipo.estado === 'ACTIVO'
                ? '<span class="badge text-bg-success">Activo</span>'
                : '<span class="badge text-bg-secondary">Inactivo</span>';

            const alcanceTexto = tipo.alcance === 'GENERAL'
                ? 'Toda la organización'
                : `Sucursal: ${escapar(tipo.nombre_sucursal || 'No disponible')}`;

            const botonEditar = `
                <button class="btn btn-sm btn-outline-primary"
                        data-action="editar"
                        data-id="${tipo.id_tipo_membresia}">
                    Editar
                </button>
            `;

            const botonDesactivar = tipo.estado === 'ACTIVO'
                ? `
                    <button class="btn btn-sm btn-outline-danger"
                            data-action="desactivar"
                            data-id="${tipo.id_tipo_membresia}">
                        Desactivar
                    </button>
                `
                : '';

            const botonActivar = tipo.estado === 'INACTIVO'
                ? `
                    <button class="btn btn-sm btn-outline-success"
                            data-action="activar"
                            data-id="${tipo.id_tipo_membresia}">
                        Activar
                    </button>
                `
                : '';

            return `
                <tr>
                    <td>${tipo.id_tipo_membresia}</td>

                    <td>${escapar(tipo.nombre)}</td>

                    <td>
                        ${escapar(
                            formatearDuracion(
                                tipo.duracion_valor,
                                tipo.unidad_duracion
                            )
                        )}
                    </td>

                    <td>
                        $${Number(tipo.precio).toFixed(2)}
                    </td>

                    <td>${alcanceTexto}</td>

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

    // --------------------------------------------------
    // MOSTRAR U OCULTAR SELECTOR DE SUCURSAL
    // --------------------------------------------------

    function actualizarAlcance() {

        const requiereSucursal = alcance.value === 'SUCURSAL';

        grupoSucursal.classList.toggle(
            'd-none',
            !requiereSucursal
        );

        selectorSucursal.required = requiereSucursal;

    }

    alcance.addEventListener('change', actualizarAlcance);

    // --------------------------------------------------
    // LIMPIAR FORMULARIO
    // --------------------------------------------------

    function limpiarFormulario() {

        formulario.reset();

        document.getElementById('idTipo').value = '';

        document.getElementById('tituloModal').textContent =
            'Registrar tipo de membresía';

        document.getElementById('btnGuardar').textContent =
            'Guardar tipo';

        mensajeFormulario.className = 'd-none';

        actualizarAlcance();
    }

    // --------------------------------------------------
    // ABRIR FORMULARIO PARA NUEVO TIPO
    // --------------------------------------------------

    document.getElementById('btnNuevoTipo')
        .addEventListener('click', () => {

            limpiarFormulario();

        });

    // --------------------------------------------------
    // REGISTRAR O ACTUALIZAR
    // --------------------------------------------------

    formulario.addEventListener('submit', async (event) => {

        event.preventDefault();

        const id = document.getElementById('idTipo').value;

        const datos = {
            nombre: document.getElementById('nombre').value,
            duracion_valor: Number(
                document.getElementById('duracionValor').value
            ),
            unidad_duracion:
                document.getElementById('unidadDuracion').value,
            precio: document.getElementById('precio').value,
            alcance: alcance.value,
            id_sucursal_alcance:
                alcance.value === 'SUCURSAL'
                    ? selectorSucursal.value
                    : null
        };

        const boton = document.getElementById('btnGuardar');

        boton.disabled = true;
        boton.textContent = 'Guardando...';

        try {

            const respuesta = await fetch(
                id
                    ? `/api/tipos-membresia/${id}`
                    : '/api/tipos-membresia',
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
                mensajeTipos,
                resultado.mensaje,
                'success'
            );

            await cargarTipos();

        } catch (error) {

            mostrarMensaje(
                mensajeFormulario,
                error.message,
                'danger'
            );

        } finally {

            boton.disabled = false;

            boton.textContent = id
                ? 'Guardar cambios'
                : 'Guardar tipo';

        }

    });

    // --------------------------------------------------
    // ACCIONES DE LA TABLA
    // --------------------------------------------------

    tabla.addEventListener('click', async (event) => {

        const boton = event.target.closest('button[data-action]');

        if (!boton) return;

        const id = Number(boton.dataset.id);
        const accion = boton.dataset.action;

        const tipo = tipos.find(
            item => item.id_tipo_membresia === id
        );

        if (!tipo) return;

        // ----------------------------------------------
        // EDITAR
        // ----------------------------------------------

        if (accion === 'editar') {

            limpiarFormulario();

            document.getElementById('idTipo').value = id;

            document.getElementById('nombre').value =
                tipo.nombre;

            document.getElementById('duracionValor').value =
                tipo.duracion_valor;

            document.getElementById('unidadDuracion').value =
                tipo.unidad_duracion;

            document.getElementById('precio').value =
                tipo.precio;

            alcance.value = tipo.alcance;

            actualizarAlcance();

            selectorSucursal.value =
                tipo.id_sucursal_alcance ?? '';

            document.getElementById('tituloModal').textContent =
                'Editar tipo de membresía';

            document.getElementById('btnGuardar').textContent =
                'Guardar cambios';

            modal.show();
        }

        // ----------------------------------------------
        // DESACTIVAR
        // ----------------------------------------------

        if (accion === 'desactivar') {

            const confirmar = confirm(
                `¿Deseas desactivar el tipo de membresía "${tipo.nombre}"?`
            );

            if (!confirmar) return;

            await cambiarEstado(id, 'desactivar');
        }

        // ----------------------------------------------
        // ACTIVAR
        // ----------------------------------------------

        if (accion === 'activar') {

            const confirmar = confirm(
                `¿Deseas activar el tipo de membresía "${tipo.nombre}"?`
            );

            if (!confirmar) return;

            await cambiarEstado(id, 'activar');
        }

    });

    // --------------------------------------------------
    // CAMBIAR ESTADO
    // --------------------------------------------------

    async function cambiarEstado(id, accion) {

        try {

            const respuesta = await fetch(
                `/api/tipos-membresia/${id}/${accion}`,
                {
                    method: 'PATCH'
                }
            );

            const resultado = await respuesta.json();

            if (!respuesta.ok) {
                throw new Error(resultado.mensaje);
            }

            mostrarMensaje(
                mensajeTipos,
                resultado.mensaje,
                'success'
            );

            await cargarTipos();

        } catch (error) {

            mostrarMensaje(
                mensajeTipos,
                error.message,
                'danger'
            );

        }
    }

    // --------------------------------------------------
    // BUSCADOR
    // --------------------------------------------------

    busqueda.addEventListener('input', () => {

        const termino = busqueda.value.toLowerCase().trim();

        const filtrados = tipos.filter(tipo => {

            const nombre = tipo.nombre.toLowerCase();

            const nombreSucursal =
                (tipo.nombre_sucursal || '').toLowerCase();

            const alcanceTexto =
                tipo.alcance === 'GENERAL'
                    ? 'general toda la organización'
                    : 'sucursal';

            return nombre.includes(termino) ||
                nombreSucursal.includes(termino) ||
                alcanceTexto.includes(termino);

        });

        mostrarTipos(filtrados);

    });

    // --------------------------------------------------
    // CARGAR DATOS INICIALES
    // --------------------------------------------------

    await cargarSucursales();
    await cargarTipos();

});
