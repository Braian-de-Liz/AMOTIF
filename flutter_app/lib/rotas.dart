import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';

import 'core/sessao.dart';
import 'core/validacao.dart';
import 'estudio/gravar_camada.dart';
import 'estudio/novo_estudio.dart';
import 'estudio/pagina_estudio.dart';
import 'paginas/cadastro.dart';
import 'paginas/convites.dart';
import 'paginas/entrar_convite.dart';
import 'paginas/favoritos.dart';
import 'paginas/feed.dart';
import 'paginas/login.dart';
import 'paginas/nao_encontrada.dart';
import 'paginas/perfil.dart';
import 'paginas/perfil_publico.dart';
import 'widgets/dialogos.dart';
import 'widgets/navegacao.dart';

/// Os mesmos endereços do site, para os links funcionarem nos dois.
GoRouter criarRotas(Sessao sessao, {String inicio = '/'}) => GoRouter(
      navigatorKey: chaveNavegador,
      initialLocation: inicio,
      refreshListenable: sessao,
      redirect: (context, estado) {
        if (sessao.carregando) return null;
        final caminho = estado.matchedLocation;
        final publica = caminho == '/' || caminho == '/cadastro';
        final logado = sessao.usuario != null;
        if (!logado && !publica && _protegida(estado.uri.path)) {
          return Uri(path: '/', queryParameters: {'de': estado.uri.toString()}).toString();
        }
        if (logado && publica) return destinoSeguro(estado.uri.queryParameters['de']);
        return null;
      },
      routes: [
        _rota('/', (_) => const PaginaLogin()),
        _rota('/cadastro', (_) => const PaginaCadastro()),
        ShellRoute(
          builder: (_, estado, child) => Moldura(caminho: estado.uri.path, child: child),
          routes: [
            _rota('/home', (_) => const PaginaFeed()),
            _rota('/usuario', (_) => const PaginaPerfil()),
            _rota('/usuario/:id', (e) => PaginaPerfilPublico(id: e.pathParameters['id']!)),
            _rota('/novo-studio', (_) => const PaginaNovoEstudio()),
            _rota('/studio/:id', (e) => PaginaEstudio(id: e.pathParameters['id']!)),
            _rota('/studio/:id/gravar', (e) => PaginaGravarCamada(projetoId: e.pathParameters['id']!)),
            _rota('/convites', (_) => const PaginaConvites()),
            _rota('/convite/:token', (e) => PaginaEntrarConvite(token: e.pathParameters['token']!)),
            _rota('/favoritos', (_) => const PaginaFavoritos()),
          ],
        ),
      ],
      errorBuilder: (_, _) => const PaginaNaoEncontrada(),
    );

bool _protegida(String caminho) =>
    caminho == '/home' || caminho.startsWith('/usuario') || destinoSeguro(caminho) == caminho;

/// Telas trocam sem animação de empilhar: a navegação é lateral, por abas.
/// A chave é o endereço, então `/usuario/1` e `/usuario/2` são telas diferentes.
GoRoute _rota(String caminho, Widget Function(GoRouterState) tela) => GoRoute(
      path: caminho,
      pageBuilder: (_, estado) => CustomTransitionPage(
        key: ValueKey(estado.uri.path),
        transitionDuration: const Duration(milliseconds: 160),
        reverseTransitionDuration: const Duration(milliseconds: 120),
        transitionsBuilder: (_, anim, _, child) => FadeTransition(opacity: anim, child: child),
        child: tela(estado),
      ),
    );
