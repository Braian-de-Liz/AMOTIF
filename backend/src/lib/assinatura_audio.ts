// Reconhece arquivos de áudio pelos primeiros bytes.

const BYTES_NECESSARIOS = 12;

function temAssinaturaDeAudio(b: Buffer): boolean {
    if (b.length < 4) return false;
    const texto = (inicio: number, fim: number) => b.toString("latin1", inicio, fim);

    if (texto(0, 3) === "ID3") return true;                                   // MP3 com tags
    if (b[0] === 0xff && (b[1] & 0xe0) === 0xe0) return true;                 // MP3 sem tags e AAC (ADTS)
    if (texto(0, 4) === "OggS" || texto(0, 4) === "fLaC") return true;
    if (["RIFF", "RF64"].includes(texto(0, 4)) && texto(8, 12) === "WAVE") return true;
    return texto(4, 8) === "ftyp";                                            // M4A/MP4
}

/** Lê o começo do stream sem perdê-lo: `corpo` devolve o arquivo inteiro, do primeiro byte. */
async function separarInicio(stream: AsyncIterable<Buffer>) {
    const iterador = stream[Symbol.asyncIterator]();
    const lidos: Buffer[] = [];
    let total = 0;

    while (total < BYTES_NECESSARIOS) {
        const { done, value } = await iterador.next();
        if (done) break;
        lidos.push(value);
        total += value.length;
    }

    async function* corpo() {
        yield* lidos;
        while (true) {
            const { done, value } = await iterador.next();
            if (done) return;
            yield value;
        }
    }

    return {
        inicio: Buffer.concat(lidos).subarray(0, BYTES_NECESSARIOS),
        corpo: corpo(),
        descartar: async () => { await iterador.return?.(); }
    };
}

export { separarInicio, temAssinaturaDeAudio };
