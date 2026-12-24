/// Operações de edição e mixagem sobre canais Float32. Puras: rodam em isolate e em teste.
library;

import 'dart:math' as math;
import 'dart:typed_data';

import 'pcm.dart';
import 'reproducao.dart';

/// Menor trecho que o editor aceita selecionar, em segundos.
const minSelecaoSegundos = 0.05;

/// Fusão entre o que sobra antes e depois de um trecho removido, para não estalar no corte.
const _fusaoSegundos = 0.01;

Trecho limitarSelecao(double inicio, double fim, double duracao) {
  final total = math.max(0.0, duracao);
  final minimo = math.min(minSelecaoSegundos, total);
  var a = inicio.clamp(0.0, total);
  var b = fim.clamp(0.0, total);
  if (a > b) (a, b) = (b, a);
  if (b - a < minimo) {
    if (a + minimo <= total) {
      b = a + minimo;
    } else {
      a = math.max(0, b - minimo);
    }
  }
  return (inicio: a, fim: b);
}

int _quadro(double segundos, int taxa, int max) => (segundos * taxa).floor().clamp(0, max);

/// Mantém só `[inicio, fim)`.
Canais recortar(Canais canais, int taxa, double inicio, double fim) => [
      for (final d in canais)
        d.sublist(_quadro(inicio, taxa, d.length),
            math.max(_quadro(inicio, taxa, d.length), _quadro(fim, taxa, d.length))),
    ];

/// Apaga `[inicio, fim)` e junta as pontas com um crossfade curto.
Canais removerTrecho(Canais canais, int taxa, double inicio, double fim) => [
      for (final d in canais)
        () {
          final de = _quadro(inicio, taxa, d.length);
          final ate = math.max(de, _quadro(fim, taxa, d.length));
          if (de == ate) return Float32List.fromList(d);
          final cauda = d.length - ate;
          final fusao = [(_fusaoSegundos * taxa).floor(), de, cauda].reduce(math.min);
          final saida = Float32List(de + cauda - fusao)..setRange(0, de, d);
          for (var i = 0; i < fusao; i++) {
            final t = (i + 1) / (fusao + 1);
            final em = de - fusao + i;
            saida[em] = d[em] * (1 - t) + d[ate + i] * t;
          }
          saida.setRange(de, saida.length, d, ate + fusao);
          return saida;
        }(),
    ];

/// Rampa linear de entrada e de saída, no lugar.
void aplicarFades(Canais canais, int taxa, double entrada, double saida) {
  for (final d in canais) {
    final a = _quadro(entrada, taxa, d.length);
    final b = _quadro(saida, taxa, d.length);
    for (var i = 0; i < a; i++) {
      d[i] *= i / a;
    }
    for (var i = 0; i < b; i++) {
      d[d.length - 1 - i] *= i / b;
    }
  }
}

/// Emenda trechos; o que tiver menos canais repete o primeiro.
Canais emendar(List<Canais> partes) {
  final uteis = partes.where((p) => p.isNotEmpty && p.first.isNotEmpty).toList();
  if (uteis.isEmpty) return [Float32List(0)];
  final n = uteis.map((p) => p.length).reduce(math.max);
  final total = uteis.fold(0, (s, p) => s + p.first.length);
  final saida = [for (var c = 0; c < n; c++) Float32List(total)];
  var em = 0;
  for (final p in uteis) {
    for (var c = 0; c < n; c++) {
      saida[c].setAll(em, c < p.length ? p[c] : p.first);
    }
    em += p.first.length;
  }
  return saida;
}

/// Filtro shelf (fórmulas do Audio EQ Cookbook, as mesmas do BiquadFilterNode), no lugar.
void shelf(Canais canais, int taxa, {required double frequencia, required double ganhoDb, required bool graves}) {
  if (ganhoDb == 0) return;
  final a = math.pow(10, ganhoDb / 40).toDouble();
  final w = 2 * math.pi * frequencia / taxa;
  final cos = math.cos(w);
  final alfa = math.sin(w) / 2 * math.sqrt2;
  final r = 2 * math.sqrt(a) * alfa;
  // O shelf de agudos é o de graves com o sinal do cosseno trocado.
  final s = graves ? 1.0 : -1.0;
  final b0 = a * ((a + 1) - s * (a - 1) * cos + r);
  final b1 = s * 2 * a * ((a - 1) - s * (a + 1) * cos);
  final b2 = a * ((a + 1) - s * (a - 1) * cos - r);
  final a0 = (a + 1) + s * (a - 1) * cos + r;
  final a1 = s * -2 * ((a - 1) + s * (a + 1) * cos);
  final a2 = (a + 1) + s * (a - 1) * cos - r;

  for (final d in canais) {
    double x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (var i = 0; i < d.length; i++) {
      final x = d[i];
      final y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      d[i] = y;
    }
  }
}

/// Redução de ruído simples (gate): abaixa o que fica abaixo do limiar, com transição suave.
void portaoDeRuido(Canais canais, int taxa, double intensidade) {
  if (intensidade <= 0) return;
  final limiar = intensidade / 100 * 0.1;
  final piso = 1 - intensidade / 100;
  final suave = 1 - math.exp(-1 / (taxa * 0.005));
  final queda = math.exp(-1 / (taxa * 0.05));
  for (final d in canais) {
    var envelope = 0.0, ganho = 1.0;
    for (var i = 0; i < d.length; i++) {
      final v = d[i].abs();
      envelope = v > envelope ? v : envelope * queda;
      ganho += ((envelope < limiar ? piso : 1.0) - ganho) * suave;
      d[i] *= ganho;
    }
  }
}

double pico(Canais canais) {
  var p = 0.0;
  for (final d in canais) {
    for (final v in d) {
      final a = v.abs();
      if (a > p) p = a;
    }
  }
  return p;
}

void _ganho(Canais canais, double g) {
  if (g == 1) return;
  for (final d in canais) {
    for (var i = 0; i < d.length; i++) {
      d[i] *= g;
    }
  }
}

/// Se a soma passou de 1.0, reduz tudo por igual, em vez de distorcer.
void evitarEstouro(Canais canais) {
  final p = pico(canais);
  if (p > 1) _ganho(canais, 0.98 / p);
}

/// Tudo o que o editor aplica ao confirmar.
class AjustesEdicao {
  const AjustesEdicao({
    required this.selecao,
    this.remover = false,
    this.fadeIn = 0,
    this.fadeOut = 0,
    this.volume = 1,
    this.graves = 0,
    this.agudos = 0,
    this.ruido = 0,
  });

  final Trecho selecao;

  /// true = apaga a seleção; false = fica só com ela.
  final bool remover;
  final double fadeIn;
  final double fadeOut;
  final double volume;
  final double graves;
  final double agudos;
  final double ruido;
}

Pcm renderizarEdicao(Pcm origem, AjustesEdicao a, {Pcm? extensao}) {
  final taxa = origem.taxa;
  final canais = origem.paraCanais();
  var trecho = (a.remover ? removerTrecho : recortar)(canais, taxa, a.selecao.inicio, a.selecao.fim);
  if (extensao != null) trecho = emendar([trecho, extensao.paraCanais()]);
  _ganho(trecho, a.volume);
  shelf(trecho, taxa, frequencia: 80, ganhoDb: a.graves, graves: true);
  shelf(trecho, taxa, frequencia: 6000, ganhoDb: a.agudos, graves: false);
  portaoDeRuido(trecho, taxa, a.ruido);
  aplicarFades(trecho, taxa, a.fadeIn, a.fadeOut);
  evitarEstouro(trecho);
  return Pcm.deCanais(trecho, taxa);
}

/// Muda a duração sem mudar a afinação (WSOLA): junta janelas curtas nos pontos em que a onda
/// melhor se encaixa. Os canais usam o mesmo deslocamento, para não estragar a imagem estéreo.
Canais esticar(Canais canais, int taxa, double velocidade) {
  if ((velocidade - 1).abs() < 1e-6 || canais.isEmpty || canais.first.isEmpty) return canais;
  final n = canais.first.length;
  final saidaN = (n / velocidade).ceil();
  final janela = (taxa * 0.06).round() & ~1;
  final salto = janela ~/ 2;
  final busca = (taxa * 0.012).round();
  final hann = Float32List(janela);
  for (var i = 0; i < janela; i++) {
    hann[i] = 0.5 - 0.5 * math.cos(2 * math.pi * i / janela);
  }

  final mono = canais.length == 1 ? canais.first : Float32List(n);
  if (canais.length > 1) {
    for (final c in canais) {
      for (var i = 0; i < n; i++) {
        mono[i] += c[i] / canais.length;
      }
    }
  }

  // Semelhança entre o que viria naturalmente depois da última janela e o candidato.
  double semelhanca(int natural, int candidato, int passo) {
    double produto = 0, energia = 1e-9;
    for (var i = 0; i < salto; i += passo) {
      final x = natural + i, y = candidato + i;
      if (x >= n || y >= n || y < 0) break;
      produto += mono[x] * mono[y];
      energia += mono[y] * mono[y];
    }
    return produto / math.sqrt(energia);
  }

  final saida = [for (final _ in canais) Float32List(saidaN + janela)];
  var anterior = 0;
  for (var k = 0; k * salto < saidaN; k++) {
    final destino = k * salto;
    final ideal = (destino * velocidade).round();
    var origem = ideal;
    if (k > 0) {
      final natural = anterior + salto;
      var melhor = double.negativeInfinity;
      for (var d = -busca; d <= busca; d += 8) {
        final s = semelhanca(natural, ideal + d, 8);
        if (s > melhor) {
          melhor = s;
          origem = ideal + d;
        }
      }
      final centro = origem;
      melhor = double.negativeInfinity;
      for (var d = -8; d <= 8; d++) {
        final s = semelhanca(natural, centro + d, 2);
        if (s > melhor) {
          melhor = s;
          origem = centro + d;
        }
      }
    }
    anterior = origem;
    for (var c = 0; c < canais.length; c++) {
      final de = canais[c], para = saida[c];
      for (var i = 0; i < janela; i++) {
        final o = origem + i;
        if (o < 0) continue;
        if (o >= n) break;
        // Na primeira janela não há com o que cruzar: a metade inicial entra inteira.
        para[destino + i] += de[o] * (k == 0 && i < salto ? 1 : hann[i]);
      }
    }
  }
  return [for (final d in saida) Float32List.sublistView(d, 0, saidaN)];
}

typedef FaixaMix = ({Pcm pcm, double delayMs, double volume, double velocidade});

/// Soma as faixas em estéreo, respeitando delay, volume e velocidade de cada uma.
Pcm mixar(List<FaixaMix> faixas, [int taxa = taxaPadrao]) {
  if (faixas.isEmpty) throw const FormatException('Nenhuma faixa para exportar.');
  final prontas = [
    for (final f in faixas)
      (
        canais: esticar(f.pcm.paraCanais(), taxa, f.velocidade),
        inicio: (segundosDeDelay(f.delayMs) * taxa).round(),
        volume: f.volume.isFinite ? f.volume : 1.0,
      )
  ];
  final total = prontas.map((p) => p.inicio + p.canais.first.length).reduce(math.max);
  final mix = [Float32List(total), Float32List(total)];
  for (final p in prontas) {
    for (var c = 0; c < 2; c++) {
      final de = p.canais[math.min(c, p.canais.length - 1)];
      final para = mix[c];
      for (var i = 0; i < de.length; i++) {
        para[p.inicio + i] += de[i] * p.volume;
      }
    }
  }
  evitarEstouro(mix);
  return Pcm.deCanais(mix, taxa);
}

/// Estima o andamento pela periodicidade dos ataques (autocorrelação do fluxo de energia).
/// Devolve null se o áudio for curto demais ou sem pulso claro.
int? detectarBpm(Pcm pcm, {int min = 40, int max = 300}) {
  const passo = 512;
  final mono = pcm.paraMono().dados;
  final fps = pcm.taxa / passo;
  final n = math.min(mono.length ~/ passo, (fps * 90).round());
  if (n < fps * 4) return null;

  final ataques = Float64List(n);
  var anterior = 0.0;
  for (var q = 0; q < n; q++) {
    var soma = 0.0;
    // Diferença entre vizinhos realça os ataques e tira o peso do grave contínuo.
    for (var i = q * passo + 1; i < (q + 1) * passo; i++) {
      final d = (mono[i] - mono[i - 1]) / 32768;
      soma += d * d;
    }
    final e = math.log(1 + 1000 * soma);
    ataques[q] = math.max(0, e - anterior);
    anterior = e;
  }
  final media = ataques.reduce((a, b) => a + b) / n;
  for (var i = 0; i < n; i++) {
    ataques[i] -= media;
  }

  double correlacao(double atraso) {
    final l = atraso.floor();
    final f = atraso - l;
    var s = 0.0;
    for (var i = 0; i + l + 1 < n; i++) {
      s += ataques[i] * (ataques[i + l] * (1 - f) + ataques[i + l + 1] * f);
    }
    return s / (n - l);
  }

  final energia = correlacao(0);
  if (energia <= 1e-9) return null;
  var melhor = 0.0;
  int? bpm;
  for (var b = min; b <= max; b++) {
    final atraso = fps * 60 / b;
    if (atraso * 4 >= n) continue;
    // Somar os múltiplos do período firma o pulso; o peso prefere andamentos perto de 120.
    final s = correlacao(atraso) + 0.5 * correlacao(atraso * 2) + 0.25 * correlacao(atraso * 4);
    final oitavas = math.log(b / 120) / math.ln2;
    final nota = s * math.exp(-0.5 * oitavas * oitavas);
    if (nota > melhor) {
      melhor = nota;
      bpm = b;
    }
  }
  return melhor / energia < 0.08 ? null : bpm;
}
