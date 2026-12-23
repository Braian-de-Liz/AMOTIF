import { useState } from 'react';
import { useUserData } from '../contexts/UserDataContext';
import { useFeedback } from '../contexts/FeedbackContext';
import { URL_API_TESTE } from '../utility/url_apis';
import { X, Plus } from 'lucide-react';
import { instrumentSchema } from '../schemas/instrumentSchema';
import { formatZodErrors } from '../utility/validationHelpers';
import { INSTRUMENTOS_SUGERIDOS } from '../utility/generos';

function InstrumentEditor() {
    const { usuario, loading, updateUsuario } = useUserData();
    const feedback = useFeedback();
    const usuarioId = usuario?.id || '';

    const [instrumentos, setInstrumentos] = useState<string[]>([]);
    const [originalInstrumentos, setOriginalInstrumentos] = useState<string[]>([]);
    const [editing, setEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [novoInstrumento, setNovoInstrumento] = useState('');
    const [initialized, setInitialized] = useState(false);

    if (usuario && !initialized) {
        const inst = usuario.instrumentos ?? [];
        setInstrumentos(inst);
        setOriginalInstrumentos(inst);
        setInitialized(true);
    }

    function toggleSugestao(nome: string) {
        const existe = instrumentos.some(i => i.toLowerCase() === nome.toLowerCase());
        if (existe) {
            setInstrumentos(prev => prev.filter(i => i.toLowerCase() !== nome.toLowerCase()));
            setError(null);
            return;
        }
        if (instrumentos.length >= 10) {
            setError('Máximo de 10 instrumentos.');
            return;
        }
        setInstrumentos(prev => [...prev, nome]);
        setError(null);
    }

    function handleAddInstrumento() {
        const valor = novoInstrumento.trim();
        if (!valor) return;
        if (instrumentos.some(i => i.toLowerCase() === valor.toLowerCase())) {
            setError("Este instrumento já foi adicionado.");
            return;
        }
        if (instrumentos.length >= 10) {
            setError("Máximo de 10 instrumentos.");
            return;
        }
        setInstrumentos(prev => [...prev, valor]);
        setNovoInstrumento('');
        setError(null);
    }

    function handleRemoveInstrumento(index: number) {
        setInstrumentos(prev => prev.filter((_, i) => i !== index));
    }

    function handleKeyDown(e: React.KeyboardEvent) {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleAddInstrumento();
        }
    }

    async function handleSave() {
        if (!usuarioId) return;

        // Se o usuário digitou um instrumento e clicou direto em "Salvar", inclui-o sem descartar.
        let listaFinal = [...instrumentos];
        const pendente = novoInstrumento.trim();
        if (pendente && !listaFinal.some(i => i.toLowerCase() === pendente.toLowerCase())) {
            if (listaFinal.length >= 10) {
                setError('Máximo de 10 instrumentos.');
                return;
            }
            listaFinal = [...listaFinal, pendente];
        }

        const validate = instrumentSchema.safeParse({ instrumentos: listaFinal });
        if (!validate.success) {
            setError(formatZodErrors(validate.error));
            return;
        }

        setSaving(true);
        setError(null);

        try {
            const res = await fetch(`${URL_API_TESTE}/usuario/${usuarioId}/instrumentos`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json'
                },
                credentials: 'include',
                body: JSON.stringify({ instrumentos: listaFinal })
            });
            const result = await res.json();
            if (res.ok) {
                setInstrumentos(listaFinal);
                setOriginalInstrumentos([...listaFinal]);
                setNovoInstrumento('');
                updateUsuario({ instrumentos: listaFinal });
                setEditing(false);
                feedback.success('Instrumentos atualizados!');
            } else {
                setError(result.mensagem || "Erro ao salvar.");
            }
        } catch {
            setError("Erro de conexão.");
        } finally {
            setSaving(false);
        }
    }

    function handleCancel() {
        setInstrumentos([...originalInstrumentos]);
        setNovoInstrumento('');
        setEditing(false);
        setError(null);
    }

    if (loading) return <div className="loading">Carregando instrumentos...</div>;
    if (!usuario) return null;

    return (
        <div className="instrument-editor">
            {!editing ? (
                <div className="instrument-display">
                    {originalInstrumentos.length > 0 ? (
                        <div className="instrument-tags">
                            {originalInstrumentos.map((inst, i) => (
                                <span key={i} className="instrument-tag">{inst}</span>
                            ))}
                        </div>
                    ) : (
                        <p className="instrument-empty">Nenhum instrumento cadastrado. Adicione o que você toca para aparecer nas buscas!</p>
                    )}
                    <button
                        type="button"
                        className="instrument-edit-btn"
                        onClick={() => setEditing(true)}
                    >
                        Editar Instrumentos
                    </button>
                </div>
            ) : (
                <div className="instrument-edit-area">
                    <div className="instrument-quick-picks" aria-label="Sugestões rápidas de instrumentos">
                        <small style={{ display: 'block', marginBottom: '0.35rem', color: 'var(--texto-secundario)', fontSize: 'var(--text-xs)' }}>
                            Toque para marcar ou desmarcar:
                        </small>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.35rem', marginBottom: '0.75rem' }}>
                            {INSTRUMENTOS_SUGERIDOS.map(sug => {
                                const selecionado = instrumentos.some(i => i.toLowerCase() === sug.toLowerCase());
                                return (
                                    <button
                                        key={sug}
                                        type="button"
                                        onClick={() => toggleSugestao(sug)}
                                        aria-pressed={selecionado}
                                        style={{
                                            display: 'inline-flex',
                                            alignItems: 'center',
                                            gap: '0.25rem',
                                            padding: '0.25rem 0.6rem',
                                            borderRadius: 'var(--radius-full)',
                                            fontSize: 'var(--text-xs)',
                                            fontWeight: 600,
                                            border: '1px solid var(--borda)',
                                            background: selecionado ? 'var(--verde-musgo)' : 'var(--branco)',
                                            color: selecionado ? 'var(--branco)' : 'var(--texto-secundario)',
                                        }}
                                    >
                                        {selecionado ? <X size={11} /> : <Plus size={11} />}
                                        {sug}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {instrumentos.length > 0 && (
                        <div className="instrument-tags editable">
                            {instrumentos.map((inst, i) => (
                                <span key={i} className="instrument-tag removable">
                                    {inst}
                                    <button
                                        type="button"
                                        className="instrument-tag-remove"
                                        onClick={() => handleRemoveInstrumento(i)}
                                        aria-label={`Remover ${inst}`}
                                    >
                                        <X size={12} />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}

                    <div className="instrument-add-row">
                        <input
                            type="text"
                            className="instrument-input"
                            value={novoInstrumento}
                            onChange={(e) => setNovoInstrumento(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Outro instrumento (ex.: Cavaquinho, Violino)..."
                            maxLength={50}
                        />
                        <button
                            type="button"
                            className="btn-add-instrument"
                            onClick={handleAddInstrumento}
                            disabled={!novoInstrumento.trim()}
                        >
                            Adicionar
                        </button>
                    </div>

                    <div className="instrument-edit-footer">
                        <span className="instrument-count">
                            {instrumentos.length}/10 instrumentos
                        </span>
                        <div className="instrument-actions">
                            <button
                                type="button"
                                className="btn-modal-cancel"
                                onClick={handleCancel}
                                disabled={saving}
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                className="btn-modal-submit"
                                onClick={handleSave}
                                disabled={saving}
                            >
                                {saving ? "Salvando..." : "Salvar"}
                            </button>
                        </div>
                    </div>
                    {error && <p className="error-msg" role="alert">{error}</p>}
                </div>
            )}
        </div>
    );
}

export { InstrumentEditor };
