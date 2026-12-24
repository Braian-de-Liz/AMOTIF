import 'package:material_ui/material_ui.dart';

import '../core/api.dart';
import 'comuns.dart';

/// Busca algo na API ao abrir e cuida de carregando, erro e recarga.
/// Recarregar mantém o conteúdo anterior na tela, sem piscar.
class Busca<T> extends StatefulWidget {
  const Busca({super.key, required this.buscar, required this.builder, this.carregando = 'Carregando...'});

  final Future<T> Function() buscar;
  final Widget Function(BuildContext context, T dados, Future<void> Function() recarregar) builder;
  final String carregando;

  @override
  State<Busca<T>> createState() => _BuscaState<T>();
}

class _BuscaState<T> extends State<Busca<T>> {
  T? _dados;
  String? _erro;
  var _pedido = 0;

  @override
  void initState() {
    super.initState();
    _buscar();
  }

  Future<void> _buscar() async {
    final pedido = ++_pedido;
    try {
      final d = await widget.buscar();
      if (!mounted || pedido != _pedido) return;
      setState(() {
        _dados = d;
        _erro = null;
      });
    } on ApiErro catch (e) {
      if (mounted && pedido == _pedido) setState(() => _erro = e.mensagem);
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = _dados;
    final erro = _erro == null
        ? null
        : Aviso(_erro!, acao: TextButton(onPressed: _buscar, child: const Text('Tentar de novo')));
    if (d == null) return erro ?? Carregando(widget.carregando);
    final conteudo = widget.builder(context, d, _buscar);
    return erro == null
        ? conteudo
        : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [erro, conteudo]);
  }
}
