import { useState } from 'react';
import { useApi } from '../hooks/useApi';
import { URL_API_TESTE } from '../utility/url_apis';
import { Send, MessageCircle, Trash2 } from 'lucide-react';
import { useUserData } from '../contexts/UserDataContext';
import { useFeedback } from '../contexts/FeedbackContext';
import type { MuralPost } from '../types';

interface StudioMuralProps {
    projetoId: string | undefined
    isOwner: boolean
}

function StudioMural({ projetoId, isOwner }: StudioMuralProps) {
    const { data, loading, error, refetch } = useApi<{ mural: MuralPost[] }>(
        `/mural/${projetoId}`,
        { immediate: !!projetoId }
    );

    const { usuario } = useUserData();
    const feedback = useFeedback();
    const currentUserId = usuario?.id || '';
    const [newPost, setNewPost] = useState('');
    const [posting, setPosting] = useState(false);
    const [postError, setPostError] = useState<string | null>(null);
    const [deletingId, setDeletingId] = useState<string | null>(null);

    const handlePost = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newPost.trim()) return;

        setPosting(true);
        setPostError(null);
        try {
            const response = await fetch(`${URL_API_TESTE}/projetos/${projetoId}/mural`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                credentials: 'include',
                body: JSON.stringify({ conteudo: newPost })
            });

            if (response.ok) {
                setNewPost('');
                refetch();
            } else {
                const result = await response.json();
                setPostError(result.mensagem || "Erro ao postar.");
            }
        } catch {
            setPostError("Erro de conexão ao postar.");
        } finally {
            setPosting(false);
        }
    };

    const handleDelete = async (comentarioId: string) => {
        const ok = await feedback.confirm({
            title: 'Excluir mensagem do mural',
            message: 'Deseja remover esta mensagem do mural do projeto?',
            confirmLabel: 'Excluir',
            danger: true,
        });
        if (!ok) return;

        setDeletingId(comentarioId);
        try {
            const response = await fetch(`${URL_API_TESTE}/projetos/${projetoId}/mural/${comentarioId}`, {
                method: 'DELETE',
                credentials: 'include',
            });

            if (response.ok) {
                refetch();
                feedback.info('Mensagem removida.');
            } else {
                const result = await response.json();
                setPostError(result.mensagem || "Erro ao excluir comentário.");
            }
        } catch {
            setPostError("Erro de conexão ao excluir.");
        } finally {
            setDeletingId(null);
        }
    };

    if (loading) return <div className="loading-txt">Carregando mural...</div>;

    const posts = data?.mural || [];

    return (
        <div className="studio-mural">
            {(error || postError) && <div className="error-msg">{error || postError}</div>}

            <form onSubmit={handlePost} className="mural-form">
                <label htmlFor="mural-input" className="sr-only">Escreva algo no mural</label>
                <input
                    id="mural-input"
                    type="text"
                    value={newPost}
                    onChange={(e) => setNewPost(e.target.value)}
                    placeholder="Compartilhe uma ideia, referência ou recado com a banda..."
                    className="mural-input"
                />
                <button type="submit" className="btn-send" disabled={posting || !newPost.trim()} aria-label="Enviar mensagem">
                    <Send size={16} />
                    <span>{posting ? 'Enviando...' : 'Publicar'}</span>
                </button>
            </form>

            <div className="mural-posts">
                {posts.length === 0 ? (
                    <p className="empty-state">Nenhuma mensagem no mural ainda. Deixe o primeiro recado acima!</p>
                ) : (
                    posts.map(post => (
                        <div key={post.id} className="mural-post">
                            <div className="mural-post-header">
                                <MessageCircle size={16} />
                                <strong>{post.autor?.nome_completo || 'Anônimo'}</strong>
                                <small>{new Date(post.criado_em).toLocaleDateString('pt-BR')}</small>
                                {(post.autor?.id === currentUserId || isOwner) && (
                                    <button
                                        type="button"
                                        className="btn-delete-mural"
                                        onClick={() => handleDelete(post.id)}
                                        disabled={deletingId === post.id}
                                        title="Excluir mensagem"
                                        aria-label="Excluir mensagem"
                                    >
                                        <Trash2 size={14} />
                                    </button>
                                )}
                            </div>
                            <p>{post.conteudo}</p>
                        </div>
                    ))
                )}
            </div>
        </div>
    );
}

export { StudioMural };
