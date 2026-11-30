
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
router.use(verificarAutenticacion);

// --------------------------------------------------
// VALIDACIONES
// --------------------------------------------------

function validarIdentificador(valor) {
    const id = Number(valor);
    return Number.isInteger(id) && id > 0 ? id : null;
}

// --------------------------------------------------
// GET: CONSULTAR TODAS LAS MEMBRESÍAS
// --------------------------------------------------

router.get(
    '/',
    verificarPermiso('MEMBRESIAS_VER'),
    async (req, res) => {    
        try {
        const idOrganizacion = req.usuario.id_organizacion;

        // Actualiza las membresías que ya vencieron.
        await pool.query(
            `UPDATE membresia m
             SET estado = 'VENCIDA'
             FROM cliente c
             WHERE c.id_cliente = m.id_cliente
               AND c.id_organizacion = $1
               AND m.estado = 'ACTIVA'
               AND m.fecha_fin < CURRENT_DATE`,
            [idOrganizacion]
        );

        const resultado = await pool.query(
            `SELECT
                m.id_membresia,
                m.id_cliente,
                c.nombre AS nombre_cliente,
                c.apellidos AS apellidos_cliente,
                c.correo,
                m.id_tipo_membresia,
                tm.nombre AS nombre_tipo_membresia,
                m.id_sucursal_venta,
                s.nombre AS nombre_sucursal,
                m.fecha_inicio,
                m.fecha_fin,
                m.precio_total,
                m.estado
             FROM membresia m
             INNER JOIN cliente c
                ON c.id_cliente = m.id_cliente
             INNER JOIN tipo_membresia tm
                ON tm.id_tipo_membresia = m.id_tipo_membresia
                AND tm.id_organizacion = $1
             INNER JOIN sucursal s
                ON s.id_sucursal = m.id_sucursal_venta
                AND s.id_organizacion = $1
             WHERE c.id_organizacion = $1
             ORDER BY m.id_membresia DESC`,
            [idOrganizacion]
        );

        return res.json(resultado.rows);

    } catch (error) {
        console.error('Error al consultar membresías:', error);

        return res.status(500).json({
            mensaje: 'Error al consultar las membresías.'
        });
    }
});

// --------------------------------------------------
// GET: CONSULTAR CLIENTES ACTIVOS
// --------------------------------------------------

router.get(
    '/clientes',
    verificarPermiso('MEMBRESIAS_ASIGNAR'),
    async (req, res) => {
    try {
        const idOrganizacion = req.usuario.id_organizacion;

        const resultado = await pool.query(
            `SELECT
                id_cliente,
                nombre,
                apellidos,
                correo
             FROM cliente
             WHERE id_organizacion = $1
               AND estado = 'ACTIVO'
             ORDER BY nombre ASC, apellidos ASC`,
            [idOrganizacion]
        );

        return res.json(resultado.rows);

    } catch (error) {
        console.error('Error al consultar clientes:', error);

        return res.status(500).json({
            mensaje: 'Error al consultar los clientes.'
        });
    }
});

// --------------------------------------------------
// GET: CONSULTAR TIPOS DE MEMBRESÍA ACTIVOS
// --------------------------------------------------

router.get(
    '/tipos-membresia',
    verificarPermiso('MEMBRESIAS_ASIGNAR'),
    async (req, res) => {
    try {
        const idOrganizacion = req.usuario.id_organizacion;

        const resultado = await pool.query(
            `SELECT
                tm.id_tipo_membresia,
                tm.nombre,
                tm.duracion_valor,
                tm.unidad_duracion,
                tm.precio,
                tm.alcance,
                tm.id_sucursal_alcance,
                s.nombre AS nombre_sucursal
             FROM tipo_membresia tm
             LEFT JOIN sucursal s
                ON s.id_sucursal = tm.id_sucursal_alcance
               AND s.id_organizacion = tm.id_organizacion
             WHERE tm.id_organizacion = $1
               AND tm.estado = 'ACTIVO'
             ORDER BY tm.nombre ASC`,
            [idOrganizacion]
        );

        return res.json(resultado.rows);

    } catch (error) {
        console.error('Error al consultar tipos de membresía:', error);

        return res.status(500).json({
            mensaje: 'Error al consultar los tipos de membresía.'
        });
    }
});

// --------------------------------------------------
// GET: CONSULTAR SUCURSALES ACTIVAS
// --------------------------------------------------

router.get(
    '/sucursales',
    verificarPermiso('MEMBRESIAS_ASIGNAR'),
    async (req, res) => {
    try {
        const idOrganizacion = req.usuario.id_organizacion;

        const resultado = await pool.query(
            `SELECT id_sucursal, nombre
             FROM sucursal
             WHERE id_organizacion = $1
               AND estado = 'ACTIVA'
             ORDER BY nombre ASC`,
            [idOrganizacion]
        );

        return res.json(resultado.rows);

    } catch (error) {
        console.error('Error al consultar sucursales:', error);

        return res.status(500).json({
            mensaje: 'Error al consultar las sucursales.'
        });
    }
});

// --------------------------------------------------
// GET: CONSULTAR HISTORIAL DE UN CLIENTE
// --------------------------------------------------

router.get(
    '/cliente/:id',
    verificarPermiso('MEMBRESIAS_VER'),
    async (req, res) => {
    try {
        const idCliente = validarIdentificador(req.params.id);
        const idOrganizacion = req.usuario.id_organizacion;

        if (!idCliente) {
            return res.status(400).json({
                mensaje: 'El identificador del cliente no es válido.'
            });
        }

        const cliente = await pool.query(
            `SELECT id_cliente
             FROM cliente
             WHERE id_cliente = $1
               AND id_organizacion = $2`,
            [idCliente, idOrganizacion]
        );

        if (cliente.rowCount === 0) {
            return res.status(404).json({
                mensaje: 'No se encontró el cliente.'
            });
        }

        const resultado = await pool.query(
            `SELECT
                m.id_membresia,
                m.id_cliente,
                m.id_tipo_membresia,
                tm.nombre AS nombre_tipo_membresia,
                m.id_sucursal_venta,
                s.nombre AS nombre_sucursal,
                m.fecha_inicio,
                m.fecha_fin,
                m.precio_total,
                m.estado
             FROM membresia m
             INNER JOIN cliente c
                ON c.id_cliente = m.id_cliente
             INNER JOIN tipo_membresia tm
                ON tm.id_tipo_membresia = m.id_tipo_membresia
                AND tm.id_organizacion = $2
             INNER JOIN sucursal s
                ON s.id_sucursal = m.id_sucursal_venta
                AND s.id_organizacion = $2
             WHERE m.id_cliente = $1
               AND c.id_organizacion = $2
             ORDER BY m.fecha_inicio DESC, m.id_membresia DESC`,
            [idCliente, idOrganizacion]
        );

        return res.json(resultado.rows);

    } catch (error) {
        console.error('Error al consultar historial de membresías:', error);

        return res.status(500).json({
            mensaje: 'Error al consultar el historial del cliente.'
        });
    }
});

// --------------------------------------------------
// GET: CONSULTAR UNA MEMBRESÍA POR ID
// --------------------------------------------------

router.get(
    '/:id',
    verificarPermiso('MEMBRESIAS_VER'),
    async (req, res) => {
    try {
        const idMembresia = validarIdentificador(req.params.id);
        const idOrganizacion = req.usuario.id_organizacion;

        if (!idMembresia) {
            return res.status(400).json({
                mensaje: 'El identificador no es válido.'
            });
        }

        const resultado = await pool.query(
            `SELECT
                m.*,
                c.nombre AS nombre_cliente,
                c.apellidos AS apellidos_cliente,
                c.correo,
                tm.nombre AS nombre_tipo_membresia,
                s.nombre AS nombre_sucursal
             FROM membresia m
             INNER JOIN cliente c
                ON c.id_cliente = m.id_cliente
             INNER JOIN tipo_membresia tm
                ON tm.id_tipo_membresia = m.id_tipo_membresia
                AND tm.id_organizacion = $2
             INNER JOIN sucursal s
                ON s.id_sucursal = m.id_sucursal_venta
                AND s.id_organizacion = $2
             WHERE m.id_membresia = $1
               AND c.id_organizacion = $2`,
            [idMembresia, idOrganizacion]
        );

        if (resultado.rowCount === 0) {
            return res.status(404).json({
                mensaje: 'No se encontró la membresía.'
            });
        }

        return res.json(resultado.rows[0]);

    } catch (error) {
        console.error('Error al consultar membresía:', error);

        return res.status(500).json({
            mensaje: 'Error al consultar la membresía.'
        });
    }
});

// --------------------------------------------------
// POST: ASIGNAR O RENOVAR UNA MEMBRESÍA
// --------------------------------------------------

router.post(
    '/',
    verificarPermiso('MEMBRESIAS_ASIGNAR'),
    async (req, res) => {
    const conexion = await pool.connect();

    try {
        const idOrganizacion = req.usuario.id_organizacion;

        const idCliente = validarIdentificador(req.body.id_cliente);
        const idTipo = validarIdentificador(req.body.id_tipo_membresia);
        const idSucursalVenta = validarIdentificador(req.body.id_sucursal_venta);

        if (!idCliente || !idTipo || !idSucursalVenta) {
            return res.status(400).json({
                mensaje: 'Debes seleccionar un cliente, un tipo de membresía y una sucursal válidos.'
            });
        }

        await conexion.query('BEGIN');

        // 1. Verificar y bloquear al cliente durante la operación.
        const cliente = await conexion.query(
            `SELECT id_cliente
             FROM cliente
             WHERE id_cliente = $1
               AND id_organizacion = $2
               AND estado = 'ACTIVO'
             FOR UPDATE`,
            [idCliente, idOrganizacion]
        );

        if (cliente.rowCount === 0) {
            await conexion.query('ROLLBACK');

            return res.status(400).json({
                mensaje: 'El cliente no existe, no pertenece a tu organización o está inactivo.'
            });
        }

        // 2. Verificar que el tipo de membresía esté activo.
        const tipo = await conexion.query(
            `SELECT
                id_tipo_membresia,
                duracion_valor,
                unidad_duracion,
                precio,
                alcance,
                id_sucursal_alcance
             FROM tipo_membresia
             WHERE id_tipo_membresia = $1
               AND id_organizacion = $2
               AND estado = 'ACTIVO'`,
            [idTipo, idOrganizacion]
        );

        if (tipo.rowCount === 0) {
            await conexion.query('ROLLBACK');

            return res.status(400).json({
                mensaje: 'El tipo de membresía no existe o está inactivo.'
            });
        }

        const datosTipo = tipo.rows[0];

        // 3. Verificar que la sucursal de venta esté activa.
        const sucursal = await conexion.query(
            `SELECT id_sucursal
             FROM sucursal
             WHERE id_sucursal = $1
               AND id_organizacion = $2
               AND estado = 'ACTIVA'`,
            [idSucursalVenta, idOrganizacion]
        );

        if (sucursal.rowCount === 0) {
            await conexion.query('ROLLBACK');

            return res.status(400).json({
                mensaje: 'La sucursal de venta no existe, no pertenece a tu organización o está inactiva.'
            });
        }

        // 4. Si el tipo está limitado a una sucursal,
        // la venta debe realizarse en esa misma sucursal.
        if (
            datosTipo.alcance === 'SUCURSAL' &&
            Number(datosTipo.id_sucursal_alcance) !== idSucursalVenta
        ) {
            await conexion.query('ROLLBACK');

            return res.status(400).json({
                mensaje: 'Esta membresía solamente puede venderse en la sucursal a la que pertenece.'
            });
        }

        // 5. Calcular el inicio de la nueva membresía.
        // Si existe un periodo no cancelado que termina hoy
        // o en el futuro, la renovación comienza al día siguiente.
        // Si ya venció, comienza hoy.
        const fecha = await conexion.query(
            `SELECT GREATEST(
                CURRENT_DATE,
                COALESCE(
                    MAX(fecha_fin) + 1,
                    CURRENT_DATE
                )
             ) AS fecha_inicio
             FROM membresia m
             WHERE m.id_cliente = $1
               AND m.estado <> 'CANCELADA'
               AND EXISTS (
                   SELECT 1
                   FROM cliente c
                   WHERE c.id_cliente = m.id_cliente
                     AND c.id_organizacion = $2
                )`,
            [idCliente, idOrganizacion]
        );

        const fechaInicio = fecha.rows[0].fecha_inicio;

        // 6. Registrar la membresía y calcular su vencimiento
        // utilizando intervalos de calendario de PostgreSQL.
        const resultado = await conexion.query(
            `INSERT INTO membresia (
                id_cliente,
                id_tipo_membresia,
                id_sucursal_venta,
                fecha_inicio,
                fecha_fin,
                precio_total
             )
             SELECT
                $1,
                $2,
                $3,
                $4::date,
                (
                    $4::date
                    + CASE $5
                        WHEN 'DIA' THEN $6 * INTERVAL '1 day'
                        WHEN 'MES' THEN $6 * INTERVAL '1 month'
                        WHEN 'ANIO' THEN $6 * INTERVAL '1 year'
                      END
                    - INTERVAL '1 day'
                )::date,
                $7
             RETURNING *`,
            [
                idCliente,
                idTipo,
                idSucursalVenta,
                fechaInicio,
                datosTipo.unidad_duracion,
                datosTipo.duracion_valor,
                datosTipo.precio
            ]
        );

        await conexion.query('COMMIT');

        return res.status(201).json({
            mensaje: 'Membresía asignada correctamente.',
            membresia: resultado.rows[0]
        });

    } catch (error) {
        await conexion.query('ROLLBACK');

        console.error('Error al asignar membresía:', error);

        return res.status(500).json({
            mensaje: 'Error al asignar la membresía.'
        });

    } finally {
        conexion.release();
    }
});

module.exports = router;
