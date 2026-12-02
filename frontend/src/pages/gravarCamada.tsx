import { useState, useCallback, useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Mic, Scissors, Send, Check, Music, ArrowLeft, ArrowRight } from 'lucide-react';
import { AudioRecorder } from '../components/AudioRecorder';
import { AudioEditor } from '../components/AudioEditor';
import { URL_API_TESTE } from '../utility/url_apis';
import { uploadAudioFile } from '../utility/uploadAudio';
import { createLayerSchema } from '../schemas/createLayerSchema';
import { formatZodErrors } from '../utility/validationHelpers';
import { INSTRUMENTOS_SUGERIDOS } from '../utility/generos';
import { formatarTempo } from '../components/ComentariosCamada';
import { SEOHead } from '../components/SEOHead';
import '../styles/NovoStudio.css';

type Step = 'record' | 'edit' | 'publish';

interface ProjetoGuiaResumo {
    titulo: string
    bpm?: number
    escala?: string | null
    audio_guia?: string | null
}

function GravarCamada() {
    const { id } = useParams<{ id: string }>();
    const navigate = useNavigate();
    const [currentStep, setCurrentStep] = useState<Step>('record');
    const [recordedBlob, setRecordedBlob] = useState<Blob | null>(null);
    const [sourceDuration, setSourceDuration] = useState(0);
    const [editedBlob, setEditedBlob] = useState<Blob | null>(null);
    const [finalDuration, setFinalDuration] = useState(0);

    const [nomeTrilha, setNomeTrilha] = useState('');
    const [instrumentoTag, setInstrumentoTag] = useState('');
    const [tag, setTag] = useState('');
    const [loading, setLoading] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [projeto, setProjeto] = useState<ProjetoGuiaResumo | null>(null);

    const previewSummaryUrl = useMemo(() => {
        if (!editedBlob) return null;
        return URL.createObjectURL(editedBlob);
    }, [editedBlob]);

    useEffect(() => {
        return () => {
            if (previewSummaryUrl) URL.revokeObjectURL(previewSummaryUrl);
        };
    }, [previewSummaryUrl]);

    useEffect(() => {
        if (!id) return;
        let cancelled = false;
        fetch(`${URL_API_TESTE}/projetos/${id}`, { credentials: 'include' })
            .then(res => (res.ok ? res.json() : null))
            .then(data => {
                const p = data?.projeto || data;
                if (!cancelled && p?.titulo) {
                    setProjeto({
                        titulo: p.titulo,
                        bpm: p.bpm,
                        escala: p.escala,
                        audio_guia: p.audio_guia,
                    });
                }
            })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [id]);

    const handleRecordingComplete = useCallback((blob: Blob, duration: number) => {
        setRecordedBlob(blob);
        setSourceDuration(duration);
        setFinalDuration(duration);
    }, []);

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

    const voltarAoStudio = () => navigate(`/studio/${id}`);

    const handleSelectInstrumentChip = (inst: string) => {
        setInstrumentoTag(inst);
        if (!nomeTrilha.trim()) {
            setNomeTrilha(inst);
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitError(null);

        if (!editedBlob) {
            setSubmitError('Nenhum áudio para enviar.');
            return;
        }

        const validate = createLayerSchema.safeParse({
            nome_trilha: nomeTrilha,
            instrumento_tag: instrumentoTag,
            tag: tag || undefined,
        });
        if (!validate.success) {
            setSubmitError(formatZodErrors(validate.error));
            return;
        }

        setLoading(true);
        try {
            const ext = editedBlob.type.includes('wav') ? '.wav' : '.webm';
            const file = new File([editedBlob], `camada_${Date.now()}${ext}`, { type: editedBlob.type });
            const fileUrl = await uploadAudioFile(file);

            const response = await fetch(`${URL_API_TESTE}/layer/${id}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({
                    nome_trilha: nomeTrilha,
                    audio_url: fileUrl,
                    instrumento_tag: instrumentoTag,
                    tag: tag || undefined,
                }),
            });

            if (response.ok) {
                voltarAoStudio();
            } else {
                const data = await response.json().catch(() => ({}));
                setSubmitError(data.mensagem || 'Erro ao criar camada.');
            }
        } catch (error) {
            setSubmitError(error instanceof Error ? error.message : 'Erro desconhecido');
        } finally {
            setLoading(false);
        }
    };

    const steps: { key: Step; label: string; icon: React.ReactNode }[] = [
        { key: 'record', label: 'Gravar', icon: <Mic size={16} /> },
        { key: 'edit', label: 'Editar', icon: <Scissors size={16} /> },
        { key: 'publish', label: 'Enviar', icon: <Send size={16} /> },
    ];
    const stepIndex = steps.findIndex(s => s.key === currentStep);

    return (
        <div className="novo-studio-page">
            <SEOHead
                title={projeto ? `Gravar camada: ${projeto.titulo}` : 'Gravar Camada'}
                description="Grave ouvindo a guia nos fones, edite e envie uma nova camada para o projeto."
                url={`/studio/${id}/gravar`}
            />

            <header className="user-header">
                <h1>Gravar Camada</h1>
                <p>Ouça a guia nos fones enquanto toca, ajuste o corte e envie sua trilha para o projeto</p>
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', marginTop: '0.75rem' }}>
                    <Link to={`/studio/${id}`} className="gravar-projeto-link" style={{ marginTop: 0 }} title="Voltar ao estúdio do projeto">
                        <ArrowLeft size={14} />
                        <span>Projeto:</span>
                        <strong>{projeto ? projeto.titulo : 'carregando…'}</strong>
                    </Link>
                    {projeto?.bpm ? <span className="badge-bpm">{projeto.bpm} BPM</span> : null}
                    {projeto?.escala ? <span className="badge-bpm">Tom: {projeto.escala}</span> : null}
                </div>
            </header>

            <div className="studio-stepper" role="list" aria-label="Etapas de gravação">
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
                    <AudioRecorder
                        onRecordingComplete={handleRecordingComplete}
                        bpm={projeto?.bpm ?? 120}
                        backingTrack={{
                            url: projeto?.audio_guia,
                            title: projeto?.titulo,
                        }}
                    />
                    <div className="step-actions">
                        <button type="button" className="btn-cancel" onClick={voltarAoStudio}>
                            Cancelar
                        </button>
                        {recordedBlob && (
                            <>
                                <button type="button" className="btn-cancel" onClick={skipEditAndGoToPublish}>
                                    Pular edição <ArrowRight size={15} style={{ verticalAlign: 'middle' }} />
                                </button>
                                <button type="button" className="btn-confirm" onClick={() => setCurrentStep('edit')}>
                                    <Scissors size={16} />
                                    Cortar / Editar Áudio
                                </button>
                            </>
                        )}
                    </div>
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
                            <h4>Take pronto para enviar</h4>
                            <p>
                                Duração final: <strong>{formatarTempo(finalDuration || sourceDuration)}</strong> ({Math.round(finalDuration || sourceDuration)}s)
                                {projeto ? <> · destino: <strong>{projeto.titulo}</strong></> : null}
                            </p>
                            {previewSummaryUrl && (
                                <audio controls src={previewSummaryUrl} style={{ marginTop: '0.5rem', height: '36px' }} />
                            )}
                        </div>
                    </div>

                    {submitError && <div className="form-error" role="alert">{submitError}</div>}

                    <form onSubmit={handleSubmit}>
                        <div className="form-group">
                            <label htmlFor="gc-instrumento">Instrumento</label>
                            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.5rem' }}>
                                {INSTRUMENTOS_SUGERIDOS.map(inst => (
                                    <button
                                        key={inst}
                                        type="button"
                                        onClick={() => handleSelectInstrumentChip(inst)}
                                        style={{
                                            padding: '0.25rem 0.6rem',
                                            borderRadius: 'var(--radius-full)',
                                            fontSize: 'var(--text-xs)',
                                            fontWeight: 600,
                                            border: '1px solid var(--borda)',
                                            background: instrumentoTag.toLowerCase() === inst.toLowerCase() ? 'var(--verde-musgo)' : 'var(--fundo)',
                                            color: instrumentoTag.toLowerCase() === inst.toLowerCase() ? 'var(--branco)' : 'var(--texto-secundario)',
                                        }}
                                    >
                                        {inst}
                                    </button>
                                ))}
                            </div>
                            <input
                                id="gc-instrumento"
                                type="text"
                                required
                                placeholder="Ex: Baixo, Guitarra, Bateria..."
                                value={instrumentoTag}
                                onChange={e => setInstrumentoTag(e.target.value)}
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="gc-nome">Nome da Trilha</label>
                            <input
                                id="gc-nome"
                                type="text"
                                required
                                placeholder="Ex: Baixo Fretless - Verso e Refrão"
                                value={nomeTrilha}
                                onChange={e => setNomeTrilha(e.target.value)}
                            />
                        </div>

                        <div className="form-group">
                            <label htmlFor="gc-tag">Identificação do Take (opcional)</label>
                            <input
                                id="gc-tag"
                                type="text"
                                maxLength={50}
                                placeholder="Ex: take-1, com-palheta, pré-mix"
                                value={tag}
                                onChange={e => setTag(e.target.value)}
                            />
                        </div>

                        <div className="modal-actions">
                            <button type="button" className="btn-cancel" onClick={() => setCurrentStep('edit')} disabled={loading}>
                                Voltar para Edição
                            </button>
                            <button type="submit" className="btn-confirm" disabled={loading}>
                                {loading ? 'Enviando...' : projeto ? `Enviar para ${projeto.titulo}` : 'Enviar Camada'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}

export { GravarCamada };
