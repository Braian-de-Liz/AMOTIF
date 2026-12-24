import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/api.dart';
import '../core/dominio.dart';
import '../core/validacao.dart';
import '../models/modelos.dart';
import '../widgets/comuns.dart';
import '../widgets/dialogos.dart';
import 'editor_audio.dart';
import 'fluxo.dart';
import 'gravador_painel.dart';
import 'novo_estudio.dart' show AcoesFluxo, ProgressoEnvio;

/// Gravar uma camada ouvindo a guia: gravar → editar → enviar.
class PaginaGravarCamada extends StatefulWidget {
  const PaginaGravarCamada({super.key, required this.projetoId});

  final String projetoId;

  @override
  State<PaginaGravarCamada> createState() => _PaginaGravarCamadaState();
}

class _PaginaGravarCamadaState extends State<PaginaGravarCamada> {
  var _etapa = 0;
  Projeto? _projeto;
  String? _erroProjeto;
  Take? _origem;
  Take? _final;

  @override
  void initState() {
    super.initState();
    _buscar();
  }

  Future<void> _buscar() async {
    try {
      final r = await context.read<Api>().get('/projetos/${widget.projetoId}');
      if (mounted) setState(() => _projeto = Projeto.fromJson(r['projeto'] as Json));
    } on ApiErro catch (e) {
      if (mounted) setState(() => _erroProjeto = e.mensagem);
    }
  }

  void _voltar() => context.go('/studio/${widget.projetoId}');

  void _enviarTake(Take t) => setState(() {
    _final = t;
    _etapa = 2;
  });

  @override
  Widget build(BuildContext context) {
    final p = _projeto;
    if (p == null) {
      return _erroProjeto == null
          ? const Carregando()
          : PaginaRolavel(
              children: [
                Aviso(_erroProjeto!),
                Align(
                  child: OutlinedButton(
                    onPressed: () => context.go('/home'),
                    child: const Text('Voltar para o início'),
                  ),
                ),
              ],
            );
    }
    return VoltarNoFluxo(
      etapa: _etapa,
      temTake: _origem != null,
      aoRecuar: () => setState(() => _etapa--),
      aoDescartar: _voltar,
      child: PaginaRolavel(
        larguraMax: 960,
        children: [
          const TituloPagina(
            'Gravar Camada',
            subtitulo: 'Ouça a guia nos fones enquanto toca, ajuste o corte e envie sua trilha para o projeto',
          ),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              TextButton.icon(
                onPressed: _voltar,
                icon: const Icon(LucideIcons.arrowLeft, size: 15),
                label: Text('Projeto: ${p.titulo}'),
              ),
              Etiqueta('${p.bpm} BPM', mono: true),
              if (p.escala != null) Etiqueta('Tom: ${p.escala}', mono: true),
            ],
          ),
          const SizedBox(height: 18),
          Etapas(
            nomes: const ['Gravar', 'Editar', 'Enviar'],
            atual: _etapa,
            aoVoltar: (i) => setState(() => _etapa = i),
          ),
          ...switch (_etapa) {
            0 => [
              if (_origem case final o?)
                PreviaTake(
                  o,
                  key: ValueKey(o),
                  titulo: 'Take Gravado',
                  acao: TextButton(
                    onPressed: () => setState(() => _origem = null),
                    child: const Text('Gravar Novamente'),
                  ),
                )
              else
                PainelGravador(
                  bpm: p.bpm,
                  guiaUrl: p.audioGuia,
                  guiaTitulo: p.titulo,
                  aoGravar: (pcm) => setState(() => _origem = Take(pcm)),
                ),
              const SizedBox(height: 16),
              Wrap(
                alignment: WrapAlignment.end,
                spacing: 10,
                runSpacing: 8,
                children: [
                  OutlinedButton(onPressed: _voltar, child: const Text('Cancelar')),
                  if (_origem case final o?) ...[
                    OutlinedButton(onPressed: () => _enviarTake(o), child: const Text('Pular edição')),
                    FilledButton.icon(
                      onPressed: () => setState(() => _etapa = 1),
                      icon: const Icon(LucideIcons.scissors, size: 16),
                      label: const Text('Cortar / Editar Áudio'),
                    ),
                  ],
                ],
              ),
            ],
            1 => [
              EditorAudio(
                key: ValueKey(_origem),
                pcm: _origem!.pcm,
                aoVoltar: () => setState(() => _etapa = 0),
                aoConfirmar: (pcm) => _enviarTake(Take(pcm)),
              ),
            ],
            _ => [
              PreviaTake(
                _final!,
                key: ValueKey(_final),
                titulo: 'Take pronto para enviar',
                detalhe: 'destino: ${p.titulo}',
              ),
              const SizedBox(height: 16),
              Cartao(
                child: FormularioCamada(
                  projetoId: p.id,
                  take: _final!,
                  rotulo: 'Enviar para ${p.titulo}',
                  acoes: (ocupado, confirmar) => AcoesFluxo(
                    voltar: ocupado || _origem == null ? null : () => setState(() => _etapa = 1),
                    confirmar: confirmar,
                  ),
                  aoEnviar: () {
                    avisar.sucesso('Camada enviada!');
                    _voltar();
                  },
                ),
              ),
            ],
          },
        ],
      ),
    );
  }
}

/// Instrumento, nome e tag de uma camada nova, e o envio do áudio.
class FormularioCamada extends StatefulWidget {
  const FormularioCamada({
    super.key,
    required this.projetoId,
    required this.take,
    required this.rotulo,
    required this.acoes,
    required this.aoEnviar,
  });

  final String projetoId;

  /// Null enquanto nenhum arquivo foi escolhido.
  final Take? take;
  final String rotulo;
  final Widget Function(bool ocupado, Widget confirmar) acoes;
  final VoidCallback aoEnviar;

  @override
  State<FormularioCamada> createState() => _FormularioCamadaState();
}

class _FormularioCamadaState extends State<FormularioCamada> {
  final _nome = TextEditingController();
  final _instrumento = TextEditingController();
  final _tag = TextEditingController();
  double? _enviando;
  String? _erro;

  @override
  void dispose() {
    for (final c in [_nome, _instrumento, _tag]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _enviar() async {
    final nome = _nome.text.trim(), instrumento = _instrumento.text.trim(), tag = _tag.text.trim();
    final erro = juntarErros([validarInstrumento(instrumento), validarTrilha(nome), validarTag(tag)]);
    if (erro != null) return setState(() => _erro = erro);
    setState(() {
      _erro = null;
      _enviando = 0;
    });
    final api = context.read<Api>();
    try {
      final (url, _) = await widget.take!.enviar(
        api,
        'camada',
        progresso: (v) => mounted ? setState(() => _enviando = v) : null,
      );
      await api.post('/layer/${widget.projetoId}', {
        'nome_trilha': nome,
        'audio_url': url,
        'instrumento_tag': instrumento,
        if (tag.isNotEmpty) 'tag': tag,
      });
      if (mounted) widget.aoEnviar();
    } catch (e) {
      if (mounted) {
        setState(() {
          _enviando = null;
          _erro = mensagemDeErro(e, padrao: 'Erro ao criar camada.');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final ocupado = _enviando != null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (_erro != null) Aviso(_erro!),
        Wrap(
          spacing: 6,
          runSpacing: 6,
          children: [
            for (final i in instrumentosSugeridos)
              Pilula(
                i,
                ativa: _instrumento.text.trim().toLowerCase() == i.toLowerCase(),
                aoTocar: () => setState(() {
                  _instrumento.text = i;
                  if (_nome.text.trim().isEmpty) _nome.text = i;
                }),
              ),
          ],
        ),
        const SizedBox(height: 12),
        Campo(
          rotulo: 'Instrumento',
          controle: _instrumento,
          dica: 'Ex: Baixo, Guitarra, Bateria...',
          aoMudar: (_) => setState(() {}),
        ),
        Campo(rotulo: 'Nome da Trilha', controle: _nome, dica: 'Ex: Baixo Fretless - Verso e Refrão'),
        Campo(
          rotulo: 'Identificação do Take (opcional)',
          controle: _tag,
          max: 50,
          dica: 'Ex: take-1, com-palheta, pré-mix',
        ),
        if (ocupado) ProgressoEnvio(_enviando!),
        widget.acoes(
          ocupado,
          BotaoAcao(
            widget.rotulo,
            icone: LucideIcons.send,
            ocupado: ocupado,
            textoOcupado: 'Enviando...',
            aoTocar: widget.take == null ? null : _enviar,
          ),
        ),
      ],
    );
  }
}
