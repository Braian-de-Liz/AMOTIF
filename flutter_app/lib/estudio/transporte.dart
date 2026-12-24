import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../audio/motor.dart';
import '../audio/reproducao.dart';
import '../core/tema.dart';

/// Atalhos do estúdio: espaço, Home, End e setas. Só recebe as teclas que ninguém dentro usou,
/// e nunca enquanto a pessoa digita.
class AtalhosTransporte extends StatefulWidget {
  const AtalhosTransporte({super.key, required this.motor, required this.child});

  final MotorReproducao motor;
  final Widget child;

  @override
  State<AtalhosTransporte> createState() => _AtalhosTransporteState();
}

class _AtalhosTransporteState extends State<AtalhosTransporte> {
  final _escopo = FocusScopeNode(debugLabel: 'estúdio');

  @override
  void dispose() {
    _escopo.dispose();
    super.dispose();
  }

  KeyEventResult _tecla(FocusNode _, KeyEvent e) {
    final teclado = HardwareKeyboard.instance;
    if (e is KeyUpEvent || teclado.isControlPressed || teclado.isMetaPressed || teclado.isAltPressed || digitando()) {
      return KeyEventResult.ignored;
    }
    final m = widget.motor;
    final passo = teclado.isShiftPressed ? 1.0 : 5.0;
    switch (e.logicalKey) {
      // Com um botão em foco, a barra de espaço é dele.
      case LogicalKeyboardKey.space when e is KeyDownEvent && FocusManager.instance.primaryFocus == _escopo:
        m.alternar();
      case LogicalKeyboardKey.home:
        m.irPara(0);
      case LogicalKeyboardKey.end:
        m.irPara(m.estado.duracao);
      case LogicalKeyboardKey.arrowLeft:
        m.irPara(m.posicao - passo);
      case LogicalKeyboardKey.arrowRight:
        m.irPara(m.posicao + passo);
      default:
        return KeyEventResult.ignored;
    }
    return KeyEventResult.handled;
  }

  @override
  Widget build(BuildContext context) =>
      FocusScope(node: _escopo, autofocus: true, onKeyEvent: _tecla, child: widget.child);
}

/// Se o foco está num campo de texto.
bool digitando() {
  final c = FocusManager.instance.primaryFocus?.context;
  return c != null && (c.widget is EditableText || c.findAncestorWidgetOfExactType<EditableText>() != null);
}

class BarraTransporte extends StatelessWidget {
  const BarraTransporte({super.key, required this.motor, required this.posicao});

  final MotorReproducao motor;
  final ValueListenable<double> posicao;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: motor,
        builder: (context, _) {
          final e = motor.estado;
          final pronto = e.duracao > 0;
          final larga = MediaQuery.sizeOf(context).width >= 640;
          final botoes = Row(mainAxisSize: MainAxisSize.min, children: [
            IconButton(
                tooltip: 'Parar e voltar ao início',
                onPressed: pronto ? motor.parar : null,
                icon: const Icon(LucideIcons.square, size: 17)),
            const SizedBox(width: 4),
            IconButton.filled(
                tooltip: e.tocando ? 'Pausar (Espaço)' : 'Ouvir tudo (Espaço)',
                style: IconButton.styleFrom(
                    backgroundColor: Cores.musgo, foregroundColor: Cores.branco, minimumSize: const Size.square(44)),
                onPressed: pronto ? motor.alternar : null,
                icon: Icon(e.tocando ? LucideIcons.pause : LucideIcons.play, size: 20)),
            const SizedBox(width: 12),
            ValueListenableBuilder(
                valueListenable: posicao,
                builder: (_, p, _) => Text('${formatarRelogio(p)} / ${formatarRelogio(e.duracao)}',
                    style: Textos.mono(13, cor: Cores.tinta))),
          ]);
          final loop = e.loop == null || !pronto
              ? larga
                  ? const Text('Arraste na linha para repetir um trecho', style: Textos.pequeno)
                  : null
              : Tooltip(
                  message: 'Parar de repetir o trecho',
                  child: ActionChip(
                    onPressed: () => motor.definirLoop(null),
                    backgroundColor: const Color(0x1F8A6A14),
                    side: const BorderSide(color: Color(0x668A6A14)),
                    avatar: const Icon(LucideIcons.repeat, size: 14, color: Cores.latao),
                    label: Text('${formatarRelogio(e.loop!.inicio)}–${formatarRelogio(e.loop!.fim)}  ✕',
                        style: Textos.mono(12, cor: Cores.latao)),
                  ),
                );
          final linha = _Linha(motor: motor, posicao: posicao);
          return Container(
            padding: EdgeInsets.symmetric(horizontal: larga ? 24 : 12, vertical: 8),
            decoration: const BoxDecoration(
              color: Cores.branco,
              border: Border(top: BorderSide(color: Cores.borda)),
              boxShadow: [BoxShadow(color: Color(0x14000000), blurRadius: 18, offset: Offset(0, -4))],
            ),
            child: larga
                ? Row(children: [
                    botoes,
                    const SizedBox(width: 20),
                    Expanded(child: linha),
                    const SizedBox(width: 20),
                    loop!,
                  ])
                : Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                    linha,
                    Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [botoes, ?loop]),
                  ]),
          );
        },
      );
}

/// Linha do tempo: clique vai ao ponto; arraste escolhe o trecho a repetir.
class _Linha extends StatefulWidget {
  const _Linha({required this.motor, required this.posicao});

  final MotorReproducao motor;
  final ValueListenable<double> posicao;

  @override
  State<_Linha> createState() => _LinhaState();
}

class _LinhaState extends State<_Linha> {
  (double, double)? _selecao;

  @override
  Widget build(BuildContext context) {
    final m = widget.motor;
    final duracao = m.estado.duracao;
    return LayoutBuilder(builder: (_, c) {
      double fracao(double x) => (x / c.maxWidth).clamp(0.0, 1.0);
      final loop = m.estado.loop;
      final (double, double)? regiao = _selecao ??
          (loop != null && duracao > 0 ? (loop.inicio / duracao, loop.fim / duracao) : null);
      return Semantics(
        slider: true,
        label: 'Posição da reprodução',
        value: formatarRelogio(m.posicao),
        increasedValue: formatarRelogio(m.posicao + 5),
        decreasedValue: formatarRelogio(m.posicao - 5),
        onIncrease: () => m.irPara(m.posicao + 5),
        onDecrease: () => m.irPara(m.posicao - 5),
        child: MouseRegion(
          cursor: SystemMouseCursors.click,
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTapUp: duracao <= 0 ? null : (d) => m.irPara(fracao(d.localPosition.dx) * duracao),
            onHorizontalDragStart: duracao <= 0
                ? null
                : (d) => setState(() => _selecao = (fracao(d.localPosition.dx), fracao(d.localPosition.dx))),
            onHorizontalDragUpdate: (d) {
              if (_selecao case (final a, _)?) setState(() => _selecao = (a, fracao(d.localPosition.dx)));
            },
            onHorizontalDragCancel: () => setState(() => _selecao = null),
            onHorizontalDragEnd: (_) {
              final s = _selecao;
              setState(() => _selecao = null);
              if (s == null) return;
              // Arrasto curto demais para um loop vale como clique.
              normalizarLoop(s.$1 * duracao, s.$2 * duracao, duracao) == null
                  ? m.irPara(s.$2 * duracao)
                  : m.definirLoop(s.$1 * duracao, s.$2 * duracao);
            },
            child: SizedBox(
              height: 36,
              child: CustomPaint(painter: _PintorLinha(widget.posicao, duracao, regiao)),
            ),
          ),
        ),
      );
    });
  }
}

class _PintorLinha extends CustomPainter {
  _PintorLinha(this.posicao, this.duracao, this.regiao) : super(repaint: posicao);

  final ValueListenable<double> posicao;
  final double duracao;
  final (double, double)? regiao;

  @override
  void paint(Canvas canvas, Size s) {
    final y = s.height / 2;
    RRect barra(double x, double w, double h) =>
        RRect.fromRectAndRadius(Rect.fromLTWH(x, y - h / 2, w, h), Radius.circular(h > 10 ? 4 : h / 2));
    canvas.drawRRect(barra(0, s.width, 6), Paint()..color = Cores.suave);
    final x = duracao > 0 ? (posicao.value / duracao).clamp(0.0, 1.0) * s.width : 0.0;
    canvas.drawRRect(barra(0, x, 6), Paint()..color = Cores.medio);
    if (regiao case (final a, final b)?) {
      final de = (a < b ? a : b) * s.width;
      canvas.drawRRect(barra(de, (a - b).abs() * s.width, 24), Paint()..color = const Color(0x408A6A14));
    }
    if (duracao > 0) canvas.drawRRect(barra(x - 1.5, 3, 26), Paint()..color = Cores.tinta);
  }

  @override
  bool shouldRepaint(_PintorLinha o) => o.duracao != duracao || o.regiao != regiao || o.posicao != posicao;
}
