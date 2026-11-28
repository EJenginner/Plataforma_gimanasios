
const express = require('express');
const router = express.Router();

const pool = require('../config/database');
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
             LEFT JOIN cliente c
                 ON c.id_cliente = a.id_cliente
             LEFT JOIN usuario u
                 ON u.id_usuario = a.id_usuario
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
