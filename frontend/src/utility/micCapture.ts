// Captura "crua" para música: os filtros de voz do navegador (cancelamento de eco,
// supressão de ruído e controle automático de ganho) são feitos para chamadas e
// abafam, distorcem e fazem o volume "respirar" em instrumentos.
const BASE_AUDIO_CONSTRAINTS: MediaTrackConstraints = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
    channelCount: { ideal: 2 },
    sampleRate: { ideal: 48000 },
};

const MIC_CONSTRAINTS: MediaStreamConstraints = {
    audio: BASE_AUDIO_CONSTRAINTS,
};

export interface AudioInputDevice {
    deviceId: string
    label: string
}

// Opus padrão do MediaRecorder fica em ~32 kbps, baixo demais para música.
const RECORDER_BITRATE = 192_000;

// O upload (novoStudio, LayerEditorModal) assume .webm para tudo que não é WAV.
const MIME_CANDIDATES = ['audio/webm;codecs=opus', 'audio/webm'];

function openMicStream(deviceId?: string): Promise<MediaStream> {
    const audio: MediaTrackConstraints = deviceId
        ? { ...BASE_AUDIO_CONSTRAINTS, deviceId: { exact: deviceId } }
        : BASE_AUDIO_CONSTRAINTS;
    return navigator.mediaDevices.getUserMedia({ audio });
}

async function listAudioInputDevices(): Promise<AudioInputDevice[]> {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.enumerateDevices) {
        return [];
    }
    try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        return devices
            .filter(d => d.kind === 'audioinput')
            .map((d, idx) => ({
                deviceId: d.deviceId,
                label: d.label || `Microfone ${idx + 1}`,
            }));
    } catch {
        return [];
    }
}

function recorderOptions(): MediaRecorderOptions & { mimeType: string } {
    const mimeType = typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
        ? (MIME_CANDIDATES.find(t => MediaRecorder.isTypeSupported(t)) ?? 'audio/webm')
        : 'audio/webm';
    return { mimeType, audioBitsPerSecond: RECORDER_BITRATE };
}

export { openMicStream, listAudioInputDevices, recorderOptions, MIC_CONSTRAINTS, RECORDER_BITRATE };
