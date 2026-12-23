import { useState, useRef } from 'react';
import { Camera, Trash2, Loader2, Upload } from 'lucide-react';
import { Modal } from './Modal';
import { Avatar } from './Avatar';
import { URL_API_TESTE } from '../utility/url_apis';
import { useFeedback } from '../contexts/FeedbackContext';

interface AvatarEditorModalProps {
    isOpen: boolean
    onClose: () => void
    userId: string
    userName: string
    currentAvatarUrl?: string | null
    onSaved: (newAvatarUrl: string | null) => void
}

const MAX_AVATAR_SIDE = 192;

async function resizeImageToDataUrl(file: File): Promise<string> {
    if (!file.type.startsWith('image/')) {
        throw new Error('Selecione um arquivo de imagem (JPG, PNG ou WebP).');
    }
    if (file.size > 8 * 1024 * 1024) {
        throw new Error('A imagem deve ter no máximo 8 MB.');
    }

    const bitmapUrl = URL.createObjectURL(file);
    try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
            const el = new Image();
            el.onload = () => resolve(el);
            el.onerror = () => reject(new Error('Não foi possível ler a imagem selecionada.'));
            el.src = bitmapUrl;
        });

        const canvas = document.createElement('canvas');
        canvas.width = MAX_AVATAR_SIDE;
        canvas.height = MAX_AVATAR_SIDE;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Seu navegador não suporta redimensionamento de imagem.');

        // Recorte quadrado centralizado (cover) para não deformar rostos.
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, MAX_AVATAR_SIDE, MAX_AVATAR_SIDE);

        const webp = canvas.toDataURL('image/webp', 0.84);
        if (webp.startsWith('data:image/webp')) return webp;
        return canvas.toDataURL('image/jpeg', 0.85);
    } finally {
        URL.revokeObjectURL(bitmapUrl);
    }
}

function AvatarEditorModal({ isOpen, onClose, userId, userName, currentAvatarUrl, onSaved }: AvatarEditorModalProps) {
    const feedback = useFeedback();
    const fileInputRef = useRef<HTMLInputElement | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(currentAvatarUrl ?? null);
    const [urlInput, setUrlInput] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setError(null);
        try {
            const dataUrl = await resizeImageToDataUrl(file);
            setPreviewUrl(dataUrl);
            setUrlInput('');
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Erro ao processar imagem.');
        }
    };

    const handleApplyUrl = () => {
        const trimmed = urlInput.trim();
        if (!trimmed) return;
        try {
            const parsed = new URL(trimmed);
            if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
                setError('Use um endereço iniciando com https://');
                return;
            }
            setError(null);
            setPreviewUrl(trimmed);
        } catch {
            setError('Endereço de imagem inválido.');
        }
    };

    const persistAvatar = async (nextAvatar: string | null) => {
        if (!userId) return;
        setSaving(true);
        setError(null);
        try {
            const res = await fetch(`${URL_API_TESTE}/usuario/${userId}/avatar`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ avatar_url: nextAvatar }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                setError(data.mensagem || 'Não foi possível salvar a foto.');
                return;
            }
            onSaved(nextAvatar);
            feedback.success(nextAvatar ? 'Foto de perfil atualizada!' : 'Foto de perfil removida.');
            onClose();
        } catch {
            setError('Erro de conexão ao salvar foto.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Foto de Perfil" titleId="avatar-editor-title">
            {error && <div className="form-error" role="alert">{error}</div>}

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '1rem', marginBottom: '1.25rem' }}>
                <Avatar src={previewUrl} name={userName} size={112} />

                <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap', justifyContent: 'center' }}>
                    <button
                        type="button"
                        className="btn-confirm"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={saving}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                    >
                        <Upload size={15} /> Escolher imagem do dispositivo
                    </button>
                    {previewUrl && (
                        <button
                            type="button"
                            className="btn-cancel"
                            onClick={() => setPreviewUrl(null)}
                            disabled={saving}
                            style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', color: 'var(--erro)' }}
                        >
                            <Trash2 size={15} /> Remover
                        </button>
                    )}
                </div>

                <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileSelect}
                    className="modal-file-input"
                    aria-label="Selecionar arquivo de imagem"
                />
            </div>

            <div className="form-group">
                <label htmlFor="avatar-url-input">Ou cole o link público de uma imagem (opcional)</label>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                    <input
                        id="avatar-url-input"
                        type="url"
                        value={urlInput}
                        onChange={e => setUrlInput(e.target.value)}
                        placeholder="https://exemplo.com/minha-foto.jpg"
                    />
                    <button type="button" className="btn-cancel" onClick={handleApplyUrl} disabled={!urlInput.trim()}>
                        Pré-visualizar
                    </button>
                </div>
            </div>

            <div className="modal-actions">
                <button type="button" className="btn-cancel" onClick={onClose} disabled={saving}>
                    Cancelar
                </button>
                <button
                    type="button"
                    className="btn-confirm"
                    onClick={() => persistAvatar(previewUrl)}
                    disabled={saving}
                >
                    {saving ? <><Loader2 size={15} className="spin" /> Salvando...</> : <><Camera size={15} /> Salvar Foto</>}
                </button>
            </div>
        </Modal>
    );
}

export { AvatarEditorModal };
