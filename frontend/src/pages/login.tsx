import { useState } from 'react';
import { useUserData } from '../contexts/UserDataContext';
import '../styles/Login.css';
import { useNavigate, useLocation, Link, Navigate } from 'react-router-dom';
import { URL_API_TESTE } from '../utility/url_apis';
import { loginSchema } from '../schemas/loginSchema';
import { formatZodErrors } from '../utility/validationHelpers';
import { SEOHead } from '../components/SEOHead';
import { LogIn, Mic, Layers, Headphones, HelpCircle } from 'lucide-react';
import { PasswordInput } from '../components/PasswordInput';
import { Modal } from '../components/Modal';

const SAFE_PREFIXES = ['/convite/', '/studio/', '/usuario/', '/usuario', '/favoritos', '/convites', '/novo-studio'];

export function resolveSafeDestination(from?: string | null): string {
    if (!from || !from.startsWith('/') || from.startsWith('//')) return '/home';
    // '/convite' sem token não é rota válida
    if (from === '/convite' || from === '/convite/') return '/home';
    const allowed = SAFE_PREFIXES.some(prefix =>
        prefix.endsWith('/') ? from.startsWith(prefix) : (from === prefix || from.startsWith(`${prefix}?`))
    );
    return allowed ? from : '/home';
}

function Login() {
    const navigate = useNavigate();
    const from = (useLocation().state as { from?: string } | null)?.from;
    const destino = resolveSafeDestination(from);
    const { usuario, refetch } = useUserData();
    const [email, setEmail] = useState('');
    const [senha, setSenha] = useState('');
    const [erro, setErro] = useState('');
    const [loading, setLoading] = useState(false);
    const [forgotOpen, setForgotOpen] = useState(false);

    if (usuario) {
        return <Navigate to={destino} replace />;
    }

    async function requestLog(e: React.FormEvent) {
        e.preventDefault();
        setErro('');

        const result = loginSchema.safeParse({ email, senha });
        if (!result.success) {
            setErro(formatZodErrors(result.error) ?? 'Erro de validação');
            return;
        }

        setLoading(true);
        try {
            const dadosLogin = { email, senha };

            const tryLogin = await fetch(`${URL_API_TESTE}/usuario/login`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json; charset=utf-8'
                },
                credentials: 'include',
                body: JSON.stringify(dadosLogin)
            });

            const data = await tryLogin.json();

            if (!tryLogin.ok) {
                throw new Error(data.mensagem || 'Credenciais inválidas');
            }

            await refetch();
            navigate(destino);
        } catch (err) {
            console.error('Erro no login:', err);
            setErro('Erro ao fazer login: ' + (err instanceof Error ? err.message : 'Erro desconhecido'));
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="login-page">
            <SEOHead
                title="Entrar"
                description="Acesse sua conta na AMOTIF e comece a colaborar com músicos de todo o Brasil."
                url="/"
            />
            <div className="login-hero">
                <div className="login-hero-icon">
                    <img src="/assets/logo.fav.png" alt="AMOTIF" className="login-hero-logo" />
                </div>
                <h2>Seu estúdio colaborativo no navegador</h2>
                <p>Grave guias, convide instrumentistas, experimente takes alternativos e finalize músicas junto com artistas de todo o Brasil.</p>
                <ul className="login-highlights" aria-label="Destaques da plataforma">
                    <li><Mic size={16} /> Grave ou envie suas trilhas sem instalar nada</li>
                    <li><Layers size={16} /> Compare variações (takes) e comente no segundo exato</li>
                    <li><Headphones size={16} /> Ouça o mix multipista e exporte em WAV ou MP3</li>
                </ul>
            </div>

            <div className="login-form-wrapper">
                <form className="form_login" onSubmit={requestLog}>
                    <h1 className="form-title">Entrar</h1>

                    {erro && <div className="form-error" role="alert">{erro}</div>}

                    <div>
                        <label htmlFor="login-email">E-mail</label>
                        <input
                            id="login-email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            placeholder="seu@email.com"
                            autoComplete="email"
                        />
                    </div>

                    <div>
                        <div className="login-label-row">
                            <label htmlFor="login-senha">Senha</label>
                            <button
                                type="button"
                                className="forgot-password-link"
                                onClick={() => setForgotOpen(true)}
                            >
                                Esqueci minha senha
                            </button>
                        </div>
                        <PasswordInput
                            id="login-senha"
                            value={senha}
                            onChange={(e) => setSenha(e.target.value)}
                            placeholder="••••••••"
                            autoComplete="current-password"
                        />
                    </div>

                    <button type="submit" className="btn-submit" disabled={loading}>
                        {loading ? 'Entrando...' : <><LogIn size={18} /> Entrar</>}
                    </button>
                </form>

                <div className="login-footer">
                    <p>Não tem uma conta?</p>
                    <Link to="/cadastro">Cadastrar-se gratuitamente</Link>
                </div>
            </div>

            <Modal
                isOpen={forgotOpen}
                onClose={() => setForgotOpen(false)}
                title="Recuperação de Acesso"
                titleId="forgot-password-title"
            >
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', color: 'var(--texto-secundario)', fontSize: 'var(--text-sm)', lineHeight: 1.6 }}>
                    <p style={{ margin: 0, display: 'flex', alignItems: 'flex-start', gap: '0.5rem', color: 'var(--texto)' }}>
                        <HelpCircle size={18} style={{ flexShrink: 0, color: 'var(--verde-musgo)', marginTop: 2 }} />
                        <span>Por segurança, o AMOTIF não armazena sua senha em texto aberto e ainda não envia links de redefinição por e-mail.</span>
                    </p>
                    <ul style={{ paddingLeft: '1.25rem', margin: 0 }}>
                        <li>Verifique o gerenciador de senhas do seu navegador para o domínio atual.</li>
                        <li>Caso ainda tenha sessão ativa em outro dispositivo, acesse <strong>Perfil → Trocar Senha</strong>.</li>
                        <li>Se precisar redefinir manualmente sua conta, entre em contato com a equipe administradora informando seu e-mail de cadastro ({email || 'seu@email.com'}).</li>
                    </ul>
                </div>
                <div className="modal-actions" style={{ justifyContent: 'flex-end', marginTop: '1.25rem' }}>
                    <button type="button" className="btn-confirm" onClick={() => setForgotOpen(false)}>
                        Entendi
                    </button>
                </div>
            </Modal>
        </div>
    );
}

export default Login;
