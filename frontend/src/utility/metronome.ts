// Metrônomo e contagem regressiva (count-in) sintetizados via Web Audio API.
// Sem arquivos externos: gera cliques curtos e precisos (tempo forte no compasso 1).

export function clampBpm(bpm: number): number {
    if (!Number.isFinite(bpm)) return 120;
    return Math.min(300, Math.max(40, Math.round(bpm)));
}

export function beatIntervalMs(bpm: number): number {
    return (60 / clampBpm(bpm)) * 1000;
}

export function playMetronomeClick(
    ctx: AudioContext,
    accented: boolean,
    volume = 0.35,
    when = ctx.currentTime
): void {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accented ? 1120 : 840, when);

    const safeGain = Math.max(0.001, Math.min(1, volume));
    gain.gain.setValueAtTime(safeGain, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);

    osc.connect(gain);
    gain.connect(ctx.destination);

    osc.start(when);
    osc.stop(when + 0.05);
}

/**
 * Executa uma contagem prévia (ex.: 1-2-3-4) antes de iniciar a gravação.
 * Resolve exatamente no tempo do próximo compasso; rejeita com AbortError se cancelado.
 */
export function runCountIn(options: {
    ctx: AudioContext
    bpm: number
    beats?: number
    volume?: number
    onBeat?: (beatNumber: number, totalBeats: number) => void
    signal?: AbortSignal
}): Promise<void> {
    const { ctx, bpm, beats = 4, volume = 0.4, onBeat, signal } = options;
    const interval = beatIntervalMs(bpm);

    return new Promise<void>((resolve, reject) => {
        if (signal?.aborted) {
            reject(new DOMException('Contagem cancelada', 'AbortError'));
            return;
        }

        let currentBeat = 0;
        let timer: ReturnType<typeof setTimeout> | null = null;

        const cleanup = () => {
            if (timer !== null) clearTimeout(timer);
            signal?.removeEventListener('abort', onAbort);
        };

        const onAbort = () => {
            cleanup();
            reject(new DOMException('Contagem cancelada', 'AbortError'));
        };

        signal?.addEventListener('abort', onAbort, { once: true });

        const step = () => {
            if (signal?.aborted) return;
            currentBeat += 1;

            if (currentBeat > beats) {
                cleanup();
                resolve();
                return;
            }

            try {
                playMetronomeClick(ctx, currentBeat === 1, volume);
            } catch {
                // Em ambientes de teste sem oscilador completo, segue a contagem visual.
            }
            onBeat?.(currentBeat, beats);
            timer = setTimeout(step, interval);
        };

        step();
    });
}

export class MetronomeRunner {
    private timer: ReturnType<typeof setInterval> | null = null;
    private beatIndex = 0;
    private bpm = 120;
    private volume = 0.3;

    constructor(private readonly getContext: () => AudioContext) {}

    start(bpm: number, volume = 0.3) {
        this.stop();
        this.bpm = clampBpm(bpm);
        this.volume = volume;
        this.beatIndex = 0;

        const fire = () => {
            try {
                const ctx = this.getContext();
                playMetronomeClick(ctx, this.beatIndex % 4 === 0, this.volume);
                this.beatIndex = (this.beatIndex + 1) % 4;
            } catch {
                // ignora se contexto fechado
            }
        };

        fire();
        this.timer = setInterval(fire, beatIntervalMs(this.bpm));
    }

    stop() {
        if (this.timer !== null) {
            clearInterval(this.timer);
            this.timer = null;
        }
        this.beatIndex = 0;
    }

    isRunning(): boolean {
        return this.timer !== null;
    }
}
