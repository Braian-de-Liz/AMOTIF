import { useState, useEffect, useRef } from 'react';
import { Search, X, Loader2 } from 'lucide-react';
import { URL_API_TESTE } from '../utility/url_apis';
import type { SearchResults } from '../types';

export type SearchKind = 'projetos' | 'instrumentos' | 'nome';

interface SearchBarProps {
    initialQuery?: string
    initialType?: SearchKind
    genero?: string
    onSearchResults: (results: SearchResults | null, meta?: { query: string; type: SearchKind }) => void
}

function SearchBar({ initialQuery = '', initialType = 'projetos', genero = '', onSearchResults }: SearchBarProps) {
    const [query, setQuery] = useState(initialQuery);
    const [searchType, setSearchType] = useState<SearchKind>(initialType);
    const [loading, setLoading] = useState(false);
    const [erro, setErro] = useState<string | null>(null);
    const abortRef = useRef<AbortController | null>(null);
    const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        setQuery(initialQuery);
    }, [initialQuery]);

    useEffect(() => {
        setSearchType(initialType);
    }, [initialType]);

    const runSearch = async (q: string, type: SearchKind, currentGenero: string) => {
        const trimmed = q.trim();
        if (!trimmed) {
            abortRef.current?.abort();
            setErro(null);
            setLoading(false);
            onSearchResults(null, { query: '', type });
            return;
        }

        abortRef.current?.abort();
        const controller = new AbortController();
        abortRef.current = controller;

        setLoading(true);
        setErro(null);

        try {
            let url: URL;

            if (type === 'projetos') {
                url = new URL(`${URL_API_TESTE}/search/projects`);
                url.searchParams.append('query', trimmed);
                if (currentGenero) {
                    url.searchParams.append('genero', currentGenero);
                }
            } else {
                url = new URL(`${URL_API_TESTE}/search/user`);
                if (type === 'instrumentos') {
                    url.searchParams.append('instrumento', trimmed);
                } else {
                    url.searchParams.append('query', trimmed);
                }
            }

            const response = await fetch(url, {
                signal: controller.signal,
                credentials: 'include'
            });
            const data = await response.json();

            if (response.ok) {
                const resultKind = type === 'projetos' ? 'projetos' : 'usuarios';
                onSearchResults({ type: resultKind, data: data.resultados || [] }, { query: trimmed, type });
                setErro(null);
            } else {
                onSearchResults(
                    type === 'projetos' ? { type: 'projetos', data: [] } : { type: 'usuarios', data: [] },
                    { query: trimmed, type }
                );
                setErro(data.mensagem || 'Nenhum resultado encontrado.');
            }
        } catch (err) {
            if (err instanceof Error && err.name === 'AbortError') return;
            setErro('Erro de conexão ao buscar.');
        } finally {
            if (!controller.signal.aborted) {
                setLoading(false);
            }
        }
    };

    // Reexecuta busca de projetos quando o filtro de gênero muda enquanto há busca ativa.
    useEffect(() => {
        if (query.trim().length >= 2 && searchType === 'projetos') {
            void runSearch(query, searchType, genero);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [genero]);

    // Executa busca inicial caso a URL já traga ?q=...
    useEffect(() => {
        if (initialQuery.trim()) {
            void runSearch(initialQuery, initialType, genero);
        }
        return () => {
            abortRef.current?.abort();
            if (debounceRef.current) clearTimeout(debounceRef.current);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const handleInputChange = (value: string) => {
        setQuery(value);
        if (debounceRef.current) clearTimeout(debounceRef.current);

        if (!value.trim()) {
            abortRef.current?.abort();
            setErro(null);
            setLoading(false);
            onSearchResults(null, { query: '', type: searchType });
            return;
        }

        if (value.trim().length >= 2) {
            debounceRef.current = setTimeout(() => {
                void runSearch(value, searchType, genero);
            }, 320);
        }
    };

    const handleTypeChange = (nextType: SearchKind) => {
        setSearchType(nextType);
        if (query.trim()) {
            void runSearch(query, nextType, genero);
        }
    };

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        if (debounceRef.current) clearTimeout(debounceRef.current);
        void runSearch(query, searchType, genero);
    };

    const clearSearch = () => {
        if (debounceRef.current) clearTimeout(debounceRef.current);
        abortRef.current?.abort();
        setQuery('');
        setErro(null);
        setLoading(false);
        onSearchResults(null, { query: '', type: searchType });
    };

    return (
        <div className="search-bar-container">
            <form onSubmit={handleSearch} className="search-form" role="search">
                <div className="search-input-wrapper">
                    <Search size={18} className="search-icon" aria-hidden="true" />
                    <input
                        type="search"
                        aria-label="Termo de busca"
                        placeholder={
                            searchType === 'projetos' ? 'Buscar projetos por título ou descrição...' :
                            searchType === 'instrumentos' ? 'Ex.: Baixo, Guitarra, Bateria, Vocal...' :
                            'Buscar músicos por nome...'
                        }
                        value={query}
                        onChange={(e) => handleInputChange(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Escape' && query) {
                                e.preventDefault();
                                clearSearch();
                            }
                        }}
                        className="search-input"
                    />
                    {query && (
                        <button type="button" className="search-clear" onClick={clearSearch} aria-label="Limpar busca">
                            <X size={16} />
                        </button>
                    )}
                </div>
                <select
                    aria-label="Tipo de busca"
                    value={searchType}
                    onChange={(e) => handleTypeChange(e.target.value as SearchKind)}
                    className="search-type-select"
                >
                    <option value="projetos">Projetos</option>
                    <option value="instrumentos">Músicos por instrumento</option>
                    <option value="nome">Músicos por nome</option>
                </select>
                <button type="submit" className="search-btn" disabled={loading || !query.trim()}>
                    {loading ? <Loader2 size={16} className="spin" /> : 'Buscar'}
                </button>
            </form>
            {erro && <div className="error-msg" style={{ marginTop: '0.5rem' }}>{erro}</div>}
        </div>
    );
}

export { SearchBar };
