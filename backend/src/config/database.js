
const { Pool } = require('pg'); //administra las conexiones entre Node y Postgre
require('dotenv').config();

// Configuración de conexión con PostgreSQL
const pool = new Pool({
    host: process.env.DB_HOST, //Obtiene los datos de .env
    port: process.env.DB_PORT,
    database: process.env.DB_NAME,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD
});

// Comprobar conexión
pool.on('connect', () => { 
    console.log('Conexión establecida con PostgreSQL.');
});

pool.on('error', (error) => {
    console.error('Error inesperado en PostgreSQL:', error.message);
});

module.exports = pool; //permite utilizar esta conexión desde otros archivos del backend
