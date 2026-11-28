
const pool = require('../config/database');

function verificarPermiso(codigoPermiso) {
    return async (req, res, next) => {
        try {
            // Verificar que exista una sesión autenticada
            if (!req.usuario || !req.usuario.id_usuario) {
                return res.status(401).json({
                    mensaje: 'Debes iniciar sesión para continuar.'
                });
            }

            const idUsuario = req.usuario.id_usuario;
            const idOrganizacion = req.usuario.id_organizacion;

            // Comprobar que el usuario siga activo y tenga el permiso
            const consulta = await pool.query(
                `SELECT EXISTS (
                    SELECT 1
                    FROM usuario u
                    JOIN usuario_rol ur
                        ON ur.id_usuario = u.id_usuario
                    JOIN rol r
                        ON r.id_rol = ur.id_rol
                       AND r.id_organizacion = u.id_organizacion
                    JOIN rol_permiso rp
                        ON rp.id_rol = r.id_rol
                    JOIN permiso p
                        ON p.id_permiso = rp.id_permiso
                    WHERE u.id_usuario = $1
                      AND u.id_organizacion = $2
                      AND u.estado = 'ACTIVO'
                      AND p.codigo = $3
                      AND p.estado = 'ACTIVO'
                ) AS tiene_permiso`,
                [
                    idUsuario,
                    idOrganizacion,
                    codigoPermiso
                ]
            );

            const tienePermiso = consulta.rows[0].tiene_permiso;

            if (!tienePermiso) {
                return res.status(403).json({
                    mensaje: 'No tienes permiso para realizar esta acción.'
                });
            }

            next();

        } catch (error) {
            console.error('Error al verificar permiso:', error);

            return res.status(500).json({
                mensaje: 'Ocurrió un error al verificar los permisos.'
            });
        }
    };
}

module.exports = {
    verificarPermiso
};
