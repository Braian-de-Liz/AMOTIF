import { useState, useRef, useCallback, useEffect } from 'react';
import { Mic, Square, Play, Pause, Headphones, Volume2, AlertTriangle, Radio } from 'lucide-react';
import { openMicStream, listAudioInputDevices, recorderOptions, type AudioInputDevice } from '../utility/micCapture';
import { MetronomeRunner, runCountIn, clampBpm } from '../utility/metronome';

export interface BackingTrackConfig {
    url?: string | null
    title?: string
}

interface AudioRecorderProps {
    onRecordingComplete: (blob: Blob, duration: number) => void
    bpm?: number
    onBpmChange?: (bpm: number) => void
    backingTrack?: BackingTrackConfig
}

function AudioRecorder({ onRecordingComplete, bpm = 120, onBpmChange, backingTrack }: AudioRecorderProps) {
    const [isRecording, setIsRecording] = useState(false);
    const [isCountingIn, setIsCountingIn] = useState(false);
    const [countInBeat, setCountInBeat] = useState<number | null>(null);
    const [isPaused, setIsPaused] = useState(false);
    const [isMonitoringMic, setIsMonitoringMic] = useState(false);
    const [hasRecording, setHasRecording] = useState(false);
    const [permissionGranted, setPermissionGranted] = useState<boolean | null>(null);
    const [elapsedTime, setElapsedTime] = useState(0);
    const [recordedBlobUrl, setRecordedBlobUrl] = useState<string | null>(null);
    const [recordedDuration, setRecordedDuration] = useState(0);
    const [isPlayingPreview, setIsPlayingPreview] = useState(false);

    // Dispositivos e nível de entrada
    const [devices, setDevices] = useState<AudioInputDevice[]>([]);
    const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
    const [inputLevel, setInputLevel] = useState(0);
    const [isClipping, setIsClipping] = useState(false);

    // Overdub (ouvir guia) + Metrônomo + Count-in
    const hasBackingUrl = Boolean(backingTrack?.url);
    const [overdubEnabled, setOverdubEnabled] = useState(hasBackingUrl);
    const [backingVolume, setBackingVolume] = useState(0.8);
    const [countInEnabled, setCountInEnabled] = useState(true);
    const [metronomeEnabled, setMetronomeEnabled] = useState(false);

    useEffect(() => {
        if (backingTrack?.url) setOverdubEnabled(true);
    }, [backingTrack?.url]);

    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const chunksRef = useRef<Blob[]>([]);
    const streamRef = useRef<MediaStream | null>(null);
    const analyserRef = useRef<AnalyserNode | null>(null);
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const animFrameRef = useRef<number>(0);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const startTimeRef = useRef<number>(0);
    const pausedTimeRef = useRef<number>(0);
    const elapsedMsRef = useRef<number>(0);
    const wavesurferRef = useRef<any>(null);
    const previewContainerRef = useRef<HTMLDivElement | null>(null);
    const audioContextRef = useRef<AudioContext | null>(null);
    const metronomeRef = useRef<MetronomeRunner | null>(null);
    const countInAbortRef = useRef<AbortController | null>(null);
    const backingAudioRef = useRef<HTMLAudioElement | null>(null);
    const clipTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    const getOrCreateAudioContext = useCallback(() => {
        if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
            audioContextRef.current = new AudioContext();
        }
        if (audioContextRef.current.state === 'suspended') {
            void audioContextRef.current.resume();
        }
        return audioContextRef.current;
    }, []);

    useEffect(() => {
        let cancelled = false;
        void listAudioInputDevices().then(list => {
            if (cancelled || list.length === 0) return;
            setDevices(list);
            if (!selectedDeviceId) {
                setSelectedDeviceId(list[0].deviceId);
            }
        });
        return () => { cancelled = true; };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const drawVisualizer = useCallback(() => {
        const canvas = canvasRef.current;
        const analyser = analyserRef.current;
        if (!canvas || !analyser) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const bufferLength = analyser.frequencyBinCount;
        const freqArray = new Uint8Array(bufferLength);
        const timeArray = new Uint8Array(analyser.fftSize);

        const draw = () => {
            animFrameRef.current = requestAnimationFrame(draw);
            analyser.getByteFrequencyData(freqArray);
            analyser.getByteTimeDomainData(timeArray);

            // Medição de pico real do sinal de entrada
            let peak = 0;
            for (let i = 0; i < timeArray.length; i++) {
                const sample = Math.abs((timeArray[i] - 128) / 128);
                if (sample > peak) peak = sample;
            }
            setInputLevel(Math.min(100, Math.round(peak * 115)));
            if (peak >= 0.94) {
                setIsClipping(true);
                if (clipTimeoutRef.current) clearTimeout(clipTimeoutRef.current);
                clipTimeoutRef.current = setTimeout(() => setIsClipping(false), 1800);
            }

            ctx.clearRect(0, 0, canvas.width, canvas.height);

            const barWidth = (canvas.width / bufferLength) * 2.5;
            let x = 0;

            for (let i = 0; i < bufferLength; i++) {
                const barHeight = (freqArray[i] / 255) * canvas.height * 0.82;

                const gradient = ctx.createLinearGradient(0, canvas.height, 0, canvas.height - barHeight);
                gradient.addColorStop(0, '#5c7a44');
                gradient.addColorStop(1, peak >= 0.94 ? '#c62020' : '#8a6a14');

                ctx.fillStyle = gradient;
                ctx.fillRect(x, canvas.height - barHeight, Math.max(1, barWidth - 1.5), barHeight);

                x += barWidth;
                if (x > canvas.width) break;
            }
        };

        draw();
    }, []);

    const stopVisualizer = useCallback(() => {
        if (animFrameRef.current) {
            cancelAnimationFrame(animFrameRef.current);
            animFrameRef.current = 0;
        }
        setInputLevel(0);
    }, []);

    const startTimer = useCallback(() => {
        startTimeRef.current = Date.now() - pausedTimeRef.current;
        timerRef.current = setInterval(() => {
            const now = Date.now() - startTimeRef.current;
            elapsedMsRef.current = now;
            setElapsedTime(now);
        }, 100);
    }, []);

    const stopTimer = useCallback(() => {
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
    }, []);

    const formatTime = (ms: number) => {
        const totalSeconds = Math.floor(ms / 1000);
        const minutes = Math.floor(totalSeconds / 60);
        const seconds = totalSeconds % 60;
        return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`;
    };

    const stopStream = useCallback(() => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(t => t.stop());
            streamRef.current = null;
        }
    }, []);

    const requestMicPermission = useCallback(async (deviceOverride?: string) => {
        try {
            stopStream();
            const stream = await openMicStream(deviceOverride ?? (selectedDeviceId || undefined));
            streamRef.current = stream;

            const audioContext = getOrCreateAudioContext();
            const source = audioContext.createMediaStreamSource(stream);
            const analyser = audioContext.createAnalyser();
            analyser.fftSize = 256;
            source.connect(analyser);
            analyserRef.current = analyser;

            setPermissionGranted(true);

            // Após conceder permissão, os rótulos reais dos microfones ficam disponíveis.
            const updatedDevices = await listAudioInputDevices();
            if (updatedDevices.length > 0) {
                setDevices(updatedDevices);
                if (!selectedDeviceId && !deviceOverride) {
                    setSelectedDeviceId(updatedDevices[0].deviceId);
                }
            }
            return true;
        } catch {
            setPermissionGranted(false);
            return false;
        }
    }, [selectedDeviceId, getOrCreateAudioContext, stopStream]);

    const toggleMicCheck = useCallback(async () => {
        if (isRecording || isCountingIn) return;
        if (isMonitoringMic) {
            stopVisualizer();
            stopStream();
            setIsMonitoringMic(false);
            return;
        }
        const ok = await requestMicPermission();
        if (ok) {
            setIsMonitoringMic(true);
            drawVisualizer();
        }
    }, [isRecording, isCountingIn, isMonitoringMic, stopVisualizer, stopStream, requestMicPermission, drawVisualizer]);

    const handleDeviceChange = async (newDeviceId: string) => {
        setSelectedDeviceId(newDeviceId);
        if (isMonitoringMic && !isRecording) {
            stopVisualizer();
            const ok = await requestMicPermission(newDeviceId);
            if (ok) drawVisualizer();
        }
    };

    const stopBackingAndMetronome = useCallback(() => {
        metronomeRef.current?.stop();
        if (backingAudioRef.current) {
            backingAudioRef.current.pause();
            backingAudioRef.current.currentTime = 0;
        }
    }, []);

    const cancelCountIn = useCallback(() => {
        countInAbortRef.current?.abort();
        countInAbortRef.current = null;
        setIsCountingIn(false);
        setCountInBeat(null);
    }, []);

    const startRecording = useCallback(async () => {
        if (!streamRef.current) {
            const ok = await requestMicPermission();
            if (!ok) return;
        }

        setIsMonitoringMic(false);
        drawVisualizer();

        const ctx = getOrCreateAudioContext();

        // Prepara o áudio guia (overdub) antes da contagem para evitar atraso de rede na partida
        if (overdubEnabled && backingTrack?.url) {
            if (!backingAudioRef.current || backingAudioRef.current.src !== backingTrack.url) {
                const el = new Audio(backingTrack.url);
                el.preload = 'auto';
                backingAudioRef.current = el;
            }
            backingAudioRef.current.volume = backingVolume;
            backingAudioRef.current.currentTime = 0;
        }

        if (countInEnabled) {
            const abort = new AbortController();
            countInAbortRef.current = abort;
            setIsCountingIn(true);
            try {
                await runCountIn({
                    ctx,
                    bpm: clampBpm(bpm),
                    beats: 4,
                    onBeat: beat => setCountInBeat(beat),
                    signal: abort.signal,
                });
            } catch {
                setIsCountingIn(false);
                setCountInBeat(null);
                stopVisualizer();
                stopStream();
                return;
            }
            setIsCountingIn(false);
            setCountInBeat(null);
        }

        if (!streamRef.current) return;

        chunksRef.current = [];
        pausedTimeRef.current = 0;
        elapsedMsRef.current = 0;
        setElapsedTime(0);

        const options = recorderOptions();
        const mimeType = options.mimeType;

        const recorder = new MediaRecorder(streamRef.current, options);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (e) => {
            if (e.data.size > 0) {
                chunksRef.current.push(e.data);
            }
        };

        recorder.onstop = () => {
            const blob = new Blob(chunksRef.current, { type: mimeType });
            const url = URL.createObjectURL(blob);
            const durationSec = Math.max(0.1, elapsedMsRef.current / 1000);

            setRecordedBlobUrl(url);
            setRecordedDuration(durationSec);
            setHasRecording(true);
            setIsRecording(false);
            setIsPaused(false);
            stopVisualizer();
            stopBackingAndMetronome();

            onRecordingComplete(blob, durationSec);
        };

        recorder.start(100);
        setIsRecording(true);
        setIsPaused(false);
        startTimer();

        if (overdubEnabled && backingAudioRef.current) {
            backingAudioRef.current.volume = backingVolume;
            void backingAudioRef.current.play().catch(() => {});
        }

        if (metronomeEnabled) {
            if (!metronomeRef.current) {
                metronomeRef.current = new MetronomeRunner(getOrCreateAudioContext);
            }
            metronomeRef.current.start(clampBpm(bpm), 0.28);
        }
    }, [
        requestMicPermission,
        drawVisualizer,
        getOrCreateAudioContext,
        overdubEnabled,
        backingTrack?.url,
        backingVolume,
        countInEnabled,
        bpm,
        metronomeEnabled,
        stopVisualizer,
        stopStream,
        stopBackingAndMetronome,
        startTimer,
        onRecordingComplete,
    ]);

    useEffect(() => {
        if (backingAudioRef.current) {
            backingAudioRef.current.volume = backingVolume;
        }
    }, [backingVolume]);

    const pauseRecording = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
            mediaRecorderRef.current.pause();
            setIsPaused(true);
            pausedTimeRef.current = elapsedMsRef.current;
            stopTimer();
            stopVisualizer();
            metronomeRef.current?.stop();
            backingAudioRef.current?.pause();
        }
    }, [stopTimer, stopVisualizer]);

    const resumeRecording = useCallback(() => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'paused') {
            mediaRecorderRef.current.resume();
            setIsPaused(false);
            startTimer();
            drawVisualizer();
            if (overdubEnabled && backingAudioRef.current) {
                void backingAudioRef.current.play().catch(() => {});
            }
            if (metronomeEnabled) {
                if (!metronomeRef.current) {
                    metronomeRef.current = new MetronomeRunner(getOrCreateAudioContext);
                }
                metronomeRef.current.start(clampBpm(bpm), 0.28);
            }
        }
    }, [startTimer, drawVisualizer, overdubEnabled, metronomeEnabled, getOrCreateAudioContext, bpm]);

    const stopRecording = useCallback(() => {
        if (isCountingIn) {
            cancelCountIn();
            stopVisualizer();
            stopStream();
            return;
        }
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            mediaRecorderRef.current.stop();
            stopTimer();
            stopBackingAndMetronome();
            stopStream();
        }
    }, [isCountingIn, cancelCountIn, stopVisualizer, stopStream, stopTimer, stopBackingAndMetronome]);

    const togglePreviewPlayback = useCallback(async () => {
        if (!recordedBlobUrl) return;

        if (isPlayingPreview && wavesurferRef.current) {
            wavesurferRef.current.pause();
            setIsPlayingPreview(false);
            return;
        }

        if (wavesurferRef.current) {
            wavesurferRef.current.play();
            setIsPlayingPreview(true);
            return;
        }

        if (previewContainerRef.current) {
            const { default: WaveSurferModule } = await import('wavesurfer.js');
            const ws = WaveSurferModule.create({
                container: previewContainerRef.current,
                waveColor: '#7a9f6a',
                progressColor: '#1f2b1a',
                cursorColor: '#8a6a14',
                barWidth: 2,
                barGap: 1,
                barRadius: 3,
                height: 84,
                normalize: true,
                backend: 'WebAudio',
            });

            ws.load(recordedBlobUrl);
            ws.on('ready', () => {
                ws.play();
                setIsPlayingPreview(true);
            });
            ws.on('finish', () => setIsPlayingPreview(false));
            ws.on('pause', () => setIsPlayingPreview(false));

            wavesurferRef.current = ws;
        }
    }, [recordedBlobUrl, isPlayingPreview]);

    useEffect(() => {
        return () => {
            cancelCountIn();
            stopTimer();
            stopVisualizer();
            stopBackingAndMetronome();
            stopStream();
            if (clipTimeoutRef.current) clearTimeout(clipTimeoutRef.current);
            if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
                void audioContextRef.current.close().catch(() => {});
            }
            if (recordedBlobUrl) {
                URL.revokeObjectURL(recordedBlobUrl);
            }
            if (wavesurferRef.current) {
                wavesurferRef.current.destroy();
            }
        };
    }, [cancelCountIn, stopTimer, stopVisualizer, stopBackingAndMetronome, stopStream, recordedBlobUrl]);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (canvas) {
            canvas.width = (canvas.offsetWidth || 600) * 2;
            canvas.height = (canvas.offsetHeight || 150) * 2;
        }
    }, []);

    if (permissionGranted === false) {
        return (
            <div className="mic-permission-overlay">
                <Mic size={48} />
                <h3>Acesso ao microfone necessário</h3>
                <p>
                    Para gravar áudio, precisamos de acesso ao seu microfone ou interface de áudio.
                    Permita o acesso nas configurações do navegador e tente novamente.
                </p>
                <button type="button" className="btn-grant-permission" onClick={() => requestMicPermission()}>
                    Tentar Novamente
                </button>
            </div>
        );
    }

    if (hasRecording && recordedBlobUrl) {
        return (
            <div className="recording-area">
                <div className="recorded-preview" style={{ marginTop: 0, paddingTop: 0, borderTop: 'none' }}>
                    <div className="recorded-preview-header">
                        <h3>
                            <Mic size={16} />
                            Take Gravado
                        </h3>
                        <button
                            type="button"
                            className="btn-rerecord"
                            onClick={() => {
                                setHasRecording(false);
                                setRecordedBlobUrl(null);
                                setElapsedTime(0);
                                pausedTimeRef.current = 0;
                                setIsPlayingPreview(false);
                                if (wavesurferRef.current) {
                                    wavesurferRef.current.destroy();
                                    wavesurferRef.current = null;
                                }
                            }}
                        >
                            <Mic size={14} />
                            Gravar Novamente
                        </button>
                    </div>

                    <div className="recorded-waveform" ref={previewContainerRef}></div>

                    <div className="recorded-meta">
                        <span>Duração capturada: <strong>{formatTime(recordedDuration * 1000)}</strong></span>
                    </div>

                    <button
                        type="button"
                        className="editor-preview-btn"
                        onClick={togglePreviewPlayback}
                    >
                        {isPlayingPreview ? <Pause size={16} /> : <Play size={16} />}
                        {isPlayingPreview ? 'Pausar prévia' : 'Ouvir gravação'}
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="recording-area">
            {/* Painel de Setup de Estúdio: Microfone, Overdub (Guia nos fones) e Metrônomo */}
            <div className="recorder-setup-panel">
                <div className="recorder-setup-row">
                    <div className="recorder-device-field">
                        <label htmlFor="recorder-mic-select">Entrada de áudio</label>
                        <div className="recorder-device-controls">
                            <select
                                id="recorder-mic-select"
                                value={selectedDeviceId}
                                onChange={(e) => handleDeviceChange(e.target.value)}
                                disabled={isRecording || isCountingIn}
                                className="custom-select"
                            >
                                {devices.length === 0 ? (
                                    <option value="">Microfone padrão do sistema</option>
                                ) : (
                                    devices.map(d => (
                                        <option key={d.deviceId} value={d.deviceId}>{d.label}</option>
                                    ))
                                )}
                            </select>
                            <button
                                type="button"
                                className={`recorder-chip-btn ${isMonitoringMic ? 'active' : ''}`}
                                onClick={toggleMicCheck}
                                disabled={isRecording || isCountingIn}
                                title="Testar nível de entrada antes de gravar"
                            >
                                <Radio size={14} />
                                {isMonitoringMic ? 'Testando...' : 'Testar nível'}
                            </button>
                        </div>
                    </div>

                    <div className="recorder-meter-field" aria-label="Medidor de nível do microfone">
                        <div className="recorder-meter-header">
                            <span>Nível de entrada</span>
                            {isClipping ? (
                                <span className="clip-badge" role="status">
                                    <AlertTriangle size={12} /> Saturando! Abaixe o ganho
                                </span>
                            ) : (
                                <span className="meter-pct">{inputLevel}%</span>
                            )}
                        </div>
                        <div className="recorder-vu-track">
                            <div
                                className={`recorder-vu-fill ${isClipping ? 'clipping' : inputLevel > 75 ? 'warm' : ''}`}
                                style={{ width: `${inputLevel}%` }}
                            />
                        </div>
                    </div>
                </div>

                <div className="recorder-toggles-row">
                    {hasBackingUrl && (
                        <div className="recorder-overdub-box">
                            <label className="recorder-toggle-label">
                                <input
                                    type="checkbox"
                                    checked={overdubEnabled}
                                    onChange={e => setOverdubEnabled(e.target.checked)}
                                    disabled={isRecording || isCountingIn}
                                />
                                <Headphones size={15} />
                                <span>Ouvir guia nos fones ({backingTrack?.title || 'Projeto'})</span>
                            </label>
                            {overdubEnabled && (
                                <div className="recorder-backing-vol">
                                    <Volume2 size={14} aria-hidden="true" />
                                    <input
                                        type="range"
                                        min={0.1}
                                        max={1}
                                        step={0.05}
                                        value={backingVolume}
                                        onChange={e => setBackingVolume(Number(e.target.value))}
                                        aria-label="Volume do áudio guia nos fones"
                                    />
                                    <span>{Math.round(backingVolume * 100)}%</span>
                                </div>
                            )}
                        </div>
                    )}

                    <label className="recorder-toggle-label">
                        <input
                            type="checkbox"
                            checked={countInEnabled}
                            onChange={e => setCountInEnabled(e.target.checked)}
                            disabled={isRecording || isCountingIn}
                        />
                        <span>Contagem 1-2-3-4</span>
                    </label>

                    <label className="recorder-toggle-label">
                        <input
                            type="checkbox"
                            checked={metronomeEnabled}
                            onChange={e => setMetronomeEnabled(e.target.checked)}
                            disabled={isRecording || isCountingIn}
                        />
                        <span>Metrônomo ({clampBpm(bpm)} BPM)</span>
                    </label>

                    {onBpmChange && (
                        <div className="recorder-bpm-inline">
                            <label htmlFor="recorder-bpm-input">BPM:</label>
                            <input
                                id="recorder-bpm-input"
                                type="number"
                                min={40}
                                max={300}
                                value={bpm}
                                disabled={isRecording || isCountingIn}
                                onChange={e => onBpmChange(Number(e.target.value) || 120)}
                            />
                        </div>
                    )}
                </div>

                {(overdubEnabled || metronomeEnabled) && (
                    <p className="recorder-headphone-tip">
                        <Headphones size={13} /> Use fones de ouvido para evitar que a guia ou o metrônomo vazem para o microfone.
                    </p>
                )}
            </div>

            <div className="recording-visualizer">
                <canvas ref={canvasRef}></canvas>
                {isCountingIn && countInBeat !== null ? (
                    <div className="recording-countin" role="status" aria-live="assertive">
                        <span className="countin-number">{countInBeat}</span>
                        <span className="countin-dots">
                            {[1, 2, 3, 4].map(n => (
                                <span key={n} className={`countin-dot ${n <= countInBeat ? 'lit' : ''}`} />
                            ))}
                        </span>
                    </div>
                ) : (
                    <div className={`recording-timer ${isRecording && !isPaused ? 'active' : ''}`}>
                        {formatTime(elapsedTime)}
                    </div>
                )}
            </div>

            <div className="recording-controls">
                <button
                    type="button"
                    className="btn-transport"
                    disabled={!isRecording}
                    onClick={isPaused ? resumeRecording : pauseRecording}
                    title={isPaused ? 'Retomar gravação' : 'Pausar gravação'}
                    aria-label={isPaused ? 'Retomar gravação' : 'Pausar gravação'}
                >
                    {isPaused ? <Play size={18} /> : <Pause size={18} />}
                </button>

                <button
                    type="button"
                    className={`btn-record ${isRecording || isCountingIn ? 'recording' : ''}`}
                    onClick={isRecording || isCountingIn ? stopRecording : startRecording}
                    title={isCountingIn ? 'Cancelar contagem' : isRecording ? 'Finalizar gravação' : 'Iniciar gravação'}
                    aria-label={isCountingIn ? 'Cancelar contagem' : isRecording ? 'Finalizar gravação' : 'Iniciar gravação'}
                >
                    {(isRecording || isCountingIn) && <Square size={20} color="var(--erro)" />}
                </button>
            </div>

            <div className={`recording-status ${isRecording && !isPaused ? 'active' : ''}`} role="status">
                {isCountingIn && `Prepare-se… ${countInBeat ?? 1} / 4`}
                {!isCountingIn && isRecording && !isPaused && 'Gravando… clique no quadrado vermelho para finalizar'}
                {!isCountingIn && isRecording && isPaused && 'Gravação pausada'}
                {!isCountingIn && !isRecording && 'Clique no botão vermelho para iniciar a gravação'}
            </div>
        </div>
    );
}

export { AudioRecorder };
