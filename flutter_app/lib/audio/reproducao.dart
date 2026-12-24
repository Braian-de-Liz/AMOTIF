/// Matemática pura da reprodução multifaixa. Posições e durações em segundos,
/// na linha do tempo global do projeto.
library;

import 'dart:math' as math;

/// Menor trecho que vale como loop; abaixo disso o arrasto é tratado como clique.
const minLoopSegundos = 0.1;

typedef Trecho = ({double inicio, double fim});

double _finito(double v, [double padrao = 0]) => v.isFinite ? v : padrao;

/// Delay em segundos; negativos ou inválidos contam como 0.
double segundosDeDelay(num delayMs) => math.max(0, _finito(delayMs.toDouble())) / 1000;

/// Como uma faixa entra quando a reprodução começa em certa posição.
sealed class Entrada {
  const Entrada();
}

/// Já dentro do áudio, `offset` segundos depois do início da faixa.
class EntraAgora extends Entrada {
  const EntraAgora(this.offset);
  final double offset;
}

/// O delay ainda não chegou: entra daqui a `espera` segundos.
class EntraDepois extends Entrada {
  const EntraDepois(this.espera);
  final double espera;
}

/// A faixa já terminou antes dessa posição.
class JaTerminou extends Entrada {
  const JaTerminou();
}

Entrada planejarEntrada(double posicao, double delay, double duracao) {
  final pos = math.max(0.0, _finito(posicao));
  final d = math.max(0.0, _finito(delay));
  if (pos < d) return EntraDepois(d - pos);
  final offset = pos - d;
  return offset >= duracao ? const JaTerminou() : EntraAgora(offset);
}

double limitarPosicao(double posicao, double total) => math.min(math.max(0, _finito(posicao)), math.max(0, total));

/// Ordena as pontas e limita ao projeto; null se ficar curto demais para ser loop.
Trecho? normalizarLoop(double a, double b, double total) {
  final inicio = limitarPosicao(math.min(a, b), total);
  final fim = limitarPosicao(math.max(a, b), total);
  return fim - inicio >= minLoopSegundos ? (inicio: inicio, fim: fim) : null;
}

/// m:ss
String formatarRelogio(double segundos) {
  final total = math.max(0, _finito(segundos).floor());
  return '${total ~/ 60}:${(total % 60).toString().padLeft(2, '0')}';
}

/// m:ss.cc (centésimos, o bastante para um corte preciso).
String formatarPreciso(double segundos) {
  final c = (math.max(0.0, _finito(segundos)) * 100).round();
  return '${c ~/ 6000}:${(c % 6000 ~/ 100).toString().padLeft(2, '0')}.${(c % 100).toString().padLeft(2, '0')}';
}

final _tempo = RegExp(r'^(?:(\d+):)?(\d+(?:\.\d+)?)$');

/// "1:23,45", "1:23.45", "83.5" ou "83" em segundos; null se não der para entender.
double? lerTempo(String texto) {
  final m = _tempo.firstMatch(texto.trim().replaceFirst(',', '.'));
  if (m == null) return null;
  return double.parse(m[1] ?? '0') * 60 + double.parse(m[2]!);
}

// ---------- andamento por camada ----------

const minVelocidade = 0.75;
const maxVelocidade = 1.4;

/// Velocidade que leva a camada do BPM em que foi gravada ao BPM do projeto (> 1 acelera).
/// Metade e dobro contam como o mesmo tempo (70 → 140 = 1).
double velocidadeDaCamada(int bpmProjeto, int? bpmCamada) {
  if (bpmCamada == null || bpmCamada <= 0 || bpmProjeto <= 0) return 1;
  var r = bpmProjeto / bpmCamada;
  while (r > math.sqrt2) {
    r /= 2;
  }
  while (r < math.sqrt1_2) {
    r *= 2;
  }
  return (r - 1).abs() < 1e-6 ? 1 : r.clamp(minVelocidade, maxVelocidade);
}

/// BPM a salvar para que a camada toque nessa velocidade; null = sem ajuste.
int? bpmParaVelocidade(int bpmProjeto, double velocidade) =>
    (velocidade - 1).abs() < 1e-6 ? null : (bpmProjeto / velocidade).round().clamp(20, 300);
