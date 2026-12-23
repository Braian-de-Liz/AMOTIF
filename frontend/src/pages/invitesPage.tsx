import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { URL_API_TESTE } from '../utility/url_apis';
import { Mail, ArrowRight } from 'lucide-react';
import type { Convite } from '../types';
import { rotuloPapel } from '../utility/papeis';
import { useFeedback } from '../contexts/FeedbackContext';
import { WaveArt } from '../components/WaveArt';
import '../styles/User.css';
import { SEOHead } from '../components/SEOHead';

function InvitesPage() {
    const navigate = useNavigate();
    const feedback = useFeedback();
    const { data, loading, error, refetch } = useApi<{ convites: Convite[] }>(
        `/convites`,
        { immediate: true }
    );

    const [accepting, setAccepting] = useState<string | null>(null);
    const [rejecting, setRejecting] = useState<string | null>(null);

    const handleAccept = async (convite: Convite) => {
        setAccepting(convite.id);
        try {
            const response = await fetch(`${URL_API_TESTE}/colaboration/${convite.projetoId}/accept`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                credentials: 'include',
                body: JSON.stringify({ token_convite: convite.token_convite })
            });

            if (response.ok) {
                feedback.success(`Convite aceito! Bem-vindo ao projeto "${convite.projetoTitulo || 'Estúdio'}".`);
                navigate(`/studio/${convite.projetoId}`);
            } else {
                const errData = await response.json().catch(() => ({}));
                feedback.error(errData.mensagem || 'Não foi possível aceitar o convite.');
            }
        } catch {
            feedback.error('Erro de conexão ao aceitar o convite.');
        } finally {
            setAccepting(null);
        }
    };

    const handleReject = async (convite: Convite) => {
        const ok = await feedback.confirm({
            title: 'Recusar convite',
            message: `Deseja recusar o convite para "${convite.projetoTitulo || 'este projeto'}"?`,
            confirmLabel: 'Recusar',
            danger: true,
        });
        if (!ok) return;

        setRejecting(convite.id);
        try {
            const response = await fetch(`${URL_API_TESTE}/colaboration/${convite.projetoId}/reject`, {
                method: 'DELETE',
                credentials: 'include'
            });

            if (response.ok) {
                feedback.info('Convite recusado.');
                refetch();
            } else {
                const errData = await response.json().catch(() => ({}));
                feedback.error(errData.mensagem || 'Não foi possível recusar o convite.');
            }
        } catch {
            feedback.error('Erro de conexão ao recusar o convite.');
        } finally {
            setRejecting(null);
        }
    };

    if (loading) return <div className="loading-txt">Carregando convites...</div>;

    const convites = data?.convites || [];

    return (
        <div className="invites-page">
            <SEOHead
                title="Convites"
                description="Gerencie seus convites para colaboração em projetos musicais na AMOTIF."
                url="/convites"
            />
            <div className="page-header">
                <h1><Mail size={28} /> Convites</h1>
                <p>Convites para colaboração em projetos musicais</p>
            </div>

            <div className="invites-content">
                {error && <div className="error-msg">{error}</div>}

                {convites.length === 0 ? (
                    <div className="feed-empty">
                        <WaveArt bars={36} />
                        <h3>Nenhum convite pendente</h3>
                        <p>Quando alguém te convidar para colaborar em um projeto, ele aparecerá aqui.</p>
                    </div>
                ) : (
                    <div className="invites-list">
                        {convites.map(convite => (
                            <div key={convite.id} className="invite-card">
                                <div className="invite-icon" aria-hidden="true">
                                    <Mail size={24} />
                                </div>
                                <div className="invite-details">
                                    <h3>{convite.projetoTitulo || 'Convite para Colaboração'}</h3>
                                    <p className="invite-project">
                                        Projeto:{' '}
                                        <Link to={`/studio/${convite.projetoId}`} style={{ fontWeight: 600, color: 'var(--verde-musgo)' }}>
                                            {convite.projetoTitulo ? `Abrir "${convite.projetoTitulo}"` : 'Ver projeto'} <ArrowRight size={13} style={{ verticalAlign: 'middle' }} />
                                        </Link>
                                    </p>
                                    <p className="invite-role">
                                        Função: <strong>{convite.cargo}</strong>
                                        {convite.papel ? <> · <span className={`papel-badge papel-${convite.papel.toLowerCase()}`}>{rotuloPapel(convite.papel)}</span></> : null}
                                    </p>
                                    {convite.mensagem && (
                                        <p className="invite-message">"{convite.mensagem}"</p>
                                    )}
                                    <div className="invite-meta">
                                        <span>
                                            Enviado por:{' '}
                                            {convite.remetenteId ? (
                                                <Link to={`/usuario/${convite.remetenteId}`}>{convite.remetenteNome || 'Músico'}</Link>
                                            ) : (
                                                convite.remetenteNome || 'Desconhecido'
                                            )}
                                        </span>
                                        <span>•</span>
                                        <span>Expira em {new Date(convite.expira_em).toLocaleDateString('pt-BR')}</span>
                                    </div>
                                </div>
                                <div className="invite-actions">
                                    <button
                                        type="button"
                                        className="btn-accept"
                                        onClick={() => handleAccept(convite)}
                                        disabled={accepting === convite.id || rejecting === convite.id}
                                    >
                                        {accepting === convite.id ? 'Aceitando...' : 'Aceitar e Entrar'}
                                    </button>
                                    <button
                                        type="button"
                                        className="btn-reject"
                                        onClick={() => handleReject(convite)}
                                        disabled={accepting === convite.id || rejecting === convite.id}
                                    >
                                        {rejecting === convite.id ? 'Recusando...' : 'Recusar'}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export { InvitesPage };
