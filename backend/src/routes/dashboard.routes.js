
const express = require('express');
const router = express.Router();

const pool = require('../config/database');
const { verificarAutenticacion } = require('../middlewares/auth.middleware');

// Todas las rutas requieren sesión
router.use(verificarAutenticacion);

// GET /api/dashboard/resumen
router.get('/resumen', async (req, res) => {
    try {
        const idOrganizacion = req.usuario.id_organizacion;

        const consulta = `
            SELECT
                (
                    SELECT COUNT(*)
                    FROM cliente c
                    WHERE c.id_organizacion = $1
                ) AS clientes_registrados,

                (
                    SELECT COUNT(*)
                    FROM membresia m
                    INNER JOIN cliente c
                        ON c.id_cliente = m.id_cliente
                    WHERE c.id_organizacion = $1
                      AND m.estado = 'ACTIVA'
                      AND m.fecha_inicio <= CURRENT_DATE
                      AND m.fecha_fin >= CURRENT_DATE
                ) AS membresias_activas,

                (
                    SELECT COUNT(*)
                    FROM membresia m
                    INNER JOIN cliente c
                        ON c.id_cliente = m.id_cliente
                    WHERE c.id_organizacion = $1
                      AND m.estado <> 'CANCELADA'
                      AND m.fecha_fin < CURRENT_DATE
                ) AS membresias_vencidas,

                (
                    SELECT COUNT(*)
                    FROM acceso a
                    INNER JOIN sucursal s
                        ON s.id_sucursal = a.id_sucursal
                    WHERE s.id_organizacion = $1
                      AND a.fecha_hora::date = CURRENT_DATE
                ) AS accesos_hoy,

                (
                    SELECT COUNT(*)
                    FROM empleado e
                    WHERE e.id_organizacion = $1
                ) AS empleados_registrados
        `;

        const resultado = await pool.query(consulta, [idOrganizacion]);
        const datos = resultado.rows[0];

        res.json({
            clientesRegistrados: Number(datos.clientes_registrados),
            membresiasActivas: Number(datos.membresias_activas),
            membresiasVencidas: Number(datos.membresias_vencidas),
            accesosHoy: Number(datos.accesos_hoy),
            empleadosRegistrados: Number(datos.empleados_registrados)
        });

    } catch (error) {
        console.error('Error al consultar el resumen del panel:', error);

        res.status(500).json({
            mensaje: 'No fue posible cargar el resumen del panel.'
        });
    }
});

module.exports = router;
