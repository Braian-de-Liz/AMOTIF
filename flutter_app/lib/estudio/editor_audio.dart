import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_soloud/flutter_soloud.dart' show AudioSource;
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../audio/edicao.dart';
import '../audio/motor.dart';
import '../audio/pcm.dart';
import '../audio/previa.dart';
import '../audio/reproducao.dart';
import '../audio/saida_soloud.dart';
import '../core/tema.dart';
import '../widgets/comuns.dart';
import '../widgets/deslizante.dart';
import '../widgets/dialogos.dart';
import '../widgets/onda_audio.dart';
import 'gravador_painel.dart';
import 'relogio_visual.dart';
import 'transporte.dart';

typedef _Trabalho = ({Pcm origem, AjustesEdicao ajustes, Pcm? extensao});

Pcm _renderizar(_Trabalho t) => renderizarEdicao(t.origem, t.ajustes, extensao: t.extensao);

/// Corte e tratamento de um áudio: seleção na onda, fades, volume, equalização, ruído e extensão.
class EditorAudio extends StatefulWidget {
  const EditorAudio({super.key, required this.pcm, required this.aoConfirmar, this.aoVoltar, this.rotuloConfirmar = 'Confirmar Edição', this.ocupado = false});

  final Pcm pcm;
  final ValueChanged<Pcm> aoConfirmar;
  final VoidCallback? aoVoltar;
  final String rotuloConfirmar;
  final bool ocupado;

  @override
  State<EditorAudio> createState() => _EditorAudioState();
}

class _EditorAudioState extends State<EditorAudio> with SingleTickerProviderStateMixin {
  static const _idResultado = 'resultado-edicao';

  final _saida = SaidaSoloud.instancia;
  late final _motor = MotorReproducao(_saida);
  late final _posicao = RelogioVisual(_motor, this);
  late final _previa = context.read<TocadorPrevia>();
  late final _picos = widget.pcm.picos((widget.pcm.duracao * 200).round().clamp(600, 120000));
  late final _progresso = Derivado(_posicao, () => _total > 0 ? _posicao.value / _total : 0);
  final _escopo = FocusScopeNode(debugLabel: 'editor');
  final _rolagem = ScrollController();
  AudioSource? _fonte;

  late Trecho _selecao = (inicio: 0, fim: _total);
  var _remover = false;
  var _loop = false;

  /// Onde parar quando se ouve só a seleção.
  double? _pararEm;
  var _zoom = 0.0;
  var _fadeIn = 0.0, _fadeOut = 0.0, _volume = 1.0, _graves = 0.0, _agudos = 0.0, _ruido = 0.0;
  Pcm? _extensao;
  var _gravandoExtensao = false;
  var _renderizando = false;
  String? _erro;

  double get _total => widget.pcm.duracao;
  double get _duracaoSelecao => _selecao.fim - _selecao.inicio;
  double get _duracaoFinal =>
      (_remover ? _total - _duracaoSelecao : _duracaoSelecao) + (_extensao?.duracao ?? 0);

  @override
  void initState() {
    super.initState();
    _previa;
    _posicao.addListener(_acompanhar);
    _carregar();
  }

  Future<void> _carregar() async {
    try {
      final fonte = await _saida.carregarPcm(widget.pcm);
      if (!mounted) return _saida.descartar(fonte);
      _fonte = fonte;
      _motor.registrar('audio', fonte, _total);
      setState(() {});
    } catch (e) {
      debugPrint('Editor: $e');
      if (mounted) setState(() => _erro = 'Não foi possível abrir a saída de áudio deste aparelho.');
    }
  }

  @override
  void dispose() {
    _progresso.dispose();
    _posicao.dispose();
    _motor.dispose();
    if (_fonte case final f?) _saida.descartar(f);
    _escopo.dispose();
    _rolagem.dispose();
    WidgetsBinding.instance.addPostFrameCallback((_) => _previa.parar());
    super.dispose();
  }

  void _acompanhar() {
    if (_pararEm case final fim? when _posicao.value >= fim) {
      _pararEm = null;
      _motor
        ..pausar()
        ..irPara(_selecao.inicio);
    }
  }

  // ---------- reprodução ----------

  void _tocarTudo() {
    _previa.parar();
    _pararEm = null;
    _motor.alternar();
  }

  void _tocarSelecao() {
    _previa.parar();
    _motor
      ..pausar()
      ..irPara(_selecao.inicio)
      ..tocar();
    _pararEm = _loop ? null : _selecao.fim;
  }

  void _alternarLoop() {
    setState(() => _loop = !_loop);
    _aplicarLoop();
  }

  void _aplicarLoop() {
    if (_loop) _pararEm = null;
    _loop ? _motor.definirLoop(_selecao.inicio, _selecao.fim) : _motor.definirLoop(null);
  }

  void _selecionar(double inicio, double fim) {
    setState(() => _selecao = limitarSelecao(inicio, fim, _total));
    _mudou();
    if (_loop) _aplicarLoop();
  }

  /// O resultado ouvido antes já não vale.
  void _mudou() => _previa.parar();

  // ---------- resultado ----------

  Future<Pcm?> _gerar() async {
    if (_duracaoFinal < 0.05) {
      setState(() => _erro = 'A edição não deixa nenhum áudio. Ajuste a seleção.');
      return null;
    }
    setState(() {
      _renderizando = true;
      _erro = null;
    });
    try {
      // No navegador a conta roda na própria tela: deixa o aviso aparecer antes.
      if (kIsWeb) await Future<void>.delayed(const Duration(milliseconds: 40));
      return await compute(_renderizar, (
        origem: widget.pcm,
        ajustes: AjustesEdicao(
            selecao: _selecao,
            remover: _remover,
            fadeIn: _fadeIn,
            fadeOut: _fadeOut,
            volume: _volume,
            graves: _graves,
            agudos: _agudos,
            ruido: _ruido),
        extensao: _extensao,
      ));
    } catch (e) {
      debugPrint('Edição: $e');
      if (mounted) setState(() => _erro = 'Erro ao processar o áudio.');
      return null;
    } finally {
      if (mounted) setState(() => _renderizando = false);
    }
  }

  Future<void> _ouvirResultado() async {
    _motor.pausar();
    if (_previa.statusDe(_idResultado) != StatusPrevia.parada) {
      return _previa.alternarPcm(_idResultado, widget.pcm); // já carregado: só alterna a pausa
    }
    final pcm = await _gerar();
    if (pcm == null || !mounted) return;
    try {
      await _previa.alternarPcm(_idResultado, pcm);
    } catch (_) {
      avisar.erro('Não foi possível tocar o resultado.');
    }
  }

  Future<void> _confirmar() async {
    _motor.pausar();
    _previa.parar();
    final pcm = await _gerar();
    if (pcm != null && mounted) widget.aoConfirmar(pcm);
  }

  // ---------- teclado ----------

  KeyEventResult _tecla(FocusNode _, KeyEvent e) {
    final t = HardwareKeyboard.instance;
    if (e is KeyUpEvent || t.isControlPressed || t.isMetaPressed || t.isAltPressed || digitando()) {
      return KeyEventResult.ignored;
    }
    final p = _motor.posicao;
    switch (e.logicalKey) {
      case LogicalKeyboardKey.space when e is KeyDownEvent && FocusManager.instance.primaryFocus == _escopo:
        _tocarTudo();
      case LogicalKeyboardKey.bracketLeft:
        _selecionar(p, _selecao.fim);
      case LogicalKeyboardKey.bracketRight:
        _selecionar(_selecao.inicio, p);
      case LogicalKeyboardKey.keyL when e is KeyDownEvent:
        _alternarLoop();
      case LogicalKeyboardKey.home:
        _motor.irPara(_selecao.inicio);
      case LogicalKeyboardKey.arrowLeft:
        _motor.irPara(p - 1);
      case LogicalKeyboardKey.arrowRight:
        _motor.irPara(p + 1);
      default:
        return KeyEventResult.ignored;
    }
    return KeyEventResult.handled;
  }

  // ---------- interface ----------

  @override
  Widget build(BuildContext context) {
    final travado = _renderizando || widget.ocupado;
    return FocusScope(
      node: _escopo,
      autofocus: true,
      onKeyEvent: _tecla,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (_erro != null) Aviso(_erro!),
        _barra(),
        const SizedBox(height: 10),
        _onda(),
        const SizedBox(height: 6),
        const Text('Arraste as bordas para ajustar a seleção. Atalhos: Espaço, [ e ] marcam as pontas, L repete, setas andam 1 s.',
            style: Textos.pequeno),
        const SizedBox(height: 16),
        _corte(),
        const SizedBox(height: 14),
        _tratamento(),
        const SizedBox(height: 14),
        _blocoExtensao(),
        const SizedBox(height: 20),
        Wrap(alignment: WrapAlignment.end, spacing: 10, runSpacing: 8, children: [
          if (widget.aoVoltar != null)
            OutlinedButton(onPressed: travado ? null : widget.aoVoltar, child: const Text('Voltar')),
          _botaoResultado(travado),
          BotaoAcao(widget.rotuloConfirmar,
              icone: LucideIcons.check,
              ocupado: travado,
              textoOcupado: _renderizando ? 'Processando...' : 'Enviando...',
              aoTocar: _gravandoExtensao ? null : _confirmar),
        ]),
      ]),
    );
  }

  Widget _botaoResultado(bool travado) {
    final s = context.select((TocadorPrevia t) => t.statusDe(_idResultado));
    final tocando = s == StatusPrevia.tocando;
    return OutlinedButton.icon(
        onPressed: travado || s == StatusPrevia.carregando ? null : _ouvirResultado,
        icon: Icon(tocando ? LucideIcons.pause : LucideIcons.headphones, size: 16),
        label: Text(tocando ? 'Pausar resultado' : 'Ouvir resultado'));
  }

  Widget _barra() => ListenableBuilder(
        listenable: _motor,
        builder: (_, _) {
          final tocando = _motor.estado.tocando;
          return Wrap(spacing: 8, runSpacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
            BotaoIcone(tocando ? LucideIcons.pause : LucideIcons.play,
                dica: tocando ? 'Pausar (Espaço)' : 'Tocar (Espaço)',
                ativo: true,
                tamanho: 42,
                aoTocar: _fonte == null ? null : _tocarTudo),
            Pilula('Tocar seleção',
                icone: LucideIcons.play, ativa: false, aoTocar: _fonte == null ? null : _tocarSelecao),
            Pilula('Repetir', icone: LucideIcons.repeat, ativa: _loop, aoTocar: _alternarLoop),
            ValueListenableBuilder(
                valueListenable: _posicao,
                builder: (_, p, _) => Text('${formatarPreciso(p)} / ${formatarPreciso(_total)}',
                    style: Textos.mono(13, cor: Cores.tinta))),
            const SizedBox(width: 8),
            const Icon(LucideIcons.zoomIn, size: 15, color: Cores.texto2),
            SizedBox(
                width: 130,
                child: Deslizante(nome: 'Zoom', valor: _zoom, max: 100, aoMudar: _mudarZoom)),
          ]);
        },
      );

  var _larguraVisivel = 1.0;

  double get _pps {
    final cabe = _larguraVisivel / (_total > 0 ? _total : 1);
    // Exponencial: do áudio inteiro na tela até ~1200 px por segundo.
    return cabe >= 1200 ? cabe : cabe * _potencia(1200 / cabe, _zoom / 100);
  }

  static double _potencia(double base, double e) => e == 0 ? 1 : (base.isFinite ? math.pow(base, e).toDouble() : 1);

  void _mudarZoom(double v) {
    // Mantém o cursor no mesmo lugar da tela enquanto a escala muda.
    final antes = _rolagem.hasClients ? _motor.posicao * _pps - _rolagem.offset : 0.0;
    setState(() => _zoom = v);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!_rolagem.hasClients) return;
      final alvo = _motor.posicao * _pps - antes.clamp(0.0, _larguraVisivel);
      _rolagem.jumpTo(alvo.clamp(0.0, _rolagem.position.maxScrollExtent));
    });
  }

  Widget _onda() {
    const altura = 150.0, alca = 22.0;
    final cor = _remover ? Cores.erro : Cores.musgo;
    return Container(
      decoration: BoxDecoration(
          color: Cores.fundo, borderRadius: BorderRadius.circular(10), border: Border.all(color: Cores.borda)),
      clipBehavior: Clip.antiAlias,
      child: LayoutBuilder(builder: (_, c) {
        _larguraVisivel = c.maxWidth;
        final pps = _pps;
        final x0 = _selecao.inicio * pps, x1 = _selecao.fim * pps;
        Widget borda({required bool esquerda}) => Positioned(
              left: (esquerda ? x0 : x1) - alca / 2,
              top: 0,
              bottom: 0,
              width: alca,
              child: Semantics(
                label: esquerda ? 'Início da seleção' : 'Fim da seleção',
                child: MouseRegion(
                  cursor: SystemMouseCursors.resizeLeftRight,
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onHorizontalDragUpdate: (d) {
                      final dt = d.delta.dx / pps;
                      // Uma borda não atravessa a outra.
                      esquerda
                          ? _selecionar(
                              (_selecao.inicio + dt).clamp(0.0, _selecao.fim - minSelecaoSegundos), _selecao.fim)
                          : _selecionar(
                              _selecao.inicio, (_selecao.fim + dt).clamp(_selecao.inicio + minSelecaoSegundos, _total));
                    },
                    child: Center(
                        child: Container(
                            width: 5,
                            decoration: BoxDecoration(color: cor, borderRadius: BorderRadius.circular(3)))),
                  ),
                ),
              ),
            );
        return SingleChildScrollView(
          controller: _rolagem,
          scrollDirection: Axis.horizontal,
          child: SizedBox(
            width: _total * pps,
            height: altura,
            child: Stack(clipBehavior: Clip.none, children: [
              Positioned.fill(
                child: OndaAudio(
                    picos: _picos,
                    altura: altura,
                    cor: Cores.medio,
                    corTocada: const Color(0xFF3F5A2C),
                    progresso: _progresso,
                    aoTocar: (f) {
                      _pararEm = null;
                      _motor.irPara(f * _total);
                    }),
              ),
              Positioned(
                left: x0,
                width: x1 - x0,
                top: 0,
                bottom: 0,
                child: IgnorePointer(child: ColoredBox(color: cor.withValues(alpha: 0.16))),
              ),
              borda(esquerda: true),
              borda(esquerda: false),
            ]),
          ),
        );
      }),
    );
  }

  Widget _corte() => Cartao(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Wrap(spacing: 8, runSpacing: 8, children: [
            Pilula('Manter só a seleção', icone: LucideIcons.scissors, ativa: !_remover, aoTocar: () {
              setState(() => _remover = false);
              _mudou();
            }),
            Pilula('Remover a seleção', icone: LucideIcons.trash2, ativa: _remover, aoTocar: () {
              setState(() => _remover = true);
              _mudou();
            }),
          ]),
          const SizedBox(height: 14),
          Wrap(spacing: 14, runSpacing: 12, crossAxisAlignment: WrapCrossAlignment.end, children: [
            _CampoTempo('Início', _selecao.inicio, (v) => _selecionar(v, _selecao.fim),
                aoUsarCursor: () => _selecionar(_motor.posicao, _selecao.fim)),
            _CampoTempo('Fim', _selecao.fim, (v) => _selecionar(_selecao.inicio, v),
                aoUsarCursor: () => _selecionar(_selecao.inicio, _motor.posicao)),
            _CampoTempo('Seleção', _duracaoSelecao, (v) => _selecionar(_selecao.inicio, _selecao.inicio + v)),
            OutlinedButton(onPressed: () => _selecionar(0, _total), child: const Text('Tudo')),
            Padding(
              padding: const EdgeInsets.only(bottom: 11),
              child: Text('Resultado: ${formatarPreciso(_duracaoFinal)}',
                  style: Textos.mono(13, cor: Cores.musgo, peso: FontWeight.w500)),
            ),
          ]),
        ]),
      );

  Widget _tratamento() {
    String db(double v) => '${v > 0 ? '+' : ''}${v.round()} dB';
    String s(double v) => '${v.toStringAsFixed(2)}s';
    String pct(double v) => '${(v * 100).round()}%';
    Widget ajuste(String nome, double valor, double min, double max, int divisoes, String Function(double) texto,
            ValueChanged<double> aoMudar) =>
        Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            Expanded(child: Text(nome, style: Textos.rotulo)),
            Text(texto(valor), style: Textos.mono(12)),
          ]),
          Deslizante(
              nome: nome,
              valor: valor,
              min: min,
              max: max,
              divisoes: divisoes,
              texto: texto,
              aoMudar: (v) {
                setState(() => aoMudar(v));
                _mudou();
              }),
        ]);
    final ajustes = [
      ajuste('Fade in', _fadeIn, 0, 3, 60, s, (v) => _fadeIn = v),
      ajuste('Fade out', _fadeOut, 0, 3, 60, s, (v) => _fadeOut = v),
      ajuste('Volume', _volume, 0, 2, 40, pct, (v) => _volume = v),
      ajuste('Graves', _graves, -12, 12, 24, db, (v) => _graves = v),
      ajuste('Agudos', _agudos, -12, 12, 24, db, (v) => _agudos = v),
      ajuste('Redução de Ruído', _ruido, 0, 100, 20, (v) => '${v.round()}%', (v) => _ruido = v),
    ];
    return Cartao(
      padding: const EdgeInsets.all(16),
      child: LayoutBuilder(builder: (_, c) {
        final colunas = c.maxWidth > 700 ? 3 : (c.maxWidth > 420 ? 2 : 1);
        final w = (c.maxWidth - (colunas - 1) * 24) / colunas;
        return Wrap(spacing: 24, runSpacing: 6, children: [for (final a in ajustes) SizedBox(width: w, child: a)]);
      }),
    );
  }

  Widget _blocoExtensao() {
    if (_gravandoExtensao) {
      return Cartao(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            const Expanded(child: Text('Gravar extensão', style: Textos.rotulo)),
            TextButton(
                onPressed: () => setState(() => _gravandoExtensao = false), child: const Text('Cancelar')),
          ]),
          PainelGravador(aoGravar: (pcm) {
            _mudou();
            setState(() {
              _extensao = pcm;
              _gravandoExtensao = false;
            });
          }),
        ]),
      );
    }
    return Wrap(spacing: 10, runSpacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
      OutlinedButton.icon(
          onPressed: () {
            _motor.pausar();
            _previa.parar();
            setState(() => _gravandoExtensao = true);
          },
          icon: const Icon(LucideIcons.mic, size: 16),
          label: Text(_extensao == null ? 'Gravar extensão' : 'Gravar outra extensão')),
      if (_extensao case final x?) ...[
        Etiqueta('+${formatarPreciso(x.duracao)} no fim', mono: true),
        TextButton(
            onPressed: () {
              _mudou();
              setState(() => _extensao = null);
            },
            child: const Text('Remover extensão')),
      ],
    ]);
  }
}

class _CampoTempo extends StatefulWidget {
  const _CampoTempo(this.rotulo, this.valor, this.aoMudar, {this.aoUsarCursor});

  final String rotulo;
  final double valor;
  final ValueChanged<double> aoMudar;
  final VoidCallback? aoUsarCursor;

  @override
  State<_CampoTempo> createState() => _CampoTempoState();
}

class _CampoTempoState extends State<_CampoTempo> {
  late final _texto = TextEditingController(text: formatarPreciso(widget.valor));
  final _foco = FocusNode();

  @override
  void initState() {
    super.initState();
    _foco.addListener(() => _foco.hasFocus ? null : _aplicar());
  }

  @override
  void didUpdateWidget(_CampoTempo antigo) {
    super.didUpdateWidget(antigo);
    if (!_foco.hasFocus) _escrever();
  }

  void _escrever() {
    final t = formatarPreciso(widget.valor);
    if (_texto.text != t) _texto.text = t;
  }

  void _aplicar() {
    final v = lerTempo(_texto.text);
    if (v != null && _texto.text != formatarPreciso(widget.valor)) widget.aoMudar(v);
    // Texto inválido ou limitado volta a mostrar o valor em uso.
    WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? _escrever() : null);
  }

  @override
  void dispose() {
    _foco.dispose();
    _texto.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SizedBox(
        width: widget.aoUsarCursor == null ? 110 : 150,
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(widget.rotulo, style: Textos.pequeno),
          const SizedBox(height: 4),
          Semantics(
            label: widget.rotulo,
            child: TextField(
              controller: _texto,
              focusNode: _foco,
              onSubmitted: (_) => _aplicar(),
              style: Textos.mono(13, cor: Cores.tinta),
              decoration: InputDecoration(
                suffixIcon: widget.aoUsarCursor == null
                    ? null
                    : IconButton(
                        tooltip: 'Usar cursor',
                        onPressed: widget.aoUsarCursor,
                        icon: const Icon(LucideIcons.crosshair, size: 15)),
              ),
            ),
          ),
        ]),
      );
}
