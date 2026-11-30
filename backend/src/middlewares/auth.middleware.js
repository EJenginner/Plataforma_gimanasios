
const jwt = require('jsonwebtoken');
const pool = require('../config/database');

async function verificarAutenticacion(req, res, next) {
    const token = req.cookies?.token;

    if (!token) {
        return res.status(401).json({
            mensaje: 'Debes iniciar sesión para acceder.'
        });
    }

    try {
        const datosUsuario = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        // Verificar que el usuario siga activo en la base de datos.
        const resultado = await pool.query(
            `SELECT id_usuario
             FROM usuario
             WHERE id_usuario = $1
               AND id_organizacion = $2
               AND estado = 'ACTIVO'`,
            [
                datosUsuario.id_usuario,
                datosUsuario.id_organizacion
            ]
        );

        if (resultado.rows.length === 0) {
            return res.status(401).json({
                mensaje: 'Tu cuenta está inactiva o ya no existe.'
            });
        }

        req.usuario = datosUsuario;

        next();

    } catch (error) {
        console.error(
            'Error al verificar autenticación:',
            error.message
        );

        return res.status(401).json({
            mensaje: 'Tu sesión es inválida o ha expirado.'
        });
    }
}

function verificarRol(...rolesPermitidos) {
    return (req, res, next) => {
        if (!req.usuario || !req.usuario.roles) {
            return res.status(403).json({
                mensaje: 'No tienes permisos para realizar esta acción.'
            });
        }

        const tienePermiso = req.usuario.roles.some(
            rol => rolesPermitidos.includes(rol)
        );

        if (!tienePermiso) {
            return res.status(403).json({
                mensaje: 'No tienes permisos para realizar esta acción.'
            });
        }

        next();
    };
}

module.exports = {
    verificarAutenticacion,
    verificarRol
};
