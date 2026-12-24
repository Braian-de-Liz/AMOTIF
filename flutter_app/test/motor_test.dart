import 'package:amotif/audio/motor.dart';
import 'package:flutter_test/flutter_test.dart';

class SaidaFalsa implements SaidaAudio {
  @override
  double agora = 100;
  @override
  double get antecedencia => 0;

  final vivas = <Object, Partida>{};
  final volumes = <Object, double>{};

  @override
  Object iniciar(Partida p) {
    final voz = Object();
    vivas[voz] = p;
    volumes[voz] = p.volume;
    return voz;
  }

  @override
  void parar(Object voz) => vivas.remove(voz);
  @override
  void volume(Object voz, double v) => volumes[voz] = v;

  Partida de(String fonte) => vivas.values.singleWhere((p) => p.fonte == fonte);
  bool toca(String fonte) => vivas.values.any((p) => p.fonte == fonte);
}

void main() {
  late SaidaFalsa saida;
  late MotorReproducao motor;

  setUp(() {
    saida = SaidaFalsa();
    motor = MotorReproducao(saida)
      ..registrar('guia', 'guia', 10)
      ..registrar('baixo', 'baixo', 4, delayMs: 3000);
  });
  tearDown(() => motor.dispose());

  test('duração vai até o fim da última faixa', () {
    expect(motor.estado.duracao, 10);
    motor.ajustar('baixo', delayMs: 8000);
    expect(motor.estado.duracao, 12);
  });

  test('todas as faixas partem do mesmo instante; a atrasada espera o delay', () {
    motor.tocar();
    expect(saida.de('guia').em, 100);
    expect(saida.de('baixo').em, 103);
    expect(saida.de('baixo').offset, 0);
  });

  test('seek no meio entra com offset e pula faixa que já terminou', () {
    motor
      ..irPara(5)
      ..tocar();
    expect(saida.de('guia').offset, 5);
    expect(saida.de('baixo').offset, 2);
    motor.irPara(8);
    expect(saida.toca('baixo'), isFalse);
    expect(saida.vivas, hasLength(1));
  });

  test('a posição segue o relógio, e pausar a conserva', () {
    motor.tocar();
    saida.agora += 2.5;
    expect(motor.posicao, 2.5);
    motor.pausar();
    saida.agora += 5;
    expect(motor.posicao, 2.5);
    expect(saida.vivas, isEmpty);
  });

  test('velocidade encurta a faixa e converte o offset para o tempo do arquivo', () {
    motor.ajustar('baixo', velocidade: 1.25);
    motor
      ..irPara(5)
      ..tocar();
    expect(saida.de('baixo').offset, closeTo(2.5, 1e-9));
    motor.irPara(3 + 4 / 1.25 + 0.01);
    expect(saida.toca('baixo'), isFalse);
  });

  test('loop volta ao início, e tocar fora dele começa nele', () {
    motor
      ..definirLoop(2, 4)
      ..irPara(7)
      ..tocar();
    expect(motor.posicao, 2);
    saida.agora += 2.01;
    motor.verificar();
    expect(motor.posicao, 2);
    expect(motor.estado.tocando, isTrue);
  });

  test('no fim, para e volta ao zero', () {
    motor.tocar();
    saida.agora += 10;
    motor.verificar();
    expect(motor.estado.tocando, isFalse);
    expect(motor.posicao, 0);
  });

  test('solo toca só a camada; de novo pausa; tocar volta ao mix na mesma posição', () {
    motor
      ..irPara(4)
      ..tocarSolo('baixo');
    expect(saida.toca('guia'), isFalse);
    saida.agora += 1;
    motor.tocar();
    expect(motor.estado.soloId, isNull);
    expect(saida.de('guia').offset, 5);
    motor
      ..tocarSolo('baixo')
      ..tocarSolo('baixo');
    expect(motor.estado.tocando, isFalse);
  });

  test('volume e mudo valem ao vivo, sem reiniciar a voz', () {
    motor.tocar();
    final voz = saida.vivas.keys.first;
    motor.ajustar('guia', volume: 0.5);
    expect(saida.volumes[voz], 0.5);
    motor.ajustar('guia', mudo: true);
    expect(saida.volumes[voz], 0);
    expect(saida.vivas.containsKey(voz), isTrue);
  });

  test('delay novo reposiciona a faixa durante a reprodução', () {
    motor.tocar();
    saida.agora += 4;
    motor.ajustar('baixo', delayMs: 1000);
    expect(saida.de('baixo').offset, closeTo(3, 1e-9));
  });

  test('faixa que carrega com a reprodução em andamento entra na posição atual', () {
    motor.tocar();
    saida.agora += 2;
    motor.registrar('voz', 'voz', 8);
    expect(saida.de('voz').offset, 2);
    motor
      ..remover('guia')
      ..remover('voz')
      ..remover('baixo');
    expect(motor.estado.tocando, isFalse);
  });
}
