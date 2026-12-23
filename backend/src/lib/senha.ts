// Argon2id com 19 MiB e 2 iterações (mínimo recomendado pela OWASP).
const PARAMETROS = { algorithm: "argon2id", memoryCost: 19_456, timeCost: 2 } as const;

const gerarHash = (senha: string) => Bun.password.hash(senha, PARAMETROS);

const conferirSenha = (senha: string, hash: string) => Bun.password.verify(senha, hash);

/** Hashes criados antes do aumento de memória continuam válidos e são refeitos no próximo login. */
const hashDesatualizado = (hash: string) => !hash.includes(`m=${PARAMETROS.memoryCost},t=${PARAMETROS.timeCost},`);

let hashFicticio: Promise<string> | undefined;

/** Gasta o mesmo tempo de uma conferência real, para o login não revelar quais e-mails existem. */
async function simularConferencia(senha: string): Promise<void> {
    hashFicticio ??= gerarHash(crypto.randomUUID());
    await conferirSenha(senha, await hashFicticio);
}

export { gerarHash, conferirSenha, hashDesatualizado, simularConferencia };
