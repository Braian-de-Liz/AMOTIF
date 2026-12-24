import 'package:go_router/go_router.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/api.dart';
import '../core/tema.dart';
import '../widgets/comuns.dart';

/// Página aberta por um link de convite.
class PaginaEntrarConvite extends StatefulWidget {
  const PaginaEntrarConvite({super.key, required this.token});

  final String token;

  @override
  State<PaginaEntrarConvite> createState() => _PaginaEntrarConviteState();
}

class _PaginaEntrarConviteState extends State<PaginaEntrarConvite> {
  Json? _previa;
  String? _erro;
  var _carregando = true;
  var _entrando = false;

  String get _caminho => '/invite-link/${Uri.encodeComponent(widget.token)}';

  @override
  void initState() {
    super.initState();
    _buscar();
  }

  Future<void> _buscar() async {
    try {
      _previa = await context.read<Api>().get(_caminho);
    } on ApiErro catch (e) {
      _erro = e.mensagem;
    }
    if (mounted) setState(() => _carregando = false);
  }

  Future<void> _entrar() async {
    setState(() {
      _entrando = true;
      _erro = null;
    });
    try {
      final r = await context.read<Api>().post(_caminho, <String, dynamic>{});
      if (mounted) context.go('/studio/${r['projetoId']}');
    } on ApiErro catch (e) {
      if (mounted) {
        setState(() {
          _erro = e.mensagem;
          _entrando = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_carregando) return const Carregando('Verificando convite...');
    final p = _previa;
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 460),
          child: Cartao(
            raio: 20,
            padding: const EdgeInsets.all(32),
            child: Column(children: [
              if (p != null) ...[
                Text('CONVITE PARA COLABORAR', style: Textos.mono(12)),
                const SizedBox(height: 8),
                Text('${(p['projeto'] as Json)['titulo']}', style: Textos.titulo(28), textAlign: TextAlign.center),
                const SizedBox(height: 12),
                Text('${p['convidado_por']} convidou você para este projeto como ${p['cargo']}.',
                    style: Textos.medio, textAlign: TextAlign.center),
                const SizedBox(height: 22),
                BotaoAcao('Entrar no projeto',
                    expandir: true, ocupado: _entrando, textoOcupado: 'Entrando...', aoTocar: _entrar),
              ] else ...[
                Text('Convite indisponível', style: Textos.titulo(24), textAlign: TextAlign.center),
                const SizedBox(height: 8),
                const Text('Peça um novo link a quem convidou você.', style: Textos.medio),
              ],
              if (_erro != null) Aviso(_erro!, margem: const EdgeInsets.only(top: 16)),
              if (p == null)
                Padding(
                    padding: const EdgeInsets.only(top: 12),
                    child: TextButton(
                        onPressed: () => context.go('/home'), child: const Text('Voltar para o início'))),
            ]),
          ),
        ),
      ),
    );
  }
}
