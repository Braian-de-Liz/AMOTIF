import 'dart:async';

import 'package:app_links/app_links.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import 'audio/previa.dart';
import 'core/api.dart';
import 'core/sessao.dart';
import 'core/tema.dart';
import 'rotas.dart';
import 'widgets/comuns.dart';
import 'widgets/dialogos.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  final api = Api();
  await api.iniciar();
  final sessao = Sessao(api);
  sessao.carregar().ignore();
  runApp(AmotifApp(api: api, sessao: sessao));
}

class AmotifApp extends StatefulWidget {
  const AmotifApp({super.key, required this.api, required this.sessao});

  final Api api;
  final Sessao sessao;

  @override
  State<AmotifApp> createState() => _AmotifAppState();
}

class _AmotifAppState extends State<AmotifApp> {
  late final GoRouter _rotas = criarRotas(widget.sessao);
  late final _previa = TocadorPrevia(widget.api);
  StreamSubscription<Uri>? _links;

  @override
  void initState() {
    super.initState();
    // Links de convite levam direto à tela certa.
    _links = AppLinks().uriLinkStream.listen(_abrirLink, onError: (_) {});
  }

  void _abrirLink(Uri uri) {
    // amotif://convite/TOKEN traz "convite" como host; https://site/convite/TOKEN, no caminho.
    final partes = [if (uri.scheme == 'amotif' && uri.host.isNotEmpty) uri.host, ...uri.pathSegments];
    if (partes.length == 2 && partes.first == 'convite') _rotas.go('/convite/${Uri.encodeComponent(partes[1])}');
  }

  @override
  void dispose() {
    _links?.cancel();
    _previa.dispose();
    _rotas.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => MultiProvider(
        providers: [
          Provider.value(value: widget.api),
          ChangeNotifierProvider.value(value: widget.sessao),
          ChangeNotifierProvider.value(value: _previa),
        ],
        child: MaterialApp.router(
          title: 'AMOTIF',
          debugShowCheckedModeBanner: false,
          theme: criarTema(),
          locale: const Locale('pt', 'BR'),
          supportedLocales: const [Locale('pt', 'BR')],
          localizationsDelegates: GlobalMaterialLocalizations.delegates,
          routerConfig: _rotas,
          builder: (context, child) => AnnotatedRegion(
            // As barras do sistema são transparentes sobre um app claro: ícones escuros.
            value: SystemUiOverlayStyle.dark.copyWith(
                statusBarColor: Colors.transparent,
                systemNavigationBarColor: Colors.transparent,
                systemNavigationBarIconBrightness: Brightness.dark,
                systemNavigationBarContrastEnforced: false),
            child: CamadaDeAvisos(
              child: context.select((Sessao s) => s.carregando)
                  ? const Scaffold(body: Center(child: Carregando()))
                  : child!,
            ),
          ),
        ),
      );
}
