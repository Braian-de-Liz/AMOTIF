import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/services.dart';
import 'package:flutter_soloud/flutter_soloud.dart' show AudioSource;
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import 'package:record/record.dart' show InputDevice;
import 'package:wakelock_plus/wakelock_plus.dart';

import '../audio/arquivos.dart';
import '../audio/gravador.dart';
import '../audio/metronomo.dart';
import '../audio/pcm.dart';
import '../audio/reproducao.dart';
import '../audio/saida_soloud.dart';
import '../core/api.dart';
import '../core/tema.dart';
import '../widgets/comuns.dart';
import '../widgets/deslizante.dart';
import '../widgets/dialogos.dart';

/// Gravação pelo microfone, com medidor de nível, contagem, metrônomo e a guia nos fones.
class PainelGravador extends StatefulWidget {
  const PainelGravador({super.key, required this.aoGravar, this.bpm = 120, this.aoMudarBpm, this.guiaUrl, this.guiaTitulo, this.maxSegundos});

  final ValueChanged<Pcm> aoGravar;
  final int bpm;
  final ValueChanged<int>? aoMudarBpm;

  /// Áudio tocado nos fones durante a gravação.
  final String? guiaUrl;
  final String? guiaTitulo;
  final double? maxSegundos;

  /// Há uma contagem ou gravação em curso.
  static var emUso = false;

  @override
  State<PainelGravador> createState() => _PainelGravadorState();
}

class _PainelGravadorState extends State<PainelGravador> with WidgetsBindingObserver {
  final _saida = SaidaSoloud.instancia;
  final _gravador = Gravador();
  final _metronomo = Metronomo();
  late final _bpm = TextEditingController(text: '${widget.bpm}');

  var _dispositivos = <InputDevice>[];
  InputDevice? _dispositivo;
  var _negado = false;
  String? _erro;

  var _contagem = true;
  var _metronomoLigado = false;
  var _ouvirGuia = true;
  var _volumeGuia = 0.8;
  AudioSource? _guia;
  Object? _vozGuia;

  /// 1 a 4 durante a contagem; 0 enquanto prepara o áudio; null fora dela.
  int? _batida;

  /// Muda a cada início, parada ou cancelamento, para esquecer o que estava em curso.
  var _pedido = 0;
  Timer? _relogio;
  Timer? _fimEstouro;
  var _estourou = false;

  bool get _temGuia => widget.guiaUrl != null && widget.guiaUrl!.isNotEmpty;
  bool get _gravando =>
      _gravador.status == StatusGravador.gravando || _gravador.status == StatusGravador.pausado;
  bool get _ocupado => _batida != null || _gravando;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _gravador
      ..addListener(_atualizar)
      ..nivel.addListener(_vigiarNivel);
  }

  @override
  void didUpdateWidget(PainelGravador antigo) {
    super.didUpdateWidget(antigo);
    if (antigo.bpm != widget.bpm && int.tryParse(_bpm.text) != widget.bpm) _bpm.text = '${widget.bpm}';
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _marcarUso(false);
    _pedido++;
    _relogio?.cancel();
    _fimEstouro?.cancel();
    _pararGuia();
    if (_guia case final g?) _saida.descartar(g);
    _metronomo.descartar();
    _gravador
      ..removeListener(_atualizar)
      ..dispose();
    _bpm.dispose();
    super.dispose();
  }

  void _atualizar() => mounted ? setState(() {}) : null;

  /// Enquanto grava, a tela não apaga: com ela apagada, o Android silencia o microfone.
  void _marcarUso(bool sim) {
    if (PainelGravador.emUso == sim) return;
    PainelGravador.emUso = sim;
    WakelockPlus.toggle(enable: sim).catchError((Object e) => debugPrint('Tela ligada: $e'));
  }

  /// Fora do app o Android corta o microfone; pausar evita um trecho mudo no take.
  @override
  void didChangeAppLifecycleState(AppLifecycleState estado) {
    if (estado != AppLifecycleState.paused) return;
    if (_batida != null) {
      _finalizar();
    } else if (_gravador.status == StatusGravador.gravando) {
      _pausar();
      avisar.info('A gravação foi pausada porque o app saiu da tela.');
    } else if (_gravador.status == StatusGravador.ouvindo) {
      _gravador.parar();
    }
  }

  void _vigiarNivel() {
    if (_gravador.nivel.value >= 0.94) {
      _fimEstouro?.cancel();
      _fimEstouro = Timer(const Duration(milliseconds: 1800), () => mounted ? setState(() => _estourou = false) : null);
      if (!_estourou) setState(() => _estourou = true);
    }
    final max = widget.maxSegundos;
    if (max != null && _gravando && _gravador.segundos >= max) _finalizar();
  }

  void _pararGuia() {
    if (_vozGuia case final v?) _saida.parar(v);
    _vozGuia = null;
  }

  /// Pede a permissão e abre o microfone. False se não deu.
  Future<bool> _abrirMicrofone() async {
    try {
      if (!await _gravador.pedirPermissao()) {
        if (mounted) setState(() => _negado = true);
        return false;
      }
      _negado = false;
      // Os nomes dos aparelhos só aparecem depois da permissão.
      if (_dispositivos.isEmpty) _dispositivos = await _gravador.dispositivos();
      await _gravador.ouvir(dispositivo: _dispositivo);
      return true;
    } catch (e) {
      debugPrint('Microfone: $e');
      if (mounted) setState(() => _erro = 'Não foi possível abrir o microfone. Confira se ele está conectado e livre.');
      return false;
    }
  }

  Future<void> _testar() async {
    setState(() => _erro = null);
    if (_gravador.status == StatusGravador.ouvindo) {
      await _gravador.parar();
    } else {
      await _abrirMicrofone();
    }
  }

  Future<void> _iniciar() async {
    final pedido = ++_pedido;
    bool desistiu() => pedido != _pedido || !mounted;
    setState(() {
      _erro = null;
      _batida = 0;
    });
    try {
      // Tudo pronto antes da contagem: depois dela nada pode atrasar.
      await _saida.preparar();
      await _metronomo.preparar();
      if (_temGuia && _ouvirGuia && _guia == null && mounted) {
        final pcm = await baixarPcm(context.read<Api>(), widget.guiaUrl!);
        _guia = await _saida.carregarPcm(pcm);
      }
      if (desistiu()) return;
      if (!await _abrirMicrofone()) {
        if (!desistiu()) setState(() => _batida = null);
        return;
      }
      if (desistiu()) {
        await _gravador.parar();
        return;
      }
    } catch (e) {
      debugPrint('Preparo da gravação: $e');
      if (!desistiu()) {
        setState(() {
          _batida = null;
          _erro = e is ApiErro || e is FormatException
              ? 'Não foi possível carregar a guia. Desligue "Ouvir guia" ou tente de novo.'
              : 'Não foi possível abrir a saída de áudio deste aparelho.';
        });
      }
      return;
    }

    final bpm = limitarBpm(widget.bpm);
    final inicio = _contagem ? _metronomo.contar(bpm) : _saida.agora + 0.1;
    if (_metronomoLigado) _metronomo.iniciar(bpm, inicio);
    if (_temGuia && _ouvirGuia && _guia != null) {
      _vozGuia = _saida.iniciar((fonte: _guia!, em: inicio, offset: 0, volume: _volumeGuia, velocidade: 1));
    }
    _relogio?.cancel();
    _relogio = Timer.periodic(const Duration(milliseconds: 10), (t) {
      final falta = inicio - _saida.agora;
      if (falta <= 0) {
        t.cancel();
        _gravador.gravar();
        // Daqui em diante, o relógio só atualiza o tempo na tela.
        _relogio = Timer.periodic(const Duration(milliseconds: 60), (_) => _atualizar());
        setState(() => _batida = null);
        return;
      }
      if (!_contagem) return;
      final batida = (4 - (falta / segundosPorBatida(bpm)).ceil() + 1).clamp(1, 4);
      if (batida != _batida) setState(() => _batida = batida);
    });
  }

  void _pausar() {
    final pausar = _gravador.status == StatusGravador.gravando;
    pausar ? _gravador.pausar() : _gravador.retomar();
    if (_vozGuia case final v?) _saida.pausar(v, pausada: pausar);
    if (_metronomoLigado) {
      pausar ? _metronomo.parar() : _metronomo.iniciar(limitarBpm(widget.bpm), _saida.agora + 0.05);
    }
  }

  Future<void> _finalizar() async {
    final gravou = _gravando;
    _pedido++;
    _relogio?.cancel();
    _metronomo.parar();
    _pararGuia();
    setState(() => _batida = null);
    final pcm = await _gravador.parar();
    if (!mounted || !gravou) return;
    if (pcm == null) return setState(() => _erro = 'Nenhum som chegou do microfone. Teste o nível e tente de novo.');
    widget.aoGravar(pcm);
  }

  @override
  Widget build(BuildContext context) {
    _marcarUso(_ocupado);
    return PopScope(
      canPop: !_ocupado,
      onPopInvokedWithResult: (saiu, _) {
        if (_batida != null) {
          _finalizar();
        } else if (_gravando) {
          avisar.info('Finalize a gravação antes de voltar.');
        }
      },
      child: _conteudo(),
    );
  }

  Widget _conteudo() {
    if (_negado) {
      return Cartao(
        padding: const EdgeInsets.all(32),
        child: Column(children: [
          const Icon(LucideIcons.micOff, size: 44, color: Cores.musgo),
          const SizedBox(height: 12),
          Text('Acesso ao microfone necessário', style: Textos.titulo(20), textAlign: TextAlign.center),
          const SizedBox(height: 8),
          const Text(
              'Para gravar áudio, precisamos de acesso ao seu microfone ou interface de áudio. '
              'Permita o acesso nas configurações do aparelho ou do navegador e tente novamente.',
              style: Textos.medio,
              textAlign: TextAlign.center),
          const SizedBox(height: 16),
          FilledButton(
              onPressed: () async {
                if (await _abrirMicrofone()) await _gravador.parar();
              },
              child: const Text('Tentar Novamente')),
        ]),
      );
    }
    return Cartao(
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (_erro != null) Aviso(_erro!),
        _entrada(),
        const SizedBox(height: 12),
        _opcoes(),
        if ((_temGuia && _ouvirGuia) || _metronomoLigado)
          const Padding(
            padding: EdgeInsets.only(top: 8),
            child: Text('🎧 Use fones de ouvido para evitar que a guia ou o metrônomo vazem para o microfone.',
                style: Textos.pequeno),
          ),
        const SizedBox(height: 16),
        _visor(),
        const SizedBox(height: 16),
        _botoes(),
      ]),
    );
  }

  Widget _entrada() {
    final escolha = Escolha<String>(
      nome: 'Entrada de áudio',
      valor: _dispositivo?.id ?? '',
      opcoes: [('', 'Microfone padrão do sistema'), for (final d in _dispositivos) if (d.id.isNotEmpty) (d.id, d.label)],
      aoMudar: _ocupado
          ? null
          : (id) async {
              setState(() => _dispositivo = _dispositivos.where((d) => d.id == id).firstOrNull);
              if (_gravador.status == StatusGravador.ouvindo) await _abrirMicrofone();
            },
    );
    final testando = _gravador.status == StatusGravador.ouvindo && !_ocupado;
    final medidor = ValueListenableBuilder(
      valueListenable: _gravador.nivel,
      builder: (_, n, _) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Row(children: [
          const Expanded(child: Text('Nível de entrada', style: Textos.pequeno)),
          _estourou
              ? const Etiqueta('Saturando! Abaixe o ganho', fundo: Cores.erroFundo, cor: Cores.erroTexto)
              : Text('${(n * 100).round()}%', style: Textos.mono(12)),
        ]),
        const SizedBox(height: 6),
        ClipRRect(
          borderRadius: BorderRadius.circular(4),
          child: LinearProgressIndicator(
              value: n,
              minHeight: 8,
              backgroundColor: Cores.suave,
              color: _estourou ? Cores.erro : (n > 0.75 ? Cores.aviso : Cores.medio)),
        ),
      ]),
    );
    final controles = Row(children: [
      Expanded(child: escolha),
      const SizedBox(width: 8),
      Pilula(testando ? 'Testando...' : 'Testar nível',
          icone: LucideIcons.radio, ativa: testando, aoTocar: _ocupado ? null : _testar),
    ]);
    return LayoutBuilder(
      builder: (_, c) => c.maxWidth > 640
          ? Row(children: [Expanded(child: controles), const SizedBox(width: 24), Expanded(child: medidor)])
          : Column(children: [controles, const SizedBox(height: 12), medidor]),
    );
  }

  Widget _opcoes() {
    Widget chave(String texto, bool valor, ValueChanged<bool> aoMudar) => InkWell(
          onTap: _ocupado ? null : () => setState(() => aoMudar(!valor)),
          borderRadius: BorderRadius.circular(6),
          child: Row(mainAxisSize: MainAxisSize.min, children: [
            Checkbox(value: valor, onChanged: _ocupado ? null : (v) => setState(() => aoMudar(v!))),
            Flexible(child: Text(texto, style: const TextStyle(fontSize: 13))),
            const SizedBox(width: 6),
          ]),
        );
    return Wrap(spacing: 14, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
      if (_temGuia)
        chave('Ouvir guia nos fones (${widget.guiaTitulo ?? 'Projeto'})', _ouvirGuia, (v) => _ouvirGuia = v),
      if (_temGuia && _ouvirGuia)
        Row(mainAxisSize: MainAxisSize.min, children: [
          const Icon(LucideIcons.volume2, size: 14, color: Cores.texto2),
          SizedBox(
            width: 120,
            child: Deslizante(
              nome: 'Volume do áudio guia',
              valor: _volumeGuia,
              min: 0.1,
              texto: (v) => '${(v * 100).round()}%',
              aoMudar: (v) {
                setState(() => _volumeGuia = v);
                if (_vozGuia case final voz?) _saida.volume(voz, v);
              },
            ),
          ),
          Text('${(_volumeGuia * 100).round()}%', style: Textos.mono(12)),
        ]),
      chave('Contagem 1-2-3-4', _contagem, (v) => _contagem = v),
      chave('Metrônomo (${limitarBpm(widget.bpm)} BPM)', _metronomoLigado, (v) => _metronomoLigado = v),
      if (widget.aoMudarBpm != null)
        Row(mainAxisSize: MainAxisSize.min, children: [
          const Text('BPM:', style: TextStyle(fontSize: 13)),
          const SizedBox(width: 6),
          SizedBox(
            width: 72,
            child: TextField(
              controller: _bpm,
              enabled: !_ocupado,
              keyboardType: TextInputType.number,
              inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(3)],
              style: Textos.mono(13, cor: Cores.tinta),
              onChanged: (v) => widget.aoMudarBpm!(int.tryParse(v) ?? 120),
            ),
          ),
        ]),
    ]);
  }

  Widget _visor() {
    final gravando = _gravador.status == StatusGravador.gravando;
    return Container(
      height: 150,
      decoration: BoxDecoration(color: Cores.fundo2, borderRadius: BorderRadius.circular(12)),
      child: Stack(alignment: Alignment.center, children: [
        Positioned.fill(
          child: ValueListenableBuilder(
            valueListenable: _gravador.nivel,
            builder: (_, _, _) => CustomPaint(painter: _PintorGravacao(_gravador.historico, _gravador.segundos)),
          ),
        ),
        if (_batida case final b? when b > 0)
          Column(mainAxisSize: MainAxisSize.min, children: [
            Text('$b', style: Textos.titulo(64, cor: Cores.musgo)),
            Row(mainAxisSize: MainAxisSize.min, children: [
              for (var i = 1; i <= 4; i++)
                Container(
                  width: 10,
                  height: 10,
                  margin: const EdgeInsets.symmetric(horizontal: 4),
                  decoration: BoxDecoration(shape: BoxShape.circle, color: i <= b ? Cores.musgo : Cores.claro),
                ),
            ]),
          ])
        else
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
            decoration: BoxDecoration(color: const Color(0xD9FFFFFF), borderRadius: BorderRadius.circular(8)),
            child: Text(formatarPreciso(_gravando ? _gravador.segundos : 0),
                style: Textos.mono(30, cor: gravando ? Cores.erro : Cores.tinta, peso: FontWeight.w500)),
          ),
      ]),
    );
  }

  Widget _botoes() {
    final pausado = _gravador.status == StatusGravador.pausado;
    final rotulo = _batida != null
        ? 'Cancelar contagem'
        : _gravando
            ? 'Finalizar gravação'
            : 'Iniciar gravação';
    return Column(children: [
      Row(mainAxisAlignment: MainAxisAlignment.center, children: [
        BotaoIcone(pausado ? LucideIcons.play : LucideIcons.pause,
            dica: pausado ? 'Retomar gravação' : 'Pausar gravação', tamanho: 46, aoTocar: _gravando ? _pausar : null),
        const SizedBox(width: 20),
        Tooltip(
          message: rotulo,
          child: Semantics(
            button: true,
            label: rotulo,
            child: Material(
              color: _ocupado ? Cores.branco : Cores.erro,
              shape: CircleBorder(side: BorderSide(color: Cores.erro, width: _ocupado ? 3 : 0)),
              child: InkWell(
                customBorder: const CircleBorder(),
                onTap: _ocupado ? _finalizar : _iniciar,
                child: SizedBox.square(
                    dimension: 68,
                    child: Icon(_ocupado ? Icons.stop_rounded : LucideIcons.mic,
                        size: 30, color: _ocupado ? Cores.erro : Cores.branco)),
              ),
            ),
          ),
        ),
        const SizedBox(width: 66),
      ]),
      const SizedBox(height: 10),
      Semantics(
        liveRegion: true,
        child: Text(
          switch (_batida) {
            0 => 'Preparando…',
            final b? => 'Prepare-se… $b / 4',
            null when pausado => 'Gravação pausada',
            null when _gravando => 'Gravando… toque no quadrado vermelho para finalizar',
            null => 'Toque no botão vermelho para iniciar a gravação',
          },
          style: Textos.medio,
          textAlign: TextAlign.center,
        ),
      ),
    ]);
  }
}

class _PintorGravacao extends CustomPainter {
  _PintorGravacao(this.niveis, this.segundos);

  final List<double> niveis;
  final double segundos;

  @override
  void paint(Canvas canvas, Size s) {
    const passo = 5.0;
    final cabem = s.width ~/ passo;
    final de = math.max(0, niveis.length - cabem);
    for (var i = de; i < niveis.length; i++) {
      final h = math.max(3.0, niveis[i] * s.height * 0.9);
      canvas.drawRRect(
          RRect.fromRectAndRadius(
              Rect.fromLTWH((i - de) * passo, (s.height - h) / 2, 3, h), const Radius.circular(2)),
          Paint()..color = niveis[i] >= 0.94 ? Cores.erro : Cores.medio);
    }
  }

  @override
  bool shouldRepaint(_PintorGravacao o) => o.segundos != segundos;
}
