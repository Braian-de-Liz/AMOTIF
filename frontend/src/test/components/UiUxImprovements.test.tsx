import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { HelmetProvider } from 'react-helmet-async'
import { http, HttpResponse } from 'msw'
import { server } from '../mocks/server'
import { Feed } from '@/components/feed'
import { FavoritesPage } from '@/pages/favoritesPage'
import { BranchSelector } from '@/components/BranchSelector'
import { AudioRecorder } from '@/components/AudioRecorder'
import { TransportBar } from '@/components/TransportBar'
import { PlaybackEngine } from '@/utility/playbackEngine'
import { FeedbackProvider } from '@/contexts/FeedbackContext'
import { FakeCtx, fakeBuffer } from '../mocks/fakeAudio'

const BASE = 'http://localhost:3333/api'

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

const sampleProj = (id: string, titulo: string) => ({
  id,
  titulo,
  genero: 'LO_FI',
  bpm: 95,
  descricao: 'Beat relaxante',
  autor: { id: 'u1', nome_completo: 'Marina', avatar_url: null },
  _count: { likes: 2, camadas: 1 },
  userHasLiked: false,
  userHasFavorited: true,
})

describe('Fase 1 & 2 — Busca sem armadilha e sincronização de URL no Feed', () => {
  it('apagar o texto da busca com Backspace restaura automaticamente o feed principal', async () => {
    server.use(
      http.get(`${BASE}/projetos/feed`, () =>
        HttpResponse.json({ projetos: [sampleProj('p1', 'Projeto do Feed')], nextCursor: null })
      ),
      http.get(`${BASE}/search/projects`, () =>
        HttpResponse.json({ resultados: [sampleProj('p9', 'Resultado Buscado')] })
      ),
    )

    render(
      <MemoryRouter initialEntries={['/home']}>
        <FeedbackProvider>
          <Feed />
        </FeedbackProvider>
      </MemoryRouter>
    )

    expect(await screen.findByText('Projeto do Feed')).toBeInTheDocument()

    const searchInput = screen.getByRole('searchbox', { name: 'Termo de busca' })
    await userEvent.type(searchInput, 'Buscado')
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }))

    expect(await screen.findByText('Resultado Buscado')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Voltar ao feed/ })).toBeInTheDocument()

    // Apaga o texto no teclado: deve sair dos resultados sem prender o usuário
    await userEvent.clear(searchInput)
    expect(await screen.findByText('Projeto do Feed')).toBeInTheDocument()
  })

  it('lê o filtro inicial de gênero diretamente da URL (?genero=LO_FI)', async () => {
    let generoRecebido: string | null = null
    server.use(
      http.get(`${BASE}/projetos/feed`, ({ request }) => {
        generoRecebido = new URL(request.url).searchParams.get('genero')
        return HttpResponse.json({ projetos: [sampleProj('p1', 'LoFi Chill')], nextCursor: null })
      })
    )

    render(
      <MemoryRouter initialEntries={['/home?genero=LO_FI']}>
        <FeedbackProvider>
          <Feed />
        </FeedbackProvider>
      </MemoryRouter>
    )

    expect(await screen.findByText('LoFi Chill')).toBeInTheDocument()
    expect(generoRecebido).toBe('LO_FI')
    // E o card formata LO_FI como "Lo-Fi"
    expect(screen.getByText(/• Lo-Fi/)).toBeInTheDocument()
  })
})

describe('Fase 1 — FavoritesPage não sequestra cliques internos do ProjectCard', () => {
  it('curtir ou remover favorito na página de Favoritos não navega para o Studio', async () => {
    server.use(
      http.get(`${BASE}/projetos/favoritos`, () =>
        HttpResponse.json({ favoritos: [sampleProj('p1', 'Favorito Salvo')] })
      ),
      http.post(`${BASE}/like/p1`, () => HttpResponse.json({ liked: true, count: 3 })),
      http.post(`${BASE}/projetos/favoritos/p1`, () => HttpResponse.json({ favoritado: false })),
    )

    render(
      <HelmetProvider>
        <MemoryRouter initialEntries={['/favoritos']}>
          <FeedbackProvider>
            <Routes>
              <Route path="/favoritos" element={<FavoritesPage />} />
              <Route path="/studio/:id" element={<div>NAVEGOU_PARA_STUDIO</div>} />
            </Routes>
          </FeedbackProvider>
        </MemoryRouter>
      </HelmetProvider>
    )

    expect(await screen.findByText('Favorito Salvo')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Curtir' }))
    expect(screen.queryByText('NAVEGOU_PARA_STUDIO')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Remover dos favoritos' }))
    expect(screen.queryByText('NAVEGOU_PARA_STUDIO')).not.toBeInTheDocument()
    expect(await screen.findByText('Nenhum favorito ainda')).toBeInTheDocument()
  })
})

describe('Fase 1 & 3 — BranchSelector ("+ Nova" variação)', () => {
  it('abre o formulário ao clicar em "+ Nova" e cria uma nova variação', async () => {
    let criou = false
    server.use(
      http.get(`${BASE}/layer/l1/branches`, () =>
        HttpResponse.json({
          branches: [
            {
              id: 'b-main',
              nome: 'main',
              isMain: true,
              headVersion: { id: 'v1', versionNumber: 1 },
              baseVersion: { id: 'v1', versionNumber: 1 },
              createdBy: { id: 'u1', nome_completo: 'Autor' },
            },
          ],
        })
      ),
      http.post(`${BASE}/layer/l1/branches`, async () => {
        criou = true
        return HttpResponse.json({ ok: true }, { status: 201 })
      }),
    )

    render(
      <FeedbackProvider>
        <BranchSelector layerId="l1" currentVersionId="v1" />
      </FeedbackProvider>
    )

    await userEvent.click(await screen.findByRole('button', { name: /Principal/ }))
    await userEvent.click(screen.getByRole('button', { name: /Nova/ }))

    const input = screen.getByLabelText('Nome da variação')
    await userEvent.type(input, 'solo-limpo')
    await userEvent.click(screen.getByRole('button', { name: 'Criar' }))

    expect(criou).toBe(true)
  })
})

describe('Fase 3 — AudioRecorder com Overdub, Metrônomo e controles limpos', () => {
  it('exibe controles de Overdub (ouvir guia nos fones), Contagem 1-2-3-4 e Metrônomo', () => {
    render(
      <AudioRecorder
        onRecordingComplete={vi.fn()}
        bpm={110}
        backingTrack={{ url: 'https://x/guia.mp3', title: 'Samba Novo' }}
      />
    )

    expect(screen.getByText(/Ouvir guia nos fones \(Samba Novo\)/)).toBeInTheDocument()
    expect(screen.getByText('Contagem 1-2-3-4')).toBeInTheDocument()
    expect(screen.getByText('Metrônomo (110 BPM)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Iniciar gravação' })).toBeInTheDocument()
  })
})

describe('Fase 3 — Acessibilidade WAI-ARIA no slider da TransportBar', () => {
  it('permite ajuste fino de 1s com Shift+ArrowRight e End diretamente no slider focado', () => {
    const engine = new PlaybackEngine(() => new FakeCtx() as unknown as AudioContext)
    engine.registerTrack('guia', fakeBuffer(20))

    render(<TransportBar engine={engine} />)
    const slider = screen.getByRole('slider', { name: 'Posição da reprodução' })

    fireEvent.keyDown(slider, { key: 'ArrowRight', shiftKey: true })
    expect(engine.getPosition()).toBe(1)

    fireEvent.keyDown(slider, { key: 'End' })
    expect(engine.getPosition()).toBe(20)

    engine.dispose()
  })
})
