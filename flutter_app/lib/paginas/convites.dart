import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/api.dart';
import '../core/formato.dart';
import '../core/tema.dart';
import '../models/modelos.dart';
import '../widgets/comuns.dart';
import '../widgets/dados.dart';
import '../widgets/dialogos.dart';

class PaginaConvites extends StatelessWidget {
  const PaginaConvites({super.key});

  @override
  Widget build(BuildContext context) => PaginaRolavel(larguraMax: 900, children: [
        const TituloPagina('Convites',
            icone: LucideIcons.mail, subtitulo: 'Convites para colaboração em projetos musicais'),
        Busca(
          carregando: 'Carregando convites...',
          buscar: () async => lista((await context.read<Api>().get('/convites'))['convites'], Convite.fromJson),
          builder: (_, convites, recarregar) => convites.isEmpty
              ? const EstadoVazio(
                  titulo: 'Nenhum convite pendente',
                  texto: 'Quando alguém te convidar para colaborar em um projeto, ele aparecerá aqui.')
              : Column(children: [
                  for (final c in convites)
                    Padding(
                        padding: const EdgeInsets.only(bottom: 14),
                        child: _CartaoConvite(c, recarregar, key: ValueKey(c.id))),
                ]),
        ),
      ]);
}

class _CartaoConvite extends StatefulWidget {
  const _CartaoConvite(this.convite, this.recarregar, {super.key});

  final Convite convite;
  final Future<void> Function() recarregar;

  @override
  State<_CartaoConvite> createState() => _CartaoConviteState();
}

class _CartaoConviteState extends State<_CartaoConvite> {
  String? _ocupado;

  Convite get c => widget.convite;

  Future<void> _executar(String qual, Future<void> Function(Api) acao, String semRede) async {
    setState(() => _ocupado = qual);
    try {
      await acao(context.read<Api>());
    } on ApiErro catch (e) {
      avisar.erro(mensagemDeErro(e, semRede: semRede));
    } finally {
      if (mounted) setState(() => _ocupado = null);
    }
  }

  Future<void> _aceitar() => _executar('aceitar', (api) async {
        await api.post('/colaboration/${c.projetoId}/accept', {'token_convite': c.token});
        avisar.sucesso('Convite aceito! Bem-vindo ao projeto "${c.projetoTitulo ?? 'Estúdio'}".');
        if (mounted) context.go('/studio/${c.projetoId}');
      }, 'Erro de conexão ao aceitar o convite.');

  Future<void> _recusar() async {
    final ok = await confirmar(context,
        titulo: 'Recusar convite',
        mensagem: 'Deseja recusar o convite para "${c.projetoTitulo ?? 'este projeto'}"?',
        rotulo: 'Recusar',
        perigo: true);
    if (!ok || !mounted) return;
    await _executar('recusar', (api) async {
      await api.delete('/colaboration/${c.projetoId}/reject');
      avisar.info('Convite recusado.');
      await widget.recarregar();
    }, 'Erro de conexão ao recusar o convite.');
  }

  @override
  Widget build(BuildContext context) => Cartao(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Container(
                width: 44,
                height: 44,
                decoration: const BoxDecoration(color: Cores.pastel, shape: BoxShape.circle),
                child: const Icon(LucideIcons.mail, size: 20, color: Cores.musgo)),
            const SizedBox(width: 14),
            Expanded(child: Text(c.projetoTitulo ?? 'Convite para Colaboração', style: Textos.titulo(18))),
          ]),
          const SizedBox(height: 12),
          Wrap(spacing: 8, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
            Text('Função: ${c.cargo}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600)),
            if (c.papel != null) Etiqueta.papel(c.papel!),
          ]),
          if (c.mensagem != null)
            Padding(
                padding: const EdgeInsets.only(top: 8),
                child: Text('"${c.mensagem}"', style: Textos.medio.copyWith(fontStyle: FontStyle.italic))),
          const SizedBox(height: 8),
          Wrap(crossAxisAlignment: WrapCrossAlignment.center, spacing: 6, children: [
            const Text('Enviado por:', style: Textos.pequeno),
            InkWell(
              onTap: c.remetenteId == null ? null : () => context.go('/usuario/${c.remetenteId}'),
              child: Text(c.remetenteNome ?? 'Desconhecido',
                  style: Textos.pequeno.copyWith(color: Cores.musgo, fontWeight: FontWeight.w600)),
            ),
            Text('•  Expira em ${dataCurta(c.expiraEm)}', style: Textos.pequeno),
          ]),
          const SizedBox(height: 14),
          Wrap(spacing: 10, runSpacing: 8, children: [
            BotaoAcao('Aceitar e Entrar',
                ocupado: _ocupado == 'aceitar',
                textoOcupado: 'Aceitando...',
                aoTocar: _ocupado == null ? _aceitar : null),
            OutlinedButton(
                onPressed: _ocupado == null ? _recusar : null,
                child: Text(_ocupado == 'recusar' ? 'Recusando...' : 'Recusar')),
            TextButton(
                onPressed: () => context.go('/studio/${c.projetoId}'), child: const Text('Ver projeto')),
          ]),
        ]),
      );
}
