import 'dart:async';
import 'dart:math' as math;
import 'dart:typed_data';

import 'package:flutter/foundation.dart';
import 'package:record/record.dart';

import 'pcm.dart';

enum StatusGravador { parado, ouvindo, gravando, pausado }

/// Captura do microfone em PCM. Os filtros de voz (eco, ruído, ganho automático) ficam desligados:
/// são feitos para chamadas e abafam instrumentos.
class Gravador extends ChangeNotifier {
  final _mic = AudioRecorder();
  StreamSubscription<Uint8List>? _assinatura;
  final _partes = <Int16List>[];
  var _amostras = 0;
  var status = StatusGravador.parado;

  /// Pico do último bloco (0–1), para o medidor e o aviso de estouro.
  final nivel = ValueNotifier<double>(0);

  /// Últimos picos, para desenhar a onda enquanto grava.
  final historico = <double>[];

  // O bloco que chega logo depois do início traz som de antes dele; o excesso é cortado.
  final _desdeInicio = Stopwatch();
  var _primeiroBloco = false;

  double get segundos => _amostras / taxaPadrao;

  Future<bool> pedirPermissao() => _mic.hasPermission();

  Future<List<InputDevice>> dispositivos() async {
    try {
      return await _mic.listInputDevices();
    } catch (_) {
      return const [];
    }
  }

  /// Abre o microfone sem guardar nada: teste de nível e preparo da contagem.
  Future<void> ouvir({InputDevice? dispositivo}) async {
    await _fechar();
    _partes.clear();
    _amostras = 0;
    historico.clear();
    final stream = await _mic.startStream(RecordConfig(
      encoder: AudioEncoder.pcm16bits,
      sampleRate: taxaPadrao,
      numChannels: 1,
      device: dispositivo,
      // Por padrão o app pausaria a gravação sempre que o som-guia tocasse.
      audioInterruption: AudioInterruptionMode.none,
    ));
    _assinatura = stream.listen(_receber);
    _mudar(StatusGravador.ouvindo);
  }

  /// Passa a guardar o que chega. O microfone já está aberto, então começa na hora.
  void gravar() {
    if (status == StatusGravador.parado) return;
    _desdeInicio
      ..reset()
      ..start();
    _primeiroBloco = true;
    _mudar(StatusGravador.gravando);
  }

  void pausar() {
    if (status == StatusGravador.gravando) _mudar(StatusGravador.pausado);
  }

  void retomar() {
    if (status == StatusGravador.pausado) gravar();
  }

  /// Encerra e devolve o que foi gravado; null se não chegou som nenhum.
  Future<Pcm?> parar() async {
    await _fechar();
    if (_amostras == 0) return null;
    final tudo = Int16List(_amostras);
    var em = 0;
    for (final p in _partes) {
      tudo.setAll(em, p);
      em += p.length;
    }
    _partes.clear();
    return Pcm(tudo, 1);
  }

  void _receber(Uint8List bytes) {
    // Copia: o bloco pode chegar em endereço ímpar, e o plugin pode reaproveitar o buffer.
    var bloco = Uint8List.fromList(Uint8List.sublistView(bytes, 0, bytes.length & ~1)).buffer.asInt16List();
    var p = 0;
    for (final v in bloco) {
      p = math.max(p, v.abs());
    }
    nivel.value = p / 32768;
    if (status != StatusGravador.gravando) return;
    if (_primeiroBloco) {
      _primeiroBloco = false;
      final validas = _desdeInicio.elapsedMicroseconds * taxaPadrao ~/ 1000000;
      if (validas < bloco.length) bloco = bloco.sublist(bloco.length - validas);
    }
    _partes.add(bloco);
    _amostras += bloco.length;
    historico.add(nivel.value);
    if (historico.length > 400) historico.removeRange(0, historico.length - 400);
  }

  Future<void> _fechar() async {
    if (status == StatusGravador.parado) return;
    // Primeiro para o microfone, para os últimos blocos ainda chegarem à assinatura.
    await _mic.stop();
    await _assinatura?.cancel();
    _assinatura = null;
    nivel.value = 0;
    _mudar(StatusGravador.parado);
  }

  void _mudar(StatusGravador s) {
    status = s;
    if (!_descartado) notifyListeners();
  }

  var _descartado = false;

  @override
  void dispose() {
    _descartado = true;
    _fechar().whenComplete(_mic.dispose).ignore();
    super.dispose();
  }
}
