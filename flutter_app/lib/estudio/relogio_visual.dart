import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';

import '../audio/motor.dart';

/// Posição do motor a cada quadro da tela. Um só para todas as faixas, e parado enquanto nada toca.
class RelogioVisual extends ValueNotifier<double> {
  RelogioVisual(this.motor, TickerProvider vsync) : super(0) {
    _ticker = vsync.createTicker((_) => value = motor.posicao);
    motor.addListener(_aoMudar);
  }

  final MotorReproducao motor;
  late final Ticker _ticker;

  void _aoMudar() {
    value = motor.posicao;
    final tocando = motor.estado.tocando;
    if (tocando && !_ticker.isActive) {
      _ticker.start();
    } else if (!tocando && _ticker.isActive) {
      _ticker.stop();
    }
  }

  @override
  void dispose() {
    motor.removeListener(_aoMudar);
    _ticker.dispose();
    super.dispose();
  }
}

/// Um valor calculado a partir de outro, para repintar só quem depende dele.
class Derivado extends ChangeNotifier implements ValueListenable<double> {
  Derivado(this._origem, this._calcular) {
    _origem.addListener(notifyListeners);
  }

  final Listenable _origem;
  final double Function() _calcular;

  @override
  double get value => _calcular();

  @override
  void dispose() {
    _origem.removeListener(notifyListeners);
    super.dispose();
  }
}
