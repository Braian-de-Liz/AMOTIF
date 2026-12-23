import { Link, useLocation } from 'react-router-dom';
import { Home, User, Bookmark, Mail, LogOut, PlusCircle } from 'lucide-react';
import { Notificacoes } from './pull_notifications';
import { useLogout } from '../hooks/useLogout';
import '../styles/Navbar.css';

function Nav() {
    const location = useLocation();
    const handleLogout = useLogout();

    const isActive = (path: string) => {
        if (path === '/home') return location.pathname === '/home';
        if (path === '/usuario') return location.pathname === '/usuario' || location.pathname.startsWith('/usuario/');
        if (path === '/novo-studio') return location.pathname === '/novo-studio';
        if (path === '/convites') return location.pathname === '/convites';
        if (path === '/favoritos') return location.pathname === '/favoritos';
        return false;
    };

    return (
        <header className="nav-shell">
            <nav className="nav-container" aria-label="Navegação principal">
                <Link to="/home" className="nav-brand">
                    <img src="/assets/logo.fav.png" alt="AMOTIF" className="nav-brand-logo" />
                    <span>AMOTIF</span>
                </Link>

                <ul className="nav-links">
                    <li className={isActive('/home') ? 'active' : ''}>
                        <Link to="/home">
                            <Home size={22} className="nav-icon" />
                            <span>Explorar</span>
                        </Link>
                    </li>

                    <li className={`nav-create-item ${isActive('/novo-studio') ? 'active' : ''}`}>
                        <Link to="/novo-studio">
                            <PlusCircle size={22} className="nav-icon" />
                            <span>Criar Projeto</span>
                        </Link>
                    </li>

                    <li className={isActive('/usuario') ? 'active' : ''}>
                        <Link to="/usuario">
                            <User size={22} className="nav-icon" />
                            <span>Perfil</span>
                        </Link>
                    </li>

                    <li className={isActive('/convites') ? 'active' : ''}>
                        <Link to="/convites">
                            <Mail size={22} className="nav-icon" />
                            <span>Convites</span>
                        </Link>
                    </li>

                    <li className={isActive('/favoritos') ? 'active' : ''}>
                        <Link to="/favoritos">
                            <Bookmark size={22} className="nav-icon" />
                            <span>Favoritos</span>
                        </Link>
                    </li>
                </ul>

                <div className="nav-actions">
                    <Notificacoes />
                    <button type="button" onClick={handleLogout} className="nav-logout-btn" aria-label="Sair" title="Sair da conta">
                        <LogOut size={20} className="nav-icon" />
                        <span className="nav-logout-label">Sair</span>
                    </button>
                </div>
            </nav>
        </header>
    );
}

export { Nav };
