import 'package:flutter/foundation.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';
import 'package:file_picker/file_picker.dart';

import '../audio/arquivos.dart';
import '../audio/pcm.dart';
import '../audio/previa.dart';
import '../audio/reproducao.dart';
import '../core/api.dart';
import '../core/tema.dart';
import '../widgets/cartao_projeto.dart';
import '../widgets/comuns.dart';
import '../widgets/dialogos.dart';
import '../widgets/onda_audio.dart';
import 'gravador_painel.dart';

/// Um áudio pronto para editar ou enviar. `original` existe quando veio de um arquivo sem edição:
/// nesse caso, o próprio arquivo é enviado, sem perder qualidade.
class Take {
  Take(this.pcm, {this.original});

  final Pcm pcm;
  final ArquivoAudio? original;
  late final Float32List picos = pcm.picos(1200);

  /// Envia o áudio e devolve o endereço dele e os dados do arquivo.
  Future<(String url, ArquivoAudio arquivo)> enviar(Api api, String nome, {void Function(double)? progresso}) async {
    final arquivo = original ?? await prepararEnvio(pcm, '${nome}_${DateTime.now().millisecondsSinceEpoch}');
    return (await api.enviarAudio(arquivo.bytes, arquivo.nome, progresso: progresso), arquivo);
  }
}

const _extensoes = ['mp3', 'wav', 'flac', 'ogg', 'm4a', 'aac'];
const formatosAceitos = 'MP3, WAV, FLAC, OGG, M4A ou AAC';

/// Abre o seletor e lê o áudio. Null se a pessoa cancelou; FormatException com o motivo se não serve.
Future<Take?> escolherArquivo({double? maxSegundos, VoidCallback? aoEscolher}) async {
  final arquivo = await FilePicker.pickFile(type: FileType.custom, allowedExtensions: _extensoes);
  if (arquivo == null) return null;
  aoEscolher?.call();
  final bytes = await arquivo.readAsBytes();
  final erro = Api.erroDeTamanho(bytes.length);
  if (erro != null) throw FormatException(erro);
  final Pcm pcm;
  try {
    pcm = await decodificar(bytes);
  } on FormatException {
    throw const FormatException('Não foi possível decodificar este arquivo de áudio. Use $formatosAceitos.');
  }
  if (maxSegundos != null && pcm.duracao > maxSegundos) {
    throw FormatException(
        'Áudio muito longo (${pcm.duracao.round()}s). O máximo é ${(maxSegundos / 60).round()} minutos.');
  }
  // A API confere o tipo pelo nome e pelo conteúdo; a extensão segue o conteúdo real.
  final base = arquivo.name.replaceFirst(RegExp(r'\.[^.]+$'), '');
  return Take(pcm, original: ArquivoAudio(bytes, '$base.${formatoDe(bytes)}'));
}

/// Botão voltar do Android em gravar/editar/enviar: recua uma etapa e, na primeira,
/// confirma antes de descartar o take.
class VoltarNoFluxo extends StatelessWidget {
  const VoltarNoFluxo(
      {super.key,
      required this.etapa,
      required this.temTake,
      required this.aoRecuar,
      required this.aoDescartar,
      required this.child,
      this.enviando = false});

  final int etapa;
  final bool temTake;
  final bool enviando;
  final VoidCallback aoRecuar, aoDescartar;
  final Widget child;

  @override
  Widget build(BuildContext context) => PopScope(
        canPop: etapa == 0 && !temTake,
        onPopInvokedWithResult: (saiu, _) async {
          // Gravando, quem responde é o gravador.
          if (saiu || PainelGravador.emUso || enviando) return;
          if (etapa > 0) return aoRecuar();
          if (!temTake) return;
          final ok = await confirmar(context,
              titulo: 'Descartar áudio',
              mensagem: 'O áudio ainda não foi enviado. Deseja sair e descartá-lo?',
              rotulo: 'Descartar',
              perigo: true);
          if (ok && context.mounted) aoDescartar();
        },
        child: child,
      );
}

/// Etapas de gravar/editar/enviar; dá para voltar às já feitas.
class Etapas extends StatelessWidget {
  const Etapas({super.key, required this.nomes, required this.atual, required this.aoVoltar});

  final List<String> nomes;
  final int atual;
  final ValueChanged<int> aoVoltar;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 24),
        child: Row(children: [
          for (final (i, nome) in nomes.indexed) ...[
            if (i > 0)
              Expanded(
                  child: Container(
                      height: 2,
                      margin: const EdgeInsets.symmetric(horizontal: 10),
                      color: i <= atual ? Cores.musgo : Cores.claro)),
            Semantics(
              selected: i == atual,
              child: InkWell(
                borderRadius: BorderRadius.circular(8),
                onTap: i < atual ? () => aoVoltar(i) : null,
                child: Padding(
                  padding: const EdgeInsets.all(4),
                  child: Row(children: [
                    CircleAvatar(
                      radius: 14,
                      backgroundColor: i <= atual ? Cores.musgo : Cores.suave,
                      child: i < atual
                          ? const Icon(LucideIcons.check, size: 14, color: Cores.branco)
                          : Text('${i + 1}',
                              style: Textos.mono(12, cor: i == atual ? Cores.branco : Cores.texto2)),
                    ),
                    const SizedBox(width: 8),
                    Text(nome,
                        style: TextStyle(
                            fontSize: 13,
                            color: i == atual ? Cores.tinta : Cores.texto2,
                            fontWeight: i == atual ? FontWeight.w700 : FontWeight.w500)),
                  ]),
                ),
              ),
            ),
          ],
        ]),
      );
}

/// Onda e botão de tocar para um take ainda não enviado.
class PreviaTake extends StatelessWidget {
  const PreviaTake(this.take, {super.key, required this.titulo, this.detalhe, this.acao});

  final Take take;
  final String titulo;
  final String? detalhe;
  final Widget? acao;

  @override
  Widget build(BuildContext context) {
    final id = 'take-local-${identityHashCode(take)}';
    final previa = context.read<TocadorPrevia>();
    final status = context.select((TocadorPrevia t) => t.statusDe(id));
    return ParaPreviaAoSair(
      child: Cartao(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [
            BotaoTocar(
                status: status,
                nome: 'gravação',
                tamanho: 44,
                aoTocar: () async {
                  try {
                    await previa.alternarPcm(id, take.pcm);
                  } catch (_) {
                    avisar.erro('Não foi possível tocar o áudio.');
                  }
                }),
            const SizedBox(width: 14),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(titulo, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                Text(
                    'Duração: ${formatarRelogio(take.pcm.duracao)} (${take.pcm.duracao.toStringAsFixed(1)}s)'
                    '${detalhe == null ? '' : ' · $detalhe'}',
                    style: Textos.pequeno),
              ]),
            ),
            ?acao,
          ]),
          const SizedBox(height: 14),
          OndaAudio(
            picos: take.picos,
            altura: 84,
            progresso: status == StatusPrevia.parada ? null : previa.progresso,
            aoTocar: status == StatusPrevia.parada ? null : previa.irPara,
          ),
        ]),
      ),
    );
  }
}
