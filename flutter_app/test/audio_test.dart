import 'dart:math' as math;
import 'dart:typed_data';

import 'package:amotif/audio/arquivos.dart';
import 'package:amotif/audio/edicao.dart';
import 'package:amotif/audio/pcm.dart';
import 'package:amotif/audio/reproducao.dart';
import 'package:flutter_test/flutter_test.dart';

Float32List seno(double freq, double segundos, {double amp = 0.5, int taxa = taxaPadrao}) => Float32List.fromList(
    [for (var i = 0; i < (segundos * taxa).round(); i++) amp * math.sin(2 * math.pi * freq * i / taxa)]);

double frequencia(Float32List x, [int taxa = taxaPadrao]) {
  var cruzamentos = 0;
  for (var i = 1; i < x.length; i++) {
    if (x[i - 1] < 0 && x[i] >= 0) cruzamentos++;
  }
  return cruzamentos * taxa / x.length;
}

double rms(Float32List x) => math.sqrt(x.fold(0.0, (s, v) => s + v * v) / x.length);

void main() {
  group('tempo', () {
    test('lê e formata', () {
      expect(lerTempo('1:23,45'), closeTo(83.45, 1e-9));
      expect(lerTempo('83.5'), 83.5);
      expect(lerTempo('abc'), isNull);
      expect(lerTempo('1:2:3'), isNull);
      expect(lerTempo(''), isNull);
      expect(formatarPreciso(83.456), '1:23.46');
      expect(formatarPreciso(59.999), '1:00.00');
      expect(formatarRelogio(125.9), '2:05');
      expect(formatarRelogio(double.nan), '0:00');
    });

    test('velocidade ignora metade/dobro e o BPM salvo refaz a velocidade', () {
      expect(velocidadeDaCamada(140, 70), 1);
      expect(velocidadeDaCamada(110, 100), closeTo(1.1, 1e-9));
      expect(velocidadeDaCamada(120, null), 1);
      expect(bpmParaVelocidade(120, 1), isNull);
      expect(bpmParaVelocidade(120, 1.25), 96);
      expect(velocidadeDaCamada(120, 96), 1.25);
    });

    test('loop curto demais não vale; pontas são ordenadas e limitadas', () {
      expect(normalizarLoop(1, 1.05, 10), isNull);
      expect(normalizarLoop(8, 2, 5), (inicio: 2.0, fim: 5.0));
    });
  });

  group('edição', () {
    final rampa = [Float32List.fromList([for (var i = 0; i < 1000; i++) i / 1000])];

    test('seleção respeita o mínimo sem sair do áudio', () {
      expect(limitarSelecao(2, 1, 10), (inicio: 1.0, fim: 2.0));
      final s = limitarSelecao(10, 10, 10);
      expect(s.fim, 10);
      expect(s.inicio, closeTo(9.95, 1e-9));
    });

    test('recorta e remove trechos', () {
      expect(recortar(rampa, 100, 2, 4).first.length, 200);
      expect(recortar(rampa, 100, 2, 4).first.first, closeTo(0.2, 1e-6));
      // Fusão de 1 amostra (10 ms a 100 Hz) nas pontas.
      expect(removerTrecho(rampa, 100, 2, 4).first.length, 799);
      expect(removerTrecho(rampa, 100, 0, 10).first, isEmpty);
    });

    test('fades vão de zero ao valor cheio', () {
      final c = [Float32List(100)..fillRange(0, 100, 1)];
      aplicarFades(c, 100, 0.1, 0.1);
      expect(c.first[0], 0);
      expect(c.first[5], 0.5);
      expect(c.first[50], 1);
      expect(c.first[99], 0);
    });

    test('emendar mono com estéreo repete o canal que falta', () {
      final e = emendar([
        [Float32List.fromList([1, 1])],
        [Float32List.fromList([2]), Float32List.fromList([3])],
      ]);
      expect(e, hasLength(2));
      expect(e[0], [1, 1, 2]);
      expect(e[1], [1, 1, 3]);
    });

    test('shelf de graves mexe nos graves e deixa os agudos', () {
      final grave = [seno(40, 1, amp: 0.1)], agudo = [seno(5000, 1, amp: 0.1)];
      shelf(grave, taxaPadrao, frequencia: 80, ganhoDb: 12, graves: true);
      shelf(agudo, taxaPadrao, frequencia: 80, ganhoDb: 12, graves: true);
      expect(rms(grave.first) / (0.1 / math.sqrt2), greaterThan(3));
      expect(rms(agudo.first) / (0.1 / math.sqrt2), closeTo(1, 0.02));
    });

    test('shelf de agudos mexe nos agudos e deixa os graves', () {
      final grave = [seno(200, 1, amp: 0.1)], agudo = [seno(15000, 1, amp: 0.1)];
      shelf(grave, taxaPadrao, frequencia: 6000, ganhoDb: -12, graves: false);
      shelf(agudo, taxaPadrao, frequencia: 6000, ganhoDb: -12, graves: false);
      expect(rms(grave.first) / (0.1 / math.sqrt2), closeTo(1, 0.02));
      expect(rms(agudo.first) / (0.1 / math.sqrt2), closeTo(0.25, 0.05));
    });

    test('redução de ruído abaixa o chiado e preserva o som', () {
      final c = [Float32List.fromList([...seno(1000, 0.5, amp: 0.01), ...seno(1000, 0.5)])];
      portaoDeRuido(c, taxaPadrao, 80);
      expect(pico([c.first.sublist(5000, 20000)]), lessThan(0.004));
      expect(pico([c.first.sublist(30000)]), closeTo(0.5, 0.01));
    });

    test('pipeline completo com extensão e volume alto não estoura', () {
      final origem = Pcm.deCanais([seno(440, 2)]);
      final r = renderizarEdicao(origem, const AjustesEdicao(selecao: (inicio: 0.5, fim: 1.5), volume: 2.5),
          extensao: Pcm.deCanais([seno(440, 0.5)]));
      expect(r.duracao, closeTo(1.5, 0.001));
      expect(pico(r.paraCanais()), closeTo(0.98, 0.001));
    });
  });

  group('wav', () {
    test('ida e volta', () {
      final p = Pcm.deCanais([seno(440, 0.1), seno(220, 0.1)]);
      final lido = lerWav(codificarWav(p))!;
      expect(lido.canais, 2);
      expect(lido.taxa, taxaPadrao);
      expect(lido.dados, p.dados);
    });

    test('recusa lixo e reconhece formatos pelos bytes', () {
      expect(lerWav(Uint8List(100)), isNull);
      expect(formatoDe(Uint8List(100)), isNull);
      expect(formatoDe(codificarWav(Pcm(Int16List(10), 1))), 'wav');
      expect(formatoDe(Uint8List.fromList([0xFF, 0xFB, 0x90, 0, 0, 0, 0, 0, 0, 0, 0, 0])), 'mp3');
      expect(formatoDe(Uint8List.fromList([0xFF, 0xF1, 0x50, 0, 0, 0, 0, 0, 0, 0, 0, 0])), 'aac');
    });
  });

  group('mixagem', () {
    test('esticar muda a duração e mantém a afinação', () {
      for (final v in [0.75, 1.25, 1.4]) {
        final r = esticar([seno(440, 3)], taxaPadrao, v).first;
        expect(r.length / taxaPadrao, closeTo(3 / v, 0.001));
        expect(frequencia(r), closeTo(440, 5), reason: 'velocidade $v');
        final meio = r.sublist(taxaPadrao ~/ 2, taxaPadrao);
        expect(rms(meio), closeTo(0.5 / math.sqrt2, 0.02), reason: 'velocidade $v');
      }
    });

    test('respeita delay e volume, e não estoura', () {
      final um = Pcm.deCanais([Float32List(100)..fillRange(0, 100, 0.5)], 100);
      final m = mixar([
        (pcm: um, delayMs: 0, volume: 1, velocidade: 1),
        (pcm: um, delayMs: 500, volume: 0.5, velocidade: 1),
      ], 100);
      final e = m.paraCanais().first;
      expect(m.canais, 2);
      expect(e, hasLength(150));
      expect(e[10], closeTo(0.5, 0.001));
      expect(e[60], closeTo(0.75, 0.001));
      expect(e[120], closeTo(0.25, 0.001));
      final alto = mixar([for (var i = 0; i < 4; i++) (pcm: um, delayMs: 0, volume: 1, velocidade: 1)], 100);
      expect(pico(alto.paraCanais()), closeTo(0.98, 0.001));
    });
  });

  group('detecção de BPM', () {
    for (final bpm in [80, 100, 128, 160]) {
      test('$bpm', () {
        final x = Float32List(taxaPadrao * 12);
        final r = math.Random(1);
        for (var b = 0; b * 60 / bpm < 11.9; b++) {
          final em = (b * 60 / bpm * taxaPadrao).round();
          for (var i = 0; i < 3000 && em + i < x.length; i++) {
            x[em + i] = (r.nextDouble() * 2 - 1) * 0.6 * math.exp(-i / 600);
          }
        }
        expect(detectarBpm(Pcm.deCanais([x])), closeTo(bpm, 1));
      });
    }
    test('silêncio e áudio curto não têm BPM', () {
      expect(detectarBpm(Pcm(Int16List(taxaPadrao * 10), 1)), isNull);
      expect(detectarBpm(Pcm(Int16List(1000), 1)), isNull);
    });
  });
}
