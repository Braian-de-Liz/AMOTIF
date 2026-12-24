import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/api.dart';
import '../core/tema.dart';
import '../models/modelos.dart';
import 'comuns.dart';
import 'dialogos.dart';

class BotaoSeguir extends StatefulWidget {
  const BotaoSeguir({super.key, required this.usuarioId, required this.seguindo, this.aoMudar});

  final String usuarioId;
  final bool seguindo;
  final ValueChanged<bool>? aoMudar;

  @override
  State<BotaoSeguir> createState() => _BotaoSeguirState();
}

class _BotaoSeguirState extends State<BotaoSeguir> {
  late var _seguindo = widget.seguindo;
  var _ocupado = false;

  Future<void> _alternar() async {
    setState(() => _ocupado = true);
    try {
      final r = await context.read<Api>().post('/follow/${widget.usuarioId}');
      final novo = r['seguindo'] == true;
      if (mounted) setState(() => _seguindo = novo);
      widget.aoMudar?.call(novo);
    } on ApiErro catch (e) {
      avisar.erro(mensagemDeErro(e, semRede: 'Erro de conexão ao seguir.'));
    } finally {
      if (mounted) setState(() => _ocupado = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final acao = _ocupado ? null : _alternar;
    // Largura fixa: o botão não pula ao trocar o texto.
    return SizedBox(
      width: 104,
      height: 36,
      child: Tooltip(
        message: _seguindo ? 'Deixar de seguir' : 'Seguir',
        child: _seguindo
            ? OutlinedButton(
                style: OutlinedButton.styleFrom(padding: EdgeInsets.zero), onPressed: acao, child: const Text('Seguindo'))
            : FilledButton(
                style: FilledButton.styleFrom(padding: EdgeInsets.zero), onPressed: acao, child: const Text('Seguir')),
      ),
    );
  }
}

class EtiquetasInstrumentos extends StatelessWidget {
  const EtiquetasInstrumentos(this.instrumentos, {super.key, this.max});

  final List<String> instrumentos;
  final int? max;

  @override
  Widget build(BuildContext context) {
    final visiveis = instrumentos.take(max ?? instrumentos.length);
    final resto = instrumentos.length - visiveis.length;
    return Wrap(spacing: 6, runSpacing: 6, children: [
      for (final i in visiveis) Etiqueta(i, fundo: Cores.pastel, cor: Cores.tinta, redonda: true),
      if (resto > 0) Etiqueta('+$resto', redonda: true),
    ]);
  }
}

class CartaoUsuario extends StatelessWidget {
  const CartaoUsuario(this.usuario, {super.key});

  final Usuario usuario;

  @override
  Widget build(BuildContext context) => Cartao(
        padding: EdgeInsets.zero,
        child: InkWell(
          onTap: () => context.go('/usuario/${usuario.id}'),
          borderRadius: BorderRadius.circular(14),
          child: Padding(
            padding: const EdgeInsets.all(16),
            child: Row(children: [
              Avatar(url: usuario.avatar, nome: usuario.nome, tamanho: 50),
              const SizedBox(width: 14),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisAlignment: MainAxisAlignment.center, children: [
                  Text(usuario.nome,
                      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14), overflow: TextOverflow.ellipsis),
                  if (usuario.bio != null)
                    Text(usuario.bio!, style: Textos.pequeno, maxLines: 2, overflow: TextOverflow.ellipsis),
                  if (usuario.instrumentos.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    EtiquetasInstrumentos(usuario.instrumentos, max: 3),
                  ],
                ]),
              ),
              const SizedBox(width: 10),
              BotaoSeguir(usuarioId: usuario.id, seguindo: usuario.seguindo),
            ]),
          ),
        ),
      );
}

class Estatistica extends StatelessWidget {
  const Estatistica(this.valor, this.rotulo, {super.key, this.aoTocar});

  final int valor;
  final String rotulo;
  final VoidCallback? aoTocar;

  @override
  Widget build(BuildContext context) => InkWell(
        onTap: aoTocar,
        borderRadius: BorderRadius.circular(8),
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
          child: Column(children: [
            Text('$valor', style: Textos.mono(18, cor: Cores.musgo, peso: FontWeight.w500)),
            Text(rotulo, style: Textos.pequeno),
          ]),
        ),
      );
}
