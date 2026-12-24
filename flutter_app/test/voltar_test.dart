import 'package:amotif/core/api.dart';
import 'package:amotif/core/sessao.dart';
import 'package:amotif/main.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:material_ui/material_ui.dart';

/// O Android só entrega o "voltar" ao app se ele avisar antes que vai tratá-lo.
void main() {
  testWidgets('com uma janela aberta, voltar fecha a janela e não o app', (t) async {
    t.view.physicalSize = const Size(400, 900);
    t.view.devicePixelRatio = 1;
    addTearDown(t.view.reset);
    final avisos = <bool>[];
    t.binding.defaultBinaryMessenger.setMockMethodCallHandler(SystemChannels.platform, (c) async {
      if (c.method == 'SystemNavigator.setFrameworkHandlesBack') avisos.add(c.arguments as bool);
      return null;
    });
    t.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
    final api = Api();
    final sessao = Sessao(api);
    await t.pumpWidget(AmotifApp(api: api, sessao: sessao));
    await t.runAsync(sessao.carregar);
    await t.pumpAndSettle();
    await t.tap(find.text('Esqueci minha senha'));
    await t.pumpAndSettle();
    expect(find.text('Recuperação de Acesso'), findsOneWidget);
    expect(avisos.last, isTrue);
    await t.binding.handlePopRoute();
    await t.pumpAndSettle();
    expect(find.text('Recuperação de Acesso'), findsNothing);
    expect(avisos.last, isFalse);
  }, variant: TargetPlatformVariant.only(TargetPlatform.android));
}
