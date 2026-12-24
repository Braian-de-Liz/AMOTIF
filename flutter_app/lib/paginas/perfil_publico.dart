import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/api.dart';
import '../core/sessao.dart';
import '../core/tema.dart';
import '../models/modelos.dart';
import '../widgets/cartao_projeto.dart';
import '../widgets/comuns.dart';
import '../widgets/dados.dart';
import '../widgets/pessoas.dart';

class PaginaPerfilPublico extends StatelessWidget {
  const PaginaPerfilPublico({super.key, required this.id});

  final String id;

  Future<(Usuario, List<Projeto>)> _buscar(Api api) async {
    final [u, p] = await Future.wait([api.get('/usuario/$id/completo'), api.get('/projetos/$id/get')]);
    return (Usuario.fromJson(u['usuario'] as Json), lista(p['projetos'], Projeto.fromJson));
  }

  @override
  Widget build(BuildContext context) => ParaPreviaAoSair(
        child: PaginaRolavel(children: [
          Busca(
            carregando: 'Carregando perfil...',
            buscar: () => _buscar(context.read<Api>()),
            builder: (context, dados, recarregar) {
              final (u, projetos) = dados;
              final larga = telaLarga(context);
              final info = Column(
                crossAxisAlignment: larga ? CrossAxisAlignment.start : CrossAxisAlignment.center,
                children: [
                  Text(u.nome, style: Textos.titulo(28), textAlign: larga ? TextAlign.start : TextAlign.center),
                  if (u.bio != null)
                    Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Text(u.bio!, style: Textos.medio, textAlign: larga ? TextAlign.start : TextAlign.center)),
                  if (u.instrumentos.isNotEmpty)
                    Padding(padding: const EdgeInsets.only(top: 12), child: EtiquetasInstrumentos(u.instrumentos)),
                  const SizedBox(height: 10),
                  Row(mainAxisSize: MainAxisSize.min, children: [
                    Estatistica(u.totalSeguidores, 'Seguidores'),
                    Estatistica(u.totalSeguindo, 'Seguindo'),
                    Estatistica(u.totalProjetos, 'Projetos'),
                  ]),
                  if (context.read<Sessao>().id != u.id)
                    Padding(
                      padding: const EdgeInsets.only(top: 10),
                      child: BotaoSeguir(usuarioId: u.id, seguindo: u.seguindo, aoMudar: (_) => recarregar()),
                    ),
                ],
              );
              final avatar = Avatar(url: u.avatar, nome: u.nome, tamanho: 120);
              return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Cartao(
                  raio: 20,
                  padding: const EdgeInsets.all(28),
                  child: larga
                      ? Row(children: [avatar, const SizedBox(width: 28), Expanded(child: info)])
                      : Column(children: [avatar, const SizedBox(height: 16), info]),
                ),
                const SizedBox(height: 32),
                Text('Projetos de ${u.nome}', style: Textos.titulo(22)),
                const SizedBox(height: 16),
                if (projetos.isEmpty)
                  const Text('Este usuário ainda não tem projetos.', style: Textos.medio)
                else
                  GradeProjetos(projetos),
              ]);
            },
          ),
        ]),
      );
}
