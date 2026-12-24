import 'dart:typed_data';

import 'package:flutter_soloud/flutter_soloud.dart';

import 'motor.dart';
import 'pcm.dart';

Duration _dur(double s) => Duration(microseconds: (s * 1e6).round());

/// Saída de áudio do app inteiro, sobre o SoLoud.
class SaidaSoloud implements SaidaAudio {
  SaidaSoloud._();

  static final instancia = SaidaSoloud._();

  static const _bloco = 1024;

  final _soloud = SoLoud.instance;
  Future<void>? _inicio;
  var _contador = 0;

  // O relógio do SoLoud anda de bloco em bloco (~23 ms). Entre um bloco e outro,
  // um cronômetro completa a conta, para o cursor deslizar em vez de pular.
  final _cronometro = Stopwatch();
  Duration _ultimoBloco = Duration.zero;

  Future<void> preparar() => _inicio ??= () async {
        try {
          if (!_soloud.isInitialized) {
            await _soloud.init(sampleRate: taxaPadrao, bufferSize: _bloco);
          }
          // O padrão (16 vozes) seria pouco para projetos com muitas camadas.
          _soloud.setMaxActiveVoiceCount(64);
        } catch (_) {
          _inicio = null;
          rethrow;
        }
      }();

  /// Carrega um arquivo de áudio. Em `disk` o arquivo fica como está na memória e é lido
  /// conforme toca, sem uma cópia expandida em ponto flutuante.
  Future<AudioSource> carregar(Uint8List bytes, {bool inteiro = false}) async {
    await preparar();
    return _soloud.loadMem('amotif-${_contador++}', bytes, mode: inteiro ? LoadMode.memory : LoadMode.disk);
  }

  Future<AudioSource> carregarPcm(Pcm pcm, {bool inteiro = false}) => carregar(codificarWav(pcm), inteiro: inteiro);

  void descartar(AudioSource fonte) {
    if (_soloud.isInitialized) _soloud.disposeSource(fonte).ignore();
  }

  double duracao(AudioSource fonte) => _soloud.getLength(fonte).inMicroseconds / 1e6;

  @override
  double get agora {
    if (!_soloud.isInitialized) return 0;
    final bloco = _soloud.getEngineTime();
    if (bloco != _ultimoBloco) {
      _ultimoBloco = bloco;
      _cronometro
        ..reset()
        ..start();
    }
    final extra = _cronometro.elapsedMicroseconds.clamp(0, _bloco * 1000000 ~/ taxaPadrao);
    return (bloco.inMicroseconds + extra) / 1e6;
  }

  @override
  double get antecedencia => 0.08;

  @override
  Object iniciar(Partida p) {
    final voz = _soloud.playScheduled(
      p.fonte as AudioSource,
      _dur(p.em),
      volume: p.volume,
      scale: p.velocidade,
      preservePitch: p.velocidade == 1 ? null : PreservePitchMode.music,
    );
    // Uma faixa muda não pode ser descartada nem sair do lugar: o volume pode voltar.
    _soloud
      ..setInaudibleBehavior(voz, true, false)
      ..setProtectVoice(voz, true);
    // A voz agendada ainda não começou, então a mudança de posição vale desde a primeira amostra.
    if (p.offset > 0) _soloud.seek(voz, _dur(p.offset)).ignore();
    return voz as Object;
  }

  @override
  void volume(Object voz, double volume) {
    if (_soloud.getIsValidVoiceHandle(voz as SoundHandle)) _soloud.setVolume(voz as SoundHandle, volume);
  }

  @override
  void parar(Object voz) {
    if (_soloud.isInitialized) _soloud.stop(voz as SoundHandle).ignore();
  }

  bool ativa(Object voz) => _soloud.isInitialized && _soloud.getIsValidVoiceHandle(voz as SoundHandle);

  void pausar(Object voz, {required bool pausada}) {
    if (ativa(voz)) _soloud.setPause(voz as SoundHandle, pausada);
  }

  double posicao(Object voz) => ativa(voz) ? _soloud.getPosition(voz as SoundHandle).inMicroseconds / 1e6 : 0;
}
