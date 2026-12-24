import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/api.dart';
import '../core/tema.dart';
import '../models/modelos.dart';
import '../widgets/cartao_projeto.dart';
import '../widgets/comuns.dart';
import '../widgets/dados.dart';
import '../widgets/dialogos.dart';

class PaginaFavoritos extends StatefulWidget {
  const PaginaFavoritos({super.key});

  @override
  State<PaginaFavoritos> createState() => _PaginaFavoritosState();
}

class _PaginaFavoritosState extends State<PaginaFavoritos> {
  final _removidos = <String>{};

  @override
  Widget build(BuildContext context) => ParaPreviaAoSair(
        child: PaginaRolavel(children: [
          const TituloPagina('Favoritos',
              icone: LucideIcons.bookmark,
              corIcone: Cores.latao,
              subtitulo: 'Projetos que você salvou para ouvir e colaborar'),
          Busca(
            carregando: 'Carregando favoritos...',
            buscar: () async =>
                lista((await context.read<Api>().get('/projetos/favoritos'))['favoritos'],
                    // A lista só tem favoritos, mas a API não repete a marca em cada item.
                    (j) => Projeto.fromJson({...j, 'userHasFavorited': true})),
            builder: (_, todos, _) {
              final favoritos = todos.where((p) => !_removidos.contains(p.id)).toList();
              if (favoritos.isEmpty) {
                return EstadoVazio(
                  titulo: 'Nenhum favorito ainda',
                  texto: 'Explore projetos da comunidade e salve suas referências favoritas aqui.',
                  acoes: [
                    FilledButton.icon(
                        onPressed: () => context.go('/home'),
                        icon: const Icon(LucideIcons.compass, size: 16),
                        label: const Text('Explorar projetos')),
                  ],
                );
              }
              return GradeProjetos(favoritos, aoFavoritar: (id, favorito) {
                if (favorito) return;
                if (mounted) setState(() => _removidos.add(id));
                avisar.info('Projeto removido dos favoritos.');
              });
            },
          ),
        ]),
      );
}
