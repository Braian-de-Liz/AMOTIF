import { useEffect, useState, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
    Bell,
    CheckCheck,
    Mail,
    Music,
    CheckCircle2,
    MessageSquare,
    UserPlus,
    Heart,
    Rocket,
    ChevronRight,
} from 'lucide-react';
import { api } from '../utility/apiClient';
import { Avatar } from './Avatar';
import type { Notification } from '../types';
import '../styles/Shared.css';

export function destinoNotificacao(n: Notification): string | null {
    if (n.tipo === 'INVITE_RECEIVED') return '/convites';
    if (n.projetoId) return `/studio/${n.projetoId}`;
    if (n.actorId) return `/usuario/${n.actorId}`;
    return null;
}

export const Notificacoes = () => {
    const navigate = useNavigate();
    const [notificacoes, setNotificacoes] = useState<Notification[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const [popupStyle, setPopupStyle] = useState<React.CSSProperties>();
    const [markingAll, setMarkingAll] = useState(false);
    const popupRef = useRef<HTMLDivElement | null>(null);
    const bellButtonRef = useRef<HTMLButtonElement | null>(null);

    const naoLidas = notificacoes.filter(n => !n.lida).length;

    const closePopup = useCallback(() => {
        setIsOpen(false);
        setPopupStyle(undefined);
    }, []);

    const fetchNotificacoes = useCallback(async () => {
        try {
            const data = await api.get<{ notificacoes: Notification[] }>('/notifications');
            if (Array.isArray(data.notificacoes)) {
                setNotificacoes(data.notificacoes);
            }
        } catch (error) {
            console.error('Erro ao buscar notificações:', error);
        }
    }, []);

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            const target = event.target as Node;
            if (!popupRef.current || !target?.parentNode) return;
            if (popupRef.current.contains(target)) return;
            if (bellButtonRef.current?.contains(target)) return;
            closePopup();
        };

        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, [closePopup]);

    useEffect(() => {
        if (!isOpen) return;

        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                closePopup();
                bellButtonRef.current?.focus();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => document.removeEventListener('keydown', handleKeyDown);
    }, [isOpen, closePopup]);

    const togglePopup = useCallback(() => {
        const nextOpen = !isOpen;
        if (!nextOpen) {
            setPopupStyle(undefined);
        } else {
            const bellRect = bellButtonRef.current?.getBoundingClientRect();
            if (bellRect) {
                setPopupStyle({
                    position: 'fixed',
                    top: `${bellRect.bottom + 8}px`,
                    right: `${Math.max(12, window.innerWidth - bellRect.right)}px`,
                    bottom: 'auto',
                });
            }
            void fetchNotificacoes();
        }
        setIsOpen(nextOpen);
    }, [isOpen, fetchNotificacoes]);

    useEffect(() => {
        void fetchNotificacoes();

        const interval = setInterval(() => {
            if (document.visibilityState === 'visible') {
                void fetchNotificacoes();
            }
        }, 120000);

        const onVisibility = () => {
            if (document.visibilityState === 'visible') void fetchNotificacoes();
        };
        document.addEventListener('visibilitychange', onVisibility);

        return () => {
            clearInterval(interval);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [fetchNotificacoes]);

    const markAllAsRead = async () => {
        if (markingAll || naoLidas === 0) return;

        setMarkingAll(true);
        try {
            await api.patch('/notifications/read-all', {});
            setNotificacoes(prev => prev.map(n => ({ ...n, lida: true })));
        } catch (error) {
            console.error('Erro ao marcar notificações como lidas:', error);
        } finally {
            setMarkingAll(false);
        }
    };

    const handleNotificationClick = async (n: Notification) => {
        const destino = destinoNotificacao(n);

        if (!n.lida) {
            setNotificacoes(prev => prev.map(item => (item.id === n.id ? { ...item, lida: true } : item)));
            try {
                await api.patch(`/notifications/${n.id}/read`, {});
            } catch (error) {
                console.error('Erro ao marcar notificação:', error);
            }
        }

        if (destino) {
            closePopup();
            navigate(destino);
        }
    };

    const renderIcon = (tipo: string) => {
        switch (tipo) {
            case 'INVITE_RECEIVED': return <Mail size={16} />;
            case 'NEW_LAYER': return <Music size={16} />;
            case 'LAYER_APPROVED': return <CheckCircle2 size={16} />;
            case 'NEW_COMMENT': return <MessageSquare size={16} />;
            case 'NEW_FOLLOWER': return <UserPlus size={16} />;
            case 'NEW_LIKE': return <Heart size={16} />;
            case 'PROJECT_RELEASED': return <Rocket size={16} />;
            default: return <Bell size={16} />;
        }
    };

    const getTimeAgo = (dateString?: string) => {
        if (!dateString) return '';
        const date = new Date(dateString);
        if (Number.isNaN(date.getTime())) return '';
        const now = new Date();
        const diffMs = Math.max(0, now.getTime() - date.getTime());
        const diffMins = Math.floor(diffMs / 60000);
        const diffHours = Math.floor(diffMs / 3600000);
        const diffDays = Math.floor(diffMs / 86400000);

        if (diffMins < 1) return 'agora';
        if (diffMins < 60) return `${diffMins}min`;
        if (diffHours < 24) return `${diffHours}h`;
        return `${diffDays}d`;
    };

    return (
        <>
            <div className="notifications-wrapper">
                <button
                    type="button"
                    ref={bellButtonRef}
                    className="notifications-bell"
                    onClick={togglePopup}
                    aria-label={naoLidas > 0 ? `Notificações (${naoLidas} não lidas)` : 'Notificações'}
                    aria-expanded={isOpen}
                    aria-controls="notifications-popup"
                >
                    <Bell size={19} />
                    {naoLidas > 0 && (
                        <span className="notifications-badge">
                            {naoLidas > 99 ? '99+' : naoLidas}
                        </span>
                    )}
                </button>
            </div>

            {isOpen && createPortal(
                <div
                    ref={popupRef}
                    className="notifications-popup"
                    style={popupStyle}
                    id="notifications-popup"
                    role="dialog"
                    aria-label="Notificações"
                >
                    <div className="notifications-popup-header">
                        <h3>Notificações</h3>
                        <div className="notifications-popup-actions">
                            {naoLidas > 0 && (
                                <button
                                    type="button"
                                    className="notifications-mark-read"
                                    onClick={markAllAsRead}
                                    disabled={markingAll}
                                    aria-label="Marcar todas como lidas"
                                    title="Marcar todas como lidas"
                                >
                                    <CheckCheck size={15} />
                                    <span>Marcar lidas</span>
                                </button>
                            )}
                            <button
                                type="button"
                                className="notifications-popup-close"
                                onClick={closePopup}
                                aria-label="Fechar notificações"
                            >
                                ×
                            </button>
                        </div>
                    </div>
                    <div className="notifications-popup-content">
                        {notificacoes.length === 0 ? (
                            <p className="notifications-empty">Nenhuma notificação nova por enquanto.</p>
                        ) : (
                            <div className="notifications-container">
                                {notificacoes.map(n => {
                                    const destino = destinoNotificacao(n);
                                    const tempo = getTimeAgo(n.createdAt ?? n.criado_em);
                                    return (
                                        <button
                                            type="button"
                                            key={n.id}
                                            className={`notification-item ${!n.lida ? 'unread' : 'is-read'}`}
                                            onClick={() => handleNotificationClick(n)}
                                        >
                                            <div className="notification-leading" aria-hidden="true">
                                                {n.origem?.avatar_url ? (
                                                    <Avatar src={n.origem.avatar_url} name={n.origem.nome_completo} size={36} />
                                                ) : (
                                                    <span className="notification-type-icon">
                                                        {renderIcon(n.tipo)}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="notification-body">
                                                <p>{n.mensagem}</p>
                                                {tempo && <span className="notification-time">{tempo}</span>}
                                            </div>
                                            {destino && (
                                                <ChevronRight size={15} className="notification-chevron" aria-hidden="true" />
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>,
                document.body
            )}
        </>
    );
};
