import 'package:amotif/core/tema.dart';
import 'package:amotif/estudio/fluxo.dart';
import 'package:amotif/widgets/deslizante.dart';
import 'package:amotif/widgets/onda_audio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

Widget _app(Widget w) => MaterialApp(theme: criarTema(), home: Scaffold(body: Center(child: w)));

void main() {
  testWidgets('deslizante descreve a si mesmo e não cobre a página para leitores de tela', (t) async {
    final semantica = t.ensureSemantics();
    var valor = 0.5;
    await t.pumpWidget(_app(StatefulBuilder(
        builder: (_, set) => SizedBox(
            width: 200, child: Deslizante(nome: 'Volume', valor: valor, aoMudar: (v) => set(() => valor = v))))));
    expect(t.getSemantics(find.byType(Deslizante)),
        isSemantics(isSlider: true, label: 'Volume', value: '50%', increasedValue: '55%', decreasedValue: '45%'));

    var vazios = 0;
    void visitar(SemanticsNode n) {
      final cheio = n.rect.width >= 800 && n.rect.height >= 600;
      if (cheio && n.childrenCount == 0) vazios++;
      n.visitChildren((f) {
        visitar(f);
        return true;
      });
    }

    visitar(t.binding.renderViews.first.owner!.semanticsOwner!.rootSemanticsNode!);
    expect(vazios, 0);
    await t.drag(find.byType(Slider), const Offset(60, 0));
    await t.pump();
    expect(valor, greaterThan(0.6));
    semantica.dispose();
  });

  testWidgets('tocar na onda informa a fração', (t) async {
    double? fracao;
    await t.pumpWidget(_app(SizedBox(
        width: 400,
        child: OndaAudio(picos: Float32List.fromList(List.filled(100, .5)), aoTocar: (f) => fracao = f))));
    final r = t.getRect(find.byType(OndaAudio));
    await t.tapAt(Offset(r.left + r.width * .25, r.center.dy));
    expect(fracao, closeTo(.25, .01));
  });

  testWidgets('só dá para voltar às etapas já feitas', (t) async {
    final idas = <int>[];
    await t.pumpWidget(_app(Etapas(nomes: const ['Gravar', 'Editar', 'Enviar'], atual: 1, aoVoltar: idas.add)));
    await t.tap(find.text('Enviar'));
    await t.tap(find.text('Editar'));
    await t.tap(find.text('Gravar'));
    expect(idas, [0]);
  });
}
