import 'package:audio_decoder/audio_decoder.dart';
import 'package:flutter/foundation.dart';

import '../core/api.dart';
import 'pcm.dart';

/// Um arquivo de áudio em memória, com o nome original.
class ArquivoAudio {
  const ArquivoAudio(this.bytes, this.nome);

  final Uint8List bytes;
  final String nome;

  double get megabytes => bytes.length / (1024 * 1024);
}

/// Formato pelos primeiros bytes; a extensão do nome nem sempre diz a verdade.
String? formatoDe(Uint8List b) {
  if (b.length < 12) return null;
  String t(int de, int ate) => String.fromCharCodes(b, de, ate);
  if (t(0, 4) == 'RIFF' && t(8, 12) == 'WAVE') return 'wav';
  if (t(0, 4) == 'OggS') return 'ogg';
  if (t(0, 4) == 'fLaC') return 'flac';
  if (t(4, 8) == 'ftyp') return 'm4a';
  if (t(0, 3) == 'ID3') return 'mp3';
  if (b[0] == 0xFF && (b[1] & 0xF6) == 0xF0) return 'aac';
  if (b[0] == 0xFF && (b[1] & 0xE0) == 0xE0) return 'mp3';
  return null;
}

/// Decodifica qualquer formato aceito para PCM 44,1 kHz. Tudo no app usa este caminho
/// (reprodução, forma de onda, edição e exportação), então tudo concorda no tempo.
Future<Pcm> decodificar(Uint8List bytes, {String? rotulo}) async {
  final wav = lerWav(bytes);
  if (wav != null && wav.taxa == taxaPadrao && wav.canais <= 2) return wav;

  final onde = rotulo == null ? '' : ' da faixa "$rotulo"';
  final formato = formatoDe(bytes);
  if (formato == null) throw FormatException('Formato de áudio não reconhecido$onde');
  try {
    final cru = await AudioDecoder.convertToWavBytes(bytes,
        formatHint: formato, sampleRate: taxaPadrao, channels: 2, bitDepth: 16);
    final pcm = lerWav(cru);
    if (pcm != null && pcm.quadros > 0) return pcm;
  } catch (e) {
    debugPrint('Falha ao decodificar ($formato): $e');
  }
  throw FormatException('Não foi possível decodificar o áudio$onde');
}

Future<Pcm> baixarPcm(Api api, String url, {String? rotulo}) async {
  final Uint8List bytes;
  try {
    bytes = await api.baixar(url);
  } on ApiErro catch (e) {
    throw ApiErro('${e.mensagem}${rotulo == null ? '' : ' da faixa "$rotulo"'}', status: e.status);
  }
  return decodificar(bytes, rotulo: rotulo);
}

/// O navegador não tem codificador AAC à disposição; nas demais plataformas, é o do sistema.
const podeGerarM4a = !kIsWeb;

Future<Uint8List> codificarM4a(Pcm pcm) => AudioDecoder.convertToBytes(codificarWav(pcm),
    formatHint: 'wav', format: AudioFormat.m4a, options: const M4aOptions(bitRate: 192000));

/// Prepara um áudio editado ou gravado para o envio. WAV é a primeira escolha porque não desloca
/// nem um quadro; só quando passa do limite da API é que vale comprimir (ou, no navegador, ir a mono).
Future<ArquivoAudio> prepararEnvio(Pcm pcm, String nome) async {
  final wav = codificarWav(pcm);
  if (Api.erroDeTamanho(wav.length) == null) return ArquivoAudio(wav, '$nome.wav');
  if (podeGerarM4a) return ArquivoAudio(await codificarM4a(pcm), '$nome.m4a');
  return ArquivoAudio(codificarWav(pcm.paraMono()), '$nome.wav');
}
