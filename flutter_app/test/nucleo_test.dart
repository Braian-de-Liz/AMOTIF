import 'package:amotif/core/dominio.dart';
import 'package:amotif/core/formato.dart';
import 'package:amotif/core/validacao.dart';
import 'package:amotif/models/modelos.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('CPF: dígitos verificadores e máscara', () {
    expect(validarCpf('529.982.247-25'), isNull);
    expect(validarCpf('529.982.247-24'), isNotNull);
    expect(validarCpf('111.111.111-11'), isNotNull);
    expect(mascararCpf('5299'), '529.9');
    expect(mascararCpf('52998224725999'), '529.982.247-25');
  });

  test('e-mail e senha', () {
    expect(validarEmail('ana.silva+som@exemplo.com.br'), isNull);
    expect(validarEmail('ana@exemplo'), isNotNull);
    expect(validarEmail('a na@exemplo.com'), isNotNull);
    expect(validarSenha('1234567'), isNotNull);
  });

  test('destino depois do login só aceita rotas internas', () {
    expect(destinoSeguro('/convite/abc'), '/convite/abc');
    expect(destinoSeguro('/studio/1/gravar'), '/studio/1/gravar');
    expect(destinoSeguro('//malicioso.com'), '/home');
    expect(destinoSeguro('https://malicioso.com'), '/home');
    expect(destinoSeguro('/convite/'), '/home');
    expect(destinoSeguro(null), '/home');
  });

  test('permissões por papel', () {
    expect(podeEnviarCamada('MUSICO'), isTrue);
    expect(podeEnviarCamada('OUVINTE'), isFalse);
    expect(podeAprovarCamada('MUSICO'), isFalse);
    expect(podeComentar('OUVINTE'), isTrue);
    expect(podeComentar(null), isFalse);
  });

  test('nome de arquivo sem acento nem símbolo', () {
    expect(nomeDeArquivo('Canção do Mar / v2'), 'Cancao_do_Mar_v2');
    expect(nomeDeArquivo('🎵', padrao: 'mix'), 'mix');
  });

  test('tempo atrás', () {
    final agora = DateTime.utc(2026, 1, 2, 12);
    expect(tempoAtras('2026-01-02T11:59:40Z', agora: agora), 'agora');
    expect(tempoAtras('2026-01-02T11:15:00Z', agora: agora), '45min');
    expect(tempoAtras('2025-12-30T12:00:00Z', agora: agora), '3d');
  });

  test('destino da notificação', () {
    Notificacao n(String tipo, {String? projeto, String? ator}) => Notificacao.fromJson(
        {'id': '1', 'tipo': tipo, 'lida': false, 'mensagem': 'm', 'projetoId': projeto, 'actorId': ator});
    expect(n('INVITE_RECEIVED', projeto: 'p').destino, '/convites');
    expect(n('NEW_LIKE', projeto: 'p', ator: 'a').destino, '/studio/p');
    expect(n('NEW_FOLLOWER', ator: 'a').destino, '/usuario/a');
    expect(n('OUTRA').destino, isNull);
  });

  test('projeto distingue contagem zero de contagem não informada', () {
    Projeto p([Map<String, Object>? contagem]) =>
        Projeto.fromJson({'id': 'p', 'titulo': 'T', 'bpm': 90, '_count': ?contagem});
    expect((p().resumido, p().informaCurtidas), (true, false)); // projetos de uma pessoa
    final favorito = p({'camadas': 2});
    expect((favorito.resumido, favorito.informaCurtidas, favorito.totalCamadas), (false, false, 2));
    expect(p({'likes': 0}).informaCurtidas, isTrue);
  });
}
