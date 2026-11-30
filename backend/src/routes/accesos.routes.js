
const express = require('express');
const router = express.Router();

const pool = require('../config/database');
const PDFDocument = require('pdfkit');
const {
    verificarAutenticacion
} = require('../middlewares/auth.middleware');

const {
    verificarPermiso
} = require('../middlewares/permiso.middleware');
// Todas las rutas requieren una sesión autenticada.
// Permitimos ADMIN; podremos incorporar EMPLEADO cuando habilitemos ese rol.
//router.use(verificarAutenticacion, verificarRol('ADMIN'));
// Todas las rutas requieren una sesión autenticada.
router.use(verificarAutenticacion);


/* =====================================================
   GET /api/accesos/reporte/pdf
   Generar reporte PDF del historial de accesos.
   ===================================================== */

router.get(
    '/reporte/pdf',
    verificarPermiso('ACCESOS_VER'),
    async (req, res) => {
        const { fecha_desde, fecha_hasta } = req.query;

        // Validar que la fecha tenga formato YYYY-MM-DD
        function esFechaValida(fecha) {
            if (typeof fecha !== 'string') {
                return false;
            }

            if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
                return false;
            }

            const [anio, mes, dia] = fecha.split('-').map(Number);

            const fechaUTC = new Date(
                Date.UTC(anio, mes - 1, dia)
            );

            return (
                fechaUTC.getUTCFullYear() === anio &&
                fechaUTC.getUTCMonth() === mes - 1 &&
                fechaUTC.getUTCDate() === dia
            );
        }

        if (
            !esFechaValida(fecha_desde) ||
            !esFechaValida(fecha_hasta)
        ) {
            return res.status(400).json({
                mensaje: 'Debes proporcionar fechas válidas.'
            });
        }

        if (fecha_desde > fecha_hasta) {
            return res.status(400).json({
                mensaje: 'La fecha inicial no puede ser posterior a la fecha final.'
            });
        }

        // Calcular la diferencia entre fechas.
        const inicio = new Date(`${fecha_desde}T00:00:00Z`);
        const fin = new Date(`${fecha_hasta}T00:00:00Z`);

        const diferenciaDias =
            (fin - inicio) / (1000 * 60 * 60 * 24);

        if (diferenciaDias > 90) {
            return res.status(400).json({
                mensaje: 'El periodo del reporte no puede superar los 90 días.'
            });
        }

        try {
            const idOrganizacion =
                req.usuario.id_organizacion;

            // Consultar los accesos de la organización.
            // Se incluye todo el día de la fecha final.
            const resultado = await pool.query(
                `SELECT
                    a.id_acceso,
                    a.fecha_hora,
                    a.resultado,
                    a.identificador_presentado,
                    a.motivo_rechazo,
                    CONCAT_WS(' ', c.nombre, c.apellidos)
                        AS nombre_cliente,
                    s.nombre AS nombre_sucursal,
                    CONCAT_WS(' ', e.nombre, e.apellidos)
                        AS nombre_empleado
                 FROM acceso a
                 INNER JOIN sucursal s
                     ON s.id_sucursal = a.id_sucursal
                    AND s.id_organizacion = $1
                 LEFT JOIN cliente c
                     ON c.id_cliente = a.id_cliente
                    AND c.id_organizacion = $1
                 LEFT JOIN usuario u
                     ON u.id_usuario = a.id_usuario
                    AND u.id_organizacion = $1
                 LEFT JOIN empleado e
                     ON e.id_usuario = u.id_usuario
                 WHERE a.fecha_hora >= $2::date
                   AND a.fecha_hora < (
                       $3::date + INTERVAL '1 day'
                   )
                 ORDER BY
                    a.fecha_hora DESC,
                    a.id_acceso DESC
                 LIMIT 5001`,
                [
                    idOrganizacion,
                    fecha_desde,
                    fecha_hasta
                ]
            );

            // Evitar generar un PDF demasiado grande.
            if (resultado.rows.length > 5000) {
                return res.status(413).json({
                    mensaje: 'El reporte contiene demasiados registros. Reduce el periodo seleccionado.'
                });
            }

            const accesos = resultado.rows;

            const total = accesos.length;

            const permitidos = accesos.filter(
                acceso => acceso.resultado === 'PERMITIDO'
            ).length;

            const rechazados = accesos.filter(
                acceso => acceso.resultado === 'RECHAZADO'
            ).length;

            // Preparar el documento PDF.
            const doc = new PDFDocument({
                size: 'LETTER',
                layout: 'landscape',
                margins: {
                    top: 35,
                    bottom: 35,
                    left: 35,
                    right: 35
                },
                bufferPages: false
            });

            const nombreArchivo =
                `reporte-accesos-${fecha_desde}-${fecha_hasta}.pdf`;

            res.setHeader(
                'Content-Type',
                'application/pdf'
            );

            res.setHeader(
                'Content-Disposition',
                `attachment; filename="${nombreArchivo}"`
            );

            doc.pipe(res);

            const anchoPagina = doc.page.width;
            const altoPagina = doc.page.height;
            const margen = 35;

            const anchoUtil =
                anchoPagina - margen * 2;

            let y = margen;

            // Función para limitar texto y evitar
            // que una celda se extienda demasiado.
            function limitarTexto(texto, maximo = 45) {
                if (!texto) {
                    return '—';
                }

                texto = String(texto);

                if (texto.length > maximo) {
                    return texto.substring(0, maximo - 3) + '...';
                }

                return texto;
            }

            // Encabezado del reporte.
            doc
                .font('Helvetica-Bold')
                .fontSize(18)
                .text('GymManager', margen, y);

            y += 25;

            doc
                .font('Helvetica-Bold')
                .fontSize(13)
                .text('Reporte de accesos', margen, y);

            y += 20;

            doc
                .font('Helvetica')
                .fontSize(9)
                .text(
                    `Periodo: ${fecha_desde} al ${fecha_hasta}`,
                    margen,
                    y
                );

            y += 18;

            // Resumen.
            doc
                .font('Helvetica-Bold')
                .fontSize(10)
                .text(`Total de accesos: ${total}`, margen, y);

            doc
                .font('Helvetica')
                .text(
                    `Permitidos: ${permitidos}    Rechazados: ${rechazados}`,
                    margen + 190,
                    y
                );

            y += 25;

            // Columnas de la tabla.
            const columnas = [
                { titulo: 'Fecha y hora', ancho: 105 },
                { titulo: 'Cliente / identificador', ancho: 165 },
                { titulo: 'Sucursal', ancho: 105 },
                { titulo: 'Empleado', ancho: 115 },
                { titulo: 'Resultado', ancho: 75 },
                { titulo: 'Motivo', ancho: 157 }
            ];

            // Ajustar la última columna para que
            // la tabla ocupe el ancho disponible.
            const sumaAnchos = columnas.reduce(
                (suma, columna) => suma + columna.ancho,
                0
            );

            columnas[columnas.length - 1].ancho +=
                anchoUtil - sumaAnchos;

            const alturaFila = 28;

            function dibujarEncabezadoTabla() {
                let x = margen;

                doc
                    .font('Helvetica-Bold')
                    .fontSize(8);

                columnas.forEach(columna => {
                    doc.text(
                        columna.titulo,
                        x,
                        y,
                        {
                            width: columna.ancho - 5,
                            height: 18
                        }
                    );

                    x += columna.ancho;
                });

                y += 17;

                doc
                    .moveTo(margen, y)
                    .lineTo(anchoPagina - margen, y)
                    .stroke();

                y += 5;
            }

            dibujarEncabezadoTabla();

            // Dibujar filas.
            accesos.forEach(acceso => {
                // Crear una nueva página si no hay espacio.
                if (
                    y + alturaFila >
                    altoPagina - margen
                ) {
                    doc.addPage({
                        size: 'LETTER',
                        layout: 'landscape',
                        margins: {
                            top: 35,
                            bottom: 35,
                            left: 35,
                            right: 35
                        }
                    });

                    y = margen;

                    dibujarEncabezadoTabla();
                }

                const fecha = acceso.fecha_hora
                    ? new Date(acceso.fecha_hora)
                        .toLocaleString('es-MX', {
                            timeZone: 'America/Merida',
                            year: 'numeric',
                            month: '2-digit',
                            day: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                            hour12: false
                        })
                    : '—';

                const cliente =
                    acceso.nombre_cliente ||
                    acceso.identificador_presentado ||
                    'Cliente desconocido';

                const fila = [
                    limitarTexto(fecha, 25),
                    limitarTexto(cliente, 35),
                    limitarTexto(acceso.nombre_sucursal, 25),
                    limitarTexto(acceso.nombre_empleado, 25),
                    limitarTexto(acceso.resultado, 15),
                    limitarTexto(acceso.motivo_rechazo, 35)
                ];

                let x = margen;

                doc
                    .font('Helvetica')
                    .fontSize(7);

                fila.forEach((texto, indice) => {
                    doc.text(
                        texto,
                        x,
                        y,
                        {
                            width: columnas[indice].ancho - 5,
                            height: alturaFila - 4
                        }
                    );

                    x += columnas[indice].ancho;
                });

                y += alturaFila;

                doc
                    .moveTo(margen, y)
                    .lineTo(anchoPagina - margen, y)
                    .strokeColor('#DDDDDD')
                    .stroke();

                doc.strokeColor('#000000');

                y += 4;
            });

            // Mensaje cuando no hay registros.
            if (total === 0) {
                doc
                    .font('Helvetica')
                    .fontSize(10)
                    .text(
                        'No se encontraron accesos en el periodo seleccionado.',
                        margen,
                        y
                    );
            }

            doc.end();

        } catch (error) {
            console.error(
                'Error al generar reporte PDF de accesos:',
                error
            );

            if (!res.headersSent) {
                res.status(500).json({
                    mensaje: 'No fue posible generar el reporte PDF.'
                });
            } else {
                res.destroy(error);
            }
        }
    }
);

// =====================================================
// GET /api/accesos/sucursales
// Consultar sucursales activas de la organización.
// =====================================================

router.get(
    '/sucursales',
    verificarPermiso('ACCESOS_REGISTRAR'),
    async (req, res) => {
    try {
        const resultado = await pool.query(
            `SELECT id_sucursal, nombre
             FROM sucursal
             WHERE id_organizacion = $1
               AND estado = 'ACTIVA'
             ORDER BY nombre`,
            [req.usuario.id_organizacion]
        );

        res.json(resultado.rows);

    } catch (error) {
        console.error('Error al consultar sucursales:', error);
        res.status(500).json({
            mensaje: 'Error al consultar las sucursales.'
        });
    }
});

// =====================================================
// POST /api/accesos/validar
// Validar y registrar un intento de acceso.
// =====================================================

router.post(
    '/validar',
    verificarPermiso('ACCESOS_REGISTRAR'),
    async (req, res) => {
    const { correo, id_sucursal } = req.body;

    const organizacionId = req.usuario.id_organizacion;
    const usuarioId = req.usuario.id_usuario;

    const sucursalId = Number(id_sucursal);

    // Sin una sucursal válida no podemos registrar el intento,
    // porque id_sucursal es obligatorio y tiene una FK.
    if (!Number.isInteger(sucursalId) || sucursalId <= 0) {
        return res.status(400).json({
            mensaje: 'Selecciona una sucursal válida.'
        });
    }

    const correoPresentado =
        typeof correo === 'string' ? correo.trim() : '';

    const correoNormalizado = correoPresentado.toLowerCase();

    let clienteId = null;
    let resultado = 'RECHAZADO';
    let motivoRechazo = null;

    try {
        // 1. Verificar que la sucursal pertenezca a la organización.
        const sucursal = await pool.query(
            `SELECT id_sucursal, estado
             FROM sucursal
             WHERE id_sucursal = $1
               AND id_organizacion = $2`,
            [sucursalId, organizacionId]
        );

        if (sucursal.rowCount === 0) {
            return res.status(404).json({
                mensaje: 'La sucursal seleccionada no existe.'
            });
        }

        if (sucursal.rows[0].estado !== 'ACTIVA') {
            motivoRechazo = 'La sucursal se encuentra inactiva.';
        } else if (!correoNormalizado) {
            motivoRechazo = 'No se proporcionó un correo electrónico.';
        } else {
            // 2. Buscar al cliente dentro de la organización.
            const cliente = await pool.query(
                `SELECT id_cliente, estado
                 FROM cliente
                 WHERE LOWER(correo) = $1
                   AND id_organizacion = $2`,
                [correoNormalizado, organizacionId]
            );

            if (cliente.rowCount === 0) {
                motivoRechazo = 'No se encontró un cliente con ese correo.';
            } else {
                clienteId = cliente.rows[0].id_cliente;

                // 3. Comprobar que el cliente esté activo.
                if (cliente.rows[0].estado !== 'ACTIVO') {
                    motivoRechazo = 'El cliente se encuentra inactivo.';
                } else {
                    // 4. Comprobar si tiene al menos una membresía
                    // activa, vigente y autorizada para esta sucursal.
                    const membresia = await pool.query(
                        `SELECT m.id_membresia
                         FROM membresia m
                         INNER JOIN tipo_membresia tm
                             ON tm.id_tipo_membresia = m.id_tipo_membresia
                            AND tm.id_organizacion = $2
                         WHERE m.id_cliente = $1
                           AND m.estado = 'ACTIVA'
                           AND m.fecha_inicio <= CURRENT_DATE
                           AND m.fecha_fin >= CURRENT_DATE
                           AND tm.id_organizacion = $2
                           AND (
                               tm.alcance = 'GENERAL'
                               OR (
                                   tm.alcance = 'SUCURSAL'
                                   AND tm.id_sucursal_alcance = $3
                               )
                           )
                         LIMIT 1`,
                        [clienteId, organizacionId, sucursalId]
                    );

                    if (membresia.rowCount === 0) {
                        motivoRechazo =
                            'El cliente no tiene una membresía vigente y autorizada para esta sucursal.';
                    } else {
                        resultado = 'PERMITIDO';
                    }
                }
            }
        }

        // 5. Registrar SIEMPRE el intento, sea permitido o rechazado.
        const registro = await pool.query(
            `INSERT INTO acceso (
                id_cliente,
                id_sucursal,
                id_usuario,
                tipo_identificador,
                identificador_presentado,
                resultado,
                motivo_rechazo
            )
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING
                id_acceso,
                id_cliente,
                id_sucursal,
                id_usuario,
                fecha_hora,
                tipo_identificador,
                identificador_presentado,
                resultado,
                motivo_rechazo`,
            [
                clienteId,
                sucursalId,
                usuarioId,
                correoNormalizado ? 'CORREO' : null,
                correoPresentado || null,
                resultado,
                motivoRechazo
            ]
        );

        res.status(201).json({
            mensaje: resultado === 'PERMITIDO'
                ? 'Acceso permitido.'
                : 'Acceso rechazado.',
            acceso: registro.rows[0]
        });

    } catch (error) {
        console.error('Error al validar acceso:', error);

        res.status(500).json({
            mensaje: 'Ocurrió un error al procesar el intento de acceso.'
        });
    }
});

// =====================================================
// GET /api/accesos
// Consultar historial de intentos de acceso.
// =====================================================

router.get(
    '/',
    verificarPermiso('ACCESOS_VER'),
    async (req, res) => {
    try {
        const resultado = await pool.query(
            `SELECT
                a.id_acceso,
                a.fecha_hora,
                a.resultado,
                a.tipo_identificador,
                a.identificador_presentado,
                a.motivo_rechazo,
                a.id_cliente,
                a.id_sucursal,
                a.id_usuario,
                CONCAT_WS(' ', c.nombre, c.apellidos) AS nombre_cliente,
                s.nombre AS nombre_sucursal,
                CONCAT_WS(' ', e.nombre, e.apellidos) AS nombre_empleado
             FROM acceso a
             INNER JOIN sucursal s
                 ON s.id_sucursal = a.id_sucursal
                AND s.id_organizacion = $1
             LEFT JOIN cliente c
                 ON c.id_cliente = a.id_cliente
                AND c.id_organizacion = $1
             LEFT JOIN usuario u
                 ON u.id_usuario = a.id_usuario
                AND u.id_organizacion = $1
             LEFT JOIN empleado e
                 ON e.id_usuario = u.id_usuario
             WHERE s.id_organizacion = $1
             ORDER BY a.fecha_hora DESC, a.id_acceso DESC
             LIMIT 200`,
            [req.usuario.id_organizacion]
        );

        res.json(resultado.rows);

    } catch (error) {
        console.error('Error al consultar historial de accesos:', error);

        res.status(500).json({
            mensaje: 'Error al consultar el historial de accesos.'
        });
    }
});

module.exports = router;
