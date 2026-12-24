import 'package:amotif/core/tema.dart';
import 'package:amotif/estudio/fluxo.dart';
import 'package:amotif/widgets/comuns.dart';
import 'package:amotif/widgets/deslizante.dart';
import 'package:amotif/widgets/navegacao.dart';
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

  test('voltar do Android segue a hierarquia das telas', () {
    expect(destinoVoltar('/home', '/home'), isNull); // sai do app
    expect(destinoVoltar('/favoritos', '/favoritos'), '/home');
    expect(destinoVoltar('/studio/1/gravar', '/usuario'), '/studio/1');
    expect(destinoVoltar('/studio/1', '/usuario'), '/usuario');
    expect(destinoVoltar('/usuario/2', '/home'), '/home');
  });

  testWidgets('voltar no fluxo recua a etapa e só descarta o take com confirmação', (t) async {
    var etapa = 1, descartou = 0;
    await t.pumpWidget(_app(StatefulBuilder(
        builder: (_, set) => VoltarNoFluxo(
            etapa: etapa,
            temTake: true,
            aoRecuar: () => set(() => etapa--),
            aoDescartar: () => descartou++,
            child: const SizedBox()))));
    await t.binding.handlePopRoute();
    await t.pumpAndSettle();
    expect(etapa, 0);

    await t.binding.handlePopRoute();
    await t.pumpAndSettle();
    await t.tap(find.text('Cancelar'));
    await t.pumpAndSettle();
    expect(descartou, 0);

    await t.binding.handlePopRoute();
    await t.pumpAndSettle();
    await t.tap(find.text('Descartar'));
    await t.pumpAndSettle();
    expect(descartou, 1);
  });

  testWidgets('"próximo" no teclado leva de um campo ao seguinte', (t) async {
    final a = TextEditingController(), b = TextEditingController();
    await t.pumpWidget(_app(Column(children: [
      Campo(rotulo: 'E-mail', controle: a),
      CampoSenha(rotulo: 'Senha', controle: b),
      Campo(rotulo: 'Outro', controle: TextEditingController()),
    ])));
    await t.tap(find.byType(TextField).at(0));
    for (final i in [1, 2]) {
      await t.testTextInput.receiveAction(TextInputAction.next);
      await t.pump();
      expect(t.widget<EditableText>(find.byType(EditableText).at(i)).focusNode.hasFocus, isTrue, reason: 'campo $i');
    }
  });
}
