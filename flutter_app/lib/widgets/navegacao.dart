import 'dart:async';

import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/api.dart';
import '../core/formato.dart';
import '../core/sessao.dart';
import '../core/tema.dart';
import '../models/modelos.dart';
import 'comuns.dart';

const _destinos = [
  ('/home', 'Explorar', LucideIcons.house),
  ('/novo-studio', 'Criar Projeto', LucideIcons.circlePlus),
  ('/usuario', 'Perfil', LucideIcons.user),
  ('/convites', 'Convites', LucideIcons.mail),
  ('/favoritos', 'Favoritos', LucideIcons.bookmark),
];

/// Barra de navegação + tela atual. No celular, os destinos descem para o rodapé.
/// Para onde o botão voltar do Android leva. As telas trocam sem empilhar, então o destino sai
/// do endereço: da gravação ao estúdio, das telas internas à última aba e das abas ao feed.
/// Null no feed, onde voltar sai do app.
String? destinoVoltar(String caminho, String ultimaAba) {
  if (caminho == '/home') return null;
  if (_destinos.any((d) => d.$1 == caminho)) return '/home';
  if (caminho.startsWith('/studio/') && caminho.endsWith('/gravar')) {
    return caminho.substring(0, caminho.length - '/gravar'.length);
  }
  return ultimaAba;
}

class Moldura extends StatefulWidget {
  const Moldura({super.key, required this.caminho, required this.child});

  final String caminho;
  final Widget child;

  @override
  State<Moldura> createState() => _MolduraState();
}

class _MolduraState extends State<Moldura> {
  var _ultimaAba = '/home';

  String get caminho => widget.caminho;
  Widget get child => widget.child;

  bool _ativo(String destino) => caminho == destino || (destino == '/usuario' && caminho.startsWith('/usuario/'));

  @override
  Widget build(BuildContext context) {
    final larga = telaLarga(context);
    // Criar projeto é um passo, não um lugar para onde voltar.
    if (caminho != '/novo-studio' && _destinos.any((d) => d.$1 == caminho)) _ultimaAba = caminho;
    final voltar = destinoVoltar(caminho, _ultimaAba);
    return PopScope(
      canPop: voltar == null,
      onPopInvokedWithResult: (saiu, _) => saiu || voltar == null ? null : context.go(voltar),
      child: Scaffold(
        body: SafeArea(
          bottom: false,
          child: Column(
            children: [
              Container(
                padding: EdgeInsets.symmetric(horizontal: larga ? 28 : 16, vertical: larga ? 9 : 7),
                decoration: const BoxDecoration(
                  color: Cores.branco,
                  border: Border(bottom: BorderSide(color: Cores.borda)),
                ),
                child: Material(
                  type: MaterialType.transparency,
                  child: Row(
                    children: [
                      InkWell(
                        onTap: () => context.go('/home'),
                        borderRadius: BorderRadius.circular(8),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            Image.asset('assets/images/logo.png', width: 34, height: 34, excludeFromSemantics: true),
                            const SizedBox(width: 8),
                            const Text(
                              'AMOTIF',
                              style: TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w700,
                                color: Cores.musgo,
                                letterSpacing: -0.4,
                              ),
                            ),
                          ],
                        ),
                      ),
                      Expanded(
                        child: larga
                            ? Row(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  for (final (rota, nome, icone) in _destinos)
                                    _ItemTopo(nome, icone, ativo: _ativo(rota), aoTocar: () => context.go(rota)),
                                ],
                              )
                            : const SizedBox(),
                      ),
                      const SinoNotificacoes(),
                      const SizedBox(width: 8),
                      if (MediaQuery.sizeOf(context).width > 980)
                        TextButton.icon(
                          onPressed: () => context.read<Sessao>().sair(),
                          icon: const Icon(LucideIcons.logOut, size: 17),
                          label: const Text('Sair'),
                          style: TextButton.styleFrom(foregroundColor: Cores.texto2),
                        )
                      else
                        BotaoIcone(
                          LucideIcons.logOut,
                          dica: 'Sair da conta',
                          aoTocar: () => context.read<Sessao>().sair(),
                        ),
                    ],
                  ),
                ),
              ),
              Expanded(child: child),
            ],
          ),
        ),
        bottomNavigationBar: larga
            ? null
            : Container(
                decoration: const BoxDecoration(
                  color: Cores.branco,
                  border: Border(top: BorderSide(color: Cores.borda)),
                ),
                padding: EdgeInsets.fromLTRB(5, 5, 5, 5 + MediaQuery.paddingOf(context).bottom),
                child: Row(
                  children: [
                    for (final (rota, nome, icone) in _destinos)
                      Expanded(
                        child: _ItemRodape(nome, icone, ativo: _ativo(rota), aoTocar: () => context.go(rota)),
                      ),
                  ],
                ),
              ),
      ),
    );
  }
}

class _ItemTopo extends StatelessWidget {
  const _ItemTopo(this.nome, this.icone, {required this.ativo, required this.aoTocar});

  final String nome;
  final IconData icone;
  final bool ativo;
  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) {
    final cor = ativo ? Cores.musgo : Cores.texto2;
    return Semantics(
      selected: ativo,
      button: true,
      child: InkWell(
        onTap: aoTocar,
        borderRadius: BorderRadius.circular(8),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 9),
          child: Container(
            padding: const EdgeInsets.symmetric(vertical: 8),
            decoration: BoxDecoration(
              border: Border(bottom: BorderSide(width: 2, color: ativo ? Cores.musgo : Colors.transparent)),
            ),
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(icone, size: 19, color: cor),
                const SizedBox(width: 6),
                Text(
                  nome,
                  style: TextStyle(fontSize: 13, color: cor, fontWeight: ativo ? FontWeight.w600 : FontWeight.w500),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _ItemRodape extends StatelessWidget {
  const _ItemRodape(this.nome, this.icone, {required this.ativo, required this.aoTocar});

  final String nome;
  final IconData icone;
  final bool ativo;
  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) {
    final cor = ativo ? Cores.musgo : Cores.texto2;
    return Semantics(
      selected: ativo,
      button: true,
      child: Material(
        color: ativo ? const Color(0x1A5C7A44) : Colors.transparent,
        borderRadius: BorderRadius.circular(8),
        child: InkWell(
          onTap: aoTocar,
          borderRadius: BorderRadius.circular(8),
          child: SizedBox(
            height: 52,
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(icone, size: 21, color: cor),
                const SizedBox(height: 3),
                Text(
                  nome,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(fontSize: 11, color: cor, fontWeight: ativo ? FontWeight.w600 : FontWeight.w500),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// Sino com contador; consulta a API a cada 2 minutos enquanto o app está à vista.
class SinoNotificacoes extends StatefulWidget {
  const SinoNotificacoes({super.key});

  @override
  State<SinoNotificacoes> createState() => _SinoNotificacoesState();
}

class _SinoNotificacoesState extends State<SinoNotificacoes> {
  final _itens = ValueNotifier<List<Notificacao>>(const []);
  final _painel = OverlayPortalController();
  final _ancora = LayerLink();
  late final Timer _relogio;
  late final AppLifecycleListener _ciclo;
  var _visivel = true;
  var _marcando = false;

  Api get _api => context.read<Api>();

  @override
  void initState() {
    super.initState();
    _buscar();
    _relogio = Timer.periodic(const Duration(minutes: 2), (_) => _visivel ? _buscar() : null);
    _ciclo = AppLifecycleListener(
      onHide: () => _visivel = false,
      onShow: () {
        _visivel = true;
        _buscar();
      },
    );
  }

  @override
  void dispose() {
    _relogio.cancel();
    _ciclo.dispose();
    _itens.dispose();
    super.dispose();
  }

  Future<void> _buscar() async {
    try {
      final r = await _api.get('/notifications');
      if (mounted) _itens.value = lista(r['notificacoes'], Notificacao.fromJson);
    } on ApiErro catch (e) {
      debugPrint('Erro ao buscar notificações: $e');
    }
  }

  Future<void> _marcarTodas() async {
    if (_marcando) return;
    _marcando = true;
    try {
      await _api.patch('/notifications/read-all', <String, dynamic>{});
      if (mounted) _itens.value = [for (final n in _itens.value) n.comoLida()];
    } on ApiErro catch (e) {
      debugPrint('Erro ao marcar notificações: $e');
    } finally {
      _marcando = false;
    }
  }

  void _abrir(Notificacao n) {
    if (!n.lida) {
      _itens.value = [for (final i in _itens.value) i.id == n.id ? i.comoLida() : i];
      _api.patch('/notifications/${n.id}/read', <String, dynamic>{}).ignore();
    }
    if (n.destino case final d?) {
      _painel.hide();
      context.go(d);
    }
  }

  @override
  Widget build(BuildContext context) => CompositedTransformTarget(
    link: _ancora,
    child: OverlayPortal(
      controller: _painel,
      overlayChildBuilder: _construirPainel,
      child: ValueListenableBuilder(
        valueListenable: _itens,
        builder: (_, itens, _) {
          final novas = itens.where((n) => !n.lida).length;
          return IconButton(
            tooltip: novas > 0 ? 'Notificações ($novas não lidas)' : 'Notificações',
            onPressed: () {
              _painel.toggle();
              if (_painel.isShowing) _buscar();
            },
            icon: Badge(
              isLabelVisible: novas > 0,
              backgroundColor: Cores.erro,
              label: Text(novas > 99 ? '99+' : '$novas'),
              child: const Icon(LucideIcons.bell, size: 19, color: Cores.texto2),
            ),
          );
        },
      ),
    ),
  );

  Widget _construirPainel(BuildContext context) {
    final tela = MediaQuery.sizeOf(context);
    final largura = tela.width < 420 ? tela.width - 24 : 370.0;
    return Stack(
      children: [
        Positioned.fill(
          child: GestureDetector(behavior: HitTestBehavior.opaque, onTap: _painel.hide),
        ),
        Positioned(
          top: 58 + MediaQuery.paddingOf(context).top,
          right: 12,
          width: largura,
          child: Material(
            color: Cores.branco,
            elevation: 10,
            shadowColor: const Color(0x40000000),
            shape: const RoundedRectangleBorder(
              borderRadius: BorderRadius.all(Radius.circular(14)),
              side: BorderSide(color: Cores.borda),
            ),
            clipBehavior: Clip.antiAlias,
            child: ConstrainedBox(
              constraints: BoxConstraints(maxHeight: tela.height * 0.65),
              child: ValueListenableBuilder(
                valueListenable: _itens,
                builder: (_, itens, _) => Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 6, 6, 6),
                      child: Row(
                        children: [
                          Expanded(child: Text('Notificações', style: Textos.titulo(16))),
                          if (itens.any((n) => !n.lida))
                            TextButton.icon(
                              onPressed: _marcarTodas,
                              icon: const Icon(LucideIcons.checkCheck, size: 15),
                              label: const Text('Marcar lidas'),
                            ),
                          IconButton(
                            tooltip: 'Fechar notificações',
                            onPressed: _painel.hide,
                            icon: const Icon(LucideIcons.x, size: 16),
                          ),
                        ],
                      ),
                    ),
                    const Divider(),
                    if (itens.isEmpty)
                      const Padding(
                        padding: EdgeInsets.all(28),
                        child: Text('Nenhuma notificação nova por enquanto.', style: Textos.medio),
                      )
                    else
                      Flexible(
                        child: ListView.separated(
                          shrinkWrap: true,
                          padding: EdgeInsets.zero,
                          itemCount: itens.length,
                          separatorBuilder: (_, _) => const Divider(),
                          itemBuilder: (_, i) => _linha(itens[i]),
                        ),
                      ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ],
    );
  }

  Widget _linha(Notificacao n) => InkWell(
    onTap: () => _abrir(n),
    child: Container(
      color: n.lida ? null : const Color(0x145C7A44),
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 11),
      child: Row(
        children: [
          if (n.origem?.avatar != null)
            Avatar(url: n.origem!.avatar, nome: n.origem!.nome, tamanho: 36)
          else
            Container(
              width: 36,
              height: 36,
              decoration: const BoxDecoration(color: Cores.pastel, shape: BoxShape.circle),
              child: Icon(_icone(n.tipo), size: 16, color: Cores.musgo),
            ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  n.mensagem,
                  style: TextStyle(fontSize: 13, height: 1.4, fontWeight: n.lida ? FontWeight.w400 : FontWeight.w600),
                ),
                Text(tempoAtras(n.criadaEm), style: Textos.pequeno),
              ],
            ),
          ),
          if (n.destino != null) const Icon(LucideIcons.chevronRight, size: 15, color: Cores.texto2),
        ],
      ),
    ),
  );

  static IconData _icone(String tipo) => switch (tipo) {
    'INVITE_RECEIVED' => LucideIcons.mail,
    'NEW_LAYER' => LucideIcons.music,
    'LAYER_APPROVED' => LucideIcons.circleCheck,
    'NEW_COMMENT' => LucideIcons.messageSquare,
    'NEW_FOLLOWER' => LucideIcons.userPlus,
    'NEW_LIKE' => LucideIcons.heart,
    'PROJECT_RELEASED' => LucideIcons.rocket,
    _ => LucideIcons.bell,
  };
}
