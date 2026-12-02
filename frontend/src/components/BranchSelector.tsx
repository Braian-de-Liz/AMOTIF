import { useState, useEffect, useRef } from 'react';
import { GitBranch, Plus, ChevronDown, Loader2 } from 'lucide-react';
import { fetchBranches, switchBranch, createBranch, deleteBranch } from '../utility/branchApi';
import type { LayerBranch } from '../types/project';
import { useFeedback } from '../contexts/FeedbackContext';

interface BranchSelectorProps {
    layerId: string
    currentVersionId?: string
    onSwitch?: () => void
    disabled?: boolean
}

function BranchSelector({ layerId, currentVersionId, onSwitch, disabled }: BranchSelectorProps) {
    const [branches, setBranches] = useState<LayerBranch[]>([]);
    const [loading, setLoading] = useState(true);
    const [open, setOpen] = useState(false);
    const [showCreateForm, setShowCreateForm] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [newBranchName, setNewBranchName] = useState('');
    const [baseVersionId, setBaseVersionId] = useState('');
    const [error, setError] = useState<string | null>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);
    const feedback = useFeedback();

    useEffect(() => {
        loadBranches();
    }, [layerId]);

    useEffect(() => {
        function handleClickOutside(e: MouseEvent) {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (!open) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOpen(false);
        };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open]);

    const loadBranches = async () => {
        setLoading(true);
        try {
            const data = await fetchBranches(layerId);
            setBranches(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao carregar variações');
        } finally {
            setLoading(false);
        }
    };

    const handleSwitch = async (branch: LayerBranch) => {
        if (disabled) return;
        try {
            await switchBranch(layerId, branch.id);
            onSwitch?.();
            setOpen(false);
            feedback.success(`Alternado para a variação "${branch.isMain ? 'Principal' : branch.nome}".`);
        } catch (err) {
            feedback.error(err instanceof Error ? err.message : 'Erro ao alternar variação');
        }
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newBranchName.trim() || !baseVersionId) return;

        setSubmitting(true);
        setError(null);
        try {
            await createBranch(layerId, newBranchName.trim(), baseVersionId);
            setNewBranchName('');
            setBaseVersionId('');
            setShowCreateForm(false);
            await loadBranches();
            feedback.success('Nova variação criada.');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao criar variação');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDelete = async (branch: LayerBranch, e: React.MouseEvent) => {
        e.stopPropagation();
        if (branch.isMain) return;
        const ok = await feedback.confirm({
            title: 'Excluir variação',
            message: `Excluir a variação "${branch.nome}"?`,
            confirmLabel: 'Excluir',
            danger: true,
        });
        if (!ok) return;

        try {
            await deleteBranch(layerId, branch.id);
            await loadBranches();
            feedback.info(`Variação "${branch.nome}" excluída.`);
        } catch (err) {
            feedback.error(err instanceof Error ? err.message : 'Erro ao excluir variação');
        }
    };

    const currentBranch = branches.find(b => b.headVersion.id === currentVersionId) || branches.find(b => b.isMain);
    const mainBranch = branches.find(b => b.isMain);
    const displayBranchLabel = (b?: LayerBranch) => {
        if (!b) return 'Principal';
        return b.isMain && b.nome === 'main' ? 'Principal' : b.nome;
    };

    if (loading) {
        return (
            <div className="branch-selector-loading" title="Carregando variações">
                <Loader2 size={16} className="spin" />
            </div>
        );
    }

    return (
        <div className="branch-selector" ref={dropdownRef}>
            <button
                type="button"
                className="branch-selector-trigger"
                onClick={() => !disabled && setOpen(!open)}
                disabled={disabled}
                aria-expanded={open}
                title={disabled ? 'Apenas colaboradores podem alternar variações' : 'Alternar ou criar variações (takes alternativos)'}
            >
                <GitBranch size={16} />
                <span>{displayBranchLabel(currentBranch || mainBranch)}</span>
                <ChevronDown size={14} />
            </button>

            {open && (
                <div className="branch-dropdown">
                    <div className="branch-dropdown-header">
                        <strong>Variações (Takes)</strong>
                        <button
                            type="button"
                            className="btn-create-branch"
                            onClick={(e) => {
                                e.stopPropagation();
                                setError(null);
                                setShowCreateForm(prev => {
                                    const next = !prev;
                                    if (next && !baseVersionId) {
                                        const defaultBase = currentBranch?.headVersion.id || mainBranch?.headVersion.id || '';
                                        setBaseVersionId(defaultBase);
                                    }
                                    return next;
                                });
                            }}
                        >
                            <Plus size={14} /> Nova
                        </button>
                    </div>

                    {showCreateForm && (
                        <form onSubmit={handleCreate} className="branch-create-form">
                            <input
                                type="text"
                                value={newBranchName}
                                onChange={(e) => setNewBranchName(e.target.value)}
                                placeholder="Nome (ex: solo-acustico, arranjo-2)"
                                maxLength={50}
                                autoFocus
                                className="branch-name-input"
                                aria-label="Nome da variação"
                            />
                            <select
                                value={baseVersionId}
                                onChange={(e) => setBaseVersionId(e.target.value)}
                                className="branch-base-select"
                                aria-label="Partir do take"
                                required
                            >
                                <option value="">Partir do take...</option>
                                {branches.flatMap(b => [
                                    { id: b.headVersion.id, label: `${displayBranchLabel(b)} (Take v${b.headVersion.versionNumber})` },
                                    { id: b.baseVersion.id, label: `${displayBranchLabel(b)} inicial (Take v${b.baseVersion.versionNumber})` }
                                ]).filter((v, i, arr) => arr.findIndex(x => x.id === v.id) === i).map(v => (
                                    <option key={v.id} value={v.id}>{v.label}</option>
                                ))}
                            </select>
                            <div className="branch-create-actions">
                                <button type="button" className="btn-cancel" onClick={() => { setShowCreateForm(false); setNewBranchName(''); setBaseVersionId(''); }}>Cancelar</button>
                                <button type="submit" className="btn-confirm" disabled={submitting || !newBranchName.trim() || !baseVersionId}>
                                    {submitting ? <Loader2 size={14} className="spin" /> : 'Criar'}
                                </button>
                            </div>
                        </form>
                    )}

                    <ul className="branch-list">
                        {branches.map(branch => (
                            <li key={branch.id} className={`branch-item ${branch.id === currentBranch?.id ? 'active' : ''} ${branch.isMain ? 'main' : ''}`}>
                                <div className="branch-info">
                                    <span className={`branch-name ${branch.isMain ? 'main-badge' : ''}`}>
                                        {branch.isMain && <span className="main-label">Principal</span>}
                                        {branch.isMain && branch.nome === 'main' ? '' : branch.nome}
                                    </span>
                                    <span className="branch-versions">
                                        Atual: v{branch.headVersion.versionNumber} · Origem: v{branch.baseVersion.versionNumber}
                                    </span>
                                </div>
                                <div className="branch-actions">
                                    {!branch.isMain && (
                                        <button
                                            type="button"
                                            className="btn-delete-branch"
                                            onClick={(e) => handleDelete(branch, e)}
                                            title="Excluir variação"
                                            aria-label={`Excluir variação ${branch.nome}`}
                                        >
                                            ✕
                                        </button>
                                    )}
                                </div>
                                {branch.headVersion.id !== currentVersionId && (
                                    <button
                                        type="button"
                                        className="btn-switch-branch"
                                        onClick={() => handleSwitch(branch)}
                                        disabled={disabled}
                                    >
                                        Ouvir / Usar esta
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>

                    {error && <div className="branch-error">{error}</div>}
                </div>
            )}
        </div>
    );
}

export { BranchSelector };
