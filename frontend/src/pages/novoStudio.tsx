import { useState, useCallback, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Mic, Scissors, Send, Check, Music, Loader2, Upload, ArrowRight } from 'lucide-react';
import { AudioRecorder } from '../components/AudioRecorder';
import { AudioEditor } from '../components/AudioEditor';
import { URL_API_TESTE } from '../utility/url_apis';
import { checkUploadSize, uploadAudioFile } from '../utility/uploadAudio';
import { projectSchema } from '../schemas/projectSchema';
import { GENEROS_OPCOES } from '../utility/generos';
import { formatZodErrors } from '../utility/validationHelpers';
import { formatarTempo } from '../components/ComentariosCamada';
import { SEOHead } from '../components/SEOHead';
import '../styles/NovoStudio.css';

type Step = 'record' | 'edit' | 'publish';
type SourceMode = 'mic' | 'upload';

const DURACAO_MAXIMA_SEGUNDOS = 300;

function NovoStudio() {
    const navigate = useNavigate();
    const [currentStep, setCurrentStep] = useState<Step>('record');
    const [sourceMode, setSourceMode] = useState<SourceMode>('mic');

    const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
    const [sourceDuration, setSourceDuration] = useState(0);
    const [editedBlob, setEditedBlob] = useState<Blob | null>(null);
    const [finalDuration, setFinalDuration] = useState(0);
    const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
    const [uploadAnalyzing, setUploadAnalyzing] = useState(false);
    const [uploadError, setUploadError] = useState<string | null>(null);

    const [titulo, setTitulo] = useState('');
    const [genero, setGenero] = useState('LO_FI');
    const [bpm, setBpm] = useState(120);
    const [detectandoBpm, setDetectandoBpm] = useState(false);
    const [escala, setEscala] = useState('');
    const [descricao, setDescricao] = useState('');
    const [loading, setLoading] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);

    const previewSummaryUrl = useMemo(() => {
        if (!editedBlob) return null;
        return URL.createObjectURL(editedBlob);
    }, [editedBlob]);

    useEffect(() => {
        return () => {
            if (previewSummaryUrl) URL.revokeObjectURL(previewSummaryUrl);
        };
    }, [previewSummaryUrl]);

    const handleRecordingComplete = useCallback((blob: Blob, duration: number) => {
        setRecordedBlob(blob);
        setSourceDuration(duration);
        setFinalDuration(duration);
        setUploadedFileName(null);
    }, []);

    const handleFileUpload = async (arquivo: File | undefined) => {
        if (!arquivo) return;
        setUploadError(null);

        const erroTamanho = checkUploadSize(arquivo);
        if (erroTamanho) {
            setUploadError(erroTamanho);
            return;
        }

        setUploadAnalyzing(true);
        try {
            const audioContext = new AudioContext();
            const arrayBuffer = await arquivo.arrayBuffer();
            const decoded = await audioContext.decodeAudioData(arrayBuffer);
            await audioContext.close();

            if (decoded.duration > DURACAO_MAXIMA_SEGUNDOS) {
                setUploadError(`Áudio muito longo (${Math.round(decoded.duration)}s). O máximo é 5 minutos.`);
                return;
            }

            setRecordedBlob(arquivo);
            setEditedBlob(arquivo);
            setSourceDuration(decoded.duration);
            setFinalDuration(decoded.duration);
            setUploadedFileName(arquivo.name);
            if (!titulo.trim()) {
                const baseName = arquivo.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
                if (baseName.length >= 2) setTitulo(baseName);
            }
        } catch {
            setUploadError('Não foi possível decodificar este arquivo de áudio. Use WAV, MP3, OGG, FLAC ou WebM.');
        } finally {
            setUploadAnalyzing(false);
        }
    };

    const handleEditComplete = useCallback((blob: Blob, editedSeconds: number) => {
        setEditedBlob(blob);
        if (editedSeconds > 0) setFinalDuration(editedSeconds);
        setCurrentStep('publish');
    }, []);

    const skipEditAndGoToPublish = () => {
        if (!recordedBlob) return;
        setEditedBlob(recordedBlob);
        setFinalDuration(sourceDuration);
        setCurrentStep('publish');
    };

    useEffect(() => {
        if (currentStep !== 'publish' || !editedBlob) return;

        let cancelled = false;

        async function detectarBpm() {
            const blob = editedBlob;
            if (!blob) return;
            setDetectandoBpm(true);
            try {
                const { analyze } = await import('web-audio-beat-detector');
                const audioContext = new AudioContext();
                const arrayBuffer = await blob.arrayBuffer();
                const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
                if (!cancelled && audioBuffer.duration > 0) {
                    setFinalDuration(audioBuffer.duration);
                }
                const bpmDetectado = await analyze(audioBuffer, { minTempo: 40, maxTempo: 300 });
                if (!cancelled && bpmDetectado && bpmDetectado >= 40 && bpmDetectado <= 300) {
                    setBpm(Math.round(bpmDetectado));
                }
                await audioContext.close();
            } catch {
                // mantém o valor escolhido pelo usuário se a detecção automática falhar
            } finally {
                if (!cancelled) setDetectandoBpm(false);
            }
        }

        detectarBpm();
        return () => { cancelled = true; };
    }, [currentStep, editedBlob]);

    const handlePublish = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitError(null);

        if (!editedBlob) {
            setSubmitError('Nenhum áudio selecionado para publicar.');
            return;
        }

        const validate = projectSchema.safeParse({
            titulo,
            genero,
            bpm: Number(bpm),
            escala: escala || undefined,
            descricao: descricao || undefined,
        });

        if (!validate.success) {
            setSubmitError(formatZodErrors(validate.error));
            return;
        }

        setLoading(true);

        try {
            const mime = editedBlob.type || 'audio/wav';
            const ext = mime.includes('wav') ? '.wav' : mime.includes('mpeg') || mime.includes('mp3') ? '.mp3' : mime.includes('ogg') ? '.ogg' : '.webm';
            const rawName = uploadedFileName && editedBlob === recordedBlob
                ? uploadedFileName.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '_')
                : `guia_${Date.now()}${ext}`;
            const file = new File([editedBlob], rawName, { type: mime });

            const fileUrl = await uploadAudioFile(file);
            const effectiveDuration = finalDuration > 0 ? finalDuration : sourceDuration;

            const audioMeta = {
                nome: rawName,
                tamanhoMB: +(editedBlob.size / 1024 / 1024).toFixed(2),
                duracaoSegundos: +effectiveDuration.toFixed(2),
                codec: mime.includes('wav') ? 'PCM' : mime.includes('mp3') || mime.includes('mpeg') ? 'MP3' : 'opus',
                sampleRate: 44100,
            };

            const response = await fetch(`${URL_API_TESTE}/projetos`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    titulo,
                    genero,
                    bpm: Number(bpm),
                    escala: escala || undefined,
                    descricao: descricao || undefined,
                    audio_guia: fileUrl,
                    audio_metadata: audioMeta,
                }),
            });

            if (response.ok) {
                const data = await response.json();
                const projetoId = data.projeto?.id || data.id;
                navigate(`/studio/${projetoId}`);
            } else {
                const data = await response.json();
                setSubmitError(data.mensagem || 'Erro ao criar projeto.');
            }
        } catch (error) {
            setSubmitError(error instanceof Error ? error.message : 'Erro desconhecido');
        } finally {
            setLoading(false);
        }
    };

    const steps: { key: Step; label: string; icon: React.ReactNode }[] = [
        { key: 'record', label: 'Áudio Guia', icon: <Mic size={16} /> },
        { key: 'edit', label: 'Editar', icon: <Scissors size={16} /> },
        { key: 'publish', label: 'Publicar', icon: <Send size={16} /> },
    ];

    const stepIndex = steps.findIndex(s => s.key === currentStep);

    return (
        <div className="novo-studio-page">
            <SEOHead
                title="Criar Projeto - Gravar ou Enviar Guia"
                description="Grave pelo microfone ou envie seu áudio guia, edite e publique seu projeto musical na AMOTIF."
                url="/novo-studio"
            />

            <header className="user-header">
                <h1>Criar Projeto</h1>
                <p>Grave sua ideia agora ou envie uma guia pronta do seu computador para colaborar</p>
            </header>

            <div className="studio-stepper" role="list" aria-label="Etapas de criação">
                {steps.map((step, i) => {
                    const completed = i < stepIndex;
                    return (
                        <div key={step.key} className="stepper-item" role="listitem">
                            <button
                                type="button"
                                disabled={!completed}
                                onClick={() => completed && setCurrentStep(step.key)}
                                className={`step ${currentStep === step.key ? 'active' : ''} ${completed ? 'completed' : ''}`}
                            >
                                <span className="step-number">
                                    {completed ? <Check size={14} /> : i + 1}
                                </span>
                                <span>{step.label}</span>
                            </button>
                            {i < steps.length - 1 && (
                                <div className={`step-connector ${completed ? 'completed' : ''}`} aria-hidden="true"></div>
                            )}
                        </div>
                    );
                })}
            </div>

            {currentStep === 'record' && (
                <>
                    <div className="source-mode-tabs" role="tablist" aria-label="Origem do áudio guia">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={sourceMode === 'mic'}
                            className={`source-mode-btn ${sourceMode === 'mic' ? 'active' : ''}`}
                            onClick={() => setSourceMode('mic')}
                        >
                            <Mic size={16} /> Gravar pelo microfone
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={sourceMode === 'upload'}
                            className={`source-mode-btn ${sourceMode === 'upload' ? 'active' : ''}`}
                            onClick={() => setSourceMode('upload')}
                        >
                            <Upload size={16} /> Enviar arquivo de áudio
                        </button>
                    </div>

                    {sourceMode === 'mic' ? (
                        <AudioRecorder
                            onRecordingComplete={handleRecordingComplete}
                            bpm={bpm}
                            onBpmChange={setBpm}
                        />
                    ) : (
                        <div className="recording-area">
                            <label className="file-drop-area" style={{ minHeight: '180px' }}>
                                <Upload size={32} style={{ color: 'var(--verde-musgo)', marginBottom: '0.5rem' }} />
                                <span className="file-msg" style={{ fontSize: 'var(--text-base)', fontWeight: 600, color: 'var(--texto)' }}>
                                    {uploadAnalyzing
                                        ? 'Lendo e validando áudio...'
                                        : uploadedFileName
                                            ? `Arquivo pronto: ${uploadedFileName}`
                                            : 'Clique para escolher um arquivo de áudio (MP3, WAV, FLAC, OGG, WebM)'}
                                </span>
                                <small style={{ color: 'var(--texto-secundario)', marginTop: '0.25rem' }}>
                                    Duração máxima de 5 minutos · detecção automática de BPM
                                </small>
                                {uploadAnalyzing && <span className="analyzing-badge">Analisando áudio...</span>}
                                {uploadError && <span className="error-badge" role="alert">{uploadError}</span>}
                                {uploadedFileName && sourceDuration > 0 && (
                                    <span className="meta-badge">
                                        {uploadedFileName} · {formatarTempo(sourceDuration)} ({sourceDuration.toFixed(1)}s)
                                    </span>
                                )}
                                <input
                                    type="file"
                                    accept="audio/*"
                                    className="modal-file-input"
                                    onChange={e => handleFileUpload(e.target.files?.[0])}
                                />
                            </label>
                        </div>
                    )}

                    {recordedBlob && (
                        <div className="step-actions">
                            <button
                                type="button"
                                className="btn-cancel"
                                onClick={skipEditAndGoToPublish}
                            >
                                Pular edição <ArrowRight size={15} style={{ verticalAlign: 'middle' }} />
                            </button>
                            <button
                                type="button"
                                className="btn-confirm"
                                onClick={() => setCurrentStep('edit')}
                            >
                                <Scissors size={16} />
                                Cortar / Editar Áudio
                            </button>
                        </div>
                    )}
                </>
            )}

            {currentStep === 'edit' && recordedBlob && (
                <AudioEditor
                    audioBlob={recordedBlob}
                    audioDuration={sourceDuration}
                    onEdited={handleEditComplete}
                    onBack={() => setCurrentStep('record')}
                />
            )}

            {currentStep === 'publish' && (
                <div className="publish-area">
                    <div className="publish-audio-summary">
                        <div className="publish-audio-icon">
                            <Music size={24} />
                        </div>
                        <div className="publish-audio-info">
                            <h4>{uploadedFileName || 'Áudio guia pronto para publicar'}</h4>
                            <p>Duração final: <strong>{formatarTempo(finalDuration || sourceDuration)}</strong> ({Math.round(finalDuration || sourceDuration)}s)</p>
                            {previewSummaryUrl && (
                                <audio controls src={previewSummaryUrl} style={{ marginTop: '0.5rem', height: '36px' }} />
                            )}
                        </div>
                    </div>

                    {submitError && <div className="form-error" role="alert">{submitError}</div>}

                    <form onSubmit={handlePublish}>
                        <div className="form-group">
                            <label htmlFor="ns-titulo">Título do Projeto</label>
                            <input
                                id="ns-titulo"
                                type="text"
                                required
                                placeholder="Ex: Melodia de Outono"
                                value={titulo}
                                onChange={e => setTitulo(e.target.value)}
                            />
                        </div>

                        <div className="form-row">
                            <div className="form-group flex-1">
                                <label htmlFor="ns-genero">Gênero Musical</label>
                                <select
                                    id="ns-genero"
                                    className="custom-select"
                                    value={genero}
                                    onChange={e => setGenero(e.target.value)}
                                >
                                    {GENEROS_OPCOES.map(g => (
                                        <option key={g.value} value={g.value}>{g.label}</option>
                                    ))}
                                </select>
                            </div>

                            <div className="form-group flex-1">
                                <label htmlFor="ns-bpm">
                                    BPM
                                    {detectandoBpm && (
                                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginLeft: 8, fontSize: 'var(--text-xs)', color: 'var(--texto-secundario)', fontWeight: 400 }}>
                                            <Loader2 size={12} className="spin" />
                                            Detectando...
                                        </span>
                                    )}
                                    {!detectandoBpm && bpm !== 120 && (
                                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--sucesso-texto)', fontWeight: 400, marginLeft: 8 }}>
                                            Auto-detectado
                                        </span>
                                    )}
                                </label>
                                <input
                                    id="ns-bpm"
                                    type="number"
                                    min={40}
                                    max={300}
                                    value={bpm}
                                    onChange={e => setBpm(Number(e.target.value))}
                                />
                            </div>
                        </div>

                        <div className="form-group">
                            <label htmlFor="ns-escala">Escala / Tonalidade (Opcional)</label>
                            <input
                                id="ns-escala"
                                type="text"
                                placeholder="Ex: Am, C# Maior, Sol Menor"
                                value={escala}
                                onChange={e => setEscala(e.target.value)}
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="ns-descricao">Descrição e instrumentos procurados</label>
                            <textarea
                                id="ns-descricao"
                                className="modal-textarea"
                                value={descricao}
                                rows={3}
                                placeholder="Conte sobre a referência da música e quais instrumentos você gostaria que somassem..."
                                onChange={e => setDescricao(e.target.value)}
                            />
                        </div>

                        <div className="modal-actions">
                            <button
                                type="button"
                                className="btn-cancel"
                                onClick={() => setCurrentStep('edit')}
                                disabled={loading}
                            >
                                Voltar para Edição
                            </button>
                            <button
                                type="submit"
                                className="btn-confirm"
                                disabled={loading}
                            >
                                {loading ? 'Publicando...' : 'Publicar Projeto'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

export { NovoStudio };
