import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MyProjectsList } from '../components/MyLoadProjects';
import { UserStats } from '../components/FollowersComponents';
import { BioEditor } from '../components/BioEditor';
import { InstrumentEditor } from '../components/InstrumentEditor';
import { ChangePassword } from '../components/ChangePassword';
import { DeleteAccountModal } from '../components/DeleteAccountModal';
import { AvatarEditorModal } from '../components/AvatarEditorModal';
import { Avatar } from '../components/Avatar';
import { useUserData } from '../contexts/UserDataContext';
import { Lock, Trash2, PlusCircle, LogOut, Camera, ExternalLink } from 'lucide-react';
import { useLogout } from '../hooks/useLogout';
import '../styles/User.css';
import { SEOHead } from '../components/SEOHead';

function UserPage() {
    const navigate = useNavigate();
    const logout = useLogout();
    const [showPasswordModal, setShowPasswordModal] = useState(false);
    const [showDeleteModal, setShowDeleteModal] = useState(false);
    const [showAvatarModal, setShowAvatarModal] = useState(false);
    const { usuario, updateUsuario } = useUserData();

    const nomeUsuario = usuario?.nome_completo || '';
    const usuarioId = usuario?.id || '';

    return (
        <div className="user-dashboard">
            <SEOHead
                title="Minha Estante Musical"
                description="Gerencie seus projetos, configure seu perfil e acompanhe sua rede musical na AMOTIF."
                url="/usuario"
            />

            <header className="user-header">
                <div className="user-header-identity">
                    <div className="user-avatar-edit-wrap">
                        <Avatar src={usuario?.avatar_url} name={nomeUsuario} size={88} />
                        <button
                            type="button"
                            className="user-avatar-edit-btn"
                            onClick={() => setShowAvatarModal(true)}
                            title="Alterar foto de perfil"
                            aria-label="Alterar foto de perfil"
                        >
                            <Camera size={15} />
                        </button>
                    </div>

                    <div className="user-header-text">
                        <div className="user-header-title-row">
                            <h1>Minha Estante Musical</h1>
                            {usuarioId && (
                                <Link to={`/usuario/${usuarioId}`} className="user-public-profile-link">
                                    <ExternalLink size={14} /> Ver perfil público
                                </Link>
                            )}
                        </div>
                        <p>Olá, <strong>{nomeUsuario}</strong></p>
                        <UserStats userId={usuarioId} />
                    </div>
                </div>

                <BioEditor />
                <InstrumentEditor />
            </header>

            <section className="my-projects-section">
                <div className="section-header">
                    <h2>Meus Projetos</h2>
                    <button
                        type="button"
                        className="btn-create-proj"
                        onClick={() => navigate('/novo-studio')}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.45rem', justifyContent: 'center' }}
                    >
                        <PlusCircle size={17} />
                        Criar Projeto
                    </button>
                </div>

                <MyProjectsList />
            </section>

            <section className="account-settings-section">
                <h2>Configurações da Conta</h2>
                <div className="account-actions">
                    <button
                        type="button"
                        className="btn-account-action"
                        onClick={() => setShowPasswordModal(true)}
                    >
                        <Lock size={18} />
                        Trocar Senha
                    </button>
                    <button
                        type="button"
                        className="btn-account-action"
                        onClick={logout}
                    >
                        <LogOut size={18} />
                        Sair da conta
                    </button>
                    <button
                        type="button"
                        className="btn-account-action btn-danger-outline"
                        onClick={() => setShowDeleteModal(true)}
                    >
                        <Trash2 size={18} />
                        Excluir Conta
                    </button>
                </div>
            </section>

            <AvatarEditorModal
                isOpen={showAvatarModal}
                onClose={() => setShowAvatarModal(false)}
                userId={usuarioId}
                userName={nomeUsuario}
                currentAvatarUrl={usuario?.avatar_url}
                onSaved={(url) => updateUsuario({ avatar_url: url })}
            />

            <ChangePassword
                isOpen={showPasswordModal}
                onClose={() => setShowPasswordModal(false)}
            />

            <DeleteAccountModal
                isOpen={showDeleteModal}
                onClose={() => setShowDeleteModal(false)}
            />
        </div>
    );
}

export { UserPage };
