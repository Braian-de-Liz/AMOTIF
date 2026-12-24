import 'package:file_picker/file_picker.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../audio/exportacao.dart';
import '../audio/motor.dart';
import '../audio/saida_soloud.dart';
import '../core/api.dart';
import '../core/dominio.dart';
import '../core/formato.dart';
import '../core/sessao.dart';
import '../core/tema.dart';
import '../models/modelos.dart';
import '../widgets/comuns.dart';
import '../widgets/dialogos.dart';
import 'faixa.dart';
import 'janelas.dart';
import 'paineis.dart';
import 'relogio_visual.dart';
import 'transporte.dart';

/// O estúdio de um projeto: faixas, mural, sugestões e colaboradores.
class PaginaEstudio extends StatefulWidget {
  const PaginaEstudio({super.key, required this.id});

  final String id;

  @override
  State<PaginaEstudio> createState() => _PaginaEstudioState();
}

class _PaginaEstudioState extends State<PaginaEstudio> with SingleTickerProviderStateMixin {
  final _motor = MotorReproducao(SaidaSoloud.instancia);
  late final _posicao = RelogioVisual(_motor, this);
  Projeto? _projeto;
  String? _erro;
  var _aba = 0;
  var _soAprovadas = false;
  var _proporcional = true;
  var _exportando = false;

  Api get _api => context.read<Api>();

  @override
  void initState() {
    super.initState();
    _buscar();
  }

  @override
  void dispose() {
    _posicao.dispose();
    // As faixas ainda se despedem do motor depois deste quadro.
    WidgetsBinding.instance.addPostFrameCallback((_) => _motor.dispose());
    _motor.pausar();
    super.dispose();
  }

  Future<void> _buscar() async {
    try {
      final r = await _api.get('/projetos/${widget.id}');
      if (!mounted) return;
      setState(() {
        _projeto = Projeto.fromJson(r['projeto'] as Json);
        _erro = null;
      });
    } on ApiErro catch (e) {
      if (!mounted) return;
      _projeto == null ? setState(() => _erro = e.mensagem) : avisar.erro(e.mensagem);
    }
  }

  late final _acoes = AcoesCamada(
    recarregar: _buscar,
    salvar: (c, mudancas) async {
      try {
        await _api.put('/layer/${c.id}', {
          'nome_trilha': c.nome,
          'instrumento_tag': c.instrumento.isEmpty ? c.nome : c.instrumento,
          // A API reconhece a URL assinada que ela mesma devolveu: o áudio não muda.
          'audio_url': c.audioUrl,
          ...mudancas,
        });
        avisar.sucesso('Ajustes salvos.');
        await _buscar();
        return true;
      } on ApiErro catch (e) {
        avisar.erro(mensagemDeErro(e, padrao: 'Erro ao salvar alterações'));
        return false;
      }
    },
    aprovar: (c, aprovada) async {
      try {
        await _api.patch('/layer/${c.id}/status', {'aprovada': aprovada});
        avisar.sucesso(aprovada ? 'Camada aprovada para o mix!' : 'Camada movida de volta para pendente.');
        await _buscar();
      } on ApiErro catch (e) {
        avisar.erro(e.mensagem);
      }
    },
    editar: (c) => _editarAudio(c),
    excluir: (c) async {
      final ok = await confirmarExclusao(
        context,
        titulo: 'Excluir Camada',
        mensagem: 'Tem certeza que deseja excluir a camada "${c.nome}"? Esta ação não pode ser desfeita.',
        rotulo: 'Excluir Camada',
        acao: (_) => _api.delete('/layer/${c.id}'),
      );
      if (ok) await _buscar();
    },
  );

  Future<void> _editarAudio(Camada? c) async {
    _motor.pausar();
    final salvou = await abrirJanela<bool>(
      context,
      (_) => JanelaEditarAudio(projeto: _projeto!, camada: c),
      fecharFora: false,
    );
    if (salvou ?? false) await _buscar();
  }

  void _novaCamada() {
    _motor.pausar();
    abrirJanela<void>(
      context,
      (_) => JanelaNovaCamada(
        aoGravar: () => context.go('/studio/${widget.id}/gravar'),
        aoEnviarArquivo: () async {
          final enviou = await abrirJanela<bool>(
            context,
            (_) => JanelaEnviarCamada(projetoId: widget.id),
            fecharFora: false,
          );
          if (enviou ?? false) {
            avisar.sucesso('Camada enviada!');
            await _buscar();
          }
        },
      ),
    );
  }

  Future<void> _exportar(FormatoMix formato) async {
    final p = _projeto!;
    if (!p.camadas.any((c) => c.aprovada)) {
      return avisar.info('Aprove ao menos uma camada antes de exportar o mix final.');
    }
    setState(() => _exportando = true);
    try {
      final bytes = await exportarMix(_api, p, formato);
      final wav = formato == FormatoMix.wav;
      final destino = await FilePicker.saveFile(
        fileName: '${nomeDeArquivo(p.titulo, padrao: 'mix')}.${wav ? 'wav' : 'm4a'}',
        bytes: bytes,
        mimeType: wav ? 'audio/wav' : 'audio/mp4',
      );
      // Null é desistência.
      if (destino != null) avisar.sucesso('Mix ${wav ? 'WAV' : 'M4A'} gerado com sucesso!');
    } catch (e) {
      debugPrint('Exportação: $e');
      avisar.erro('Não foi possível gerar o mix: ${mensagemDeErro(e, padrao: 'tente novamente')}.');
    } finally {
      if (mounted) setState(() => _exportando = false);
    }
  }

  Future<void> _excluirProjeto() async {
    _motor.pausar();
    final ok = await confirmarExclusao(
      context,
      titulo: 'Excluir Projeto',
      mensagem:
          'Tem certeza que deseja excluir este projeto? Todas as camadas e comentários serão perdidos. '
          'Esta ação é irreversível.',
      rotulo: 'Excluir Projeto',
      pedirSenha: true,
      acao: (senha) => _api.delete('/projetos/${widget.id}', {'senha': senha}),
    );
    if (ok && mounted) context.go('/home');
  }

  @override
  Widget build(BuildContext context) {
    final p = _projeto;
    if (p == null) {
      return _erro == null
          ? const Carregando('Montando o setup do estúdio…')
          : PaginaRolavel(
              children: [
                Aviso(
                  _erro!,
                  acao: TextButton(onPressed: _buscar, child: const Text('Tentar de novo')),
                ),
              ],
            );
    }
    final dono = p.meuPapel == 'DONO' || p.autor?.id == context.read<Sessao>().id;
    final papel = dono ? 'DONO' : p.meuPapel;
    return AtalhosTransporte(
      motor: _motor,
      child: Column(
        children: [
          Expanded(
            child: PaginaRolavel(
              aoAtualizar: _buscar,
              children: [
                _cabecalho(p, papel),
                const SizedBox(height: 20),
                _abas(p, papel),
                const SizedBox(height: 18),
                // As faixas ficam montadas nas outras abas: a música continua tocando.
                Offstage(
                  offstage: _aba != 0,
                  child: TickerMode(enabled: _aba == 0, child: _faixas(p, papel)),
                ),
                if (_aba == 1) PainelMural(projetoId: p.id, dono: dono),
                if (_aba == 2) PainelSugestoes(projetoId: p.id, dono: dono),
                if (_aba == 3) PainelColaboradores(projetoId: p.id, dono: dono),
              ],
            ),
          ),
          BarraTransporte(motor: _motor, posicao: _posicao),
        ],
      ),
    );
  }

  Widget _cabecalho(Projeto p, String? papel) {
    final dono = papel == 'DONO';
    return Cartao(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 20,
            runSpacing: 14,
            children: [
              ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 640),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text('ESTÚDIO', style: Textos.mono(12, cor: Cores.musgo)),
                    Text(p.titulo, style: Textos.titulo(telaLarga(context) ? 32 : 26)),
                    if (p.descricao != null)
                      Padding(
                        padding: const EdgeInsets.only(top: 4),
                        child: Text(p.descricao!, style: Textos.medio),
                      ),
                    const SizedBox(height: 10),
                    Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: [
                        Etiqueta('${p.bpm} BPM', mono: true),
                        if (p.escala != null) Etiqueta(p.escala!, mono: true),
                        if (p.genero != null) Etiqueta(rotuloGenero(p.genero)),
                        Etiqueta.status(p.status),
                        if (papel != null) Etiqueta.papel(papel, prefixo: 'Você: '),
                      ],
                    ),
                  ],
                ),
              ),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  if (podeEnviarCamada(papel))
                    FilledButton.icon(
                      onPressed: _novaCamada,
                      icon: const Icon(LucideIcons.mic, size: 17),
                      label: const Text('Gravar / Enviar Camada'),
                    ),
                  OutlinedButton.icon(
                    onPressed: _exportando ? null : () => _exportar(FormatoMix.m4a),
                    icon: const Icon(LucideIcons.download, size: 17),
                    label: Text(_exportando ? 'Gerando...' : 'Exportar M4A'),
                  ),
                  MenuAcoes(
                    dica: 'Mais ações do projeto',
                    tamanho: 42,
                    itens: [
                      itemMenu(
                        'Exportar WAV (sem perdas)',
                        LucideIcons.download,
                        () => _exportar(FormatoMix.wav),
                        habilitado: !_exportando,
                      ),
                      if (dono) ...[
                        itemMenu('Editar áudio guia', LucideIcons.pencil, () => _editarAudio(null)),
                        itemMenu('Editar informações do projeto', LucideIcons.settings2, () async {
                          final salvou = await abrirJanela<bool>(context, (_) => JanelaEditarProjeto(p));
                          if (salvou ?? false) await _buscar();
                        }),
                        itemMenu('Excluir projeto', LucideIcons.trash2, _excluirProjeto, perigo: true),
                      ],
                    ],
                  ),
                ],
              ),
            ],
          ),
          const SizedBox(height: 14),
          const OndaArte(barras: 90, altura: 28, cor: Cores.pastel),
        ],
      ),
    );
  }

  Widget _abas(Projeto p, String? papel) {
    final pendentes = p.camadas.where((c) => !c.aprovada).length;
    final alerta = podeAprovarCamada(papel) && pendentes > 0;
    final abas = [
      (alerta ? 'Faixas pendentes' : 'Faixas', LucideIcons.music, alerta ? pendentes : p.camadas.length + 1),
      ('Mural', LucideIcons.messageSquare, 0),
      ('Sugestões', LucideIcons.lightbulb, 0),
      ('Colaboradores', LucideIcons.users, 0),
    ];
    return SingleChildScrollView(
      scrollDirection: Axis.horizontal,
      child: Row(
        children: [
          for (final (i, (nome, icone, total)) in abas.indexed)
            Semantics(
              selected: _aba == i,
              button: true,
              child: InkWell(
                onTap: () => setState(() => _aba = i),
                child: Container(
                  height: 48,
                  padding: const EdgeInsets.symmetric(horizontal: 14),
                  decoration: BoxDecoration(
                    border: Border(bottom: BorderSide(width: 2, color: _aba == i ? Cores.musgo : Cores.borda)),
                  ),
                  child: Row(
                    children: [
                      Icon(icone, size: 17, color: _aba == i ? Cores.musgo : Cores.texto2),
                      const SizedBox(width: 7),
                      Text(
                        nome,
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: _aba == i ? FontWeight.w700 : FontWeight.w500,
                          color: _aba == i ? Cores.musgo : Cores.texto2,
                        ),
                      ),
                      if (total > 0) ...[
                        const SizedBox(width: 7),
                        Etiqueta(
                          '$total',
                          redonda: true,
                          fundo: alerta ? Cores.avisoFundo : Cores.fundo2,
                          cor: alerta ? Cores.avisoTexto : Cores.texto2,
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _faixas(Projeto p, String? papel) {
    final aprovadas = p.camadas.where((c) => c.aprovada).length;
    final envia = podeEnviarCamada(papel);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (p.camadas.isEmpty)
          Padding(
            padding: const EdgeInsets.only(bottom: 16),
            child: EstadoVazio(
              titulo: 'Nenhuma camada somada ainda',
              texto:
                  'O áudio guia já está pronto. ${envia ? 'Grave ouvindo a guia nos fones ou envie a primeira camada '
                            'para construir o arranjo.' : 'Quando alguém gravar, as camadas aparecem aqui.'}',
              acoes: [
                if (envia)
                  FilledButton.icon(
                    onPressed: _novaCamada,
                    icon: const Icon(LucideIcons.mic, size: 17),
                    label: const Text('Gravar a primeira camada'),
                  ),
              ],
            ),
          )
        else
          Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 16,
              runSpacing: 8,
              children: [
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    const Icon(LucideIcons.headphones, size: 14, color: Cores.texto2),
                    const Text('Escutar:', style: Textos.pequeno),
                    Pilula(
                      'Todas (${p.camadas.length + 1})',
                      ativa: !_soAprovadas,
                      aoTocar: () => setState(() => _soAprovadas = false),
                    ),
                    Tooltip(
                      message: 'Só a guia e as camadas aprovadas: o que será exportado',
                      child: Pilula(
                        'Mix Aprovado (${aprovadas + 1})',
                        ativa: _soAprovadas,
                        aoTocar: () => setState(() => _soAprovadas = true),
                      ),
                    ),
                  ],
                ),
                Pilula(
                  _proporcional ? 'Proporcional ao tempo' : 'Largura cheia',
                  icone: _proporcional ? LucideIcons.alignLeft : LucideIcons.maximize2,
                  ativa: false,
                  aoTocar: () => setState(() => _proporcional = !_proporcional),
                ),
              ],
            ),
          ),
        FaixaEstudio(
          key: const ValueKey(idGuia),
          motor: _motor,
          posicao: _posicao,
          projeto: p,
          papel: papel,
          cor: Cores.faixas.first,
          proporcional: _proporcional,
        ),
        for (final (i, c) in p.camadas.indexed)
          FaixaEstudio(
            key: ValueKey(c.id),
            motor: _motor,
            posicao: _posicao,
            projeto: p,
            camada: c,
            papel: papel,
            acoes: _acoes,
            cor: Cores.faixas[(i + 1) % Cores.faixas.length],
            proporcional: _proporcional,
            foraDoMix: _soAprovadas && !c.aprovada,
          ),
      ],
    );
  }
}
