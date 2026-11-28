
const jwt = require('jsonwebtoken');

function verificarAutenticacion(req, res, next) {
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

        req.usuario = datosUsuario;

        next();

    } catch (error) {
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
