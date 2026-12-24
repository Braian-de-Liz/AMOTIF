import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import 'package:share_plus/share_plus.dart';

import '../core/api.dart';
import '../core/config.dart';
import '../core/dominio.dart';
import '../core/formato.dart';
import '../core/sessao.dart';
import '../core/tema.dart';
import '../core/validacao.dart';
import '../models/modelos.dart';
import '../widgets/cartao_projeto.dart';
import '../widgets/comuns.dart';
import '../widgets/dados.dart';
import '../widgets/dialogos.dart';

/// Executa uma mudança e avisa se falhar. True se deu certo.
Future<bool> _tentar(Future<void> Function() acao) async {
  try {
    await acao();
    return true;
  } on ApiErro catch (e) {
    avisar.erro(e.mensagem);
    return false;
  }
}

// ---------- mural ----------

class PainelMural extends StatelessWidget {
  const PainelMural({super.key, required this.projetoId, required this.dono});

  final String projetoId;
  final bool dono;

  @override
  Widget build(BuildContext context) {
    final api = context.read<Api>();
    final eu = context.read<Sessao>().id;
    return Busca(
      carregando: 'Carregando mural...',
      buscar: () async => lista((await api.get('/mural/$projetoId'))['mural'], Recado.fromJson),
      builder: (context, recados, recarregar) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _NovoRecado(projetoId, recarregar),
        const SizedBox(height: 16),
        if (recados.isEmpty)
          const Text('Nenhuma mensagem no mural ainda. Deixe o primeiro recado acima!', style: Textos.medio),
        for (final r in recados)
          Padding(
            padding: const EdgeInsets.only(bottom: 10),
            child: Cartao(
              padding: const EdgeInsets.fromLTRB(16, 12, 8, 12),
              child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Avatar(url: r.autor?.avatar, nome: r.autor?.nome ?? 'Anônimo', tamanho: 34),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Wrap(spacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
                      Text(r.autor?.nome ?? 'Anônimo',
                          style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                      Text(dataCurta(r.criadoEm), style: Textos.pequeno),
                    ]),
                    const SizedBox(height: 2),
                    Text(r.conteudo),
                  ]),
                ),
                if (dono || r.autor?.id == eu)
                  IconButton(
                      tooltip: 'Excluir mensagem',
                      icon: const Icon(LucideIcons.trash2, size: 15, color: Cores.texto2),
                      onPressed: () async {
                        final ok = await confirmar(context,
                            titulo: 'Excluir mensagem do mural',
                            mensagem: 'Deseja remover esta mensagem do mural do projeto?',
                            rotulo: 'Excluir',
                            perigo: true);
                        if (ok && await _tentar(() => api.delete('/projetos/$projetoId/mural/${r.id}'))) {
                          avisar.info('Mensagem removida.');
                          await recarregar();
                        }
                      }),
              ]),
            ),
          ),
      ]),
    );
  }
}

class _NovoRecado extends StatefulWidget {
  const _NovoRecado(this.projetoId, this.recarregar);

  final String projetoId;
  final Future<void> Function() recarregar;

  @override
  State<_NovoRecado> createState() => _NovoRecadoState();
}

class _NovoRecadoState extends State<_NovoRecado> {
  final _texto = TextEditingController();
  var _enviando = false;

  @override
  void dispose() {
    _texto.dispose();
    super.dispose();
  }

  Future<void> _enviar() async {
    final t = _texto.text.trim();
    if (t.isEmpty || _enviando) return;
    setState(() => _enviando = true);
    final api = context.read<Api>();
    if (await _tentar(() => api.post('/projetos/${widget.projetoId}/mural', {'conteudo': t}))) {
      if (mounted) _texto.clear();
      await widget.recarregar();
    }
    if (mounted) setState(() => _enviando = false);
  }

  @override
  Widget build(BuildContext context) => Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Expanded(
          child: TextField(
            controller: _texto,
            minLines: 1,
            maxLines: 4,
            textInputAction: TextInputAction.send,
            onSubmitted: (_) => _enviar(),
            onChanged: (_) => setState(() {}),
            style: const TextStyle(fontSize: 14),
            decoration: const InputDecoration(hintText: 'Compartilhe uma ideia, referência ou recado com a banda...'),
          ),
        ),
        const SizedBox(width: 10),
        BotaoAcao('Publicar',
            icone: LucideIcons.send,
            ocupado: _enviando,
            textoOcupado: 'Enviando...',
            aoTocar: _texto.text.trim().isEmpty ? null : _enviar),
      ]);
}

// ---------- sugestões ----------

class PainelSugestoes extends StatefulWidget {
  const PainelSugestoes({super.key, required this.projetoId, required this.dono});

  final String projetoId;
  final bool dono;

  @override
  State<PainelSugestoes> createState() => _PainelSugestoesState();
}

class _PainelSugestoesState extends State<PainelSugestoes> {
  var _filtro = '';

  Api get _api => context.read<Api>();

  Future<void> _excluir(Sugestao s, Future<void> Function() recarregar) async {
    final ok = await confirmar(context,
        titulo: 'Excluir sugestão', mensagem: 'Deseja excluir a sugestão "${s.titulo}"?', rotulo: 'Excluir', perigo: true);
    if (!ok || !mounted) return;
    if (await _tentar(() => _api.delete('/sugestoes/${s.id}'))) {
      avisar.info('Sugestão excluída.');
      await recarregar();
    }
  }

  @override
  Widget build(BuildContext context) {
    final eu = context.read<Sessao>().id;
    return Busca(
      carregando: 'Carregando sugestões...',
      buscar: () async =>
          lista((await _api.get('/projetos/${widget.projetoId}/sugestoes'))['sugestoes'], Sugestao.fromJson),
      builder: (context, todas, recarregar) {
        final visiveis = _filtro.isEmpty ? todas : todas.where((s) => s.status == _filtro).toList();
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 12,
            runSpacing: 10,
            children: [
              Wrap(spacing: 6, runSpacing: 6, children: [
                Pilula('Todas (${todas.length})',
                    ativa: _filtro.isEmpty, aoTocar: () => setState(() => _filtro = '')),
                for (final s in statusSugestao)
                  Pilula(s.rotulo, ativa: _filtro == s.valor, aoTocar: () => setState(() => _filtro = s.valor)),
              ]),
              FilledButton.icon(
                  onPressed: () async {
                    final criou =
                        await abrirJanela<bool>(context, (_) => _JanelaSugestao(widget.projetoId)) ?? false;
                    if (criou) await recarregar();
                  },
                  icon: const Icon(LucideIcons.plus, size: 16),
                  label: const Text('Nova Sugestão')),
            ],
          ),
          const SizedBox(height: 16),
          if (visiveis.isEmpty)
            Text(
                _filtro.isEmpty
                    ? 'Nenhuma sugestão ainda. Toque em "Nova Sugestão" para propor uma ideia!'
                    : 'Nenhuma sugestão nesta etapa.',
                style: Textos.medio),
          for (final s in visiveis)
            Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: Cartao(
                padding: const EdgeInsets.fromLTRB(16, 12, 12, 12),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Row(children: [
                    const Icon(LucideIcons.lightbulb, size: 16, color: Cores.latao),
                    const SizedBox(width: 8),
                    Expanded(child: Text(s.titulo, style: const TextStyle(fontWeight: FontWeight.w700))),
                    if (widget.dono)
                      SizedBox(
                        width: 150,
                        child: Escolha(
                            nome: 'Etapa da sugestão ${s.titulo}',
                            compacta: true,
                            valor: s.status,
                            opcoes: [for (final o in statusSugestao) (o.valor, o.rotulo)],
                            aoMudar: (v) async {
                              if (await _tentar(() => _api.patch('/sugestoes/${s.id}', {'status': v}))) {
                                await recarregar();
                              }
                            }),
                      )
                    else
                      _etiqueta(s.status),
                    if (widget.dono || s.autor?.id == eu)
                      IconButton(
                          tooltip: 'Excluir sugestão',
                          onPressed: () => _excluir(s, recarregar),
                          icon: const Icon(LucideIcons.trash2, size: 15, color: Cores.texto2)),
                  ]),
                  const SizedBox(height: 6),
                  Text(s.descricao),
                  const SizedBox(height: 6),
                  Text('${s.autor?.nome ?? 'Anônimo'} · ${dataCurta(s.criadaEm)}', style: Textos.pequeno),
                ]),
              ),
            ),
        ]);
      },
    );
  }

  Widget _etiqueta(String status) {
    final rotulo = statusSugestao.where((s) => s.valor == status).firstOrNull?.rotulo ?? status;
    return switch (status) {
      'EM_ANDAMENTO' => Etiqueta(rotulo, fundo: Cores.avisoFundo, cor: Cores.avisoTexto),
      'RESOLVIDA' => Etiqueta(rotulo, fundo: Cores.sucessoFundo, cor: Cores.sucessoTexto),
      _ => Etiqueta(rotulo, fundo: Cores.infoFundo, cor: Cores.infoTexto),
    };
  }
}

class _JanelaSugestao extends StatefulWidget {
  const _JanelaSugestao(this.projetoId);

  final String projetoId;

  @override
  State<_JanelaSugestao> createState() => _JanelaSugestaoState();
}

class _JanelaSugestaoState extends State<_JanelaSugestao> {
  final _titulo = TextEditingController();
  final _descricao = TextEditingController();
  var _enviando = false;
  String? _erro;

  @override
  void dispose() {
    _titulo.dispose();
    _descricao.dispose();
    super.dispose();
  }

  Future<void> _enviar() async {
    final titulo = _titulo.text.trim(), descricao = _descricao.text.trim();
    final erro = validarSugestao(titulo, descricao);
    if (erro != null) return setState(() => _erro = erro);
    setState(() {
      _enviando = true;
      _erro = null;
    });
    try {
      await context
          .read<Api>()
          .post('/projetos/${widget.projetoId}/sugestoes', {'titulo': titulo, 'descricao': descricao});
      avisar.sucesso('Sugestão enviada!');
      if (mounted) Navigator.pop(context, true);
    } on ApiErro catch (e) {
      if (mounted) {
        setState(() {
          _enviando = false;
          _erro = e.mensagem;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Janela(
        titulo: 'Nova Sugestão',
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (_erro != null) Aviso(_erro!),
          Campo(
              rotulo: 'Título da sugestão',
              controle: _titulo,
              max: 100,
              autofoco: true,
              dica: 'Ex: Dobrar violões na entrada do refrão'),
          Campo(
              rotulo: 'Detalhes',
              controle: _descricao,
              max: 2000,
              linhas: 3,
              dica: 'Descreva sua ideia de arranjo, letra ou mixagem...'),
          AcoesJanela(
              ocupado: _enviando,
              confirmar: BotaoAcao('Enviar Sugestão',
                  ocupado: _enviando, textoOcupado: 'Enviando...', aoTocar: _enviar)),
        ]),
      );
}

// ---------- colaboradores ----------

class PainelColaboradores extends StatelessWidget {
  const PainelColaboradores({super.key, required this.projetoId, required this.dono});

  final String projetoId;
  final bool dono;

  @override
  Widget build(BuildContext context) {
    final api = context.read<Api>();
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      if (dono) ...[
        Align(
          alignment: Alignment.centerLeft,
          child: FilledButton.icon(
              onPressed: () => abrirJanela<void>(context, (_) => _JanelaConvidar(projetoId)),
              icon: const Icon(LucideIcons.userPlus, size: 16),
              label: const Text('Convidar Colaborador')),
        ),
        const SizedBox(height: 16),
        _LinksConvite(projetoId),
        const SizedBox(height: 24),
      ],
      Text('Colaboradores', style: Textos.titulo(18)),
      const SizedBox(height: 12),
      Busca(
        carregando: 'Carregando colaboradores...',
        buscar: () async => lista(
            ((await api.get('/colaboration/$projetoId'))['colaborators'] as Json?)?['colaboradores'],
            Colaborador.fromJson),
        builder: (context, pessoas, recarregar) => pessoas.isEmpty
            ? const Text('Nenhum colaborador ainda. Convide músicos para colaborar!', style: Textos.medio)
            : Grade(minimo: 280, vao: 12, children: [
                for (final c in pessoas)
                  Cartao(
                    padding: EdgeInsets.zero,
                    child: InkWell(
                      borderRadius: BorderRadius.circular(14),
                      onTap: () => context.go('/usuario/${c.usuario.id}'),
                      child: Padding(
                        padding: const EdgeInsets.all(12),
                        child: Row(children: [
                          Avatar(url: c.usuario.avatar, nome: c.usuario.nome, tamanho: 42),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                              Text(c.usuario.nome,
                                  style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
                                  overflow: TextOverflow.ellipsis),
                              const SizedBox(height: 4),
                              Wrap(spacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
                                Etiqueta.papel(c.papel),
                                if (c.cargo != null) Text(c.cargo!, style: Textos.pequeno),
                              ]),
                            ]),
                          ),
                          if (dono && c.papel != 'DONO')
                            IconButton(
                                tooltip: 'Remover ${c.usuario.nome}',
                                icon: const Icon(LucideIcons.userMinus, size: 16, color: Cores.erro),
                                onPressed: () async {
                                  final ok = await confirmarExclusao(context,
                                      titulo: 'Remover Colaborador',
                                      mensagem: 'Tem certeza que deseja remover ${c.usuario.nome} do projeto?',
                                      rotulo: 'Remover',
                                      ocupado: 'Removendo...',
                                      acao: (_) =>
                                          api.delete('/colaboration/$projetoId/remove/${c.usuario.id}'));
                                  if (ok) await recarregar();
                                }),
                        ]),
                      ),
                    ),
                  ),
              ]),
      ),
    ]);
  }
}

Widget _escolhaPapel(String valor, ValueChanged<String> aoMudar) => Escolha(
    nome: 'Papel',
    valor: valor,
    opcoes: [for (final p in papeis) (p.valor, '${p.rotulo} · ${p.descricao}')],
    aoMudar: aoMudar);

class _JanelaConvidar extends StatefulWidget {
  const _JanelaConvidar(this.projetoId);

  final String projetoId;

  @override
  State<_JanelaConvidar> createState() => _JanelaConvidarState();
}

class _JanelaConvidarState extends State<_JanelaConvidar> {
  final _email = TextEditingController();
  final _cargo = TextEditingController();
  var _papel = 'MUSICO';
  var _enviando = false;
  String? _erro;

  @override
  void dispose() {
    _email.dispose();
    _cargo.dispose();
    super.dispose();
  }

  Future<void> _convidar() async {
    final email = _email.text.trim();
    final cargo = _cargo.text.trim().isEmpty ? 'membro' : _cargo.text.trim();
    final erro = juntarErros([validarEmail(email), validarCargo(cargo)]);
    if (erro != null) return setState(() => _erro = erro);
    setState(() {
      _enviando = true;
      _erro = null;
    });
    try {
      await context.read<Api>().post(
          '/colaboration/${widget.projetoId}/invite', {'email_destinatario': email, 'cargo': cargo, 'papel': _papel});
      avisar.sucesso('Convite enviado!');
      if (mounted) Navigator.pop(context);
    } on ApiErro catch (e) {
      if (mounted) {
        setState(() {
          _enviando = false;
          _erro = e.mensagem;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Janela(
        titulo: 'Convidar Colaborador',
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (_erro != null) Aviso(_erro!),
          Campo(
              rotulo: 'E-mail do músico',
              controle: _email,
              teclado: TextInputType.emailAddress,
              dica: 'musico@email.com',
              autofoco: true),
          Campo(rotulo: 'Função (opcional)', controle: _cargo, dica: 'Ex: Baixista, Produtor'),
          const Text('Papel', style: Textos.rotulo),
          const SizedBox(height: 6),
          _escolhaPapel(_papel, (v) => setState(() => _papel = v)),
          const SizedBox(height: 16),
          AcoesJanela(
              ocupado: _enviando,
              confirmar: BotaoAcao('Enviar Convite',
                  ocupado: _enviando, textoOcupado: 'Enviando...', aoTocar: _convidar)),
        ]),
      );
}

class _LinksConvite extends StatefulWidget {
  const _LinksConvite(this.projetoId);

  final String projetoId;

  @override
  State<_LinksConvite> createState() => _LinksConviteState();
}

class _LinksConviteState extends State<_LinksConvite> {
  var _papel = 'MUSICO';
  var _criando = false;

  String get _base => '/colaboration/${widget.projetoId}';

  String _url(LinkConvite l) => '${Config.webUrl}/convite/${l.token}';

  @override
  Widget build(BuildContext context) {
    final api = context.read<Api>();
    return Cartao(
      child: Busca(
        buscar: () async => lista((await api.get('$_base/invite-links'))['links'], LinkConvite.fromJson),
        builder: (context, links, recarregar) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Text('Links de convite', style: Textos.titulo(16)),
          const Text('Cada link vale por 7 dias e até 10 pessoas.', style: Textos.pequeno),
          const SizedBox(height: 12),
          Wrap(spacing: 10, runSpacing: 10, crossAxisAlignment: WrapCrossAlignment.center, children: [
            SizedBox(width: 260, child: _escolhaPapel(_papel, (v) => setState(() => _papel = v))),
            BotaoAcao('Gerar link', icone: LucideIcons.link, ocupado: _criando, aoTocar: () async {
              setState(() => _criando = true);
              if (await _tentar(() => api.post('$_base/invite-link', {'papel': _papel}))) await recarregar();
              if (mounted) setState(() => _criando = false);
            }),
          ]),
          for (final l in links) ...[
            const Padding(padding: EdgeInsets.symmetric(vertical: 10), child: Divider()),
            Row(children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Wrap(spacing: 8, children: [
                    if (l.papel != null) Etiqueta.papel(l.papel!),
                    Text('${l.usos}/${l.maxUsos} usos · expira em ${dataCurta(l.expiraEm)}', style: Textos.pequeno),
                  ]),
                  const SizedBox(height: 6),
                  LinearProgressIndicator(
                      value: (l.usos / l.maxUsos).clamp(0, 1),
                      minHeight: 4,
                      backgroundColor: Cores.suave,
                      color: Cores.medio),
                ]),
              ),
              IconButton(
                  tooltip: 'Copiar link',
                  icon: const Icon(LucideIcons.copy, size: 16),
                  onPressed: () async {
                    await Clipboard.setData(ClipboardData(text: _url(l)));
                    avisar.sucesso('Link copiado.');
                  }),
              IconButton(
                  tooltip: 'Compartilhar link',
                  icon: const Icon(LucideIcons.share2, size: 16),
                  onPressed: () => SharePlus.instance
                      .share(ShareParams(text: 'Venha tocar comigo no AMOTIF: ${_url(l)}'))
                      .ignore()),
              IconButton(
                  tooltip: 'Revogar link',
                  icon: const Icon(LucideIcons.trash2, size: 16, color: Cores.erro),
                  onPressed: () async {
                    if (await _tentar(() => api.delete('$_base/invite-link/${l.id}'))) await recarregar();
                  }),
            ]),
          ],
        ]),
      ),
    );
  }
}
