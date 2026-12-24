import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../audio/arquivos.dart';
import '../audio/pcm.dart';
import '../audio/reproducao.dart';
import '../core/api.dart';
import '../core/dominio.dart';
import '../core/tema.dart';
import '../core/validacao.dart';
import '../models/modelos.dart';
import '../widgets/comuns.dart';
import '../widgets/dados.dart';
import '../widgets/dialogos.dart';
import 'editor_audio.dart';
import 'fluxo.dart';
import 'gravar_camada.dart' show FormularioCamada;
import 'novo_estudio.dart' show AreaArquivo;

/// Gravar agora ou enviar um arquivo.
class JanelaNovaCamada extends StatelessWidget {
  const JanelaNovaCamada({super.key, required this.aoGravar, required this.aoEnviarArquivo});

  final VoidCallback aoGravar, aoEnviarArquivo;

  @override
  Widget build(BuildContext context) {
    Widget opcao(IconData icone, String titulo, String texto, VoidCallback acao) => Padding(
          padding: const EdgeInsets.only(bottom: 10),
          child: Material(
            color: Cores.fundo,
            borderRadius: BorderRadius.circular(12),
            child: InkWell(
              borderRadius: BorderRadius.circular(12),
              onTap: () {
                Navigator.pop(context);
                acao();
              },
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Row(children: [
                  Icon(icone, size: 24, color: Cores.musgo),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                      Text(titulo, style: const TextStyle(fontWeight: FontWeight.w700)),
                      Text(texto, style: Textos.pequeno),
                    ]),
                  ),
                  const Icon(LucideIcons.chevronRight, size: 18, color: Cores.texto2),
                ]),
              ),
            ),
          ),
        );
    return Janela(
      titulo: 'Adicionar camada',
      child: Column(children: [
        opcao(LucideIcons.mic, 'Gravar agora', 'Pelo microfone, ouvindo a guia nos fones', aoGravar),
        opcao(LucideIcons.upload, 'Enviar arquivo', 'Uma trilha já gravada ($formatosAceitos)', aoEnviarArquivo),
      ]),
    );
  }
}

class JanelaEnviarCamada extends StatefulWidget {
  const JanelaEnviarCamada({super.key, required this.projetoId});

  final String projetoId;

  @override
  State<JanelaEnviarCamada> createState() => _JanelaEnviarCamadaState();
}

class _JanelaEnviarCamadaState extends State<JanelaEnviarCamada> {
  Take? _take;
  var _lendo = false;
  String? _erro;

  Future<void> _escolher() async {
    setState(() => _erro = null);
    try {
      final t = await escolherArquivo(aoEscolher: () => setState(() => _lendo = true));
      if (t != null) _take = t;
    } catch (e) {
      _take = null;
      _erro = mensagemDeErro(e, padrao: 'Não foi possível ler este arquivo.');
    } finally {
      if (mounted) setState(() => _lendo = false);
    }
  }

  @override
  Widget build(BuildContext context) => Janela(
        titulo: 'Enviar Camada',
        largura: 560,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          AreaArquivo(
              lendo: _lendo,
              erro: _erro,
              nome: _take?.original?.nome,
              detalhe: _take == null ? null : 'Duração ${formatarRelogio(_take!.pcm.duracao)} · toque para trocar',
              aoTocar: _escolher),
          const SizedBox(height: 16),
          FormularioCamada(
            projetoId: widget.projetoId,
            take: _take,
            rotulo: 'Enviar Camada',
            acoes: (ocupado, confirmar) => AcoesJanela(ocupado: ocupado, confirmar: confirmar),
            aoEnviar: () => Navigator.pop(context, true),
          ),
        ]),
      );
}

/// Edita o áudio de uma camada (`camada`) ou, sem ela, o da guia. Fecha com true se salvou.
class JanelaEditarAudio extends StatefulWidget {
  const JanelaEditarAudio({super.key, required this.projeto, this.camada});

  final Projeto projeto;
  final Camada? camada;

  @override
  State<JanelaEditarAudio> createState() => _JanelaEditarAudioState();
}

class _JanelaEditarAudioState extends State<JanelaEditarAudio> {
  final _tag = TextEditingController();
  var _enviando = false;
  String? _erro;

  @override
  void dispose() {
    _tag.dispose();
    super.dispose();
  }

  Future<Pcm> _baixar() async {
    try {
      return await baixarPcm(context.read<Api>(), widget.camada?.audioUrl ?? widget.projeto.audioGuia ?? '');
    } on FormatException catch (e) {
      throw ApiErro(e.message);
    }
  }

  Future<void> _salvar(Pcm pcm) async {
    final c = widget.camada;
    final tag = _tag.text.trim();
    setState(() {
      _enviando = true;
      _erro = null;
    });
    final api = context.read<Api>();
    try {
      final (url, _) = await Take(pcm).enviar(api, c == null ? 'guia' : 'camada');
      c == null
          ? await api.patch('/projetos/${widget.projeto.id}', {'audio_guia': url})
          : await api.put('/layer/${c.id}', {
              'nome_trilha': c.nome,
              'instrumento_tag': c.instrumento.isEmpty ? c.nome : c.instrumento,
              'audio_url': url,
              if (tag.isNotEmpty) 'tag': tag,
            });
      avisar.sucesso(c == null ? 'Áudio guia atualizado.' : 'Nova versão da camada salva.');
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) {
        setState(() {
          _enviando = false;
          _erro = mensagemDeErro(e, padrao: 'Erro ao salvar o áudio.');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Janela(
        titulo: widget.camada == null ? 'Editar áudio guia' : 'Editar: ${widget.camada!.nome}',
        largura: 960,
        podeFechar: !_enviando,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (_erro != null) Aviso(_erro!),
          if (widget.camada != null)
            Campo(
                rotulo: 'Identificação da versão (opcional)',
                controle: _tag,
                max: 50,
                dica: 'Ex: sem-ruido, corte-final',
                habilitado: !_enviando),
          Busca(
              carregando: 'Baixando o áudio...',
              buscar: _baixar,
              builder: (_, pcm, _) => EditorAudio(
                  pcm: pcm, ocupado: _enviando, rotuloConfirmar: 'Salvar versão', aoConfirmar: _salvar)),
        ]),
      );
}

class JanelaEditarProjeto extends StatefulWidget {
  const JanelaEditarProjeto(this.projeto, {super.key});

  final Projeto projeto;

  @override
  State<JanelaEditarProjeto> createState() => _JanelaEditarProjetoState();
}

class _JanelaEditarProjetoState extends State<JanelaEditarProjeto> {
  late final _titulo = TextEditingController(text: widget.projeto.titulo);
  late final _bpm = TextEditingController(text: '${widget.projeto.bpm}');
  late final _escala = TextEditingController(text: widget.projeto.escala);
  late final _descricao = TextEditingController(text: widget.projeto.descricao);

  /// Null quando a API não informou o gênero: só é enviado se a pessoa escolher um.
  late var _genero = widget.projeto.genero;
  late var _status = widget.projeto.status ?? 'IDEIA';
  var _salvando = false;
  String? _erro;

  @override
  void dispose() {
    for (final c in [_titulo, _bpm, _escala, _descricao]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _salvar() async {
    final erro = juntarErros([validarTitulo(_titulo.text), validarBpm(_bpm.text)]);
    if (erro != null) return setState(() => _erro = erro);
    String? talvez(TextEditingController c) => c.text.trim().isEmpty ? null : c.text.trim();
    setState(() {
      _salvando = true;
      _erro = null;
    });
    try {
      await context.read<Api>().patch('/projetos/${widget.projeto.id}', {
        'titulo': _titulo.text.trim(),
        'genero': ?_genero,
        'status': _status,
        'bpm': int.parse(_bpm.text),
        'escala': talvez(_escala),
        'descricao': talvez(_descricao),
      });
      if (mounted) Navigator.pop(context, true);
    } on ApiErro catch (e) {
      if (mounted) {
        setState(() {
          _salvando = false;
          _erro = e.semConexao ? 'Erro de conexão.' : e.mensagem;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    Widget rotulado(String t, Widget w) => Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [Text(t, style: Textos.rotulo), const SizedBox(height: 6), w]));
    return Janela(
      titulo: 'Editar Projeto',
      largura: 560,
      podeFechar: !_salvando,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        if (_erro != null) Aviso(_erro!),
        Campo(rotulo: 'Título', controle: _titulo),
        rotulado(
            'Gênero',
            Escolha<String?>(
                nome: 'Gênero',
                valor: _genero,
                opcoes: [
                  if (widget.projeto.genero == null) (null, 'Manter o atual'),
                  for (final g in generos) (g.valor, g.rotulo),
                ],
                aoMudar: (v) => setState(() => _genero = v))),
        Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(
              child: rotulado(
                  'Etapa',
                  Escolha(
                      nome: 'Etapa',
                      valor: _status,
                      opcoes: [for (final s in statusProjeto) (s.valor, s.rotulo)],
                      aoMudar: (v) => setState(() => _status = v)))),
          const SizedBox(width: 14),
          SizedBox(
            width: 110,
            child: Campo(
                rotulo: 'BPM',
                controle: _bpm,
                teclado: TextInputType.number,
                formatadores: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(3)]),
          ),
        ]),
        Campo(rotulo: 'Escala / Tonalidade', controle: _escala, dica: 'Ex: C Maior, Am, G'),
        Campo(rotulo: 'Descrição', controle: _descricao, linhas: 3, dica: 'Descreva o projeto...'),
        AcoesJanela(
            ocupado: _salvando,
            confirmar: BotaoAcao('Salvar Alterações',
                ocupado: _salvando, textoOcupado: 'Salvando...', aoTocar: _salvar)),
      ]),
    );
  }
}
