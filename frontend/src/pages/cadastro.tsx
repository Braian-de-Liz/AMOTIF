import { URL_API_TESTE } from "../utility/url_apis";
import { useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import '../styles/Cadastro.css';
import { cadastroSchema } from '../schemas/cadastroSchema';
import { formatZodErrors } from '../utility/validationHelpers';
import { SEOHead } from '../components/SEOHead';
import { UserPlus, Check, ShieldCheck } from 'lucide-react';
import { PasswordInput } from '../components/PasswordInput';
import { useUserData } from '../contexts/UserDataContext';

export function formatCpfMask(raw: string): string {
    const digits = raw.replace(/\D/g, '').slice(0, 11);
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

function Cadastro() {
    const navigate = useNavigate();
    const { refetch } = useUserData();
    const [nomeCompleto, setNomeCompleto] = useState("");
    const [email, setEmail] = useState('');
    const [senha, setSenha] = useState('');
    const [cpf, setCpf] = useState('');
    const [touched, setTouched] = useState<Record<string, boolean>>({});
    const [erro, setErro] = useState('');
    const [sucesso, setSucesso] = useState('');
    const [loading, setLoading] = useState(false);

    const nomeErro = touched.nome && nomeCompleto.trim().length > 0 && nomeCompleto.trim().length < 6
        ? 'Informe pelo menos 6 caracteres.'
        : null;
    const emailErro = touched.email && email.length > 0 && !cadastroSchema.shape.email.safeParse(email).success
        ? 'Informe um e-mail válido.'
        : null;
    const cpfErro = touched.cpf && cpf.length > 0 && !cadastroSchema.shape.cpf.safeParse(cpf).success
        ? 'CPF inválido. Confira os 11 dígitos.'
        : null;
    const senhaValida = senha.length >= 8;

    async function cadastrar(e: React.FormEvent) {
        e.preventDefault();
        setErro('');
        setSucesso('');

        const result = cadastroSchema.safeParse({ nome_completo: nomeCompleto, email, senha, cpf });
        if (!result.success) {
            setErro(formatZodErrors(result.error) ?? 'Erro de validação');
            return;
        }

        const { cpf: cpfLimpo } = result.data;
        const payload = { nome_completo: nomeCompleto, email, senha, cpf: cpfLimpo };

        setLoading(true);
        try {
            const cadastro = await fetch(`${URL_API_TESTE}/usuario`, {
                method: "POST",
                headers: {
                    'Content-Type': 'application/json; charset=utf-8'
                },
                credentials: 'include',
                body: JSON.stringify(payload)
            });

            const data = await cadastro.json();

            if (!cadastro.ok) {
                setErro("Erro ao cadastrar: " + (data.mensagem || data));
                return;
            }

            // Tenta autenticar automaticamente para que o músico entre direto sem redigitar a senha.
            try {
                const autoLogin = await fetch(`${URL_API_TESTE}/usuario/login`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json; charset=utf-8' },
                    credentials: 'include',
                    body: JSON.stringify({ email, senha }),
                });
                if (autoLogin.ok) {
                    await refetch();
                    navigate('/home');
                    return;
                }
            } catch {
                // Se o login automático falhar, cai no fluxo clássico de redirecionamento para login.
            }

            setSucesso("Conta criada com sucesso! Redirecionando para o acesso...");
            setTimeout(() => navigate("/"), 1200);
        } catch (err) {
            console.error("Erro na requisição:", err);
            setErro("Erro de conexão com o servidor.");
        } finally {
            setLoading(false);
        }
    }

    return (
        <div className="cadastro-page">
            <SEOHead
                title="Criar Conta"
                description="Cadastre-se na AMOTIF gratuitamente e comece a criar e colaborar em projetos musicais."
                url="/cadastro"
            />
            <div className="cadastro-hero">
                <div className="cadastro-hero-icon">
                    <img src="/assets/logo.fav.png" alt="AMOTIF" className="cadastro-hero-logo" />
                </div>
                <h2>Junte-se à comunidade</h2>
                <p>Crie sua conta gratuita e comece a gravar, trocar ideias e construir músicas com artistas de todo o Brasil.</p>
            </div>

            <div className="cadastro-form-wrapper">
                <form className="form_login" onSubmit={cadastrar}>
                    <h1 className="form-title">Criar Conta</h1>

                    {erro && <div className="form-error" role="alert">{erro}</div>}
                    {sucesso && <div className="form-error form-success" role="status">{sucesso}</div>}

                    <div>
                        <label htmlFor="cad-nome">Nome Completo</label>
                        <input
                            id="cad-nome"
                            type="text"
                            value={nomeCompleto}
                            onChange={(e) => setNomeCompleto(e.target.value)}
                            onBlur={() => setTouched(prev => ({ ...prev, nome: true }))}
                            placeholder="Seu nome artístico ou completo"
                            autoComplete="name"
                            aria-invalid={!!nomeErro}
                        />
                        {nomeErro && <small className="field-inline-error">{nomeErro}</small>}
                    </div>

                    <div>
                        <label htmlFor="cad-email">E-mail</label>
                        <input
                            id="cad-email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            onBlur={() => setTouched(prev => ({ ...prev, email: true }))}
                            placeholder="seu@email.com"
                            autoComplete="email"
                            aria-invalid={!!emailErro}
                        />
                        {emailErro && <small className="field-inline-error">{emailErro}</small>}
                    </div>

                    <div>
                        <label htmlFor="cad-senha">Senha</label>
                        <PasswordInput
                            id="cad-senha"
                            value={senha}
                            onChange={(e) => setSenha(e.target.value)}
                            placeholder="Mínimo de 8 caracteres"
                            autoComplete="new-password"
                        />
                        <small className={`password-hint-inline ${senhaValida ? 'ok' : ''}`}>
                            {senhaValida ? <><Check size={13} /> Comprimento mínimo atingido</> : 'Use pelo menos 8 caracteres'}
                        </small>
                    </div>

                    <div>
                        <label htmlFor="cad-cpf">CPF</label>
                        <input
                            id="cad-cpf"
                            placeholder="000.000.000-00"
                            type="text"
                            inputMode="numeric"
                            maxLength={14}
                            value={cpf}
                            onChange={(e) => setCpf(formatCpfMask(e.target.value))}
                            onBlur={() => setTouched(prev => ({ ...prev, cpf: true }))}
                            aria-invalid={!!cpfErro}
                        />
                        {cpfErro ? (
                            <small className="field-inline-error">{cpfErro}</small>
                        ) : (
                            <small className="field-privacy-note">
                                <ShieldCheck size={13} /> Criptografado apenas para evitar contas duplicadas. Nunca fica visível no seu perfil.
                            </small>
                        )}
                    </div>

                    <button type="submit" className="btn-submit" disabled={loading}>
                        {loading ? 'Criando sua conta...' : <><UserPlus size={18} /> Criar conta e entrar</>}
                    </button>
                </form>

                <div className="cadastro-footer">
                    <p>Já tem uma conta?</p>
                    <Link to="/">Entrar</Link>
                </div>
            </div>
        </div>
    );
}

export default Cadastro;
