import 'dart:math' as math;
import 'dart:typed_data';

const taxaPadrao = 44100;

/// Canais separados em ponto flutuante: o formato das operações de edição.
typedef Canais = List<Float32List>;

/// Áudio decodificado em 16 bits intercalados: metade da memória do ponto flutuante,
/// e já no formato que vai para o arquivo WAV e para o motor de reprodução.
class Pcm {
  const Pcm(this.dados, this.canais, [this.taxa = taxaPadrao]);

  factory Pcm.deCanais(Canais origem, [int taxa = taxaPadrao]) {
    final n = origem.length;
    final quadros = n == 0 ? 0 : origem.first.length;
    final saida = Int16List(quadros * n);
    for (var c = 0; c < n; c++) {
      final canal = origem[c];
      for (var i = 0, o = c; i < quadros; i++, o += n) {
        saida[o] = _para16(canal[i]);
      }
    }
    return Pcm(saida, math.max(1, n), taxa);
  }

  final Int16List dados;
  final int canais;
  final int taxa;

  int get quadros => dados.length ~/ canais;
  double get duracao => quadros / taxa;

  Canais paraCanais() => [
        for (var c = 0; c < canais; c++)
          () {
            final saida = Float32List(quadros);
            for (var i = 0, o = c; i < saida.length; i++, o += canais) {
              saida[i] = dados[o] / 32768;
            }
            return saida;
          }()
      ];

  /// Pico (0–1) de cada um dos `barras` trechos, para desenhar a forma de onda.
  Float32List picos(int barras) {
    final saida = Float32List(barras);
    final total = quadros;
    if (total == 0 || barras == 0) return saida;
    for (var b = 0; b < barras; b++) {
      final de = total * b ~/ barras;
      final ate = math.max(de + 1, total * (b + 1) ~/ barras);
      // Olhar todas as amostras de um áudio longo custa caro e não muda o desenho.
      final passo = math.max(1, (ate - de) ~/ 400);
      var pico = 0;
      for (var i = de; i < ate && i < total; i += passo) {
        final v = dados[i * canais].abs();
        if (v > pico) pico = v;
      }
      saida[b] = pico / 32768;
    }
    return saida;
  }

  /// Só um canal, com a média dos demais.
  Pcm paraMono() {
    if (canais == 1) return this;
    final saida = Int16List(quadros);
    for (var i = 0; i < saida.length; i++) {
      var soma = 0;
      for (var c = 0; c < canais; c++) {
        soma += dados[i * canais + c];
      }
      saida[i] = soma ~/ canais;
    }
    return Pcm(saida, 1, taxa);
  }
}

int _para16(double v) {
  final s = v.isNaN ? 0.0 : v.clamp(-1.0, 1.0);
  return (s < 0 ? s * 32768 : s * 32767).toInt();
}

/// Cabeçalho WAV (PCM 16 bits) + amostras.
Uint8List codificarWav(Pcm pcm) {
  final bytes = pcm.dados.lengthInBytes;
  final saida = Uint8List(44 + bytes);
  final v = ByteData.sublistView(saida);
  void texto(int em, String t) => saida.setAll(em, t.codeUnits);

  texto(0, 'RIFF');
  v.setUint32(4, 36 + bytes, Endian.little);
  texto(8, 'WAVE');
  texto(12, 'fmt ');
  v.setUint32(16, 16, Endian.little);
  v.setUint16(20, 1, Endian.little);
  v.setUint16(22, pcm.canais, Endian.little);
  v.setUint32(24, pcm.taxa, Endian.little);
  v.setUint32(28, pcm.taxa * pcm.canais * 2, Endian.little);
  v.setUint16(32, pcm.canais * 2, Endian.little);
  v.setUint16(34, 16, Endian.little);
  texto(36, 'data');
  v.setUint32(40, bytes, Endian.little);
  // Todas as plataformas do Flutter são little-endian, então dá para copiar em bloco.
  saida.setRange(44, 44 + bytes, pcm.dados.buffer.asUint8List(pcm.dados.offsetInBytes, bytes));
  return saida;
}

/// Lê um WAV PCM de 16 bits; null se for outro formato (aí quem decodifica é a plataforma).
Pcm? lerWav(Uint8List b) {
  if (b.length < 44) return null;
  final v = ByteData.sublistView(b);
  String tag(int em) => String.fromCharCodes(b, em, em + 4);
  if (tag(0) != 'RIFF' || tag(8) != 'WAVE') return null;

  int? canais, taxa;
  for (var p = 12; p + 8 <= b.length;) {
    final nome = tag(p);
    final tamanho = v.getUint32(p + 4, Endian.little);
    final corpo = p + 8;
    if (nome == 'fmt ' && corpo + 16 <= b.length) {
      if (v.getUint16(corpo, Endian.little) != 1 || v.getUint16(corpo + 14, Endian.little) != 16) return null;
      canais = v.getUint16(corpo + 2, Endian.little);
      taxa = v.getUint32(corpo + 4, Endian.little);
    } else if (nome == 'data') {
      if (canais == null || taxa == null || canais == 0) return null;
      final bloco = canais * 2;
      final fim = math.min(b.length, corpo + tamanho);
      final util = (fim - corpo) ~/ bloco * bloco;
      // Copia: o Int16List exige endereço par, e assim o arquivo original pode ser liberado.
      final copia = Uint8List.fromList(Uint8List.sublistView(b, corpo, corpo + util));
      return Pcm(copia.buffer.asInt16List(), canais, taxa);
    }
    p = corpo + tamanho + (tamanho & 1);
  }
  return null;
}
