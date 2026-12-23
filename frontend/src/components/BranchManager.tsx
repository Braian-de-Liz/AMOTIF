import { useState, useEffect, useRef } from 'react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { GitBranch, GitMerge, Loader2, X, ArrowRight } from 'lucide-react';
import { fetchBranches, mergeBranch, deleteBranch } from '../utility/branchApi';
import type { LayerBranch } from '../types/project';
import { useFeedback } from '../contexts/FeedbackContext';

interface BranchManagerProps {
    layerId: string
    isOpen: boolean
    onClose: () => void
    onMerge?: () => void
    currentVersionId?: string
}

function BranchManager({ layerId, isOpen, onClose, onMerge, currentVersionId }: BranchManagerProps) {
    const [branches, setBranches] = useState<LayerBranch[]>([]);
    const [loading, setLoading] = useState(true);
    const [merging, setMerging] = useState<string | null>(null);
    const [deleting, setDeleting] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const dialogRef = useRef<HTMLDivElement | null>(null);
    const feedback = useFeedback();

    useEffect(() => {
        if (!isOpen || !layerId) return;

        async function loadBranches() {
            setLoading(true);
            try {
                const data = await fetchBranches(layerId);
                setBranches(data);
            } catch (err) {
                setError(err instanceof Error ? err.message : 'Erro ao carregar branches');
            } finally {
                setLoading(false);
            }
        }

        loadBranches();
    }, [isOpen, layerId]);

    const handleMerge = async (branch: LayerBranch) => {
        const ok = await feedback.confirm({
            title: 'Aplicar variação à trilha principal',
            message: `Tornar "${branch.nome}" a nova versão principal desta faixa? O histórico anterior continuará salvo.`,
            confirmLabel: 'Aplicar variação',
        });
        if (!ok) return;

        setMerging(branch.id);
        setError(null);
        try {
            await mergeBranch(layerId, branch.id, `Aplicada variação '${branch.nome}'`);
            onMerge?.();
            onClose();
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao aplicar variação');
        } finally {
            setMerging(null);
        }
    };

    const handleDelete = async (branch: LayerBranch) => {
        if (branch.isMain) return;
        const ok = await feedback.confirm({
            title: 'Excluir variação',
            message: `Excluir a variação "${branch.nome}"?`,
            confirmLabel: 'Excluir',
            danger: true,
        });
        if (!ok) return;

        setDeleting(branch.id);
        try {
            await deleteBranch(layerId, branch.id);
            setBranches(prev => prev.filter(b => b.id !== branch.id));
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao excluir variação');
        } finally {
            setDeleting(null);
        }
    };

    const currentBranch = branches.find(b => b.headVersion.id === currentVersionId) || branches.find(b => b.isMain);

    useFocusTrap(dialogRef, isOpen, onClose);

    if (!isOpen) return null;

    return (
        <div className="branch-manager-overlay" onClick={onClose} role="presentation">
            <div
                className="branch-manager"
                onClick={e => e.stopPropagation()}
                role="dialog"
                aria-modal="true"
                aria-labelledby="branch-manager-title"
                tabIndex={-1}
                ref={dialogRef}
            >
                <div className="branch-manager-header">
                    <h3 id="branch-manager-title"><GitBranch size={18} /> Variações da Faixa</h3>
                    <button className="btn-icon" onClick={onClose} aria-label="Fechar">
                        <X size={18} />
                    </button>
                </div>

                <div className="branch-manager-content">
                    {loading ? (
                        <div className="branch-loading">
                            <Loader2 size={24} className="spin" />
                            <span>Carregando...</span>
                        </div>
                    ) : branches.length === 0 ? (
                        <p className="branch-empty">Nenhuma variação encontrada.</p>
                    ) : (
                        <div className="branch-list">
                            {branches.map((branch) => (
                                <div key={branch.id} className={`branch-manager-item ${branch.id === currentBranch?.id ? 'active' : ''} ${branch.isMain ? 'main' : ''}`}>
                                    <div className="branch-manager-header-row">
                                        <div className="branch-manager-name">
                                            {branch.isMain && (
                                                <span className="main-badge">Principal</span>
                                            )}
                                            <span className={branch.id === currentBranch?.id ? 'current' : ''}>{branch.isMain && branch.nome === 'main' ? 'Trilha principal' : branch.nome}</span>
                                            {branch.id === currentBranch?.id && <span className="current-badge">ativa</span>}
                                        </div>
                                    </div>

                                    <div className="branch-manager-meta">
                                        <div className="branch-version-info">
                                            <span><strong>Take atual:</strong> v{branch.headVersion.versionNumber}</span>
                                            <ArrowRight size={14} />
                                            <span><strong>Origem:</strong> v{branch.baseVersion.versionNumber}</span>
                                        </div>
                                        <div className="branch-author">por {branch.createdBy.nome_completo}</div>
                                    </div>

                                    {!branch.isMain && (
                                        <div className="branch-manager-actions">
                                            <button
                                                className={`btn-merge ${merging === branch.id ? 'loading' : ''}`}
                                                onClick={() => handleMerge(branch)}
                                                disabled={merging === branch.id}
                                            >
                                                {merging === branch.id ? (
                                                    <Loader2 size={14} className="spin" />
                                                ) : (
                                                    <>
                                                        <GitMerge size={14} />
                                                        Tornar principal
                                                    </>
                                                )}
                                            </button>
                                            <button
                                                className="btn-delete"
                                                onClick={() => handleDelete(branch)}
                                                disabled={deleting === branch.id}
                                            >
                                                {deleting === branch.id ? <Loader2 size={14} className="spin" /> : 'Excluir'}
                                            </button>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}

                    {error && <div className="branch-error">{error}</div>}
                </div>
            </div>
        </div>
    );
}

export { BranchManager };