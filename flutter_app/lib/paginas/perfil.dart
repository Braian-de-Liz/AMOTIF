import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/api.dart';
import '../core/sessao.dart';
import '../core/tema.dart';
import '../models/modelos.dart';
import '../widgets/cartao_projeto.dart';
import '../widgets/comuns.dart';
import '../widgets/dados.dart';
import '../widgets/dialogos.dart';
import '../widgets/pessoas.dart';
import 'perfil_edicao.dart';

/// Perfil de quem está logado: dados, projetos e configurações da conta.
class PaginaPerfil extends StatelessWidget {
  const PaginaPerfil({super.key});

  @override
  Widget build(BuildContext context) {
    final u = context.watch<Sessao>().usuario;
    if (u == null) return const SizedBox();
    final api = context.read<Api>();
    void criar() => context.go('/novo-studio');

    return ParaPreviaAoSair(
      child: PaginaRolavel(children: [
        Cartao(
          raio: 20,
          padding: const EdgeInsets.all(24),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Stack(clipBehavior: Clip.none, children: [
                Avatar(url: u.avatar, nome: u.nome, tamanho: 88),
                Positioned(
                  right: -6,
                  bottom: -4,
                  child: BotaoIcone(LucideIcons.camera,
                      dica: 'Alterar foto de perfil',
                      cor: Cores.musgo,
                      aoTocar: () => abrirJanela<void>(context, (_) => const JanelaAvatar())),
                ),
              ]),
              const SizedBox(width: 20),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text('Minha Estante Musical', style: Textos.titulo(telaLarga(context) ? 28 : 22)),
                  const SizedBox(height: 2),
                  Text('Olá, ${u.nome}', style: Textos.medio),
                  Wrap(crossAxisAlignment: WrapCrossAlignment.center, children: [
                    Estatistica(u.totalSeguidores, 'Seguidores', aoTocar: () => _rede(context, seguidores: true)),
                    Estatistica(u.totalSeguindo, 'Seguindo', aoTocar: () => _rede(context, seguidores: false)),
                    TextButton.icon(
                        onPressed: () => context.go('/usuario/${u.id}'),
                        icon: const Icon(LucideIcons.externalLink, size: 14),
                        label: const Text('Ver perfil público')),
                  ]),
                ]),
              ),
            ]),
            const Padding(padding: EdgeInsets.symmetric(vertical: 16), child: Divider()),
            const EditorBio(),
            const SizedBox(height: 16),
            const EditorInstrumentos(),
          ]),
        ),
        const SizedBox(height: 32),
        Row(children: [
          Expanded(child: Text('Meus Projetos', style: Textos.titulo(22))),
          FilledButton.icon(
              onPressed: criar, icon: const Icon(LucideIcons.circlePlus, size: 17), label: const Text('Criar Projeto')),
        ]),
        const SizedBox(height: 16),
        Busca(
          carregando: 'Sintonizando sua estante musical...',
          buscar: () async => lista((await api.get('/projetos/${u.id}/get'))['projetos'], Projeto.fromJson),
          builder: (_, projetos, _) => projetos.isEmpty
              ? EstadoVazio(
                  titulo: 'Você ainda não tem projetos',
                  texto: 'Grave uma ideia pelo microfone ou envie um áudio guia para começar a colaborar.',
                  acoes: [FilledButton(onPressed: criar, child: const Text('Criar meu primeiro projeto'))])
              : GradeProjetos(projetos),
        ),
        const SizedBox(height: 40),
        Text('Configurações da Conta', style: Textos.titulo(20)),
        const SizedBox(height: 14),
        Wrap(spacing: 10, runSpacing: 10, children: [
          OutlinedButton.icon(
              onPressed: () => abrirJanela<void>(context, (_) => const JanelaTrocarSenha()),
              icon: const Icon(LucideIcons.lock, size: 17),
              label: const Text('Trocar Senha')),
          OutlinedButton.icon(
              onPressed: () => context.read<Sessao>().sair(),
              icon: const Icon(LucideIcons.logOut, size: 17),
              label: const Text('Sair da conta')),
          OutlinedButton.icon(
              style: OutlinedButton.styleFrom(
                  foregroundColor: Cores.erro, side: const BorderSide(color: Color(0x66C62020))),
              onPressed: () => _excluirConta(context, u.id),
              icon: const Icon(LucideIcons.trash2, size: 17),
              label: const Text('Excluir Conta')),
        ]),
      ]),
    );
  }

  Future<void> _excluirConta(BuildContext context, String id) async {
    final sessao = context.read<Sessao>();
    final ok = await confirmarExclusao(
      context,
      titulo: 'Excluir Conta',
      mensagem: 'Tem certeza que deseja excluir sua conta? Esta ação é irreversível. '
          'Todos os seus projetos, colaborações e dados serão perdidos.',
      rotulo: 'Excluir Conta',
      pedirSenha: true,
      acao: (senha) => sessao.api.delete('/usuario/$id', {'senha': senha}),
    );
    if (ok) await sessao.sair();
  }

  void _rede(BuildContext context, {required bool seguidores}) =>
      abrirJanela<void>(context, (_) => _JanelaRede(seguidores: seguidores));
}

class _JanelaRede extends StatefulWidget {
  const _JanelaRede({required this.seguidores});

  final bool seguidores;

  @override
  State<_JanelaRede> createState() => _JanelaRedeState();
}

class _JanelaRedeState extends State<_JanelaRede> {
  late var _seguidores = widget.seguidores;

  Future<List<Pessoa>> _buscar(bool seguidores) async {
    final r = await context.read<Api>().get(seguidores ? '/follows' : '/following');
    return [
      for (final item in (r[seguidores ? 'follows' : 'following'] as List? ?? const []))
        ?Pessoa.talvez((item as Json)[seguidores ? 'follower' : 'following']),
    ];
  }

  @override
  Widget build(BuildContext context) => Janela(
        titulo: 'Sua Rede Musical',
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Wrap(spacing: 8, children: [
            Pilula('Seguidores', ativa: _seguidores, aoTocar: () => setState(() => _seguidores = true)),
            Pilula('Seguindo', ativa: !_seguidores, aoTocar: () => setState(() => _seguidores = false)),
          ]),
          const SizedBox(height: 14),
          Busca(
            key: ValueKey(_seguidores),
            carregando: _seguidores ? 'Carregando seguidores...' : 'Carregando quem você segue...',
            buscar: () => _buscar(_seguidores),
            builder: (context, pessoas, _) => pessoas.isEmpty
                ? Padding(
                    padding: const EdgeInsets.symmetric(vertical: 24),
                    child: Text(
                        _seguidores
                            ? 'Você ainda não tem seguidores. Publique projetos no Feed para ser descoberto!'
                            : 'Você ainda não segue outros músicos. Explore o Feed para encontrar parceiros!',
                        style: Textos.medio,
                        textAlign: TextAlign.center))
                : Column(children: [
                    for (final p in pessoas)
                      ListTile(
                        contentPadding: const EdgeInsets.symmetric(horizontal: 4),
                        leading: Avatar(url: p.avatar, nome: p.nome, tamanho: 42),
                        title: Text(p.nome, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600)),
                        subtitle: p.bio == null
                            ? null
                            : Text(p.bio!, style: Textos.pequeno, maxLines: 1, overflow: TextOverflow.ellipsis),
                        onTap: () {
                          Navigator.pop(context);
                          context.go('/usuario/${p.id}');
                        },
                      ),
                  ]),
          ),
        ]),
      );
}
