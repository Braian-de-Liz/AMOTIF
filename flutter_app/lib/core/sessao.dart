import 'package:flutter/foundation.dart';

import '../models/modelos.dart';
import 'api.dart';

/// Quem está logado. O roteador escuta esta classe para abrir ou fechar as rotas protegidas.
class Sessao extends ChangeNotifier {
  Sessao(this.api) {
    api.aoExpirar = _encerrar;
  }

  final Api api;
  Usuario? _usuario;

  /// Verdadeiro só na abertura do app, enquanto ainda não se sabe se há sessão.
  var carregando = true;

  Usuario? get usuario => _usuario;
  String get id => _usuario?.id ?? '';

  Future<void> carregar() async {
    try {
      final r = await api.get('/auth/me');
      _usuario = Usuario.fromJson(r['usuario'] as Json);
    } on ApiErro catch (_) {
      // Sem sessão ou sem rede: fica na tela de login.
    } finally {
      carregando = false;
      notifyListeners();
    }
  }

  Future<void> entrar(String email, String senha) async {
    await api.publico('POST', '/usuario/login', {'email': email, 'senha': senha});
    final r = await api.get('/auth/me');
    _usuario = Usuario.fromJson(r['usuario'] as Json);
    notifyListeners();
  }

  void atualizar(Usuario novo) {
    _usuario = novo;
    notifyListeners();
  }

  Future<void> sair() async {
    try {
      await api.publico('POST', '/usuario/logout');
    } on ApiErro catch (_) {
      // Sem rede, a sessão local termina do mesmo jeito.
    }
    _encerrar();
  }

  void _encerrar() {
    if (_usuario == null) return;
    _usuario = null;
    notifyListeners();
  }
}
