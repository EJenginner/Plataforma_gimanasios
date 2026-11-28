
const pool = require('./config/database');
const bcrypt = require('bcrypt');

async function crearDatosIniciales() {
    const client = await pool.connect();

    try {
        await client.query('BEGIN');

        // 1. Crear organizacion
        const organizacion = await client.query(`
            INSERT INTO organizacion (nombre)
            VALUES ('Gimnasios Demo')
            RETURNING id_organizacion
        `);

        const idOrganizacion = organizacion.rows[0].id_organizacion;

        // 2. Crear sucursal
        const sucursal = await client.query(`
            INSERT INTO sucursal (
                id_organizacion,
                nombre,
                direccion
            )
            VALUES ($1, 'Sucursal Principal', 'Direccion de prueba')
            RETURNING id_sucursal
        `, [idOrganizacion]);

        const idSucursal = sucursal.rows[0].id_sucursal;

        // 3. Crear rol administrador
        const rol = await client.query(`
            INSERT INTO rol (
                id_organizacion,
                nombre,
                descripcion
            )
            VALUES ($1, 'ADMIN', 'Administrador del sistema')
            RETURNING id_rol
        `, [idOrganizacion]);

        const idRol = rol.rows[0].id_rol;

        // 4. Generar hash de la contraseña
        const hash = await bcrypt.hash(
            process.env.ADMIN_PASSWORD,
            12
        );

        // 5. Crear usuario administrador
        const usuario = await client.query(`
            INSERT INTO usuario (
                id_organizacion,
                correo,
                contrasena_hash
            )
            VALUES ($1, $2, $3)
            RETURNING id_usuario
        `, [
            idOrganizacion,
            process.env.ADMIN_EMAIL,
            hash
        ]);

        const idUsuario = usuario.rows[0].id_usuario;

        // 6. Asignar rol al usuario
        await client.query(`
            INSERT INTO usuario_rol (id_usuario, id_rol)
            VALUES ($1, $2)
        `, [idUsuario, idRol]);

        // 7. Registrar al administrador como empleado
        const empleado = await client.query(`
            INSERT INTO empleado (
                id_organizacion,
                id_usuario,
                nombre,
                apellidos
            )
            VALUES ($1, $2, 'Administrador', 'Principal')
            RETURNING id_empleado
        `, [idOrganizacion, idUsuario]);

        const idEmpleado = empleado.rows[0].id_empleado;

        // 8. Asignar empleado a la sucursal
        await client.query(`
            INSERT INTO empleado_sucursal (
                id_empleado,
                id_sucursal
            )
            VALUES ($1, $2)
        `, [idEmpleado, idSucursal]);

        // 9. Crear tipos de membresia de prueba
        await client.query(`
            INSERT INTO tipo_membresia (
                id_organizacion,
                nombre,
                duracion_valor,
                unidad_duracion,
                precio,
                alcance
            )
            VALUES
                ($1, 'Mensual', 1, 'MES', 350.00, 'GENERAL'),
                ($1, 'Semestral', 6, 'MES', 1800.00, 'GENERAL'),
                ($1, 'Anual', 1, 'ANIO', 3200.00, 'GENERAL')
        `, [idOrganizacion]);

        await client.query('COMMIT');

        console.log('----------------------------------');
        console.log('DATOS INICIALES CREADOS');
        console.log('----------------------------------');
        console.log('Organizacion: Gimnasios Demo');
        console.log('Sucursal: Sucursal Principal');
        console.log('Usuario administrador:', process.env.ADMIN_EMAIL);
        console.log('Rol: ADMIN');
        console.log('Tipos de membresia: 3');
        console.log('----------------------------------');

    } catch (error) {
        await client.query('ROLLBACK');
        console.error('Error al crear datos iniciales:', error.message);

    } finally {
        client.release();
        await pool.end();
    }
}

if (!process.env.ADMIN_EMAIL || !process.env.ADMIN_PASSWORD) {
    console.error('Faltan ADMIN_EMAIL o ADMIN_PASSWORD en el archivo .env');
    pool.end();
} else {
    crearDatosIniciales();
}
