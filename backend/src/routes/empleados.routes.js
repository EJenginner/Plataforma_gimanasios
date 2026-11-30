
const express = require('express');
const router = express.Router();
const bcrypt = require('bcrypt');

const pool = require('../config/database');
const {
    verificarAutenticacion
} = require('../middlewares/auth.middleware');

const {
    verificarPermiso
} = require('../middlewares/permiso.middleware');

router.use(verificarAutenticacion);
//router.use(verificarAutenticacion, verificarRol('ADMIN'));

// GET /api/empleados/sucursales
// Obtener sucursales activas de la organización
router.get('/sucursales', verificarPermiso('EMPLEADOS_GESTIONAR'), async (req, res) => {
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
            mensaje: 'No fue posible consultar las sucursales.'
        });
    }
});


// GET /api/empleados
// Listar empleados de la organización
router.get('/', verificarPermiso('EMPLEADOS_VER'), async (req, res) => {
    try {
        const consulta = `
            SELECT
                e.id_empleado,
                e.id_usuario,
                e.nombre,
                e.apellidos,
                e.estado_laboral,
                u.correo,

                COALESCE(
                    (
                        SELECT json_agg(
                            json_build_object(
                                'id_sucursal', s.id_sucursal,
                                'nombre', s.nombre
                            )
                            ORDER BY s.nombre
                        )
                        FROM empleado_sucursal es
                        INNER JOIN sucursal s
                            ON s.id_sucursal = es.id_sucursal
                           AND s.id_organizacion = e.id_organizacion
                        WHERE es.id_empleado = e.id_empleado
                          AND es.estado = 'ACTIVA'
                    ),
                    '[]'::json
                ) AS sucursales

            FROM empleado e
            INNER JOIN usuario u
                ON u.id_usuario = e.id_usuario
               AND u.id_organizacion = e.id_organizacion

            WHERE e.id_organizacion = $1

            ORDER BY e.id_empleado DESC
        `;

        const resultado = await pool.query(
            consulta,
            [req.usuario.id_organizacion]
        );

        res.json(resultado.rows);

    } catch (error) {
        console.error('Error al listar empleados:', error);

        res.status(500).json({
            mensaje: 'No fue posible consultar los empleados.'
        });
    }
});


// GET /api/empleados/:id
// Consultar un empleado específico
router.get('/:id', verificarPermiso('EMPLEADOS_VER'), async (req, res) => {
    try {
        const idEmpleado = Number(req.params.id);

        if (!Number.isInteger(idEmpleado) || idEmpleado <= 0) {
            return res.status(400).json({
                mensaje: 'El identificador del empleado no es válido.'
            });
        }

        const consulta = `
            SELECT
                e.id_empleado,
                e.id_usuario,
                e.nombre,
                e.apellidos,
                e.estado_laboral,
                u.correo,

                COALESCE(
                    (
                        SELECT json_agg(
                            json_build_object(
                                'id_sucursal', s.id_sucursal,
                                'nombre', s.nombre
                            )
                            ORDER BY s.nombre
                        )
                        FROM empleado_sucursal es
                        INNER JOIN sucursal s
                            ON s.id_sucursal = es.id_sucursal
                           AND s.id_organizacion = e.organizacion
                        WHERE es.id_empleado = e.id_empleado
                          AND es.estado = 'ACTIVA'
                    ),
                    '[]'::json
                ) AS sucursales

            FROM empleado e
            INNER JOIN usuario u
                ON u.id_usuario = e.id_usuario
               AND u.id_organizacion = e.id_organizacion

            WHERE e.id_empleado = $1
              AND e.id_organizacion = $2
        `;

        const resultado = await pool.query(
            consulta,
            [idEmpleado, req.usuario.id_organizacion]
        );

        if (resultado.rows.length === 0) {
            return res.status(404).json({
                mensaje: 'No se encontró el empleado.'
            });
        }

        res.json(resultado.rows[0]);

    } catch (error) {
        console.error('Error al consultar empleado:', error);

        res.status(500).json({
            mensaje: 'No fue posible consultar el empleado.'
        });
    }
});


// POST /api/empleados
// Registrar empleado y crear su cuenta
router.post('/', verificarPermiso('EMPLEADOS_GESTIONAR'), async (req, res) => {
    const {
        nombre,
        apellidos,
        correo,
        contrasena,
        sucursales
    } = req.body;

    const idOrganizacion = req.usuario.id_organizacion;

    // Validaciones básicas
    if (
    typeof nombre !== 'string' ||
    typeof apellidos !== 'string' ||
    typeof correo !== 'string' ||
    typeof contrasena !== 'string' ||
    !Array.isArray(sucursales) ||
    sucursales.length === 0
) {
    return res.status(400).json({
        mensaje: 'Completa los datos del empleado y selecciona al menos una sucursal.'
    });
}

const nombreLimpio = nombre.trim();
const apellidosLimpios = apellidos.trim();
const correoLimpio = correo.trim().toLowerCase();
const contrasenaLimpia = contrasena;

if (!nombreLimpio || !apellidosLimpios || !correoLimpio) {
    return res.status(400).json({
        mensaje: 'El nombre, los apellidos y el correo son obligatorios.'
    });
}

if (contrasenaLimpia.length < 8) {
    return res.status(400).json({
        mensaje: 'La contraseña debe tener al menos 8 caracteres.'
    });
}
    // Normalizar sucursales y eliminar duplicados
    const idsSucursales = [...new Set(
        sucursales.map(Number)
    )];

    if (
        idsSucursales.some(
            id => !Number.isInteger(id) || id <= 0
        )
    ) {
        return res.status(400).json({
            mensaje: 'Una o más sucursales no son válidas.'
        });
    }

    let conexion;

    try {
        conexion = await pool.connect();

        await conexion.query('BEGIN');

        // Comprobar que el correo no esté registrado
        const usuarioExistente = await conexion.query(
            `SELECT id_usuario
             FROM usuario
             WHERE id_organizacion = $1
               AND LOWER(correo) = $2`,
            [idOrganizacion, correoLimpio]
        );

        if (usuarioExistente.rows.length > 0) {
            await conexion.query('ROLLBACK');

            return res.status(409).json({
                mensaje: 'Ya existe una cuenta con ese correo.'
            });
        }

        // Comprobar que todas las sucursales sean válidas
        const sucursalesValidas = await conexion.query(
            `SELECT id_sucursal
             FROM sucursal
             WHERE id_organizacion = $1
               AND estado = 'ACTIVA'
               AND id_sucursal = ANY($2::integer[])`,
            [idOrganizacion, idsSucursales]
        );

        if (sucursalesValidas.rows.length !== idsSucursales.length) {
            await conexion.query('ROLLBACK');

            return res.status(400).json({
                mensaje: 'Una o más sucursales no pertenecen a la organización o están inactivas.'
            });
        }

        // Obtener o crear el rol EMPLEADO
        let rolEmpleado = await conexion.query(
            `SELECT id_rol
             FROM rol
             WHERE id_organizacion = $1
               AND nombre = 'EMPLEADO'
             LIMIT 1`,
            [idOrganizacion]
        );

        let idRolEmpleado;

        if (rolEmpleado.rows.length > 0) {
            idRolEmpleado = rolEmpleado.rows[0].id_rol;
        } else {
            const nuevoRol = await conexion.query(
                `INSERT INTO rol (
                    id_organizacion,
                    nombre,
                    descripcion
                )
                VALUES ($1, 'EMPLEADO', 'Empleado operativo')
                RETURNING id_rol`,
                [idOrganizacion]
            );

            idRolEmpleado = nuevoRol.rows[0].id_rol;
        }

        // Cifrar contraseña
        const contrasenaHash = await bcrypt.hash(
            contrasenaLimpia,
            10
        );

        // Crear usuario
        const nuevoUsuario = await conexion.query(
            `INSERT INTO usuario (
                id_organizacion,
                correo,
                contrasena_hash,
                estado
            )
            VALUES ($1, $2, $3, 'ACTIVO')
            RETURNING id_usuario`,
            [
                idOrganizacion,
                correoLimpio,
                contrasenaHash
            ]
        );

        const idUsuario = nuevoUsuario.rows[0].id_usuario;

        // Crear empleado
        const nuevoEmpleado = await conexion.query(
            `INSERT INTO empleado (
                id_organizacion,
                id_usuario,
                nombre,
                apellidos,
                estado_laboral
            )
            VALUES ($1, $2, $3, $4, 'ACTIVO')
            RETURNING id_empleado`,
            [
                idOrganizacion,
                idUsuario,
                nombreLimpio,
                apellidosLimpios
            ]
        );

        const idEmpleado = nuevoEmpleado.rows[0].id_empleado;

        // Asignar rol EMPLEADO
        await conexion.query(
            `INSERT INTO usuario_rol (
                id_usuario,
                id_rol
            )
            VALUES ($1, $2)`,
            [idUsuario, idRolEmpleado]
        );

        // Asignar sucursales
        for (const idSucursal of idsSucursales) {
            await conexion.query(
                `INSERT INTO empleado_sucursal (
                    id_empleado,
                    id_sucursal,
                    fecha_asignacion,
                    estado
                )
                VALUES ($1, $2, CURRENT_DATE, 'ACTIVA')`,
                [idEmpleado, idSucursal]
            );
        }

        await conexion.query('COMMIT');

        res.status(201).json({
            mensaje: 'Empleado registrado correctamente.',
            id_empleado: idEmpleado,
            id_usuario: idUsuario
        });

    } catch (error) {
        if (conexion) {
            await conexion.query('ROLLBACK');
        }

        console.error('Error al registrar empleado:', error);

        res.status(500).json({
            mensaje: 'No fue posible registrar el empleado.'
        });

    } finally {
        if (conexion) {
            conexion.release();
        }
    }
});


// PATCH /api/empleados/:id/estado
// Activar o desactivar empleado y cuenta
router.patch('/:id/estado', verificarPermiso('EMPLEADOS_GESTIONAR'), async (req, res) => {
    const idEmpleado = Number(req.params.id);
    const { estado_laboral } = req.body;

    if (!Number.isInteger(idEmpleado) || idEmpleado <= 0) {
        return res.status(400).json({
            mensaje: 'El identificador del empleado no es válido.'
        });
    }

    if (!['ACTIVO', 'INACTIVO'].includes(estado_laboral)) {
        return res.status(400).json({
            mensaje: 'El estado debe ser ACTIVO o INACTIVO.'
        });
    }

    let conexion;

    try {
        conexion = await pool.connect();

        await conexion.query('BEGIN');

        const empleado = await conexion.query(
            `SELECT e.id_usuario
             FROM empleado e
            INNER JOIN usuario u
                ON u.id_usuario = e.id_usuario
               AND u.id_organizacion = e.id_organizacion
            WHERE e.id_empleado = $1
              AND e.id_organizacion = $2
            FOR UPDATE OF e`,
            [idEmpleado, req.usuario.id_organizacion]
        );

        if (empleado.rows.length === 0) {
            await conexion.query('ROLLBACK');

            return res.status(404).json({
                mensaje: 'No se encontró el empleado.'
            });
        }

        const idUsuario = empleado.rows[0].id_usuario;


        // Evitar que el usuario desactive su propia cuenta
        if (
            Number(idUsuario) === Number(req.usuario.id_usuario) &&
            estado_laboral === 'INACTIVO'
        ) {
            await conexion.query('ROLLBACK');

            return res.status(400).json({
                mensaje: 'No puedes desactivar tu propia cuenta mientras tienes la sesión iniciada.'
            });
        }

        await conexion.query(
            `UPDATE empleado
             SET estado_laboral = $1
             WHERE id_empleado = $2
               AND id_organizacion = $3`,
            [
                estado_laboral,
                idEmpleado,
                req.usuario.id_organizacion
            ]
        );

        await conexion.query(
            `UPDATE usuario
             SET estado = $1
             WHERE id_usuario = $2
               AND id_organizacion = $3`,
            [
                estado_laboral,
                idUsuario,
                req.usuario.id_organizacion
            ]
        );

        await conexion.query('COMMIT');

        res.json({
            mensaje: estado_laboral === 'ACTIVO'
                ? 'Empleado activado correctamente.'
                : 'Empleado desactivado correctamente.'
        });

    } catch (error) {
        if (conexion) {
            await conexion.query('ROLLBACK');
        }

        console.error('Error al cambiar estado del empleado:', error);

        res.status(500).json({
            mensaje: 'No fue posible cambiar el estado del empleado.'
        });

    } finally {
        if (conexion) {
            conexion.release();
        }
    }
});

module.exports = router;
