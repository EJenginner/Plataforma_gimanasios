
require('dotenv').config();

const express = require('express');
const cookieParser = require('cookie-parser');
const path = require('path');

const pool = require('./config/database');
const authRoutes = require('./routes/auth.routes');
const {
    verificarAutenticacion
} = require('./middlewares/auth.middleware');

const app = express();
const PORT = 3000;

const clientesRoutes = require('./routes/clientes.routes');
const tiposMembresiaRoutes = require('./routes/tipos-membresia.routes');
const membresiasRoutes = require('./routes/membresias.routes');
const accesosRoutes = require('./routes/accesos.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const empleadosRoutes = require('./routes/empleados.routes');

// Middlewares generales
app.use(express.json());
app.use(cookieParser());

// Servir los archivos del frontend
app.use(express.static(
    path.join(__dirname, '../../frontend')
));

// Ruta principal
app.get('/', (req, res) => {
    res.send('Bienvenido a la Plataforma de Gimnasios');
});

// Evitar que el navegador almacene respuestas de la API.
app.use('/api', (req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
});

// Rutas de autenticación
app.use('/api/auth', authRoutes);
//Rutas de clientes
app.use('/api/clientes', clientesRoutes);
//Rutas de los tipos de membresía
app.use('/api/tipos-membresia', tiposMembresiaRoutes);
//Rutas de membresías
app.use('/api/membresias', membresiasRoutes);
//Rutas de acceso
app.use('/api/accesos', accesosRoutes);
//Rutas dashboard
app.use('/api/dashboard', dashboardRoutes);
//Rutas empleados
app.use('/api/empleados', empleadosRoutes);

// Comprobar servidor
app.get('/api', (req, res) => {
    res.json({
        mensaje: 'API de la Plataforma de Gimnasios funcionando',
        estado: 'Correcto'
    });
});

// Comprobar conexión con PostgreSQL
/*app.get('/api/test-db', async (req, res) => {
    try {
        const resultado = await pool.query(`
            SELECT
                current_database() AS base_datos,
                current_user AS usuario,
                version() AS version_postgresql
        `);

        res.json({
            mensaje: 'Conexión exitosa con PostgreSQL',
            datos: resultado.rows[0]
        });

    } catch (error) {
        console.error('Error en PostgreSQL:', error.message);

        res.status(500).json({
            mensaje: 'No se pudo conectar con PostgreSQL'
        });
    }
}); 
*/
// Comprobar sesión del usuario

 // Comprobar sesión y obtener permisos actuales del usuario
app.get(
    '/api/auth/me',
    verificarAutenticacion,
    async (req, res) => {
        try {
            const idUsuario = req.usuario.id_usuario;
            const idOrganizacion = req.usuario.id_organizacion;

            const resultado = await pool.query(
                `SELECT DISTINCT p.codigo
                 FROM usuario u
                 INNER JOIN usuario_rol ur
                     ON ur.id_usuario = u.id_usuario
                 INNER JOIN rol r
                     ON r.id_rol = ur.id_rol
                    AND r.id_organizacion = u.id_organizacion
                 INNER JOIN rol_permiso rp
                     ON rp.id_rol = r.id_rol
                 INNER JOIN permiso p
                     ON p.id_permiso = rp.id_permiso
                 WHERE u.id_usuario = $1
                   AND u.id_organizacion = $2
                   AND u.estado = 'ACTIVO'
                   AND p.estado = 'ACTIVO'
                 ORDER BY p.codigo`,
                [idUsuario, idOrganizacion]
            );

            const permisos = resultado.rows.map(
                permiso => permiso.codigo
            );

            res.json({
                mensaje: 'Sesión válida.',
                usuario: {
                    ...req.usuario,
                    permisos
                }
            });

        } catch (error) {
            console.error(
                'Error al consultar permisos del usuario:',
                error
            );

            res.status(500).json({
                mensaje: 'No se pudieron consultar los permisos del usuario.'
            });
        }
    }
);

// Iniciar servidor
app.listen(PORT, () => {
    console.log(`Servidor iniciado en http://localhost:${PORT}`);
});
