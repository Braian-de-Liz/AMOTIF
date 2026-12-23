import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useApi } from '../hooks/useApi';
import { useUserData } from '../contexts/UserDataContext';
import { Avatar } from './Avatar';
import { Modal } from './Modal';
import type { FollowData } from '../types';

interface FollowersListProps {
    userId: string | null
}

interface FollowingItem {
    followerId: string
    followingId: string
    createdAt: string
    following: {
        id: string
        nome_completo: string
        avatar_url?: string | null
        bio?: string | null
    }
}

function FollowersList({ userId }: FollowersListProps) {
    const { data, loading, error } = useApi<{ follows: FollowData[], total: number }>(
        `/follows`,
        { immediate: !!userId }
    );

    if (loading) return <div className="loading">Carregando seguidores...</div>;
    if (error) return <div className="error-msg">{error}</div>;

    const followers = data?.follows || [];
    const total = data?.total || followers.length;

    return (
        <div className="followers-section">
            <h3>Seguidores ({total})</h3>
            {followers.length === 0 ? (
                <p className="no-followers">Você ainda não tem seguidores.</p>
            ) : (
                <div className="followers-grid">
                    {followers.map((follow) => (
                        <Link
                            key={follow.followerId}
                            to={`/usuario/${follow.followerId}`}
                            className="follower-card"
                            style={{ textDecoration: 'none', color: 'inherit' }}
                        >
                            <div className="follower-avatar">
                                <Avatar
                                    src={follow.follower.avatar_url}
                                    name={follow.follower.nome_completo}
                                    size={44}
                                />
                            </div>
                            <div className="follower-info">
                                <strong>{follow.follower.nome_completo}</strong>
                                {follow.follower.bio && <p>{follow.follower.bio}</p>}
                            </div>
                        </Link>
                    ))}
                </div>
            )}
        </div>
    );
}

function ConnectionsModal({
    isOpen,
    initialTab,
    onClose,
}: {
    isOpen: boolean
    initialTab: 'followers' | 'following'
    onClose: () => void
}) {
    const [tab, setTab] = useState<'followers' | 'following'>(initialTab);
    const followersQuery = useApi<{ follows: FollowData[], total: number }>('/follows', { immediate: isOpen });
    const followingQuery = useApi<{ following: FollowingItem[], total: number }>('/following', { immediate: isOpen });

    const followers = followersQuery.data?.follows || [];
    const following = followingQuery.data?.following || [];

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Sua Rede Musical"
            titleId="connections-modal-title"
        >
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem', borderBottom: '1px solid var(--borda)', paddingBottom: '0.5rem' }}>
                <button
                    type="button"
                    className={tab === 'followers' ? 'btn-confirm' : 'btn-cancel'}
                    onClick={() => setTab('followers')}
                    style={{ flex: 1 }}
                >
                    Seguidores ({followers.length})
                </button>
                <button
                    type="button"
                    className={tab === 'following' ? 'btn-confirm' : 'btn-cancel'}
                    onClick={() => setTab('following')}
                    style={{ flex: 1 }}
                >
                    Seguindo ({following.length})
                </button>
            </div>

            {tab === 'followers' ? (
                followersQuery.loading ? (
                    <p className="loading">Carregando seguidores...</p>
                ) : followers.length === 0 ? (
                    <p className="no-followers" style={{ textAlign: 'center', padding: '1.5rem 0' }}>
                        Você ainda não tem seguidores. Publique projetos no Feed para ser descoberto!
                    </p>
                ) : (
                    <div className="followers-grid" style={{ maxHeight: '50vh', overflowY: 'auto' }}>
                        {followers.map((f) => (
                            <Link
                                key={f.followerId}
                                to={`/usuario/${f.followerId}`}
                                className="follower-card"
                                onClick={onClose}
                                style={{ textDecoration: 'none', color: 'inherit' }}
                            >
                                <div className="follower-avatar">
                                    <Avatar src={f.follower.avatar_url} name={f.follower.nome_completo} size={44} />
                                </div>
                                <div className="follower-info">
                                    <strong>{f.follower.nome_completo}</strong>
                                    {f.follower.bio && <p>{f.follower.bio}</p>}
                                </div>
                            </Link>
                        ))}
                    </div>
                )
            ) : (
                followingQuery.loading ? (
                    <p className="loading">Carregando quem você segue...</p>
                ) : following.length === 0 ? (
                    <p className="no-followers" style={{ textAlign: 'center', padding: '1.5rem 0' }}>
                        Você ainda não segue outros músicos. Explore o Feed para encontrar parceiros!
                    </p>
                ) : (
                    <div className="followers-grid" style={{ maxHeight: '50vh', overflowY: 'auto' }}>
                        {following.map((item) => (
                            <Link
                                key={item.followingId}
                                to={`/usuario/${item.following.id}`}
                                className="follower-card"
                                onClick={onClose}
                                style={{ textDecoration: 'none', color: 'inherit' }}
                            >
                                <div className="follower-avatar">
                                    <Avatar src={item.following.avatar_url} name={item.following.nome_completo} size={44} />
                                </div>
                                <div className="follower-info">
                                    <strong>{item.following.nome_completo}</strong>
                                    {item.following.bio && <p>{item.following.bio}</p>}
                                </div>
                            </Link>
                        ))}
                    </div>
                )
            )}
        </Modal>
    );
}

interface UserStatsProps {
    userId: string | null
}

function UserStats({ userId: _userId }: UserStatsProps) {
    const { usuario, loading } = useUserData();
    const [modalTab, setModalTab] = useState<'followers' | 'following' | null>(null);

    if (loading) return <div className="loading">Carregando dados...</div>;
    if (!usuario) return null;

    return (
        <>
            <div className="user-stats">
                <button
                    type="button"
                    className="stat-item stat-item-btn"
                    onClick={() => setModalTab('followers')}
                    title="Ver seguidores"
                >
                    <span className="stat-value">{usuario._count?.seguidores ?? 0}</span>
                    <span className="stat-label">Seguidores</span>
                </button>
                <button
                    type="button"
                    className="stat-item stat-item-btn"
                    onClick={() => setModalTab('following')}
                    title="Ver quem você segue"
                >
                    <span className="stat-value">{usuario._count?.seguindo ?? 0}</span>
                    <span className="stat-label">Seguindo</span>
                </button>
            </div>

            {modalTab && (
                <ConnectionsModal
                    isOpen={!!modalTab}
                    initialTab={modalTab}
                    onClose={() => setModalTab(null)}
                />
            )}
        </>
    );
}

export { FollowersList, UserStats };
