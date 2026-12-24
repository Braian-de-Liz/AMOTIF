import 'package:flutter/foundation.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../audio/reproducao.dart';
import '../core/api.dart';
import '../core/formato.dart';
import '../core/tema.dart';
import '../models/modelos.dart';
import '../widgets/comuns.dart';
import '../widgets/dialogos.dart';

/// Comentários de uma camada, presos a um ponto do áudio.
class ComentariosDaCamada extends ChangeNotifier {
  ComentariosDaCamada(this._api, this.camadaId);

  final Api _api;
  final String camadaId;
  var itens = <Comentario>[];
  String? erro;
  var _descartado = false;

  List<Comentario> get abertos => itens.where((c) => !c.resolvido).toList();

  void _definir(List<Comentario> novos) {
    itens = novos..sort(Comentario.porPosicao);
    if (!_descartado) notifyListeners();
  }

  Future<bool> _tentar(Future<void> Function() acao) async {
    try {
      erro = null;
      await acao();
      return true;
    } on ApiErro catch (e) {
      erro = e.mensagem;
      if (!_descartado) notifyListeners();
      return false;
    }
  }

  Future<void> carregar() => _tentar(() async {
        final r = await _api.get('/layer/$camadaId/comentarios');
        _definir(lista(r['comentarios'], Comentario.fromJson));
      });

  Future<bool> criar(double segundos, String texto) => _tentar(() async {
        await _api.post('/layer/$camadaId/comentarios', {'segundos': segundos, 'texto': texto});
        await carregar();
      });

  Future<void> alternar(Comentario c) => _tentar(() async {
        await _api.patch('/comentarios/${c.id}', {'resolvido': !c.resolvido});
        await carregar();
      });

  Future<void> remover(Comentario c) => _tentar(() async {
        await _api.delete('/comentarios/${c.id}');
        _definir(itens.where((i) => i.id != c.id).toList());
      });

  @override
  void dispose() {
    _descartado = true;
    super.dispose();
  }
}

class PainelComentarios extends StatefulWidget {
  const PainelComentarios({
    super.key,
    required this.dados,
    required this.posicao,
    required this.versaoAtual,
    required this.destacado,
    required this.podeResolver,
    required this.podeRemover,
    required this.aoIr,
  });

  final ComentariosDaCamada dados;

  /// Posição atual no arquivo da camada, em segundos.
  final ValueListenable<double> posicao;
  final int? versaoAtual;
  final String? destacado;
  final bool Function(Comentario) podeResolver;
  final bool Function(Comentario) podeRemover;
  final ValueChanged<Comentario> aoIr;

  @override
  State<PainelComentarios> createState() => _PainelComentariosState();
}

class _PainelComentariosState extends State<PainelComentarios> {
  final _texto = TextEditingController();
  var _verResolvidos = false;
  var _enviando = false;

  /// Ponto preso ao começar a digitar, para não correr junto com a música.
  double? _ponto;

  @override
  void dispose() {
    _texto.dispose();
    super.dispose();
  }

  Future<void> _enviar() async {
    final texto = _texto.text.trim();
    if (texto.isEmpty || _enviando) return;
    setState(() => _enviando = true);
    final ok = await widget.dados.criar(_ponto ?? widget.posicao.value, texto);
    if (!mounted) return;
    setState(() {
      _enviando = false;
      if (ok) {
        _texto.clear();
        _ponto = null;
      }
    });
  }

  Future<void> _remover(Comentario c) async {
    final ok = await confirmar(context,
        titulo: 'Apagar comentário', mensagem: 'Deseja apagar este comentário?', rotulo: 'Apagar', perigo: true);
    if (ok) await widget.dados.remover(c);
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
        listenable: widget.dados,
        builder: (context, _) {
          final d = widget.dados;
          final resolvidos = d.itens.length - d.abertos.length;
          final visiveis = _verResolvidos ? d.itens : d.abertos;
          return Container(
            margin: const EdgeInsets.only(top: 12),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(color: Cores.fundo, borderRadius: BorderRadius.circular(10)),
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Row(children: [
                Expanded(
                  child: ValueListenableBuilder(
                      valueListenable: widget.posicao,
                      builder: (_, p, _) =>
                          Text('Comentar em ${formatarRelogio(_ponto ?? p)}', style: Textos.rotulo)),
                ),
                if (_ponto != null)
                  TextButton(
                      onPressed: () => setState(() => _ponto = widget.posicao.value),
                      child: const Text('Usar posição atual')),
              ]),
              const SizedBox(height: 6),
              Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
                Expanded(
                  child: TextField(
                    controller: _texto,
                    minLines: 1,
                    maxLines: 4,
                    maxLength: 1000,
                    style: const TextStyle(fontSize: 13),
                    decoration: const InputDecoration(hintText: 'O que você ouviu neste ponto?', counterText: ''),
                    onChanged: (v) => setState(() => _ponto = v.isEmpty ? null : _ponto ?? widget.posicao.value),
                  ),
                ),
                const SizedBox(width: 8),
                BotaoAcao('Comentar', ocupado: _enviando, aoTocar: _texto.text.trim().isEmpty ? null : _enviar),
              ]),
              if (d.erro != null) Aviso(d.erro!, margem: const EdgeInsets.only(top: 10)),
              const SizedBox(height: 10),
              if (d.itens.isEmpty)
                const Text('Nenhum comentário nesta camada ainda.', style: Textos.medio)
              else ...[
                if (resolvidos > 0)
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Pilula('Mostrar resolvidos ($resolvidos)',
                        ativa: _verResolvidos, aoTocar: () => setState(() => _verResolvidos = !_verResolvidos)),
                  ),
                for (final c in visiveis) _item(c),
              ],
            ]),
          );
        },
      );

  Widget _item(Comentario c) => Container(
        margin: const EdgeInsets.only(top: 8),
        padding: const EdgeInsets.fromLTRB(4, 6, 4, 6),
        decoration: BoxDecoration(
            color: Cores.branco,
            borderRadius: BorderRadius.circular(8),
            border: Border.all(color: c.id == widget.destacado ? Cores.latao : Cores.borda)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          TextButton(
              onPressed: () => widget.aoIr(c),
              child: Text(formatarRelogio(c.segundos), style: Textos.mono(12, cor: Cores.musgo, peso: FontWeight.w500))),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Wrap(spacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
                  Text(c.autor.nome, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700)),
                  Text(tempoAtras(c.criadoEm), style: Textos.pequeno),
                  if (c.versaoNumero != null && c.versaoNumero != widget.versaoAtual)
                    Text('na v${c.versaoNumero}', style: Textos.mono(11)),
                  if (c.resolvido) const Etiqueta('Resolvido', fundo: Cores.sucessoFundo, cor: Cores.sucessoTexto),
                ]),
                Text(c.texto, style: const TextStyle(fontSize: 13)),
              ]),
            ),
          ),
          if (widget.podeResolver(c))
            IconButton(
                tooltip: c.resolvido ? 'Reabrir comentário' : 'Marcar como resolvido',
                onPressed: () => widget.dados.alternar(c),
                icon: Icon(c.resolvido ? LucideIcons.rotateCcw : LucideIcons.check, size: 15)),
          if (widget.podeRemover(c))
            IconButton(
                tooltip: 'Apagar comentário',
                onPressed: () => _remover(c),
                icon: const Icon(LucideIcons.trash2, size: 15, color: Cores.erro)),
        ]),
      );
}
