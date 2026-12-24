import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_soloud/flutter_soloud.dart' show AudioSource;

import '../core/api.dart';
import 'arquivos.dart';
import 'pcm.dart';
import 'saida_soloud.dart';

enum StatusPrevia { parada, carregando, pausada, tocando }

/// Toca um áudio de cada vez em qualquer tela (cards do feed, versões, gravações).
/// Começar outro interrompe o anterior.
class TocadorPrevia extends ChangeNotifier {
  TocadorPrevia(this._api);

  final Api _api;
  final _saida = SaidaSoloud.instancia;

  String? _id;
  var _status = StatusPrevia.parada;
  AudioSource? _fonte;
  Object? _voz;
  var _duracao = 0.0;
  var _pedido = 0;
  Timer? _relogio;

  /// Fração tocada (0–1). Separado do status para só a forma de onda ativa se redesenhar.
  final progresso = ValueNotifier<double>(0);

  StatusPrevia statusDe(String id) => id == _id ? _status : StatusPrevia.parada;
  double get duracao => _duracao;

  Future<void> alternarUrl(String id, String url) => _alternar(id, () async {
        final bytes = await _api.baixar(url);
        try {
          return await _saida.carregar(bytes);
        } catch (_) {
          // Formato que o SoLoud não lê direto: decodifica pela plataforma.
          return _saida.carregarPcm(await decodificar(bytes));
        }
      });

  Future<void> alternarPcm(String id, Pcm pcm) => _alternar(id, () => _saida.carregarPcm(pcm));

  Future<void> _alternar(String id, Future<AudioSource> Function() carregar) async {
    if (_id == id && _voz != null) {
      final pausar = _status == StatusPrevia.tocando;
      _saida.pausar(_voz!, pausada: pausar);
      _mudar(pausar ? StatusPrevia.pausada : StatusPrevia.tocando);
      return;
    }
    if (_id == id && _status == StatusPrevia.carregando) return;
    parar();
    final pedido = ++_pedido;
    _id = id;
    _mudar(StatusPrevia.carregando);
    try {
      final fonte = await carregar();
      if (pedido != _pedido) return _saida.descartar(fonte);
      _fonte = fonte;
      _duracao = _saida.duracao(fonte);
      _voz = _saida.iniciar((fonte: fonte, em: 0, offset: 0, volume: 1, velocidade: 1));
      _relogio = Timer.periodic(const Duration(milliseconds: 100), (_) => _acompanhar());
      _mudar(StatusPrevia.tocando);
    } catch (_) {
      if (pedido != _pedido) return;
      parar();
      rethrow;
    }
  }

  void irPara(double fracao) {
    if (_voz == null || _fonte == null) return;
    final pausada = _status == StatusPrevia.pausada;
    _saida.parar(_voz!);
    _voz = _saida.iniciar((fonte: _fonte!, em: 0, offset: fracao * _duracao, volume: 1, velocidade: 1));
    if (pausada) _saida.pausar(_voz!, pausada: true);
    progresso.value = fracao;
  }

  void _acompanhar() {
    if (_voz == null) return;
    if (!_saida.ativa(_voz!)) return parar();
    if (_duracao > 0) progresso.value = (_saida.posicao(_voz!) / _duracao).clamp(0, 1);
  }

  void parar() {
    _pedido++;
    _relogio?.cancel();
    if (_voz case final v?) _saida.parar(v);
    if (_fonte case final f?) _saida.descartar(f);
    _voz = null;
    _fonte = null;
    if (_id == null) return;
    _id = null;
    progresso.value = 0;
    _mudar(StatusPrevia.parada);
  }

  void _mudar(StatusPrevia s) {
    _status = s;
    notifyListeners();
  }
}
