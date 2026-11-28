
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

function validarDatos(body) {
    const {
        nombre,
        duracion_valor,
        unidad_duracion,
        precio,
        alcance,
        id_sucursal_alcance
    } = body;

    if (!nombre || !nombre.trim()) {
        return { error: 'El nombre es obligatorio.' };
    }

    const duracion = Number(duracion_valor);

    if (!Number.isInteger(duracion) || duracion <= 0) {
        return {
            error: 'La duración debe ser un número entero mayor que cero.'
        };
    }

    const unidadesPermitidas = ['DIA', 'MES', 'ANIO'];

    if (!unidadesPermitidas.includes(unidad_duracion)) {
        return { error: 'La unidad de duración no es válida.' };
    }

    if (precio === undefined || precio === null || String(precio).trim() === '') {
        return { error: 'El precio es obligatorio.' };
    }

    const precioNumerico = Number(precio);

    if (!Number.isFinite(precioNumerico) || precioNumerico < 0) {
        return {
            error: 'El precio debe ser un número mayor o igual a cero.'
        };
    }

    const alcancesPermitidos = ['GENERAL', 'SUCURSAL'];

    if (!alcancesPermitidos.includes(alcance)) {
        return { error: 'El alcance seleccionado no es válido.' };
    }

    let idSucursal = null;

    if (alcance === 'SUCURSAL') {
        idSucursal = Number(id_sucursal_alcance);

        if (!Number.isInteger(idSucursal) || idSucursal <= 0) {
            return {
                error: 'Debes seleccionar una sucursal válida.'
            };
        }
    }

    return {
        datos: {
            nombre: nombre.trim(),
            duracion_valor: duracion,
            unidad_duracion,
            precio: precioNumerico,
            alcance,
            id_sucursal_alcance: idSucursal
        }
    };
}

// Comprueba que la sucursal exista, esté activa
// y pertenezca a la organización del administrador.
async function validarSucursal(idSucursal, idOrganizacion) {
    const resultado = await pool.query(
        `SELECT id_sucursal
         FROM sucursal
         WHERE id_sucursal = $1
           AND id_organizacion = $2
           AND estado = 'ACTIVA'`,
        [idSucursal, idOrganizacion]
    );

    return resultado.rowCount > 0;
}

// --------------------------------------------------
// GET: CONSULTAR TODOS LOS TIPOS DE MEMBRESÍA
// --------------------------------------------------

router.get(
    '/',
    verificarPermiso('TIPOS_MEMBRESIA_VER'),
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
                tm.estado,
                s.nombre AS nombre_sucursal
             FROM tipo_membresia tm
             LEFT JOIN sucursal s
                ON s.id_sucursal = tm.id_sucursal_alcance
               AND s.id_organizacion = tm.id_organizacion
             WHERE tm.id_organizacion = $1
             ORDER BY tm.id_tipo_membresia ASC`,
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
    verificarPermiso('TIPOS_MEMBRESIA_GESTIONAR'),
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
// GET: CONSULTAR UN TIPO DE MEMBRESÍA POR ID
// --------------------------------------------------

router.get(
    '/:id',
    verificarPermiso('TIPOS_MEMBRESIA_VER'),
    async (req, res) => {
    try {
        const idTipo = Number(req.params.id);
        const idOrganizacion = req.usuario.id_organizacion;

        if (!Number.isInteger(idTipo) || idTipo <= 0) {
            return res.status(400).json({
                mensaje: 'El identificador no es válido.'
            });
        }

        const resultado = await pool.query(
            `SELECT
                tm.*,
                s.nombre AS nombre_sucursal
             FROM tipo_membresia tm
             LEFT JOIN sucursal s
                ON s.id_sucursal = tm.id_sucursal_alcance
               AND s.id_organizacion = tm.id_organizacion
             WHERE tm.id_tipo_membresia = $1
               AND tm.id_organizacion = $2`,
            [idTipo, idOrganizacion]
        );

        if (resultado.rowCount === 0) {
            return res.status(404).json({
                mensaje: 'No se encontró el tipo de membresía.'
            });
        }

        return res.json(resultado.rows[0]);

    } catch (error) {
        console.error('Error al consultar tipo de membresía:', error);

        return res.status(500).json({
            mensaje: 'Error al consultar el tipo de membresía.'
        });
    }
});

// --------------------------------------------------
// POST: REGISTRAR UN TIPO DE MEMBRESÍA
// --------------------------------------------------

router.post(
    '/',
    verificarPermiso('TIPOS_MEMBRESIA_GESTIONAR'),
    async (req, res) => {
    try {
        const idOrganizacion = req.usuario.id_organizacion;

        const validacion = validarDatos(req.body);

        if (validacion.error) {
            return res.status(400).json({
                mensaje: validacion.error
            });
        }

        const datos = validacion.datos;

        if (datos.alcance === 'SUCURSAL') {
            const sucursalValida = await validarSucursal(
                datos.id_sucursal_alcance,
                idOrganizacion
            );

            if (!sucursalValida) {
                return res.status(400).json({
                    mensaje: 'La sucursal no existe, no pertenece a tu organización o está inactiva.'
                });
            }
        }

        const resultado = await pool.query(
            `INSERT INTO tipo_membresia (
                id_organizacion,
                id_sucursal_alcance,
                nombre,
                duracion_valor,
                unidad_duracion,
                precio,
                alcance
             )
             VALUES ($1, $2, $3, $4, $5, $6, $7)
             RETURNING *`,
            [
                idOrganizacion,
                datos.id_sucursal_alcance,
                datos.nombre,
                datos.duracion_valor,
                datos.unidad_duracion,
                datos.precio,
                datos.alcance
            ]
        );

        return res.status(201).json({
            mensaje: 'Tipo de membresía registrado correctamente.',
            tipoMembresia: resultado.rows[0]
        });

    } catch (error) {
        console.error('Error al registrar tipo de membresía:', error);

        return res.status(500).json({
            mensaje: 'Error al registrar el tipo de membresía.'
        });
    }
});

// --------------------------------------------------
// PUT: EDITAR UN TIPO DE MEMBRESÍA
// --------------------------------------------------

router.put(
    '/:id',
    verificarPermiso('TIPOS_MEMBRESIA_GESTIONAR'),
    async (req, res) => {
    try {
        const idTipo = Number(req.params.id);
        const idOrganizacion = req.usuario.id_organizacion;

        if (!Number.isInteger(idTipo) || idTipo <= 0) {
            return res.status(400).json({
                mensaje: 'El identificador no es válido.'
            });
        }

        const validacion = validarDatos(req.body);

        if (validacion.error) {
            return res.status(400).json({
                mensaje: validacion.error
            });
        }

        const datos = validacion.datos;

        const tipoExistente = await pool.query(
            `SELECT id_tipo_membresia
             FROM tipo_membresia
             WHERE id_tipo_membresia = $1
               AND id_organizacion = $2`,
            [idTipo, idOrganizacion]
        );

        if (tipoExistente.rowCount === 0) {
            return res.status(404).json({
                mensaje: 'No se encontró el tipo de membresía.'
            });
        }

        if (datos.alcance === 'SUCURSAL') {
            const sucursalValida = await validarSucursal(
                datos.id_sucursal_alcance,
                idOrganizacion
            );

            if (!sucursalValida) {
                return res.status(400).json({
                    mensaje: 'La sucursal no existe, no pertenece a tu organización o está inactiva.'
                });
            }
        }

        const resultado = await pool.query(
            `UPDATE tipo_membresia
             SET
                id_sucursal_alcance = $1,
                nombre = $2,
                duracion_valor = $3,
                unidad_duracion = $4,
                precio = $5,
                alcance = $6
             WHERE id_tipo_membresia = $7
               AND id_organizacion = $8
             RETURNING *`,
            [
                datos.id_sucursal_alcance,
                datos.nombre,
                datos.duracion_valor,
                datos.unidad_duracion,
                datos.precio,
                datos.alcance,
                idTipo,
                idOrganizacion
            ]
        );

        return res.json({
            mensaje: 'Tipo de membresía actualizado correctamente.',
            tipoMembresia: resultado.rows[0]
        });

    } catch (error) {
        console.error('Error al editar tipo de membresía:', error);

        return res.status(500).json({
            mensaje: 'Error al actualizar el tipo de membresía.'
        });
    }
});

// --------------------------------------------------
// PATCH: CAMBIAR ESTADO (ACTIVAR / DESACTIVAR)
// --------------------------------------------------

async function cambiarEstado(req, res, nuevoEstado) {
    try {
        const idTipo = Number(req.params.id);
        const idOrganizacion = req.usuario.id_organizacion;

        if (!Number.isInteger(idTipo) || idTipo <= 0) {
            return res.status(400).json({
                mensaje: 'El identificador no es válido.'
            });
        }

        const resultado = await pool.query(
            `UPDATE tipo_membresia
             SET estado = $1
             WHERE id_tipo_membresia = $2
               AND id_organizacion = $3
             RETURNING *`,
            [nuevoEstado, idTipo, idOrganizacion]
        );

        if (resultado.rowCount === 0) {
            return res.status(404).json({
                mensaje: 'No se encontró el tipo de membresía.'
            });
        }

        return res.json({
            mensaje: nuevoEstado === 'ACTIVO'
                ? 'Tipo de membresía activado correctamente.'
                : 'Tipo de membresía desactivado correctamente.',
            tipoMembresia: resultado.rows[0]
        });

    } catch (error) {
        console.error('Error al cambiar estado del tipo de membresía:', error);

        return res.status(500).json({
            mensaje: 'Error al cambiar el estado del tipo de membresía.'
        });
    }
}

router.patch(
    '/:id/desactivar',
    verificarPermiso('TIPOS_MEMBRESIA_GESTIONAR'),
    (req, res) => {
        cambiarEstado(req, res, 'INACTIVO');
    }
);

router.patch(
    '/:id/activar',
    verificarPermiso('TIPOS_MEMBRESIA_GESTIONAR'),
    (req, res) => {
        cambiarEstado(req, res, 'ACTIVO');
    }
);
module.exports = router;
