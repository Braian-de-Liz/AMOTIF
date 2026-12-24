import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';

import 'reproducao.dart';

/// Um pedido de início de voz, com o instante no relógio da saída.
typedef Partida = ({Object fonte, double em, double offset, double volume, double velocidade});

/// O que o motor precisa da saída de áudio. A implementação real é a SaidaSoloud;
/// os testes usam uma falsa, com relógio controlado.
abstract interface class SaidaAudio {
  /// Relógio da saída, em segundos.
  double get agora;

  /// Folga entre pedir e soar, para todas as vozes começarem na mesma amostra.
  double get antecedencia;

  Object iniciar(Partida partida);
  void volume(Object voz, double volume);
  void parar(Object voz);
}

@immutable
class EstadoMotor {
  const EstadoMotor({this.tocando = false, this.soloId, this.loop, this.duracao = 0, this.epoca = 0});

  final bool tocando;

  /// Camada tocando sozinha, ou null quando toca o mix.
  final String? soloId;
  final Trecho? loop;

  /// Fim da última faixa a terminar, em segundos.
  final double duracao;

  /// Muda a cada seek ou ajuste, para a interface se redesenhar mesmo pausada.
  final int epoca;
}

class _Faixa {
  _Faixa(this.fonte, this.duracaoFonte, this.delayMs, this.volume, this.mudo, this.velocidade);

  Object fonte;
  double duracaoFonte;
  double delayMs;
  double volume;
  bool mudo;
  double velocidade;
  Object? voz;

  double get delay => segundosDeDelay(delayMs);
  double get duracao => duracaoFonte / velocidade;
  double get fim => delay + duracao;
  double get ganho => mudo ? 0 : volume;
}

/// Motor multifaixa do estúdio: um relógio mestre e uma voz por faixa. Delay, volume, mudo e
/// velocidade valem ao vivo, mesmo antes de salvar, igual ao que a exportação faz.
class MotorReproducao extends ChangeNotifier {
  MotorReproducao(this._saida, {this.intervalo = const Duration(milliseconds: 50)});

  final SaidaAudio _saida;

  /// Frequência da checagem de fim de loop e de projeto.
  final Duration intervalo;

  final _faixas = <String, _Faixa>{};
  var _tocando = false;
  String? _soloId;
  Trecho? _loop;

  /// Posição quando pausado; posição de partida enquanto toca.
  var _posicao = 0.0;
  var _partiuEm = 0.0;
  var _epoca = 0;
  Timer? _relogio;
  var _descartado = false;
  EstadoMotor _estado = const EstadoMotor();

  EstadoMotor get estado => _estado;

  void _emitir() {
    if (_descartado) return;
    _estado = EstadoMotor(tocando: _tocando, soloId: _soloId, loop: _loop, duracao: _duracao, epoca: _epoca);
    notifyListeners();
  }

  // ---------- faixas ----------

  void registrar(String id, Object fonte, double duracao,
      {double delayMs = 0, double volume = 1, bool mudo = false, double velocidade = 1}) {
    if (_descartado) return;
    final antiga = _faixas[id];
    if (antiga != null) _pararVoz(antiga);
    final f = _faixas[id] = _Faixa(fonte, duracao, delayMs, volume, mudo, velocidade);
    // Faixa que fica pronta no meio da reprodução entra na posição atual.
    if (_tocando && _audivel(id)) _entrarAgora(f);
    _epoca++;
    _emitir();
  }

  void remover(String id) {
    final f = _faixas.remove(id);
    if (f == null) return;
    _pararVoz(f);
    if (_soloId == id) _soloId = null;
    if (_faixas.isEmpty && _tocando) pausar();
    _epoca++;
    _emitir();
  }

  /// Ajuste ao vivo, inclusive de valores ainda não salvos no servidor.
  void ajustar(String id, {double? delayMs, double? volume, bool? mudo, double? velocidade}) {
    final f = _faixas[id];
    if (f == null) return;
    final mudouTempo =
        (delayMs != null && delayMs != f.delayMs) || (velocidade != null && velocidade != f.velocidade);
    f
      ..delayMs = delayMs ?? f.delayMs
      ..volume = volume ?? f.volume
      ..mudo = mudo ?? f.mudo
      ..velocidade = velocidade ?? f.velocidade;
    if (f.voz case final voz?) _saida.volume(voz, f.ganho);
    if (mudouTempo) {
      if (_tocando && _audivel(id)) {
        _pararVoz(f);
        _entrarAgora(f);
      }
      _epoca++;
    }
    _emitir();
  }

  // ---------- transporte ----------

  void tocar() {
    if (_tocando) {
      if (_soloId == null) return;
      // Estava ouvindo uma camada sozinha: passa para o mix sem perder a posição.
      final de = posicao;
      _pararVozes();
      _soloId = null;
      _comecar(de);
      return;
    }
    _soloId = null;
    if (_faixas.isEmpty) return;
    // No fim do projeto, tocar de novo recomeça (do loop, se houver).
    if (_fimAtivo > 0 && _posicao >= _fimAtivo) _posicao = 0;
    if (_loop case final l? when _posicao < l.inicio || _posicao >= l.fim) _posicao = l.inicio;
    _comecar(_posicao);
  }

  /// "Ouvir só esta camada" a partir da posição atual; de novo na mesma camada, pausa.
  void tocarSolo(String id) {
    if (!_faixas.containsKey(id)) return;
    if (_tocando && _soloId == id) return pausar();
    var de = posicao;
    if (_tocando) _pararVozes();
    _soloId = id;
    if (de >= _fimAtivo) de = 0;
    _comecar(de);
  }

  void alternar() => _tocando ? pausar() : tocar();

  void pausar() {
    if (!_tocando) return;
    _posicao = posicao;
    _pararVozes();
    _tocando = false;
    _soloId = null;
    _relogio?.cancel();
    _emitir();
  }

  void parar() {
    pausar();
    _posicao = 0;
    _epoca++;
    _emitir();
  }

  void irPara(double segundos) {
    final p = limitarPosicao(segundos, _duracao);
    if (_tocando) {
      _pararVozes();
      _partir(p);
    } else {
      _posicao = p;
    }
    _epoca++;
    _emitir();
  }

  void definirLoop(double? inicio, [double? fim]) {
    _loop = inicio == null || fim == null ? null : normalizarLoop(inicio, fim, _duracao);
    _epoca++;
    _emitir();
  }

  double get posicao => _tocando ? limitarPosicao(math.max(_posicao, _bruta), _duracao) : _posicao;

  double get _bruta => _posicao + (_saida.agora - _partiuEm);

  /// Verifica fim de loop e de projeto. Roda sozinho enquanto toca; público para os testes.
  void verificar() {
    if (!_tocando) return;
    if (_loop case final l? when _bruta >= l.fim) return irPara(l.inicio);
    if (_bruta >= _fimAtivo) {
      pausar();
      _posicao = 0;
      _epoca++;
      _emitir();
    }
  }

  @override
  void dispose() {
    _descartado = true;
    _relogio?.cancel();
    _pararVozes();
    _faixas.clear();
    super.dispose();
  }

  // ---------- internos ----------

  double get _duracao => _faixas.values.fold(0, (t, f) => math.max(t, f.fim));

  double get _fimAtivo => _faixas[_soloId]?.fim ?? _duracao;

  bool _audivel(String id) => _soloId == null || _soloId == id;

  void _comecar(double de) {
    _tocando = true;
    _partir(limitarPosicao(de, _duracao));
    _relogio?.cancel();
    _relogio = Timer.periodic(intervalo, (_) => verificar());
    _epoca++;
    _emitir();
  }

  void _partir(double de) {
    _posicao = de;
    // Um único instante para todas as faixas: é o que as mantém sincronizadas entre si.
    _partiuEm = _saida.agora + _saida.antecedencia;
    for (final MapEntry(:key, :value) in _faixas.entries) {
      if (_audivel(key)) _iniciarVoz(value, de, _partiuEm);
    }
  }

  /// Entra com a reprodução já em andamento, mirando um instante logo à frente.
  void _entrarAgora(_Faixa f) {
    final em = math.max(_partiuEm, _saida.agora + _saida.antecedencia);
    _iniciarVoz(f, _posicao + (em - _partiuEm), em);
  }

  void _iniciarVoz(_Faixa f, double de, double em) {
    final (offset, espera) = switch (planejarEntrada(de, f.delay, f.duracao)) {
      EntraAgora(:final offset) => (offset, 0.0),
      EntraDepois(:final espera) => (0.0, espera),
      JaTerminou() => (null, 0.0),
    };
    if (offset == null) return;
    f.voz = _saida.iniciar((
      fonte: f.fonte,
      em: em + espera,
      offset: offset * f.velocidade,
      volume: f.ganho,
      velocidade: f.velocidade,
    ));
  }

  void _pararVoz(_Faixa f) {
    if (f.voz case final voz?) _saida.parar(voz);
    f.voz = null;
  }

  void _pararVozes() => _faixas.values.forEach(_pararVoz);
}
