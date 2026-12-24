import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../audio/edicao.dart';
import '../audio/metronomo.dart';
import '../audio/pcm.dart';
import '../core/api.dart';
import '../core/dominio.dart';
import '../core/tema.dart';
import '../core/validacao.dart';
import '../widgets/comuns.dart';
import 'editor_audio.dart';
import 'fluxo.dart';
import 'gravador_painel.dart';

int? _detectar(Pcm pcm) => detectarBpm(pcm);

/// Criar projeto: áudio guia → editar → publicar.
class PaginaNovoEstudio extends StatefulWidget {
  const PaginaNovoEstudio({super.key});

  @override
  State<PaginaNovoEstudio> createState() => _PaginaNovoEstudioState();
}

class _PaginaNovoEstudioState extends State<PaginaNovoEstudio> {
  static const _maximo = 300.0;

  var _etapa = 0;
  var _porArquivo = false;
  var _lendo = false;
  String? _erroArquivo;
  Take? _origem;
  Take? _final;

  final _titulo = TextEditingController();
  final _escala = TextEditingController();
  final _descricao = TextEditingController();
  final _campoBpm = TextEditingController(text: '120');
  var _bpm = 120;
  var _genero = 'LO_FI';
  var _detectando = false;
  var _detectado = false;
  double? _enviando;
  String? _erro;

  @override
  void dispose() {
    for (final c in [_titulo, _escala, _descricao, _campoBpm]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _escolher() async {
    setState(() => _erroArquivo = null);
    try {
      final take = await escolherArquivo(maxSegundos: _maximo, aoEscolher: () => setState(() => _lendo = true));
      if (take == null || !mounted) return;
      setState(() {
        _origem = take;
        _final = null;
        if (_titulo.text.trim().isEmpty) {
          final nome = take.original!.nome
              .replaceFirst(RegExp(r'\.[^.]+$'), '')
              .replaceAll(RegExp(r'[_-]+'), ' ')
              .trim();
          if (nome.length >= 2) _titulo.text = nome;
        }
      });
    } catch (e) {
      _erroArquivo = mensagemDeErro(e, padrao: 'Não foi possível ler este arquivo.');
    } finally {
      if (mounted) setState(() => _lendo = false);
    }
  }

  Future<void> _irPublicar(Take take) async {
    setState(() {
      _final = take;
      _etapa = 2;
      _detectando = true;
    });
    int? bpm;
    try {
      bpm = await compute(_detectar, take.pcm);
    } catch (e) {
      debugPrint('Detecção de BPM: $e'); // fica o valor atual
    }
    if (!mounted || _final != take) return;
    setState(() {
      _detectando = false;
      _detectado = bpm != null;
      if (bpm != null) {
        _bpm = bpm;
        _campoBpm.text = '$bpm';
      }
    });
  }

  Future<void> _publicar() async {
    if (_enviando != null) return;
    final erro = juntarErros([validarTitulo(_titulo.text), validarBpm(_campoBpm.text)]);
    if (erro != null) return setState(() => _erro = erro);
    setState(() {
      _erro = null;
      _enviando = 0;
    });
    final api = context.read<Api>();
    final take = _final!;
    String? talvez(TextEditingController c) => c.text.trim().isEmpty ? null : c.text.trim();
    try {
      final (url, arquivo) = await take.enviar(
        api,
        'guia',
        progresso: (v) => mounted ? setState(() => _enviando = v) : null,
      );
      final extensao = arquivo.nome.split('.').last;
      final r = await api.post('/projetos', {
        'titulo': _titulo.text.trim(),
        'genero': _genero,
        'bpm': int.parse(_campoBpm.text),
        'escala': ?talvez(_escala),
        'descricao': ?talvez(_descricao),
        'audio_guia': url,
        'audio_metadata': {
          'nome': arquivo.nome,
          'tamanhoMB': double.parse(arquivo.megabytes.toStringAsFixed(2)),
          'duracaoSegundos': double.parse(take.pcm.duracao.toStringAsFixed(2)),
          'codec': extensao == 'wav' ? 'PCM' : extensao.toUpperCase(),
          'sampleRate': taxaPadrao,
        },
      });
      if (mounted) context.go('/studio/${(r['projeto'] as Json)['id']}');
    } catch (e) {
      if (mounted) {
        setState(() {
          _enviando = null;
          _erro = mensagemDeErro(e, padrao: 'Erro ao criar projeto.');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => VoltarNoFluxo(
    etapa: _etapa,
    temTake: _origem != null,
    enviando: _enviando != null,
    aoRecuar: () => setState(() => _etapa--),
    aoDescartar: () => context.go('/home'),
    child: PaginaRolavel(
      larguraMax: 960,
      children: [
        const TituloPagina('Criar Projeto', subtitulo: 'Grave sua ideia agora ou envie uma guia pronta para colaborar'),
        Etapas(
          nomes: const ['Áudio Guia', 'Editar', 'Publicar'],
          atual: _etapa,
          aoVoltar: (i) => _enviando == null ? setState(() => _etapa = i) : null,
        ),
        ...switch (_etapa) {
          0 => _audio(),
          1 => [
            EditorAudio(
              key: ValueKey(_origem),
              pcm: _origem!.pcm,
              aoVoltar: () => setState(() => _etapa = 0),
              aoConfirmar: (pcm) => _irPublicar(Take(pcm)),
            ),
          ],
          _ => _formulario(),
        },
      ],
    ),
  );

  List<Widget> _audio() => [
    Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        Pilula(
          'Gravar pelo microfone',
          icone: LucideIcons.mic,
          ativa: !_porArquivo,
          aoTocar: () => setState(() => _porArquivo = false),
        ),
        Pilula(
          'Enviar arquivo de áudio',
          icone: LucideIcons.upload,
          ativa: _porArquivo,
          aoTocar: () => setState(() => _porArquivo = true),
        ),
      ],
    ),
    const SizedBox(height: 14),
    if (_origem case final o?) ...[
      PreviaTake(
        o,
        key: ValueKey(o),
        titulo: o.original?.nome ?? 'Take Gravado',
        acao: TextButton(
          onPressed: () => setState(() => _origem = null),
          child: Text(o.original == null ? 'Gravar Novamente' : 'Trocar arquivo'),
        ),
      ),
      const SizedBox(height: 16),
      Wrap(
        alignment: WrapAlignment.end,
        spacing: 10,
        runSpacing: 8,
        children: [
          OutlinedButton(onPressed: () => _irPublicar(o), child: const Text('Pular edição')),
          FilledButton.icon(
            onPressed: () => setState(() => _etapa = 1),
            icon: const Icon(LucideIcons.scissors, size: 16),
            label: const Text('Cortar / Editar Áudio'),
          ),
        ],
      ),
    ] else if (_porArquivo)
      AreaArquivo(
        lendo: _lendo,
        erro: _erroArquivo,
        aoTocar: _escolher,
        detalhe: 'Duração máxima de 5 minutos · detecção automática de BPM',
      )
    else
      PainelGravador(
        bpm: _bpm,
        maxSegundos: _maximo,
        aoMudarBpm: (v) => setState(() {
          _bpm = v;
          _campoBpm.text = '${limitarBpm(v)}';
        }),
        aoGravar: (pcm) => setState(() {
          _origem = Take(pcm);
          _final = null;
        }),
      ),
  ];

  List<Widget> _formulario() {
    final enviando = _enviando != null;
    final larga = telaLarga(context);
    final genero = Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        const Text('Gênero Musical', style: Textos.rotulo),
        const SizedBox(height: 6),
        Escolha(
          nome: 'Gênero Musical',
          valor: _genero,
          opcoes: [for (final g in generos) (g.valor, g.rotulo)],
          aoMudar: (v) => setState(() => _genero = v),
        ),
        const SizedBox(height: 16),
      ],
    );
    final bpm = Campo(
      rotulo: 'BPM',
      controle: _campoBpm,
      teclado: TextInputType.number,
      formatadores: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(3)],
      aoMudar: (v) => setState(() {
        _detectado = false;
        _bpm = int.tryParse(v) ?? _bpm;
      }),
      ao: _detectando
          ? const Text('Detectando...', style: Textos.pequeno)
          : _detectado
          ? const Text('Auto-detectado', style: TextStyle(fontSize: 12, color: Cores.sucessoTexto))
          : null,
    );
    return [
      PreviaTake(_final!, key: ValueKey(_final), titulo: _final!.original?.nome ?? 'Áudio guia pronto para publicar'),
      const SizedBox(height: 16),
      Cartao(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_erro != null) Aviso(_erro!),
            Campo(rotulo: 'Título do Projeto', controle: _titulo, dica: 'Ex: Melodia de Outono'),
            if (larga)
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(child: genero),
                  const SizedBox(width: 16),
                  Expanded(child: bpm),
                ],
              )
            else ...[
              genero,
              bpm,
            ],
            Campo(rotulo: 'Escala / Tonalidade (Opcional)', controle: _escala, dica: 'Ex: Am, C# Maior, Sol Menor'),
            Campo(
              rotulo: 'Descrição e instrumentos procurados',
              controle: _descricao,
              linhas: 3,
              dica: 'Conte sobre a referência da música e quais instrumentos você gostaria que somassem...',
            ),
            if (enviando) ProgressoEnvio(_enviando!),
            AcoesFluxo(
              voltar: enviando ? null : () => setState(() => _etapa = 1),
              confirmar: BotaoAcao(
                'Publicar Projeto',
                icone: LucideIcons.send,
                ocupado: enviando,
                textoOcupado: 'Publicando...',
                aoTocar: _publicar,
              ),
            ),
          ],
        ),
      ),
    ];
  }
}

/// Área para escolher um arquivo de áudio.
class AreaArquivo extends StatelessWidget {
  const AreaArquivo({super.key, required this.lendo, required this.aoTocar, this.erro, this.detalhe, this.nome});

  final bool lendo;
  final VoidCallback aoTocar;
  final String? erro;
  final String? detalhe;
  final String? nome;

  @override
  Widget build(BuildContext context) => Material(
    color: Cores.branco,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(12),
      side: const BorderSide(color: Cores.medio, width: 1.5),
    ),
    child: InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: lendo ? null : aoTocar,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 32, horizontal: 20),
        child: Column(
          children: [
            const Icon(LucideIcons.upload, size: 30, color: Cores.musgo),
            const SizedBox(height: 10),
            Text(
              lendo
                  ? 'Lendo e validando áudio...'
                  : nome ?? 'Toque para escolher um arquivo de áudio ($formatosAceitos)',
              style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
              textAlign: TextAlign.center,
            ),
            if (detalhe != null) ...[
              const SizedBox(height: 4),
              Text(detalhe!, style: Textos.pequeno, textAlign: TextAlign.center),
            ],
            if (erro != null) Aviso(erro!, margem: const EdgeInsets.only(top: 14)),
          ],
        ),
      ),
    ),
  );
}

class ProgressoEnvio extends StatelessWidget {
  const ProgressoEnvio(this.valor, {super.key});

  final double valor;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 14),
    child: LinearProgressIndicator(
      // Antes do primeiro byte e depois do último, o tempo é desconhecido.
      value: valor > 0 && valor < 1 ? valor : null,
      semanticsLabel: 'Enviando áudio',
      backgroundColor: Cores.suave,
      color: Cores.musgo,
    ),
  );
}

class AcoesFluxo extends StatelessWidget {
  const AcoesFluxo({super.key, required this.voltar, required this.confirmar});

  final VoidCallback? voltar;
  final Widget confirmar;

  @override
  Widget build(BuildContext context) => Wrap(
    alignment: WrapAlignment.end,
    spacing: 10,
    runSpacing: 8,
    children: [
      OutlinedButton(onPressed: voltar, child: const Text('Voltar para Edição')),
      confirmar,
    ],
  );
}
