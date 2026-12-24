import 'dart:async';

import 'package:dio/dio.dart' show CancelToken, DioException;
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/api.dart';
import '../core/dominio.dart';
import '../core/tema.dart';
import '../models/modelos.dart';
import '../widgets/cartao_projeto.dart';
import '../widgets/comuns.dart';
import '../widgets/pessoas.dart';

enum _TipoBusca {
  projetos('Projetos', 'Buscar projetos por título ou descrição...'),
  instrumentos('Músicos por instrumento', 'Ex.: Baixo, Guitarra, Bateria, Vocal...'),
  nome('Músicos por nome', 'Buscar músicos por nome...');

  const _TipoBusca(this.rotulo, this.dica);
  final String rotulo;
  final String dica;
}

/// Filtros e busca que sobrevivem à ida ao estúdio e volta.
class _Memoria {
  static var instrumento = '', genero = '', status = '', termo = '';
  static var tipo = _TipoBusca.projetos;
}

class PaginaFeed extends StatefulWidget {
  const PaginaFeed({super.key});

  @override
  State<PaginaFeed> createState() => _PaginaFeedState();
}

class _PaginaFeedState extends State<PaginaFeed> {
  // Feed
  var _projetos = <Projeto>[];
  String? _cursor;
  String? _erro;
  var _carregando = true;
  var _carregandoMais = false;
  CancelToken? _pedidoFeed;

  // Busca
  late final _termo = TextEditingController(text: _Memoria.termo);
  Timer? _espera;
  CancelToken? _pedidoBusca;
  var _buscando = false;
  String? _erroBusca;
  List<Projeto>? _acharamProjetos;
  List<Usuario>? _acharamPessoas;

  bool get _emBusca => _acharamProjetos != null || _acharamPessoas != null;
  bool get _filtrado => _Memoria.instrumento.isNotEmpty || _Memoria.genero.isNotEmpty || _Memoria.status.isNotEmpty;

  @override
  void initState() {
    super.initState();
    _carregar();
    if (_termo.text.isNotEmpty) _buscar();
  }

  @override
  void dispose() {
    _espera?.cancel();
    _pedidoFeed?.cancel();
    _pedidoBusca?.cancel();
    _termo.dispose();
    super.dispose();
  }

  /// Sem cursor recarrega do início; com cursor acrescenta a próxima página.
  Future<void> _carregar([String? cursor]) async {
    _pedidoFeed?.cancel();
    final pedido = _pedidoFeed = CancelToken();
    setState(() {
      cursor == null ? _carregando = true : _carregandoMais = true;
      _erro = null;
    });
    try {
      final r = await context.read<Api>().get('/projetos/feed', cancelar: pedido, query: {
        if (_Memoria.instrumento.isNotEmpty) 'instrumentoFaltante': _Memoria.instrumento,
        if (_Memoria.genero.isNotEmpty) 'genero': _Memoria.genero,
        if (_Memoria.status.isNotEmpty) 'status': _Memoria.status,
        'cursor': ?cursor,
      });
      final novos = lista(r['projetos'], Projeto.fromJson);
      _projetos = cursor == null ? novos : [..._projetos, ...novos];
      _cursor = r['nextCursor'] as String?;
    } on ApiErro catch (e) {
      _erro = mensagemDeErro(e, semRede: 'Erro de conexão ao carregar o feed.');
    } on DioException {
      return; // Cancelado: outro pedido já assumiu.
    }
    if (mounted && pedido == _pedidoFeed) setState(() => _carregando = _carregandoMais = false);
  }

  Future<void> _buscar() async {
    _espera?.cancel();
    final termo = _termo.text.trim();
    if (termo.isEmpty) return _limparBusca();
    _pedidoBusca?.cancel();
    final pedido = _pedidoBusca = CancelToken();
    final tipo = _Memoria.tipo;
    _Memoria.termo = termo;
    setState(() {
      _buscando = true;
      _erroBusca = null;
    });
    final projetos = tipo == _TipoBusca.projetos;
    try {
      final r = await context.read<Api>().get(projetos ? '/search/projects' : '/search/user', cancelar: pedido, query: {
        tipo == _TipoBusca.instrumentos ? 'instrumento' : 'query': termo,
        if (projetos && _Memoria.genero.isNotEmpty) 'genero': _Memoria.genero,
      });
      _acharamProjetos = projetos ? lista(r['resultados'], Projeto.fromJson) : null;
      _acharamPessoas = projetos ? null : lista(r['resultados'], Usuario.fromJson);
    } on ApiErro catch (e) {
      _erroBusca = mensagemDeErro(e, semRede: 'Erro de conexão ao buscar.');
      if (!e.semConexao) {
        _acharamProjetos = projetos ? [] : null;
        _acharamPessoas = projetos ? null : [];
      }
    } on DioException {
      return;
    }
    if (mounted && pedido == _pedidoBusca) setState(() => _buscando = false);
  }

  void _aoDigitar(String v) {
    _espera?.cancel();
    if (v.trim().isEmpty) return _limparBusca();
    setState(() {});
    if (v.trim().length >= 2) _espera = Timer(const Duration(milliseconds: 320), _buscar);
  }

  void _limparBusca() {
    _espera?.cancel();
    _pedidoBusca?.cancel();
    _termo.clear();
    _Memoria.termo = '';
    setState(() {
      _acharamProjetos = _acharamPessoas = null;
      _erroBusca = null;
      _buscando = false;
    });
  }

  void _filtrar({String? instrumento, String? genero, String? status}) {
    _Memoria.instrumento = instrumento ?? _Memoria.instrumento;
    _Memoria.genero = genero ?? _Memoria.genero;
    _Memoria.status = status ?? _Memoria.status;
    _carregar();
    if (genero != null && _termo.text.trim().length >= 2 && _Memoria.tipo == _TipoBusca.projetos) _buscar();
  }

  void _limparFiltros() => _filtrar(instrumento: '', genero: '', status: '');

  @override
  Widget build(BuildContext context) => ParaPreviaAoSair(
        child: PaginaRolavel(
          aoAtualizar: () => _emBusca ? _buscar() : _carregar(),
          children: [
            _barraBusca(),
            const SizedBox(height: 28),
            Text('Explorar Projetos', style: Textos.titulo(26)),
            const SizedBox(height: 14),
            _filtros(),
            const SizedBox(height: 22),
            if (_emBusca) ..._resultados() else ..._feed(),
          ],
        ),
      );

  Widget _barraBusca() {
    final larga = MediaQuery.sizeOf(context).width >= 640;
    final campo = TextField(
      controller: _termo,
      onChanged: _aoDigitar,
      onSubmitted: (_) => _buscar(),
      textInputAction: TextInputAction.search,
      style: const TextStyle(fontSize: 14),
      decoration: InputDecoration(
        hintText: _Memoria.tipo.dica,
        prefixIcon: const Icon(LucideIcons.search, size: 18, color: Cores.texto2),
        suffixIcon: _termo.text.isEmpty
            ? null
            : IconButton(tooltip: 'Limpar busca', onPressed: _limparBusca, icon: const Icon(LucideIcons.x, size: 16)),
      ),
    );
    final tipo = Escolha(
      nome: 'Tipo de busca',
      valor: _Memoria.tipo,
      opcoes: [for (final t in _TipoBusca.values) (t, t.rotulo)],
      aoMudar: (t) {
        setState(() => _Memoria.tipo = t);
        if (_termo.text.trim().isNotEmpty) _buscar();
      },
    );
    final botao = BotaoAcao('Buscar', ocupado: _buscando, aoTocar: _termo.text.trim().isEmpty ? null : _buscar);
    return Cartao(
      padding: const EdgeInsets.all(12),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (larga)
          Row(children: [
            Expanded(child: campo),
            const SizedBox(width: 10),
            SizedBox(width: 220, child: tipo),
            const SizedBox(width: 10),
            botao,
          ])
        else ...[
          campo,
          const SizedBox(height: 8),
          Row(children: [Expanded(child: tipo), const SizedBox(width: 8), botao]),
        ],
        if (_erroBusca != null) Aviso(_erroBusca!, margem: const EdgeInsets.only(top: 10)),
      ]),
    );
  }

  Widget _filtros() {
    final larga = telaLarga(context);
    Widget caixa(Widget filho) => SizedBox(width: larga ? 210 : double.infinity, child: filho);
    return Wrap(spacing: 10, runSpacing: 10, crossAxisAlignment: WrapCrossAlignment.center, children: [
      caixa(Escolha(
          nome: 'Instrumento que falta',
          valor: _Memoria.instrumento,
          opcoes: [('', 'Todos os instrumentos'), for (final i in instrumentosFeed) (i, 'Precisando de $i')],
          aoMudar: (v) => _filtrar(instrumento: v))),
      caixa(Escolha(
          nome: 'Gênero',
          valor: _Memoria.genero,
          opcoes: [('', 'Todos os gêneros'), for (final g in generos) (g.valor, g.rotulo)],
          aoMudar: (v) => _filtrar(genero: v))),
      caixa(Escolha(
          nome: 'Etapa do projeto',
          valor: _Memoria.status,
          opcoes: [('', 'Todas as etapas'), for (final s in statusProjeto) (s.valor, s.rotulo)],
          aoMudar: (v) => _filtrar(status: v))),
      if (_filtrado) TextButton(onPressed: _limparFiltros, child: const Text('Limpar filtros')),
    ]);
  }

  List<Widget> _resultados() {
    final projetos = _acharamProjetos, pessoas = _acharamPessoas;
    final total = projetos?.length ?? pessoas!.length;
    return [
      Wrap(
        alignment: WrapAlignment.spaceBetween,
        crossAxisAlignment: WrapCrossAlignment.center,
        spacing: 10,
        runSpacing: 8,
        children: [
          Text('Encontrados: $total ${projetos != null ? 'projeto(s)' : 'músico(s)'}', style: Textos.titulo(18)),
          OutlinedButton.icon(
              onPressed: _limparBusca,
              icon: const Icon(LucideIcons.arrowLeft, size: 15),
              label: const Text('Voltar ao feed')),
        ],
      ),
      const SizedBox(height: 16),
      if (total == 0)
        EstadoVazio(
          titulo: projetos != null ? 'Nenhum projeto encontrado' : 'Nenhum músico encontrado',
          texto: projetos != null
              ? 'Tente outro termo de busca ou volte para explorar todos os projetos.'
              : 'Experimente buscar por outro nome ou instrumento.',
        )
      else if (projetos != null)
        GradeProjetos(projetos)
      else
        Grade(minimo: 340, children: [for (final u in pessoas!) CartaoUsuario(u, key: ValueKey(u.id))]),
    ];
  }

  List<Widget> _feed() => [
        if (_erro != null)
          Aviso(_erro!, acao: TextButton(onPressed: _carregar, child: const Text('Tentar de novo'))),
        if (_carregando && _projetos.isEmpty)
          Grade(children: [for (var i = 0; i < 6; i++) const _Esqueleto()])
        else if (_projetos.isNotEmpty) ...[
          AnimatedOpacity(
              opacity: _carregando ? 0.55 : 1,
              duration: const Duration(milliseconds: 150),
              child: GradeProjetos(_projetos)),
          if (_cursor != null)
            Padding(
              padding: const EdgeInsets.only(top: 24),
              child: Center(
                  child: OutlinedButton(
                      onPressed: _carregandoMais ? null : () => _carregar(_cursor),
                      child: Text(_carregandoMais ? 'Carregando…' : 'Carregar mais'))),
            ),
          const SizedBox(height: 32),
          _Chamada(() => context.go('/novo-studio')),
        ] else if (_erro == null)
          EstadoVazio(
            titulo: _filtrado ? 'Nada com esses filtros' : 'Nenhum projeto ainda',
            texto: _filtrado
                ? 'Nenhum projeto encontrado'
                    '${_Memoria.genero.isEmpty ? '' : ' no gênero selecionado'}'
                    '${_Memoria.status.isEmpty ? '' : ' nesta etapa'}'
                    '${_Memoria.instrumento.isEmpty ? '' : ' precisando de ${_Memoria.instrumento}'}'
                    '. Que tal começar um?'
                : 'Comece um projeto com a sua guia e deixe outros músicos tocarem por cima.',
            acoes: [
              if (_filtrado) OutlinedButton(onPressed: _limparFiltros, child: const Text('Limpar filtros')),
              FilledButton(onPressed: () => context.go('/novo-studio'), child: const Text('Começar um projeto')),
            ],
          ),
      ];
}

class _Chamada extends StatelessWidget {
  const _Chamada(this.aoTocar);

  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.all(24),
        decoration: BoxDecoration(
            color: Cores.pastel, borderRadius: BorderRadius.circular(12), border: Border.all(color: Cores.borda)),
        child: Wrap(
          alignment: WrapAlignment.spaceBetween,
          crossAxisAlignment: WrapCrossAlignment.center,
          spacing: 20,
          runSpacing: 14,
          children: [
            Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text('Tem uma ideia no ar?', style: Textos.titulo(20)),
              const SizedBox(height: 4),
              const Text('Comece um projeto com a sua guia e deixe outros músicos tocarem por cima.', style: Textos.medio),
            ]),
            FilledButton(onPressed: aoTocar, child: const Text('Começar um projeto')),
          ],
        ),
      );
}

class _Esqueleto extends StatelessWidget {
  const _Esqueleto();

  @override
  Widget build(BuildContext context) {
    Widget linha(double fracao, double altura) => FractionallySizedBox(
          widthFactor: fracao,
          child: Container(
              height: altura,
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(color: Cores.suave, borderRadius: BorderRadius.circular(6))),
        );
    return ExcludeSemantics(
      child: Cartao(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          linha(0.6, 20),
          linha(1, 12),
          linha(0.4, 12),
          const SizedBox(height: 40),
          const OndaArte(barras: 32, altura: 28, animada: true),
          const SizedBox(height: 20),
        ]),
      ),
    );
  }
}
