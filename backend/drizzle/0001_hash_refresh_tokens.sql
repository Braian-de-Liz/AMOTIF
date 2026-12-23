-- Os refresh tokens passam a ser guardados como SHA-256. Converte os existentes (UUID, 36 caracteres) para que
-- ninguém precise entrar de novo; os hashes têm 64 caracteres, então rodar de novo não os altera.
UPDATE "RefreshToken" SET "token" = encode(sha256(convert_to("token", 'UTF8')), 'hex') WHERE length("token") = 36;
