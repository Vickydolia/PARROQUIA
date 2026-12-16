BEGIN;

ALTER TABLE usuarios
    DROP CONSTRAINT IF EXISTS usuarios_rol_check;

UPDATE usuarios
SET rol = 'secretaria'
WHERE rol IN ('operador', 'consulta');

ALTER TABLE usuarios
    ADD CONSTRAINT usuarios_rol_check
    CHECK (rol IN ('parroco', 'administrador', 'secretaria'));

ALTER TABLE usuarios
    ALTER COLUMN rol SET DEFAULT 'secretaria';

COMMIT;
