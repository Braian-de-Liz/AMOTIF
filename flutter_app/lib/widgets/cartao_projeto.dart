import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../audio/previa.dart';
import '../core/api.dart';
import '../core/dominio.dart';
import '../core/tema.dart';
import '../models/modelos.dart';
import 'comuns.dart';
import 'dialogos.dart';

/// Grade responsiva: cartões de no mínimo `minimo` px, todos da mesma altura em cada linha.
class Grade extends StatelessWidget {
  const Grade({super.key, required this.children, this.minimo = 320, this.vao = 20});

  final List<Widget> children;
  final double minimo;
  final double vao;

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (_, c) {
      final colunas = ((c.maxWidth + vao) / (minimo + vao)).floor().clamp(1, 4);
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (var i = 0; i < children.length; i += colunas)
            Padding(
              padding: EdgeInsets.only(bottom: i + colunas < children.length ? vao : 0),
              child: colunas == 1
                  ? children[i]
                  : IntrinsicHeight(
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          for (var k = 0; k < colunas; k++) ...[
                            if (k > 0) SizedBox(width: vao),
                            Expanded(child: i + k < children.length ? children[i + k] : const SizedBox()),
                          ],
                        ],
                      ),
                    ),
            ),
        ],
      );
    },
  );
}

class GradeProjetos extends StatelessWidget {
  const GradeProjetos(this.projetos, {super.key, this.aoFavoritar});

  final List<Projeto> projetos;
  final void Function(String id, bool favorito)? aoFavoritar;

  @override
  Widget build(BuildContext context) => Grade(
    children: [for (final p in projetos) CartaoProjeto(p, key: ValueKey(p.id), aoFavoritar: aoFavoritar)],
  );
}

/// Interrompe a prévia ao sair da tela (ex.: ao entrar no estúdio).
class ParaPreviaAoSair extends StatefulWidget {
  const ParaPreviaAoSair({super.key, required this.child});
  final Widget child;

  @override
  State<ParaPreviaAoSair> createState() => _ParaPreviaAoSairState();
}

class _ParaPreviaAoSairState extends State<ParaPreviaAoSair> {
  late final _previa = context.read<TocadorPrevia>();

  @override
  void initState() {
    super.initState();
    _previa;
  }

  @override
  void dispose() {
    // Avisa os ouvintes só depois do quadro: durante o descarte a árvore não pode mudar.
    WidgetsBinding.instance.addPostFrameCallback((_) => _previa.parar());
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => widget.child;
}

class CartaoProjeto extends StatefulWidget {
  const CartaoProjeto(this.projeto, {super.key, this.aoFavoritar});

  final Projeto projeto;
  final void Function(String id, bool favorito)? aoFavoritar;

  @override
  State<CartaoProjeto> createState() => _CartaoProjetoState();
}

class _CartaoProjetoState extends State<CartaoProjeto> {
  late var _curtido = widget.projeto.curtido;
  late var _curtidas = widget.projeto.totalCurtidas;
  late var _favorito = widget.projeto.favorito;
  var _curtindo = false;
  var _favoritando = false;

  Projeto get p => widget.projeto;

  @override
  void didUpdateWidget(CartaoProjeto antigo) {
    super.didUpdateWidget(antigo);
    if (antigo.projeto != p) {
      _curtido = p.curtido;
      _curtidas = p.totalCurtidas;
      _favorito = p.favorito;
    }
  }

  // Otimista: o coração responde na hora e volta atrás se o servidor recusar.
  Future<void> _curtir() async {
    if (_curtindo) return;
    _curtindo = true;
    final (antes, total) = (_curtido, _curtidas);
    setState(() {
      _curtido = !antes;
      _curtidas = total + (antes ? -1 : 1);
    });
    try {
      final r = await context.read<Api>().post('/like/${p.id}');
      if (mounted) {
        setState(() {
          _curtido = r['liked'] == true;
          _curtidas = (r['count'] as num).round();
        });
      }
    } on ApiErro catch (e) {
      if (mounted) {
        setState(() {
          _curtido = antes;
          _curtidas = total;
        });
      }
      avisar.erro(mensagemDeErro(e, semRede: 'Erro de conexão ao curtir.'));
    } finally {
      _curtindo = false;
    }
  }

  Future<void> _favoritar() async {
    if (_favoritando) return;
    _favoritando = true;
    final antes = _favorito;
    setState(() => _favorito = !antes);
    try {
      final r = await context.read<Api>().post('/projetos/favoritos/${p.id}');
      final novo = r['favoritado'] == true;
      if (mounted) setState(() => _favorito = novo);
      widget.aoFavoritar?.call(p.id, novo);
    } on ApiErro catch (e) {
      if (mounted) setState(() => _favorito = antes);
      avisar.erro(mensagemDeErro(e, semRede: 'Erro de conexão ao favoritar.'));
    } finally {
      _favoritando = false;
    }
  }

  @override
  Widget build(BuildContext context) {
    void abrir() => context.go('/studio/${p.id}');
    return Cartao(
      padding: EdgeInsets.zero,
      child: InkWell(
        onTap: abrir,
        borderRadius: BorderRadius.circular(14),
        child: Padding(
          padding: const EdgeInsets.all(20),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(p.titulo, style: Textos.titulo(19), maxLines: 2, overflow: TextOverflow.ellipsis),
                  ),
                  const SizedBox(width: 10),
                  Etiqueta('${p.bpm} BPM', mono: true),
                ],
              ),
              if (p.status != null) Padding(padding: const EdgeInsets.only(top: 8), child: Etiqueta.status(p.status)),
              const SizedBox(height: 10),
              Text(p.descricao ?? 'Sem descrição.', style: Textos.medio, maxLines: 3, overflow: TextOverflow.ellipsis),
              const SizedBox(height: 14),
              if (p.audioGuia != null) _Previa(id: p.id, url: p.audioGuia!, titulo: p.titulo),
              if (!p.resumido) ...[
                const SizedBox(height: 6),
                Row(
                  children: [
                    if (p.informaCurtidas)
                      _BotaoContagem(
                        icone: _curtido ? Icons.favorite : LucideIcons.heart,
                        cor: _curtido ? Cores.curtir : Cores.texto2,
                        texto: '$_curtidas',
                        dica: _curtido ? 'Descurtir' : 'Curtir',
                        aoTocar: _curtir,
                      ),
                    _BotaoContagem(
                      icone: _favorito ? Icons.bookmark : LucideIcons.bookmark,
                      cor: _favorito ? Cores.latao : Cores.texto2,
                      dica: _favorito ? 'Remover dos favoritos' : 'Adicionar aos favoritos',
                      aoTocar: _favoritar,
                    ),
                    const SizedBox(width: 6),
                    const Icon(LucideIcons.music, size: 17, color: Cores.texto2),
                    const SizedBox(width: 5),
                    Flexible(
                      child: Text(
                        '${p.totalCamadas} ${p.totalCamadas == 1 ? 'camada' : 'camadas'}',
                        style: Textos.medio,
                        overflow: TextOverflow.ellipsis,
                      ),
                    ),
                  ],
                ),
              ],
              const Padding(padding: EdgeInsets.symmetric(vertical: 10), child: Divider()),
              Row(
                children: [
                  Expanded(
                    child: InkWell(
                      borderRadius: BorderRadius.circular(6),
                      onTap: p.autor == null || p.autor!.id.isEmpty
                          ? null
                          : () => context.go('/usuario/${p.autor!.id}'),
                      child: Row(
                        children: [
                          if (p.autor != null) ...[
                            Avatar(url: p.autor!.avatar, nome: p.autor!.nome, tamanho: 26),
                            const SizedBox(width: 8),
                          ],
                          Expanded(
                            child: Text.rich(
                              TextSpan(
                                children: [
                                  if (p.autor != null)
                                    TextSpan(
                                      text: '${p.autor!.nome}  •  ',
                                      style: const TextStyle(fontWeight: FontWeight.w700),
                                    ),
                                  TextSpan(text: rotuloGenero(p.genero), style: Textos.pequeno),
                                ],
                              ),
                              style: const TextStyle(fontSize: 13),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(width: 8),
                  FilledButton(
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(0, 34),
                      padding: const EdgeInsets.symmetric(horizontal: 12),
                    ),
                    onPressed: abrir,
                    child: const Text('Entrar no Studio', style: TextStyle(fontSize: 12)),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _BotaoContagem extends StatelessWidget {
  const _BotaoContagem({required this.icone, required this.cor, required this.dica, required this.aoTocar, this.texto});

  final IconData icone;
  final Color cor;
  final String dica;
  final String? texto;
  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) => Tooltip(
    message: dica,
    child: InkWell(
      onTap: aoTocar,
      borderRadius: BorderRadius.circular(8),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
        child: Row(
          children: [
            Icon(icone, size: 18, color: cor),
            if (texto != null) ...[const SizedBox(width: 5), Text(texto!, style: TextStyle(fontSize: 13, color: cor))],
          ],
        ),
      ),
    ),
  );
}

class _Previa extends StatelessWidget {
  const _Previa({required this.id, required this.url, required this.titulo});

  final String id, url, titulo;

  @override
  Widget build(BuildContext context) {
    final status = context.select((TocadorPrevia t) => t.statusDe(id));
    final previa = context.read<TocadorPrevia>();
    return Row(
      children: [
        BotaoTocar(
          status: status,
          nome: 'prévia de $titulo',
          aoTocar: () async {
            try {
              await previa.alternarUrl(id, url);
            } catch (_) {
              avisar.erro('Não foi possível tocar a prévia.');
            }
          },
        ),
        const SizedBox(width: 12),
        Expanded(
          child: status == StatusPrevia.parada
              ? const OndaArte(barras: 32, altura: 28)
              : ValueListenableBuilder(
                  valueListenable: previa.progresso,
                  builder: (_, v, _) => OndaArte(barras: 32, altura: 28, progresso: v),
                ),
        ),
      ],
    );
  }
}

/// Botão redondo de tocar/pausar ligado a uma prévia.
class BotaoTocar extends StatelessWidget {
  const BotaoTocar({super.key, required this.status, required this.nome, required this.aoTocar, this.tamanho = 36});

  final StatusPrevia status;
  final String nome;
  final VoidCallback? aoTocar;
  final double tamanho;

  @override
  Widget build(BuildContext context) {
    final carregando = status == StatusPrevia.carregando;
    final tocando = status == StatusPrevia.tocando;
    return SizedBox.square(
      dimension: tamanho,
      child: IconButton.filled(
        padding: EdgeInsets.zero,
        tooltip: carregando ? 'Carregando $nome' : '${tocando ? 'Pausar' : 'Ouvir'} $nome',
        style: IconButton.styleFrom(
          backgroundColor: Cores.musgo,
          foregroundColor: Cores.branco,
          disabledBackgroundColor: Cores.medio,
          minimumSize: Size.square(tamanho),
        ),
        onPressed: carregando ? null : aoTocar,
        icon: carregando
            ? SizedBox.square(
                dimension: tamanho * 0.42,
                child: const CircularProgressIndicator(strokeWidth: 2, color: Cores.branco),
              )
            : Icon(tocando ? LucideIcons.pause : LucideIcons.play, size: tamanho * 0.45),
      ),
    );
  }
}
