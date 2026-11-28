
const express = require('express');
const pool = require('../config/database');

const {
    verificarAutenticacion
} = require('../middlewares/auth.middleware');

const {
    verificarPermiso
} = require('../middlewares/permiso.middleware');

const router = express.Router();

// Todas las rutas requieren autenticación
router.use(verificarAutenticacion);


// =====================================
// 1. CONSULTAR TODOS LOS CLIENTES
// GET /api/clientes
// Permiso: CLIENTES_VER
// =====================================

router.get(
    '/',
    verificarPermiso('CLIENTES_VER'),
    async (req, res) => {
        try {
            const { id_organizacion } = req.usuario;

            const resultado = await pool.query(`
                SELECT
                    id_cliente,
                    nombre,
                    apellidos,
                    correo,
                    fecha_nacimiento,
                    telefono,
                    estado,
                    fecha_registro
                FROM cliente
                WHERE id_organizacion = $1
                ORDER BY id_cliente DESC
            `, [id_organizacion]);

            res.json(resultado.rows);

        } catch (error) {
            console.error('Error al consultar clientes:', error.message);

            res.status(500).json({
                mensaje: 'No fue posible consultar los clientes.'
            });
        }
    }
);


// =====================================
// 2. REGISTRAR CLIENTE
// POST /api/clientes
// Permiso: CLIENTES_CREAR
// =====================================

router.post(
    '/',
    verificarPermiso('CLIENTES_CREAR'),
    async (req, res) => {
        try {
            const { id_organizacion } = req.usuario;

            const {
                nombre,
                apellidos,
                correo,
                fecha_nacimiento,
                telefono
            } = req.body;

            if (
                !nombre?.trim() ||
                !apellidos?.trim() ||
                !correo?.trim()
            ) {
                return res.status(400).json({
                    mensaje: 'Nombre, apellidos y correo son obligatorios.'
                });
            }

            const correoNormalizado = correo.trim().toLowerCase();

            const resultado = await pool.query(`
                INSERT INTO cliente (
                    id_organizacion,
                    nombre,
                    apellidos,
                    correo,
                    fecha_nacimiento,
                    telefono
                )
                VALUES ($1, $2, $3, $4, $5, $6)
                RETURNING *
            `, [
                id_organizacion,
                nombre.trim(),
                apellidos.trim(),
                correoNormalizado,
                fecha_nacimiento || null,
                telefono?.trim() || null
            ]);

            res.status(201).json({
                mensaje: 'Cliente registrado correctamente.',
                cliente: resultado.rows[0]
            });

        } catch (error) {
            if (error.code === '23505') {
                return res.status(409).json({
                    mensaje: 'Ya existe un cliente con ese correo electrónico.'
                });
            }

            if (error.code === '23514' || error.code === '22007') {
                return res.status(400).json({
                    mensaje: 'Los datos proporcionados no son válidos.'
                });
            }

            console.error('Error al registrar cliente:', error.message);

            res.status(500).json({
                mensaje: 'No fue posible registrar el cliente.'
            });
        }
    }
);


// =====================================
// 3. CONSULTAR UN CLIENTE
// GET /api/clientes/:id
// Permiso: CLIENTES_VER
// =====================================

router.get(
    '/:id',
    verificarPermiso('CLIENTES_VER'),
    async (req, res) => {
        try {
            const { id_organizacion } = req.usuario;
            const id = Number(req.params.id);

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    mensaje: 'Identificador de cliente inválido.'
                });
            }

            const resultado = await pool.query(`
                SELECT *
                FROM cliente
                WHERE id_cliente = $1
                  AND id_organizacion = $2
            `, [id, id_organizacion]);

            if (resultado.rows.length === 0) {
                return res.status(404).json({
                    mensaje: 'Cliente no encontrado.'
                });
            }

            res.json(resultado.rows[0]);

        } catch (error) {
            console.error('Error al consultar cliente:', error.message);

            res.status(500).json({
                mensaje: 'No fue posible consultar el cliente.'
            });
        }
    }
);


// =====================================
// 4. ACTUALIZAR CLIENTE
// PUT /api/clientes/:id
// Permiso: CLIENTES_EDITAR
// =====================================

router.put(
    '/:id',
    verificarPermiso('CLIENTES_EDITAR'),
    async (req, res) => {
        try {
            const { id_organizacion } = req.usuario;
            const id = Number(req.params.id);

            const {
                nombre,
                apellidos,
                correo,
                fecha_nacimiento,
                telefono
            } = req.body;

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    mensaje: 'Identificador de cliente inválido.'
                });
            }

            if (
                !nombre?.trim() ||
                !apellidos?.trim() ||
                !correo?.trim()
            ) {
                return res.status(400).json({
                    mensaje: 'Nombre, apellidos y correo son obligatorios.'
                });
            }

            const resultado = await pool.query(`
                UPDATE cliente
                SET
                    nombre = $1,
                    apellidos = $2,
                    correo = $3,
                    fecha_nacimiento = $4,
                    telefono = $5
                WHERE id_cliente = $6
                  AND id_organizacion = $7
                RETURNING *
            `, [
                nombre.trim(),
                apellidos.trim(),
                correo.trim().toLowerCase(),
                fecha_nacimiento || null,
                telefono?.trim() || null,
                id,
                id_organizacion
            ]);

            if (resultado.rows.length === 0) {
                return res.status(404).json({
                    mensaje: 'Cliente no encontrado.'
                });
            }

            res.json({
                mensaje: 'Cliente actualizado correctamente.',
                cliente: resultado.rows[0]
            });

        } catch (error) {
            if (error.code === '23505') {
                return res.status(409).json({
                    mensaje: 'Ya existe un cliente con ese correo.'
                });
            }

            console.error('Error al actualizar cliente:', error.message);

            res.status(500).json({
                mensaje: 'No fue posible actualizar el cliente.'
            });
        }
    }
);


// =====================================
// 5. DESACTIVAR CLIENTE
// PATCH /api/clientes/:id/desactivar
// Permiso: CLIENTES_ESTADO
// =====================================

router.patch(
    '/:id/desactivar',
    verificarPermiso('CLIENTES_ESTADO'),
    async (req, res) => {
        try {
            const { id_organizacion } = req.usuario;
            const id = Number(req.params.id);

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    mensaje: 'Identificador de cliente inválido.'
                });
            }

            const resultado = await pool.query(`
                UPDATE cliente
                SET estado = 'INACTIVO'
                WHERE id_cliente = $1
                  AND id_organizacion = $2
                RETURNING id_cliente, nombre, apellidos, estado
            `, [id, id_organizacion]);

            if (resultado.rows.length === 0) {
                return res.status(404).json({
                    mensaje: 'Cliente no encontrado.'
                });
            }

            res.json({
                mensaje: 'Cliente desactivado correctamente.',
                cliente: resultado.rows[0]
            });

        } catch (error) {
            console.error('Error al desactivar cliente:', error.message);

            res.status(500).json({
                mensaje: 'No fue posible desactivar el cliente.'
            });
        }
    }
);


// =====================================
// 6. ACTIVAR CLIENTE
// PATCH /api/clientes/:id/activar
// Permiso: CLIENTES_ESTADO
// =====================================

router.patch(
    '/:id/activar',
    verificarPermiso('CLIENTES_ESTADO'),
    async (req, res) => {
        try {
            const { id_organizacion } = req.usuario;
            const id = Number(req.params.id);

            if (!Number.isInteger(id) || id <= 0) {
                return res.status(400).json({
                    mensaje: 'Identificador de cliente inválido.'
                });
            }

            const resultado = await pool.query(`
                UPDATE cliente
                SET estado = 'ACTIVO'
                WHERE id_cliente = $1
                  AND id_organizacion = $2
                RETURNING id_cliente, nombre, apellidos, estado
            `, [id, id_organizacion]);

            if (resultado.rows.length === 0) {
                return res.status(404).json({
                    mensaje: 'Cliente no encontrado.'
                });
            }

            res.json({
                mensaje: 'Cliente activado correctamente.',
                cliente: resultado.rows[0]
            });

        } catch (error) {
            console.error('Error al activar cliente:', error.message);

            res.status(500).json({
                mensaje: 'No fue posible activar el cliente.'
            });
        }
    }
);

module.exports = router;
