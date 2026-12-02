import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { rotuloGenero, GENEROS_OPCOES } from '@/utility/generos'
import { formatCpfMask } from '@/pages/cadastro'
import { destinoNotificacao } from '@/components/pull_notifications'
import { clampBpm, beatIntervalMs, runCountIn, MetronomeRunner } from '@/utility/metronome'
import { FakeCtx } from '../mocks/fakeAudio'

describe('Taxonomia de gêneros (rotuloGenero)', () => {
  it('formata enums compostos e acentuados para exibição amigável', () => {
    expect(rotuloGenero('LO_FI')).toBe('Lo-Fi')
    expect(rotuloGenero('HIP_HOP')).toBe('Hip Hop')
    expect(rotuloGenero('FORRO')).toBe('Forró')
    expect(rotuloGenero('ELECTRONIC')).toBe('Eletrônica')
    expect(rotuloGenero('SOUNDTRACK')).toBe('Trilha Sonora')
    expect(GENEROS_OPCOES.length).toBeGreaterThanOrEqual(18)
  })

  it('faz fallback seguro para valores vazios ou desconhecidos', () => {
    expect(rotuloGenero('')).toBe('')
    expect(rotuloGenero(null)).toBe('')
    expect(rotuloGenero('POST_PUNK')).toBe('POST PUNK')
  })
})

describe('Máscara de CPF (formatCpfMask)', () => {
  it('aplica pontos e traço progressivamente e limita a 11 dígitos', () => {
    expect(formatCpfMask('123')).toBe('123')
    expect(formatCpfMask('123456')).toBe('123.456')
    expect(formatCpfMask('123456789')).toBe('123.456.789')
    expect(formatCpfMask('12345678901999')).toBe('123.456.789-01')
  })
})

describe('Navegação de notificações (destinoNotificacao)', () => {
  const base = { id: 'n1', lida: false, mensagem: 'Msg' }

  it('leva convites recebidos para /convites', () => {
    expect(destinoNotificacao({ ...base, tipo: 'INVITE_RECEIVED', projetoId: 'p1' })).toBe('/convites')
  })

  it('leva notificações de projeto para /studio/:id', () => {
    expect(destinoNotificacao({ ...base, tipo: 'NEW_LAYER', projetoId: 'p42' })).toBe('/studio/p42')
  })

  it('leva novo seguidor para /usuario/:actorId', () => {
    expect(destinoNotificacao({ ...base, tipo: 'NEW_FOLLOWER', actorId: 'u99' })).toBe('/usuario/u99')
  })
})

describe('Metrônomo e Count-in', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('limita BPM entre 40 e 300 e calcula o intervalo por batida', () => {
    expect(clampBpm(10)).toBe(40)
    expect(clampBpm(500)).toBe(300)
    expect(beatIntervalMs(120)).toBe(500)
  })

  it('executa contagem 1-2-3-4 e resolve ao fim do compasso', async () => {
    const beats: number[] = []
    const ctx = new FakeCtx() as unknown as AudioContext
    const done = runCountIn({
      ctx,
      bpm: 120,
      beats: 4,
      onBeat: b => beats.push(b),
    })

    // Batida 1 dispara imediatamente; cada avanço de 500ms avança para a próxima
    expect(beats).toEqual([1])
    await vi.advanceTimersByTimeAsync(500)
    expect(beats).toEqual([1, 2])
    await vi.advanceTimersByTimeAsync(500)
    expect(beats).toEqual([1, 2, 3])
    await vi.advanceTimersByTimeAsync(500)
    expect(beats).toEqual([1, 2, 3, 4])
    await vi.advanceTimersByTimeAsync(500)
    await expect(done).resolves.toBeUndefined()
  })

  it('cancela count-in imediatamente com AbortController', async () => {
    const abort = new AbortController()
    const ctx = new FakeCtx() as unknown as AudioContext
    const promise = runCountIn({ ctx, bpm: 120, signal: abort.signal })
    abort.abort()
    await expect(promise).rejects.toThrow()
  })

  it('MetronomeRunner inicia e para o loop', () => {
    const runner = new MetronomeRunner(() => new FakeCtx() as unknown as AudioContext)
    expect(runner.isRunning()).toBe(false)
    runner.start(120)
    expect(runner.isRunning()).toBe(true)
    runner.stop()
    expect(runner.isRunning()).toBe(false)
  })
})
