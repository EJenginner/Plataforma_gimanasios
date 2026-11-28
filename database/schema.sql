
-- =====================================================
-- PLATAFORMA DE GESTION DE GIMNASIOS
-- Base de datos: plataforma_gimnasios
-- PostgreSQL 18.1
-- =====================================================

-- 1. ORGANIZACION
CREATE TABLE organizacion (
    id_organizacion INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre VARCHAR(150) NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVA',
    CONSTRAINT chk_organizacion_estado
        CHECK (estado IN ('ACTIVA', 'INACTIVA'))
);

-- 2. SUCURSAL
CREATE TABLE sucursal (
    id_sucursal INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_organizacion INTEGER NOT NULL,
    nombre VARCHAR(150) NOT NULL,
    direccion VARCHAR(250),
    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVA',

    CONSTRAINT fk_sucursal_organizacion
        FOREIGN KEY (id_organizacion)
        REFERENCES organizacion(id_organizacion),

    CONSTRAINT chk_sucursal_estado
        CHECK (estado IN ('ACTIVA', 'INACTIVA'))
);

-- 3. USUARIO
CREATE TABLE usuario (
    id_usuario INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_organizacion INTEGER NOT NULL,
    correo VARCHAR(150) NOT NULL UNIQUE,
    contrasena_hash VARCHAR(255) NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVO',
    fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_usuario_organizacion
        FOREIGN KEY (id_organizacion)
        REFERENCES organizacion(id_organizacion),

    CONSTRAINT chk_usuario_estado
        CHECK (estado IN ('ACTIVO', 'INACTIVO'))
);

-- 4. ROL
CREATE TABLE rol (
    id_rol INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_organizacion INTEGER NOT NULL,
    nombre VARCHAR(50) NOT NULL,
    descripcion VARCHAR(200),

    CONSTRAINT fk_rol_organizacion
        FOREIGN KEY (id_organizacion)
        REFERENCES organizacion(id_organizacion),

    CONSTRAINT uq_rol_organizacion
        UNIQUE (id_organizacion, nombre)
);

-- 5. USUARIO_ROL
CREATE TABLE usuario_rol (
    id_usuario INTEGER NOT NULL,
    id_rol INTEGER NOT NULL,

    PRIMARY KEY (id_usuario, id_rol),

    FOREIGN KEY (id_usuario)
        REFERENCES usuario(id_usuario),

    FOREIGN KEY (id_rol)
        REFERENCES rol(id_rol)
);

-- 6. EMPLEADO
CREATE TABLE empleado (
    id_empleado INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_organizacion INTEGER NOT NULL,
    id_usuario INTEGER NOT NULL UNIQUE,
    nombre VARCHAR(100) NOT NULL,
    apellidos VARCHAR(150) NOT NULL,
    estado_laboral VARCHAR(20) NOT NULL DEFAULT 'ACTIVO',

    FOREIGN KEY (id_organizacion)
        REFERENCES organizacion(id_organizacion),

    FOREIGN KEY (id_usuario)
        REFERENCES usuario(id_usuario),

    CONSTRAINT chk_empleado_estado
        CHECK (estado_laboral IN ('ACTIVO', 'INACTIVO'))
);

-- 7. EMPLEADO_SUCURSAL
CREATE TABLE empleado_sucursal (
    id_empleado INTEGER NOT NULL,
    id_sucursal INTEGER NOT NULL,
    fecha_asignacion DATE NOT NULL DEFAULT CURRENT_DATE,
    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVA',

    PRIMARY KEY (id_empleado, id_sucursal),

    FOREIGN KEY (id_empleado)
        REFERENCES empleado(id_empleado),

    FOREIGN KEY (id_sucursal)
        REFERENCES sucursal(id_sucursal),

    CONSTRAINT chk_empleado_sucursal_estado
        CHECK (estado IN ('ACTIVA', 'INACTIVA'))
);

-- 8. CLIENTE
CREATE TABLE cliente (
    id_cliente INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_organizacion INTEGER NOT NULL,
    id_usuario INTEGER UNIQUE,
    nombre VARCHAR(100) NOT NULL,
    apellidos VARCHAR(150) NOT NULL,
    correo VARCHAR(150) NOT NULL,
    fecha_nacimiento DATE,
    telefono VARCHAR(20),
    fecha_registro TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (id_organizacion)
        REFERENCES organizacion(id_organizacion),

    FOREIGN KEY (id_usuario)
        REFERENCES usuario(id_usuario),

    CONSTRAINT uq_cliente_correo_organizacion
        UNIQUE (id_organizacion, correo)
);

-- 9. TIPO_MEMBRESIA
CREATE TABLE tipo_membresia (
    id_tipo_membresia INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_organizacion INTEGER NOT NULL,
    id_sucursal_alcance INTEGER,
    nombre VARCHAR(100) NOT NULL,
    duracion_valor INTEGER NOT NULL,
    unidad_duracion VARCHAR(10) NOT NULL,
    precio NUMERIC(10,2) NOT NULL,
    alcance VARCHAR(20) NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVO',

    FOREIGN KEY (id_organizacion)
        REFERENCES organizacion(id_organizacion),

    FOREIGN KEY (id_sucursal_alcance)
        REFERENCES sucursal(id_sucursal),

    CONSTRAINT chk_membresia_duracion
        CHECK (duracion_valor > 0),

    CONSTRAINT chk_membresia_unidad
        CHECK (unidad_duracion IN ('DIA', 'MES', 'ANIO')),

    CONSTRAINT chk_membresia_precio
        CHECK (precio >= 0),

    CONSTRAINT chk_membresia_alcance
        CHECK (
            (alcance = 'GENERAL' AND id_sucursal_alcance IS NULL)
            OR
            (alcance = 'SUCURSAL' AND id_sucursal_alcance IS NOT NULL)
        ),

    CONSTRAINT chk_tipo_membresia_estado
        CHECK (estado IN ('ACTIVO', 'INACTIVO'))
);

-- 10. MEMBRESIA
CREATE TABLE membresia (
    id_membresia INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_cliente INTEGER NOT NULL,
    id_tipo_membresia INTEGER NOT NULL,
    id_sucursal_venta INTEGER NOT NULL,
    fecha_inicio DATE NOT NULL,
    fecha_fin DATE NOT NULL,
    precio_total NUMERIC(10,2) NOT NULL,
    estado VARCHAR(20) NOT NULL DEFAULT 'ACTIVA',

    FOREIGN KEY (id_cliente)
        REFERENCES cliente(id_cliente),

    FOREIGN KEY (id_tipo_membresia)
        REFERENCES tipo_membresia(id_tipo_membresia),

    FOREIGN KEY (id_sucursal_venta)
        REFERENCES sucursal(id_sucursal),

    CONSTRAINT chk_membresia_fechas
        CHECK (fecha_fin >= fecha_inicio),

    CONSTRAINT chk_membresia_precio_total
        CHECK (precio_total >= 0),

    CONSTRAINT chk_membresia_estado
        CHECK (estado IN ('ACTIVA', 'VENCIDA', 'CANCELADA'))
);

-- 11. ACCESO
CREATE TABLE acceso (
    id_acceso INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    id_cliente INTEGER,
    id_sucursal INTEGER NOT NULL,
    id_usuario INTEGER,
    fecha_hora TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    tipo_identificador VARCHAR(30),
    identificador_presentado VARCHAR(150),
    resultado VARCHAR(20) NOT NULL,
    motivo_rechazo VARCHAR(200),

    FOREIGN KEY (id_cliente)
        REFERENCES cliente(id_cliente),

    FOREIGN KEY (id_sucursal)
        REFERENCES sucursal(id_sucursal),

    FOREIGN KEY (id_usuario)
        REFERENCES usuario(id_usuario),

    CONSTRAINT chk_acceso_resultado
        CHECK (resultado IN ('PERMITIDO', 'RECHAZADO'))
);

-- =====================================================
-- INDICES PARA CONSULTAS FRECUENTES
-- =====================================================

CREATE INDEX idx_cliente_organizacion
    ON cliente(id_organizacion);

CREATE INDEX idx_membresia_cliente
    ON membresia(id_cliente);

CREATE INDEX idx_membresia_vigencia
    ON membresia(fecha_inicio, fecha_fin);

CREATE INDEX idx_acceso_fecha
    ON acceso(fecha_hora);

CREATE INDEX idx_acceso_sucursal
    ON acceso(id_sucursal);

-- =====================================================
-- FIN DEL ESQUEMA INICIAL
-- =====================================================
