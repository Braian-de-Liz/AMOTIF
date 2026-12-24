import 'dart:async';
import 'dart:math' as math;
import 'dart:typed_data';

import 'package:flutter_soloud/flutter_soloud.dart' show AudioSource;

import 'pcm.dart';
import 'saida_soloud.dart';

int limitarBpm(num bpm) => bpm.isFinite ? bpm.round().clamp(40, 300) : 120;

double segundosPorBatida(num bpm) => 60 / limitarBpm(bpm);

/// Clique curto: onda triangular com queda exponencial, mais agudo no tempo forte.
Pcm gerarClique({required bool forte}) {
  final n = (taxaPadrao * 0.05).round();
  final freq = forte ? 1120 : 840;
  final onda = Float32List(n);
  for (var i = 0; i < n; i++) {
    final t = i / taxaPadrao;
    onda[i] = 2 / math.pi * math.asin(math.sin(2 * math.pi * freq * t)) * math.pow(0.0001, t / 0.045);
  }
  return Pcm.deCanais([onda]);
}

/// Contagem e metrônomo, agendados no relógio da saída: os cliques caem na amostra certa,
/// sem depender de timers da interface.
class Metronomo {
  final _saida = SaidaSoloud.instancia;
  AudioSource? _forte, _fraco;
  final _vozes = <Object>[];
  Timer? _reposicao;

  Future<void> preparar() async {
    _forte ??= await _saida.carregarPcm(gerarClique(forte: true), inteiro: true);
    _fraco ??= await _saida.carregarPcm(gerarClique(forte: false), inteiro: true);
  }

  void _agendar(int batida, double em, double volume) {
    _vozes.add(_saida.iniciar(
        (fonte: (batida % 4 == 0 ? _forte : _fraco)!, em: em, offset: 0, volume: volume, velocidade: 1)));
    if (_vozes.length > 32) _vozes.removeRange(0, 16);
  }

  /// Agenda a contagem 1-2-3-4 e devolve o instante do compasso seguinte (início da gravação).
  double contar(int bpm, {int batidas = 4, double volume = 0.4}) {
    final inicio = _saida.agora + 0.15;
    for (var i = 0; i < batidas; i++) {
      _agendar(i, inicio + i * segundosPorBatida(bpm), volume);
    }
    return inicio + batidas * segundosPorBatida(bpm);
  }

  /// Bate a partir de `inicio`, sempre alguns cliques à frente do relógio.
  void iniciar(int bpm, double inicio, {double volume = 0.28}) {
    var batida = 0;
    void repor() {
      while (inicio + batida * segundosPorBatida(bpm) < _saida.agora + 1.2) {
        _agendar(batida, inicio + batida * segundosPorBatida(bpm), volume);
        batida++;
      }
    }

    _reposicao?.cancel();
    repor();
    _reposicao = Timer.periodic(const Duration(milliseconds: 300), (_) => repor());
  }

  void parar() {
    _reposicao?.cancel();
    _reposicao = null;
    _vozes
      ..forEach(_saida.parar)
      ..clear();
  }

  void descartar() {
    parar();
    if (_forte case final f?) _saida.descartar(f);
    if (_fraco case final f?) _saida.descartar(f);
    _forte = _fraco = null;
  }
}
