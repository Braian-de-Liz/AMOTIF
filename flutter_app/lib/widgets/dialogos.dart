import 'dart:async';

import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import '../core/tema.dart';
import 'comuns.dart';

final chaveNavegador = GlobalKey<NavigatorState>();

enum _Tom { sucesso, erro, info }

typedef _Item = ({int id, _Tom tom, String texto});

/// Avisos rápidos no canto da tela: no máximo 4, por 5 segundos cada.
class Notificador {
  Notificador._();
  static final instancia = Notificador._();

  final _itens = ValueNotifier<List<_Item>>(const []);
  var _proximo = 0;

  void sucesso(String t) => _mostrar(_Tom.sucesso, t);
  void erro(String t) => _mostrar(_Tom.erro, t);
  void info(String t) => _mostrar(_Tom.info, t);

  void _mostrar(_Tom tom, String texto) {
    final item = (id: _proximo++, tom: tom, texto: texto);
    final lista = [..._itens.value, item];
    _itens.value = lista.length > 4 ? lista.sublist(lista.length - 4) : lista;
    Timer(const Duration(seconds: 5), () => _fechar(item.id));
  }

  void _fechar(int id) => _itens.value = _itens.value.where((i) => i.id != id).toList();
}

final avisar = Notificador.instancia;

class CamadaDeAvisos extends StatelessWidget {
  const CamadaDeAvisos({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Stack(children: [
        child,
        Positioned(
          right: 16,
          left: telaLarga(context) ? null : 16,
          bottom: telaLarga(context) ? 20 : 84 + MediaQuery.paddingOf(context).bottom,
          child: ValueListenableBuilder(
            valueListenable: avisar._itens,
            builder: (_, itens, _) => Column(
              crossAxisAlignment: CrossAxisAlignment.end,
              mainAxisSize: MainAxisSize.min,
              children: [for (final i in itens) _Balao(i, key: ValueKey(i.id))],
            ),
          ),
        ),
      ]);
}

class _Balao extends StatelessWidget {
  const _Balao(this.item, {super.key});

  final _Item item;

  @override
  Widget build(BuildContext context) {
    final (icone, cor) = switch (item.tom) {
      _Tom.sucesso => (LucideIcons.circleCheck, Cores.sucesso),
      _Tom.erro => (LucideIcons.circleAlert, Cores.erro),
      _Tom.info => (LucideIcons.info, Cores.musgo),
    };
    return Semantics(
      liveRegion: true,
      child: Container(
        margin: const EdgeInsets.only(top: 8),
        constraints: const BoxConstraints(maxWidth: 380),
        decoration: BoxDecoration(
          color: Cores.branco,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(color: cor.withValues(alpha: 0.35)),
          boxShadow: const [BoxShadow(color: Color(0x1F000000), blurRadius: 24, offset: Offset(0, 8))],
        ),
        child: Material(
          type: MaterialType.transparency,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(14, 6, 4, 6),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              Icon(icone, size: 18, color: cor),
              const SizedBox(width: 10),
              Flexible(child: Text(item.texto, style: const TextStyle(fontSize: 13, height: 1.4))),
              IconButton(
                  onPressed: () => avisar._fechar(item.id),
                  icon: const Icon(LucideIcons.x, size: 15, color: Cores.texto2, semanticLabel: 'Fechar aviso')),
            ]),
          ),
        ),
      ),
    );
  }
}

/// Moldura dos modais: título, botão de fechar e conteúdo com rolagem.
class Janela extends StatelessWidget {
  const Janela({super.key, required this.titulo, required this.child, this.largura = 480, this.perigo = false, this.podeFechar = true});

  final String titulo;
  final Widget child;
  final double largura;
  final bool perigo;
  final bool podeFechar;

  @override
  Widget build(BuildContext context) => Dialog(
        backgroundColor: Cores.branco,
        surfaceTintColor: Colors.transparent,
        insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 24),
        shape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(16))),
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: largura),
          child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(22, 14, 10, 8),
              child: Row(children: [
                Expanded(child: Text(titulo, style: Textos.titulo(20, cor: perigo ? Cores.erro : Cores.tinta))),
                IconButton(
                    tooltip: 'Fechar',
                    onPressed: podeFechar ? () => Navigator.of(context).maybePop() : null,
                    icon: const Icon(LucideIcons.x, size: 18, color: Cores.texto2)),
              ]),
            ),
            Flexible(
                child: SingleChildScrollView(padding: const EdgeInsets.fromLTRB(22, 6, 22, 22), child: child)),
          ]),
        ),
      );
}

Future<T?> abrirJanela<T>(BuildContext context, WidgetBuilder builder, {bool fecharFora = true}) =>
    showDialog<T>(context: context, barrierColor: const Color(0x801F2B1A), barrierDismissible: fecharFora, builder: builder);

/// Linha de botões no pé dos modais.
class AcoesJanela extends StatelessWidget {
  const AcoesJanela({super.key, required this.confirmar, this.aoCancelar, this.ocupado = false});

  final Widget confirmar;
  final VoidCallback? aoCancelar;
  final bool ocupado;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 8),
        child: Wrap(alignment: WrapAlignment.end, spacing: 10, runSpacing: 8, children: [
          OutlinedButton(
              onPressed: ocupado ? null : aoCancelar ?? () => Navigator.of(context).pop(), child: const Text('Cancelar')),
          confirmar,
        ]),
      );
}

Future<bool> confirmar(BuildContext context,
        {required String titulo, required String mensagem, String rotulo = 'Confirmar', bool perigo = false}) async =>
    await abrirJanela<bool>(
      context,
      (c) => Janela(
        titulo: titulo,
        perigo: perigo,
        largura: 440,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text(mensagem, style: Textos.medio),
          const SizedBox(height: 12),
          AcoesJanela(confirmar: BotaoAcao(rotulo, perigo: perigo, aoTocar: () => Navigator.of(c).pop(true))),
        ]),
      ),
    ) ??
    false;

/// Confirmação de algo irreversível, com senha opcional. Devolve true se `acao` deu certo.
Future<bool> confirmarExclusao(
  BuildContext context, {
  required String titulo,
  required String mensagem,
  required String rotulo,
  required Future<void> Function(String senha) acao,
  bool pedirSenha = false,
  String ocupado = 'Excluindo...',
}) async =>
    await abrirJanela<bool>(context, (_) => _Exclusao(titulo, mensagem, rotulo, acao, pedirSenha, ocupado)) ?? false;

class _Exclusao extends StatefulWidget {
  const _Exclusao(this.titulo, this.mensagem, this.rotulo, this.acao, this.pedirSenha, this.ocupado);

  final String titulo, mensagem, rotulo, ocupado;
  final Future<void> Function(String) acao;
  final bool pedirSenha;

  @override
  State<_Exclusao> createState() => _ExclusaoState();
}

class _ExclusaoState extends State<_Exclusao> {
  final _senha = TextEditingController();
  String? _erro;
  var _ocupado = false;

  @override
  void dispose() {
    _senha.dispose();
    super.dispose();
  }

  Future<void> _enviar() async {
    if (_ocupado || (widget.pedirSenha && _senha.text.isEmpty)) return;
    setState(() {
      _ocupado = true;
      _erro = null;
    });
    try {
      await widget.acao(_senha.text);
      if (mounted) Navigator.of(context).pop(true);
    } on ApiErro catch (e) {
      if (mounted) {
        setState(() {
          _ocupado = false;
          _erro = e.semConexao ? 'Erro de conexão.' : e.mensagem;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Janela(
        titulo: widget.titulo,
        perigo: true,
        podeFechar: !_ocupado,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Aviso(widget.mensagem),
          if (_erro != null) Aviso(_erro!),
          if (widget.pedirSenha)
            CampoSenha(
                rotulo: 'Digite sua senha para confirmar',
                controle: _senha,
                dica: 'Sua senha atual',
                autofoco: true,
                aoMudar: (_) => setState(() {}),
                aoEnviar: _enviar),
          AcoesJanela(
            ocupado: _ocupado,
            confirmar: BotaoAcao(widget.rotulo,
                perigo: true,
                ocupado: _ocupado,
                textoOcupado: widget.ocupado,
                aoTocar: widget.pedirSenha && _senha.text.isEmpty ? null : _enviar),
          ),
        ]),
      );
}
