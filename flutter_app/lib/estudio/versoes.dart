import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../audio/previa.dart';
import '../core/api.dart';
import '../core/formato.dart';
import '../core/tema.dart';
import '../core/validacao.dart';
import '../models/modelos.dart';
import '../widgets/cartao_projeto.dart';
import '../widgets/comuns.dart';
import '../widgets/dados.dart';
import '../widgets/dialogos.dart';

/// Histórico de takes e variações de uma camada. `aoMudar` roda quando o áudio em uso mudou.
Future<void> abrirVersoes(BuildContext context,
        {required Camada camada, required bool podeEditar, required VoidCallback aoMudar, bool variacoes = false}) =>
    abrirJanela<void>(
        context,
        (_) => ParaPreviaAoSair(
            child: _JanelaVersoes(camada: camada, podeEditar: podeEditar, aoMudar: aoMudar, variacoes: variacoes)));

String _nome(Variacao v) => v.principal && v.nome == 'main' ? 'Trilha principal' : v.nome;

class _JanelaVersoes extends StatefulWidget {
  const _JanelaVersoes(
      {required this.camada, required this.podeEditar, required this.aoMudar, required this.variacoes});

  final Camada camada;
  final bool podeEditar;
  final VoidCallback aoMudar;
  final bool variacoes;

  @override
  State<_JanelaVersoes> createState() => _JanelaVersoesState();
}

class _JanelaVersoesState extends State<_JanelaVersoes> {
  late var _variacoes = widget.variacoes;

  // Takes
  var _versoes = <VersaoCamada>[];
  String? _cursor;
  String? _erro;
  var _carregando = true;

  /// Ação em andamento, para travar os botões.
  var _ocupado = false;

  Api get _api => context.read<Api>();
  String get _base => '/layer/${widget.camada.id}';

  @override
  void initState() {
    super.initState();
    _carregar();
  }

  Future<void> _carregar([String? cursor]) async {
    setState(() => _carregando = true);
    try {
      final r = await _api.get('$_base/versions', query: {'cursor': ?cursor});
      final novas = lista(r['versoes'], VersaoCamada.fromJson);
      _versoes = cursor == null ? novas : [..._versoes, ...novas];
      _cursor = r['nextCursor'] as String?;
      _erro = null;
    } on ApiErro catch (e) {
      _erro = e.mensagem;
    }
    if (mounted) setState(() => _carregando = false);
  }

  /// Roda uma mudança na API. Com `fechar`, encerra a janela e recarrega o estúdio.
  Future<bool> _executar(Future<void> Function() acao, {String? sucesso, bool fechar = false}) async {
    setState(() => _ocupado = true);
    try {
      await acao();
      if (sucesso != null) avisar.sucesso(sucesso);
      if (fechar) {
        widget.aoMudar();
        if (mounted) Navigator.pop(context);
      }
      return true;
    } on ApiErro catch (e) {
      avisar.erro(e.mensagem);
      return false;
    } finally {
      if (mounted) setState(() => _ocupado = false);
    }
  }

  @override
  Widget build(BuildContext context) => Janela(
        titulo: widget.camada.nome,
        largura: 640,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Wrap(spacing: 8, runSpacing: 8, children: [
            Pilula('Histórico de Takes',
                icone: LucideIcons.history, ativa: !_variacoes, aoTocar: () => setState(() => _variacoes = false)),
            Pilula('Variações',
                icone: LucideIcons.gitBranch, ativa: _variacoes, aoTocar: () => setState(() => _variacoes = true)),
          ]),
          const SizedBox(height: 14),
          if (_variacoes)
            Busca(
              buscar: () async => lista((await _api.get('$_base/branches'))['branches'], Variacao.fromJson),
              builder: (_, itens, recarregar) => _listaVariacoes(itens, recarregar),
            )
          else ...[
            if (_erro != null) Aviso(_erro!),
            for (final v in _versoes) _take(v),
            if (_carregando)
              const Carregando()
            else if (_versoes.isEmpty && _erro == null)
              const Text('Nenhuma versão encontrada.', style: Textos.medio)
            else if (_cursor != null)
              TextButton(onPressed: () => _carregar(_cursor), child: const Text('Carregar mais')),
          ],
        ]),
      );

  Widget _caixa({required Widget child, bool ativa = false}) => Container(
        margin: const EdgeInsets.only(bottom: 10),
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(
            color: ativa ? const Color(0x0F5C7A44) : Cores.branco,
            borderRadius: BorderRadius.circular(10),
            border: Border.all(color: ativa ? Cores.medio : Cores.borda)),
        child: child,
      );

  // ---------- takes ----------

  Widget _take(VersaoCamada v) {
    final atual = v.id == widget.camada.versaoAtual?.id;
    return _caixa(
      ativa: atual,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          _TocarTake(v),
          const SizedBox(width: 12),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
                Text('v${v.numero}', style: Textos.mono(14, cor: Cores.musgo, peso: FontWeight.w500)),
                if (atual) const Etiqueta('em uso', fundo: Cores.sucessoFundo, cor: Cores.sucessoTexto),
                if (v.tag != null) Etiqueta(v.tag!, fundo: Cores.pastel, cor: Cores.tinta),
                Text(dataHora(v.criadaEm), style: Textos.pequeno),
              ]),
              if (v.mensagem != null) Text(v.mensagem!, style: const TextStyle(fontSize: 13)),
              Text(
                  'por ${v.autor?.nome ?? 'Anônimo'} · delay ${v.delayMs}ms · volume ${(v.volume * 100).round()}% · ${v.instrumento}',
                  style: Textos.pequeno),
            ]),
          ),
        ]),
        if (widget.podeEditar)
          Wrap(alignment: WrapAlignment.end, spacing: 4, children: [
            TextButton.icon(
                onPressed: _ocupado ? null : () => _editarTag(v),
                icon: const Icon(LucideIcons.tag, size: 14),
                label: Text(v.tag == null ? 'Adicionar tag' : 'Editar tag')),
            if (!atual) ...[
              Tooltip(
                message: 'Cria um take novo igual a este',
                child: TextButton.icon(
                    onPressed: _ocupado
                        ? null
                        : () => _executar(() => _api.post('$_base/rollback/${v.id}'),
                            sucesso: 'Take v${v.numero} restaurado como nova versão.', fechar: true),
                    icon: const Icon(LucideIcons.rotateCcw, size: 14),
                    label: const Text('Restaurar (nova versão)')),
              ),
              Tooltip(
                message: 'Volta a usar este take, sem criar versão nova',
                child: TextButton.icon(
                    onPressed: _ocupado
                        ? null
                        : () => _executar(() => _api.patch('$_base/restore/${v.id}'),
                            sucesso: 'Take v${v.numero} em uso.', fechar: true),
                    icon: const Icon(LucideIcons.undo2, size: 14),
                    label: const Text('Voltar a este take')),
              ),
            ],
          ]),
      ]),
    );
  }

  Future<void> _editarTag(VersaoCamada v) async {
    final texto = await abrirJanela<String>(
        context, (_) => _JanelaTexto(titulo: 'Tag do take v${v.numero}', rotulo: 'Tag', inicial: v.tag ?? '', podeVazio: true));
    if (texto == null || !mounted) return;
    final ok = await _executar(() => _api.patch('$_base/versions/${v.id}/tag', {'tag': texto.isEmpty ? null : texto}));
    if (ok && mounted) await _carregar();
  }

  // ---------- variações ----------

  Widget _listaVariacoes(List<Variacao> itens, Future<void> Function() recarregar) {
    final atual = itens.where((v) => v.ponta.id == widget.camada.versaoAtual?.id).firstOrNull ??
        itens.where((v) => v.principal).firstOrNull;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const Text('Variações são takes alternativos da mesma faixa. Troque à vontade: nada se perde.',
          style: Textos.medio),
      const SizedBox(height: 12),
      for (final v in itens)
        _caixa(
          ativa: v == atual,
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
              Text(_nome(v), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
              if (v.principal) const Etiqueta('Principal', fundo: Cores.pastel, cor: Cores.tinta),
              if (v == atual) const Etiqueta('ativa', fundo: Cores.sucessoFundo, cor: Cores.sucessoTexto),
            ]),
            Text('Take atual: v${v.ponta.numero} · Origem: v${v.base.numero}'
                '${v.autor == null ? '' : ' · por ${v.autor!.nome}'}', style: Textos.pequeno),
            if (widget.podeEditar)
              Wrap(spacing: 4, children: [
                if (v.ponta.id != widget.camada.versaoAtual?.id)
                  TextButton(
                      onPressed: _ocupado
                          ? null
                          : () => _executar(() => _api.patch('$_base/switch-branch/${v.id}'),
                              sucesso: 'Alternado para a variação "${_nome(v)}".', fechar: true),
                      child: const Text('Ouvir / Usar esta')),
                if (!v.principal) ...[
                  TextButton.icon(
                      onPressed: _ocupado ? null : () => _aplicar(v),
                      icon: const Icon(LucideIcons.gitMerge, size: 14),
                      label: const Text('Tornar principal')),
                  TextButton(
                      style: TextButton.styleFrom(foregroundColor: Cores.erro),
                      onPressed: _ocupado ? null : () => _excluir(v, recarregar),
                      child: const Text('Excluir')),
                ],
              ]),
          ]),
        ),
      if (widget.podeEditar && itens.isNotEmpty)
        Align(
          alignment: Alignment.centerLeft,
          child: OutlinedButton.icon(
              onPressed: _ocupado ? null : () => _criar(itens, atual, recarregar),
              icon: const Icon(LucideIcons.plus, size: 15),
              label: const Text('Nova variação')),
        ),
    ]);
  }

  Future<void> _aplicar(Variacao v) async {
    final ok = await confirmar(context,
        titulo: 'Aplicar variação à trilha principal',
        mensagem: 'Tornar "${v.nome}" a nova versão principal desta faixa? O histórico anterior continuará salvo.',
        rotulo: 'Aplicar variação');
    if (!ok || !mounted) return;
    await _executar(
        () => _api.post('$_base/branches/${v.id}/merge', {'mensagem': "Aplicada variação '${v.nome}'"}),
        sucesso: 'Variação "${v.nome}" aplicada.',
        fechar: true);
  }

  Future<void> _excluir(Variacao v, Future<void> Function() recarregar) async {
    final ok = await confirmar(context,
        titulo: 'Excluir variação', mensagem: 'Excluir a variação "${v.nome}"?', rotulo: 'Excluir', perigo: true);
    if (!ok || !mounted) return;
    if (await _executar(() => _api.delete('$_base/branches/${v.id}'))) {
      avisar.info('Variação "${v.nome}" excluída.');
      await recarregar();
    }
  }

  Future<void> _criar(List<Variacao> itens, Variacao? atual, Future<void> Function() recarregar) async {
    // Cada take aparece uma vez, mesmo que seja a ponta de uma variação e a origem de outra.
    final takes = <String, String>{};
    for (final v in itens) {
      takes.putIfAbsent(v.ponta.id, () => '${_nome(v)} (Take v${v.ponta.numero})');
      takes.putIfAbsent(v.base.id, () => '${_nome(v)} inicial (Take v${v.base.numero})');
    }
    var base = atual?.ponta.id ?? takes.keys.first;
    final nome = await abrirJanela<String>(
      context,
      (_) => _JanelaTexto(
        titulo: 'Nova variação',
        rotulo: 'Nome',
        dica: 'Ex: solo-acustico, arranjo-2',
        extra: StatefulBuilder(
          builder: (_, atualizar) => Escolha(
              nome: 'Partir do take',
              valor: base,
              opcoes: [for (final t in takes.entries) (t.key, t.value)],
              aoMudar: (v) => atualizar(() => base = v)),
        ),
      ),
    );
    if (nome == null || !mounted) return;
    if (await _executar(() => _api.post('$_base/branches', {'nome': nome, 'baseVersionId': base}),
        sucesso: 'Nova variação criada.')) {
      await recarregar();
    }
  }
}

class _TocarTake extends StatelessWidget {
  const _TocarTake(this.versao);

  final VersaoCamada versao;

  @override
  Widget build(BuildContext context) {
    final id = 'take-${versao.id}';
    return BotaoTocar(
      status: context.select((TocadorPrevia t) => t.statusDe(id)),
      nome: 'take v${versao.numero}',
      aoTocar: () async {
        try {
          await context.read<TocadorPrevia>().alternarUrl(id, versao.audioUrl);
        } catch (_) {
          avisar.erro('Não foi possível tocar este take. Reabra o histórico para renovar o acesso.');
        }
      },
    );
  }
}

/// Pede um texto curto (até 50 caracteres). Devolve null se a pessoa cancelar.
class _JanelaTexto extends StatefulWidget {
  const _JanelaTexto({required this.titulo, required this.rotulo, this.inicial = '', this.dica, this.extra, this.podeVazio = false});

  final String titulo, rotulo, inicial;
  final String? dica;
  final Widget? extra;
  final bool podeVazio;

  @override
  State<_JanelaTexto> createState() => _JanelaTextoState();
}

class _JanelaTextoState extends State<_JanelaTexto> {
  late final _texto = TextEditingController(text: widget.inicial);

  @override
  void dispose() {
    _texto.dispose();
    super.dispose();
  }

  void _ok() {
    final t = _texto.text.trim();
    if ((t.isEmpty && !widget.podeVazio) || validarTag(t) != null) return;
    Navigator.pop(context, t);
  }

  @override
  Widget build(BuildContext context) => Janela(
        titulo: widget.titulo,
        largura: 420,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Campo(rotulo: widget.rotulo, controle: _texto, max: 50, dica: widget.dica, autofoco: true, aoEnviar: _ok),
          if (widget.extra != null) ...[widget.extra!, const SizedBox(height: 16)],
          AcoesJanela(confirmar: BotaoAcao('Salvar', aoTocar: _ok)),
        ]),
      );
}
