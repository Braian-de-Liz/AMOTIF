import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../core/tema.dart';

class PaginaNaoEncontrada extends StatelessWidget {
  const PaginaNaoEncontrada({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(32),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              Text('404', style: Textos.titulo(96, cor: Cores.medio)),
              Text('Página não encontrada', style: Textos.titulo(24), textAlign: TextAlign.center),
              const SizedBox(height: 12),
              const Text('O endereço que você procura não existe ou foi movido para outro local.',
                  style: Textos.medio, textAlign: TextAlign.center),
              const SizedBox(height: 28),
              FilledButton.icon(
                  onPressed: () => context.go('/home'),
                  icon: const Icon(LucideIcons.house, size: 18),
                  label: const Text('Voltar ao Início')),
            ]),
          ),
        ),
      );
}
