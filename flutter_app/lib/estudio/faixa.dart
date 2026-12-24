import 'dart:typed_data';

import 'package:flutter/services.dart';
import 'package:flutter_soloud/flutter_soloud.dart' show AudioSource;
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../audio/arquivos.dart';
import '../audio/motor.dart';
import '../audio/reproducao.dart';
import '../audio/saida_soloud.dart';
import '../core/api.dart';
import '../core/dominio.dart';
import '../core/sessao.dart';
import '../core/tema.dart';
import '../models/modelos.dart';
import '../widgets/comuns.dart';
import '../widgets/deslizante.dart';
import '../widgets/dialogos.dart';
import '../widgets/onda_audio.dart';
import 'comentarios.dart';
import 'relogio_visual.dart';
import 'versoes.dart';

const idGuia = '__guia__';

/// Endereço sem a assinatura, que muda a cada resposta da API: evita rebaixar o mesmo áudio.
String chaveAudio(String url) => url.split('?').first;

/// O que uma camada pode pedir à página do estúdio.
class AcoesCamada {
  const AcoesCamada({required this.salvar, required this.aprovar, required this.editar, required this.excluir, required this.recarregar});

  final Future<bool> Function(Camada, Json mudancas) salvar;
  final Future<void> Function(Camada, bool aprovada) aprovar;
  final void Function(Camada) editar;
  final void Function(Camada) excluir;
  final VoidCallback recarregar;
}

/// Uma pista do estúdio: a guia (sem `camada`) ou uma camada, com seus controles e forma de onda.
class FaixaEstudio extends StatefulWidget {
  const FaixaEstudio({
    super.key,
    required this.motor,
    required this.posicao,
    required this.projeto,
    required this.cor,
    this.camada,
    this.papel,
    this.acoes,
    this.proporcional = true,
    this.foraDoMix = false,
  });

  final MotorReproducao motor;
  final RelogioVisual posicao;
  final Projeto projeto;
  final Color cor;
  final Camada? camada;

  /// Papel de quem está vendo.
  final String? papel;
  final AcoesCamada? acoes;

  /// Desenha a onda na escala de tempo do projeto.
  final bool proporcional;

  /// Silenciada pelo modo "Mix Aprovado".
  final bool foraDoMix;

  @override
  State<FaixaEstudio> createState() => _FaixaEstudioState();
}

class _FaixaEstudioState extends State<FaixaEstudio> {
  final _saida = SaidaSoloud.instancia;
  AudioSource? _fonte;
  Float32List? _picos;
  var _duracao = 0.0;
  String? _erro;
  var _pedido = 0;

  var _delay = 0;
  var _volume = 1.0;
  var _velocidade = 1.0;
  var _mudo = false;

  /// O BPM só vai para a API se a velocidade foi mexida.
  var _mexeuVelocidade = false;
  var _mudou = false;
  var _salvando = false;
  var _gavetaAberta = false;
  final _campoDelay = TextEditingController();

  ComentariosDaCamada? _comentarios;
  var _comentariosAbertos = false;
  String? _destacado;

  late final _local = Derivado(widget.posicao, () => _tempoLocal * _velocidade);
  late final _progresso = Derivado(widget.posicao, () => _duracao > 0 ? _tempoLocal * _velocidade / _duracao : 0);

  Camada? get c => widget.camada;
  bool get _guia => c == null;
  String get _id => c?.id ?? idGuia;
  String get _url => c?.audioUrl ?? widget.projeto.audioGuia ?? '';
  String get _titulo => c?.nome ?? 'Áudio Guia';
  double get _duracaoTocada => _duracao / _velocidade;

  /// Posição dentro da faixa, já descontada a entrada. Congela enquanto outra camada toca em solo.
  double get _tempoLocal {
    final e = widget.motor.estado;
    if (e.tocando && e.soloId != null && e.soloId != _id) return _ultimoLocal;
    return _ultimoLocal =
        (widget.posicao.value - segundosDeDelay(_delay)).clamp(0, _duracaoTocada).toDouble();
  }

  var _ultimoLocal = 0.0;

  @override
  void initState() {
    super.initState();
    _lerSalvos();
    _carregarAudio();
    if (!_guia && podeComentar(widget.papel)) {
      _comentarios = ComentariosDaCamada(context.read<Api>(), _id)..carregar();
    }
  }

  void _lerSalvos() {
    _delay = c?.delayMs ?? 0;
    _volume = c?.volume ?? 1;
    _velocidade = velocidadeDaCamada(widget.projeto.bpm, c?.bpmOriginal);
    if (_campoDelay.text != '$_delay') _campoDelay.text = '$_delay';
    _mexeuVelocidade = _mudou = false;
  }

  @override
  void didUpdateWidget(FaixaEstudio antigo) {
    super.didUpdateWidget(antigo);
    final a = antigo.camada;
    // Outra versão em uso, ou valores novos vindos do servidor (salvos aqui ou restaurados).
    if (a?.versaoAtual?.id != c?.versaoAtual?.id ||
        a?.delayMs != c?.delayMs ||
        a?.volume != c?.volume ||
        a?.bpmOriginal != c?.bpmOriginal ||
        antigo.projeto.bpm != widget.projeto.bpm) {
      _lerSalvos();
    }
    final url = antigo.camada?.audioUrl ?? antigo.projeto.audioGuia ?? '';
    if (chaveAudio(url) != chaveAudio(_url)) {
      _carregarAudio();
    } else {
      // Fora da construção: o motor avisa outros widgets.
      WidgetsBinding.instance.addPostFrameCallback((_) => mounted ? _aplicar() : null);
    }
  }

  @override
  void dispose() {
    _pedido++;
    _local.dispose();
    _progresso.dispose();
    _comentarios?.dispose();
    _campoDelay.dispose();
    final (motor, id, fonte) = (widget.motor, _id, _fonte);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      motor.remover(id);
      if (fonte != null) _saida.descartar(fonte);
    });
    super.dispose();
  }

  Future<void> _carregarAudio() async {
    final pedido = ++_pedido;
    _erro = null;
    if (_url.isEmpty) {
      _erro = 'Esta faixa ainda não tem áudio.';
      return;
    }
    try {
      final pcm = await baixarPcm(context.read<Api>(), _url);
      if (pedido != _pedido) return;
      final fonte = await _saida.carregarPcm(pcm);
      if (pedido != _pedido) return _saida.descartar(fonte);
      final antiga = _fonte;
      _fonte = fonte;
      _picos = pcm.picos(1200);
      _duracao = pcm.duracao;
      widget.motor.registrar(_id, fonte, _duracao,
          delayMs: _delay.toDouble(), volume: _volume, mudo: _mudo || widget.foraDoMix, velocidade: _velocidade);
      if (antiga != null) _saida.descartar(antiga);
      if (mounted) setState(() {});
    } catch (e) {
      debugPrint('Faixa "$_titulo": $e');
      if (mounted && pedido == _pedido) {
        setState(() => _erro = 'Não foi possível carregar o áudio. Recarregue o projeto para renovar o acesso.');
      }
    }
  }

  void _aplicar() => widget.motor.ajustar(_id,
      delayMs: _delay.toDouble(), volume: _volume, mudo: _mudo || widget.foraDoMix, velocidade: _velocidade);

  void _ajustar(VoidCallback mudanca, {bool aplicar = true}) {
    setState(() {
      mudanca();
      _mudou = true;
    });
    if (aplicar) _aplicar();
  }

  void _definirDelay(num ms, {bool digitado = false}) => _ajustar(() {
        _delay = ms.round().clamp(-30000, 180000);
        if (!digitado) _campoDelay.text = '$_delay';
      });

  void _definirVelocidade(double v, {bool aplicar = true}) => _ajustar(() {
        _velocidade = v;
        _mexeuVelocidade = true;
      }, aplicar: aplicar);

  Future<void> _salvar() async {
    setState(() => _salvando = true);
    final ok = await widget.acoes!.salvar(c!, {
      'volume_padrao': _volume,
      'delay_offset': _delay,
      if (_mexeuVelocidade) 'bpm_original': bpmParaVelocidade(widget.projeto.bpm, _velocidade),
    });
    if (mounted) {
      setState(() {
        _salvando = false;
        if (ok) _mudou = _mexeuVelocidade = false;
      });
    }
  }

  Future<void> _salvarTake() async {
    try {
      final agora = DateTime.now();
      String dois(int n) => '$n'.padLeft(2, '0');
      await context.read<Api>().post('/layer/$_id/versions', {
        'mensagem': 'Take salvo em ${dois(agora.day)}/${dois(agora.month)}/${agora.year} '
            '${dois(agora.hour)}:${dois(agora.minute)}',
      });
      avisar.sucesso('Take salvo no histórico.');
      widget.acoes!.recarregar();
    } on ApiErro catch (e) {
      avisar.erro(e.mensagem);
    }
  }

  void _irParaLocal(double segundosNoArquivo) =>
      widget.motor.irPara(segundosNoArquivo / _velocidade + segundosDeDelay(_delay));

  void _abrirComentario(Comentario x) {
    _irParaLocal(x.segundos);
    setState(() {
      _destacado = x.id;
      _comentariosAbertos = true;
    });
  }

  @override
  Widget build(BuildContext context) {
    final aprovada = _guia || c!.aprovada;
    final papel = widget.papel;
    final eu = context.read<Sessao>().id;
    return Opacity(
      opacity: widget.foraDoMix ? 0.6 : 1,
      child: Container(
        margin: const EdgeInsets.only(bottom: 14),
        decoration: BoxDecoration(
          color: Cores.branco,
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: aprovada ? Cores.borda : const Color(0x59D97706)),
          boxShadow: sombraCartao,
        ),
        clipBehavior: Clip.antiAlias,
        child: Container(
          decoration: BoxDecoration(border: Border(left: BorderSide(color: widget.cor, width: 4))),
          padding: const EdgeInsets.fromLTRB(14, 12, 14, 12),
          child: Material(
            type: MaterialType.transparency,
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Wrap(
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                spacing: 16,
                runSpacing: 8,
                children: [_info(), _controles(), if (!_guia) _acoes(papel)],
              ),
              if (_gavetaAberta) _gaveta(),
              const SizedBox(height: 10),
              _erro == null
                  ? ListenableBuilder(listenable: widget.motor, builder: (_, _) => _onda())
                  : Aviso(_erro!, margem: EdgeInsets.zero),
              const SizedBox(height: 4),
              Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
                ValueListenableBuilder(
                    valueListenable: widget.posicao,
                    builder: (_, _, _) => Text(formatarRelogio(_tempoLocal), style: Textos.mono(11))),
                Text(
                    '${_delay > 0 ? 'entra em +${formatarRelogio(_delay / 1000)} · ' : ''}'
                    'duração ${formatarRelogio(_duracaoTocada)}',
                    style: Textos.mono(11)),
              ]),
              if (_comentariosAbertos && _comentarios != null)
                PainelComentarios(
                  dados: _comentarios!,
                  posicao: _local,
                  versaoAtual: c!.versaoAtual?.numero,
                  destacado: _destacado,
                  podeResolver: (x) => x.autor.id == eu || c!.autor?.id == eu || podeAprovarCamada(papel),
                  podeRemover: (x) => x.autor.id == eu || papel == 'DONO',
                  aoIr: _abrirComentario,
                ),
            ]),
          ),
        ),
      ),
    );
  }

  Widget _info() {
    final instrumento = c?.instrumento ?? '';
    final autor = _guia ? widget.projeto.autor?.nome : c!.autor?.nome;
    return Wrap(spacing: 8, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
      Text(_titulo, style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w700)),
      if (instrumento.isNotEmpty && instrumento.toLowerCase() != _titulo.toLowerCase())
        Etiqueta(instrumento, fundo: Cores.pastel, cor: Cores.tinta),
      if (autor != null && autor.isNotEmpty) Text('por $autor', style: Textos.pequeno),
      if (_guia) const Etiqueta('Guia', fundo: Cores.musgo, cor: Cores.branco),
      if (widget.foraDoMix) const Etiqueta('Fora do Mix Aprovado', redonda: true),
    ]);
  }

  Widget _controles() {
    final mudo = _mudo || widget.foraDoMix;
    final pct = (_velocidade * 100).round();
    final resumo = [if (_delay != 0) '${_delay > 0 ? '+' : ''}${_delay}ms', if (pct != 100) '$pct%'].join(' · ');
    return Wrap(spacing: 6, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
      ListenableBuilder(
        listenable: widget.motor,
        builder: (_, _) {
          final e = widget.motor.estado;
          final solo = e.tocando && e.soloId == _id;
          return BotaoIcone(solo ? LucideIcons.pause : LucideIcons.play,
              dica: solo ? 'Pausar solo' : 'Ouvir só esta camada (Solo)',
              ativo: solo,
              aoTocar: _picos == null ? null : () => widget.motor.tocarSolo(_id));
        },
      ),
      BotaoIcone(mudo ? LucideIcons.volumeX : LucideIcons.volume2,
          dica: _mudo ? 'Ativar som' : 'Silenciar',
          ativo: mudo,
          aoTocar: () {
            setState(() => _mudo = !_mudo);
            _aplicar();
          }),
      SizedBox(
        width: 110,
        child: Deslizante(
          valor: _volume,
          nome: 'Volume de $_titulo',
          // O volume da guia é só para ouvir: não há onde salvá-lo.
          aoMudar: (v) {
            if (_guia) {
              setState(() => _volume = v);
              _aplicar();
            } else {
              _ajustar(() => _volume = v);
            }
          },
        ),
      ),
      SizedBox(width: 38, child: Text('${(_volume * 100).round()}%', style: Textos.mono(12))),
      if (!_guia)
        Pilula(resumo.isEmpty ? 'Sincronia' : resumo,
            icone: LucideIcons.slidersHorizontal,
            ativa: _gavetaAberta || resumo.isNotEmpty,
            aoTocar: () => setState(() => _gavetaAberta = !_gavetaAberta)),
      if (!_guia && _mudou && podeEnviarCamada(widget.papel))
        BotaoAcao('Salvar ajustes',
            icone: LucideIcons.save, ocupado: _salvando, textoOcupado: 'Salvando…', aoTocar: _salvar),
    ]);
  }

  Widget _acoes(String? papel) {
    final colabora = podeEnviarCamada(papel);
    final acoes = widget.acoes!;
    return Wrap(spacing: 6, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
      c!.aprovada
          ? const Etiqueta('Aprovada', fundo: Cores.sucessoFundo, cor: Cores.sucessoTexto)
          : const Etiqueta('Pendente', fundo: Cores.avisoFundo, cor: Cores.avisoTexto),
      if (_comentarios case final x?)
        ListenableBuilder(
          listenable: x,
          builder: (_, _) => Tooltip(
            message: 'Comentários (${x.abertos.length} em aberto)',
            child: Pilula('${x.abertos.length}',
                icone: LucideIcons.messageSquare,
                ativa: _comentariosAbertos,
                aoTocar: () => setState(() => _comentariosAbertos = !_comentariosAbertos)),
          ),
        ),
      if (c!.totalVersoes > 0)
        Tooltip(
          message: 'Histórico de takes (${c!.totalVersoes})',
          child: Pilula('v${c!.versaoAtual?.numero ?? 1}',
              icone: LucideIcons.history, ativa: false, aoTocar: () => _versoes(colabora)),
        ),
      if (colabora)
        Pilula('Variações',
            icone: LucideIcons.gitBranch, ativa: false, aoTocar: () => _versoes(colabora, variacoes: true)),
      if (podeAprovarCamada(papel))
        c!.aprovada
            ? TextButton(onPressed: () => acoes.aprovar(c!, false), child: const Text('Voltar p/ pendente'))
            : FilledButton(
                style: FilledButton.styleFrom(minimumSize: const Size(0, 34)),
                onPressed: () => acoes.aprovar(c!, true),
                child: const Text('Aprovar')),
      if (colabora)
        MenuAcoes(dica: 'Mais ações da camada', itens: [
          itemMenu('Salvar take atual', LucideIcons.bookmark, _salvarTake),
          itemMenu('Cortar / editar áudio', LucideIcons.pencil, () => acoes.editar(c!)),
          if (papel == 'DONO')
            itemMenu('Excluir camada', LucideIcons.trash2, () => acoes.excluir(c!), perigo: true),
        ]),
    ]);
  }

  void _versoes(bool podeEditar, {bool variacoes = false}) {
    widget.motor.pausar();
    abrirVersoes(context,
        camada: c!, podeEditar: podeEditar, aoMudar: widget.acoes!.recarregar, variacoes: variacoes);
  }

  Widget _gaveta() {
    Widget passo(String t, int ms) => SizedBox(
          height: 36,
          child: OutlinedButton(
              style: OutlinedButton.styleFrom(
                  padding: const EdgeInsets.symmetric(horizontal: 8), minimumSize: const Size(44, 36)),
              onPressed: () => _definirDelay(_delay + ms),
              child: Text(t, style: Textos.mono(12, cor: Cores.tinta))),
        );
    final pct = (_velocidade * 100).round();
    return Container(
      margin: const EdgeInsets.only(top: 10),
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(color: Cores.fundo, borderRadius: BorderRadius.circular(8)),
      child: Wrap(spacing: 32, runSpacing: 12, children: [
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Entrada / Delay (ms):', style: Textos.pequeno),
          const SizedBox(height: 4),
          Wrap(spacing: 4, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
            passo('-50', -50),
            passo('-10', -10),
            SizedBox(
              width: 92,
              child: TextField(
                controller: _campoDelay,
                textAlign: TextAlign.center,
                style: Textos.mono(13, cor: Cores.tinta),
                keyboardType: const TextInputType.numberWithOptions(signed: true),
                inputFormatters: [FilteringTextInputFormatter.allow(RegExp(r'^-?\d*'))],
                decoration: const InputDecoration(
                    contentPadding: EdgeInsets.symmetric(horizontal: 6, vertical: 9)),
                onChanged: (v) => _definirDelay(int.tryParse(v) ?? 0, digitado: true),
              ),
            ),
            passo('+10', 10),
            passo('+50', 50),
            if (_delay != 0) TextButton(onPressed: () => _definirDelay(0), child: const Text('0ms')),
          ]),
        ]),
        Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Velocidade (preserva tom):', style: Textos.pequeno),
          const SizedBox(height: 4),
          Row(mainAxisSize: MainAxisSize.min, children: [
            SizedBox(
              width: 170,
              child: Deslizante(
                nome: 'Velocidade de $_titulo',
                valor: _velocidade.clamp(minVelocidade, maxVelocidade),
                min: minVelocidade,
                max: maxVelocidade,
                divisoes: 13,
                texto: (v) => '${(v * 100).round()}%',
                // O motor só reinicia a faixa quando o dedo solta.
                aoMudar: (v) => _definirVelocidade((v * 100).round() / 100, aplicar: false),
                aoTerminar: (_) => _aplicar(),
              ),
            ),
            SizedBox(width: 44, child: Text('$pct%', style: Textos.mono(12))),
            if (pct != 100) TextButton(onPressed: () => _definirVelocidade(1), child: const Text('100%')),
          ]),
        ]),
      ]),
    );
  }

  Widget _onda() {
    if (_picos == null) {
      return SizedBox(height: 92, child: OndaArte(altura: 92, barras: 90, cor: widget.cor.withValues(alpha: 0.35), animada: true));
    }
    final delay = segundosDeDelay(_delay);
    final total = [widget.motor.estado.duracao, delay + _duracaoTocada].reduce((a, b) => a > b ? a : b);
    final escala = widget.proporcional && total > 0;
    return LayoutBuilder(builder: (_, espaco) {
      final w = espaco.maxWidth;
      final esquerda = escala ? (delay / total).clamp(0.0, 0.9) * w : 0.0;
      final largura = escala ? (_duracaoTocada / total).clamp(0.08, 1.0) * w : w;
      final visivel = largura.clamp(0.0, w - esquerda);
      return SizedBox(
        height: 92,
        child: Stack(clipBehavior: Clip.none, children: [
          Positioned(
            left: esquerda,
            width: visivel,
            top: 0,
            bottom: 0,
            child: Stack(clipBehavior: Clip.none, children: [
              Container(
                decoration: BoxDecoration(
                    color: widget.cor.withValues(alpha: 0.07), borderRadius: BorderRadius.circular(6)),
                child: Semantics(
                  label: 'Forma de onda de $_titulo',
                  child: OndaAudio(
                      picos: _picos!,
                      cor: widget.cor,
                      progresso: _progresso,
                      aoTocar: (f) => _irParaLocal(f * _duracao)),
                ),
              ),
              if (!_guia && escala)
                Positioned(
                  left: 4,
                  top: 4,
                  child: Tooltip(
                    message: 'Arraste para alinhar esta faixa no tempo',
                    child: MouseRegion(
                      cursor: SystemMouseCursors.resizeLeftRight,
                      child: GestureDetector(
                        onHorizontalDragUpdate: (d) => _definirDelay(_delay + d.delta.dx / w * total * 1000),
                        child: Container(
                          padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 4),
                          decoration: BoxDecoration(
                              color: Cores.branco,
                              borderRadius: BorderRadius.circular(6),
                              border: Border.all(color: widget.cor)),
                          child: Row(mainAxisSize: MainAxisSize.min, children: [
                            Icon(LucideIcons.moveHorizontal, size: 13, color: widget.cor),
                            if (_delay != 0) ...[
                              const SizedBox(width: 4),
                              Text(_delay > 0 ? '+${(_delay / 1000).toStringAsFixed(2)}s' : '${_delay}ms',
                                  style: Textos.mono(11, cor: Cores.tinta)),
                            ],
                          ]),
                        ),
                      ),
                    ),
                  ),
                ),
              if (_comentarios case final x? when _duracao > 0)
                Positioned.fill(
                  child: ListenableBuilder(
                    listenable: x,
                    builder: (_, _) => Stack(clipBehavior: Clip.none, children: [
                      for (final m in x.abertos)
                        Positioned(
                          left: (m.segundos / _duracao).clamp(0.0, 1.0) * visivel - 8,
                          bottom: -2,
                          child: Tooltip(
                            message: '${formatarRelogio(m.segundos)} · ${m.autor.nome}: ${m.texto}',
                            child: InkWell(
                              onTap: () => _abrirComentario(m),
                              child: Icon(LucideIcons.mapPin,
                                  size: 16,
                                  color: m.id == _destacado ? Cores.erro : Cores.latao,
                                  semanticLabel: 'Comentário em ${formatarRelogio(m.segundos)}'),
                            ),
                          ),
                        ),
                    ]),
                  ),
                ),
            ]),
          ),
        ]),
      );
    });
  }
}
