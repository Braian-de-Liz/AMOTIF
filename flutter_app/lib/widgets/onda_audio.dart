import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

import '../core/tema.dart';

/// Forma de onda de um áudio real, em barras, com a parte tocada em outra cor.
class OndaAudio extends StatelessWidget {
  const OndaAudio({super.key, required this.picos, this.cor = Cores.medio, this.corTocada = Cores.tinta, this.altura = 92, this.progresso, this.aoTocar});

  final Float32List picos;
  final Color cor;
  final Color corTocada;
  final double altura;

  /// Fração tocada, de 0 a 1.
  final ValueListenable<double>? progresso;
  final ValueChanged<double>? aoTocar;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (_, c) => GestureDetector(
          behavior: HitTestBehavior.opaque,
          onTapUp: aoTocar == null ? null : (d) => aoTocar!((d.localPosition.dx / c.maxWidth).clamp(0, 1)),
          child: RepaintBoundary(
            child: CustomPaint(
              size: Size(c.maxWidth, altura),
              painter: PintorOndaAudio(picos: picos, cor: cor, corTocada: corTocada, progresso: progresso),
            ),
          ),
        ),
      );
}

class PintorOndaAudio extends CustomPainter {
  PintorOndaAudio({required this.picos, required this.cor, required this.corTocada, this.progresso})
      // O piso evita que o ruído de um trecho mudo apareça como uma onda cheia.
      : _maior = picos.fold(0.02, math.max),
        super(repaint: progresso);

  final Float32List picos;
  final Color cor;
  final Color corTocada;
  final ValueListenable<double>? progresso;
  final double _maior;

  static const _passo = 3.0;

  @override
  void paint(Canvas canvas, Size size) {
    if (picos.isEmpty || size.width <= 0) return;
    final barras = math.max(1, size.width ~/ _passo);
    final cursor = (progresso?.value ?? 0) * size.width;
    // Só o que está à vista: com zoom, a onda chega a centenas de milhares de pixels.
    final visivel = canvas.getLocalClipBounds();
    final de = math.max(0, visivel.left ~/ _passo), ate = math.min(barras, visivel.right ~/ _passo + 1);
    final antes = Paint()..color = corTocada;
    final depois = Paint()..color = cor;
    for (var i = de; i < ate; i++) {
      final a = i * picos.length ~/ barras;
      final b = math.max(a + 1, (i + 1) * picos.length ~/ barras);
      var p = 0.0;
      for (var k = a; k < b && k < picos.length; k++) {
        p = math.max(p, picos[k]);
      }
      final h = math.max(2.0, p / _maior * size.height);
      final x = i * _passo;
      canvas.drawRRect(
          RRect.fromRectAndRadius(Rect.fromLTWH(x, (size.height - h) / 2, 2, h), const Radius.circular(1)),
          x < cursor ? antes : depois);
    }
    if (cursor > 0) canvas.drawRect(Rect.fromLTWH(cursor, 0, 1, size.height), antes);
  }

  @override
  bool shouldRepaint(PintorOndaAudio o) =>
      o.picos != picos || o.cor != cor || o.corTocada != corTocada || o.progresso != progresso;
}
