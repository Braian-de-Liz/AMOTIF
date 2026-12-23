import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { Bookmark, Compass } from 'lucide-react';
import { ProjectCard } from '../components/project_Card';
import { WaveArt } from '../components/WaveArt';
import { previewPlayer } from '../utility/previewPlayer';
import { useFeedback } from '../contexts/FeedbackContext';
import type { Project } from '../types';
import '../styles/User.css';
import { SEOHead } from '../components/SEOHead';

function FavoritesPage() {
    const feedback = useFeedback();
    const { data, loading, error } = useApi<{ favoritos: Project[] }>(
        `/projetos/favoritos`,
        { immediate: true }
    );
    const [removedIds, setRemovedIds] = useState<Set<string>>(() => new Set());

    useEffect(() => () => previewPlayer.stop(), []);

    if (loading) return <div className="loading-txt">Carregando favoritos...</div>;

    const favoritos = (data?.favoritos || []).filter(fav => !removedIds.has(fav.id));

    const handleFavoriteChange = (projectId: string, favorited: boolean) => {
        if (!favorited) {
            setRemovedIds(prev => {
                const next = new Set(prev);
                next.add(projectId);
                return next;
            });
            feedback.info('Projeto removido dos favoritos.');
        }
    };

    return (
        <div className="favorites-page">
            <SEOHead
                title="Favoritos"
                description="Acesse seus projetos musicais favoritos salvos na AMOTIF."
                url="/favoritos"
            />
            <div className="page-header">
                <h1><Bookmark size={28} className="favorite-icon" /> Favoritos</h1>
                <p>Projetos que você salvou para ouvir e colaborar</p>
            </div>

            <div className="favorites-content">
                {error && <div className="error-msg">{error}</div>}

                {favoritos.length === 0 ? (
                    <div className="feed-empty">
                        <WaveArt bars={36} />
                        <h3>Nenhum favorito ainda</h3>
                        <p>Explore projetos da comunidade e salve suas referências favoritas aqui.</p>
                        <div className="feed-empty-actions">
                            <Link to="/home" className="feed-cta-button" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}>
                                <Compass size={16} /> Explorar projetos
                            </Link>
                        </div>
                    </div>
                ) : (
                    <div className="feed-grid">
                        {favoritos.map(fav => (
                            <ProjectCard
                                key={fav.id}
                                proj={{ ...fav, userHasFavorited: true }}
                                onFavoriteChange={handleFavoriteChange}
                            />
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

export { FavoritesPage };
