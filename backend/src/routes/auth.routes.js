
const express = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const pool = require('../config/database');

const router = express.Router();

const cookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: 8 * 60 * 60 * 1000 // 8 horas
};

// POST /api/auth/login
router.post('/login', async (req, res) => {
    try {
        const { correo, contrasena } = req.body;

        // Validar que se recibieron los datos
       if (
            typeof correo !== 'string' ||
            typeof contrasena !== 'string' ||
            !correo.trim() ||
            !contrasena
        ) {
            return res.status(400).json({
                mensaje: 'Debes proporcionar correo y contraseña.'
            });
        }

        // Buscar usuario por correo
        const resultado = await pool.query(`
            SELECT
                u.id_usuario,
                u.id_organizacion,
                u.correo,
                u.contrasena_hash,
                u.estado,
                ARRAY_REMOVE(ARRAY_AGG(r.nombre), NULL) AS roles
            FROM usuario u
            LEFT JOIN usuario_rol ur
                ON u.id_usuario = ur.id_usuario
            LEFT JOIN rol r
                ON ur.id_rol = r.id_rol
            WHERE LOWER(u.correo) = LOWER($1)
            GROUP BY
                u.id_usuario,
                u.id_organizacion,
                u.correo,
                u.contrasena_hash,
                u.estado
        `, [correo.trim()]);

        if (resultado.rows.length === 0) {
            return res.status(401).json({
                mensaje: 'Correo o contraseña incorrectos.'
            });
        }

        const usuario = resultado.rows[0];

        // Comprobar si el usuario está activo
        if (usuario.estado !== 'ACTIVO') {
            return res.status(403).json({
                mensaje: 'Tu cuenta se encuentra inactiva.'
            });
        }

        // Comparar contraseña con el hash almacenado
        const contrasenaValida = await bcrypt.compare(
            contrasena,
            usuario.contrasena_hash
        );

        if (!contrasenaValida) {
            return res.status(401).json({
                mensaje: 'Correo o contraseña incorrectos.'
            });
        }

        // Generar token de autenticación
        const token = jwt.sign(
            {
                id_usuario: usuario.id_usuario,
                id_organizacion: usuario.id_organizacion,
                roles: usuario.roles
            },
            process.env.JWT_SECRET,
            { expiresIn: '8h' }
        );

        // Guardar token en cookie HttpOnly
        res.cookie('token', token, cookieOptions);

        // Responder sin revelar el hash
        return res.json({
            mensaje: 'Inicio de sesión exitoso.',
            usuario: {
                id_usuario: usuario.id_usuario,
                correo: usuario.correo,
                roles: usuario.roles
            }
        });

    } catch (error) {
        console.error('Error en inicio de sesión:', error.message);

        return res.status(500).json({
            mensaje: 'Ocurrió un error al iniciar sesión.'
        });
    }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
    res.clearCookie('token', {
        ...cookieOptions,
        maxAge: undefined
    });

    res.json({
        mensaje: 'Sesión cerrada correctamente.'
    });
});

module.exports = router;
