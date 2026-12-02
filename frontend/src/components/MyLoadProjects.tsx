import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useUserData } from '../contexts/UserDataContext';
import { ProjectCard } from './project_Card';
import { WaveArt } from './WaveArt';
import { previewPlayer } from '../utility/previewPlayer';
import type { Project } from '../types';
import '../styles/Shared.css';

function MyProjectsList() {
    const navigate = useNavigate();
    const { usuario } = useUserData();
    const usuarioId = usuario?.id || '';
    const { data, loading, error } = useApi<{ projetos: Project[] }>(
        `/projetos/${usuarioId}/get`,
        { immediate: !!usuarioId }
    );

    useEffect(() => () => previewPlayer.stop(), []);

    if (loading) return <div className="loading-txt">Sintonizando sua estante musical...</div>;
    if (error) return <div className="error-msg">{error}</div>;

    const projetos = data?.projetos || [];

    if (projetos.length === 0) {
        return (
            <div className="feed-empty" style={{ marginTop: '1.5rem' }}>
                <WaveArt bars={36} />
                <h3>Você ainda não tem projetos</h3>
                <p>Grave uma ideia pelo microfone ou envie um áudio guia para começar a colaborar.</p>
                <div className="feed-empty-actions">
                    <button type="button" className="feed-cta-button" onClick={() => navigate('/novo-studio')}>
                        Criar meu primeiro projeto
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="feed-grid" style={{ marginTop: '1.5rem' }}>
            {projetos.map(proj => (
                <ProjectCard key={proj.id} proj={proj} />
            ))}
        </div>
    );
}

export { MyProjectsList };
