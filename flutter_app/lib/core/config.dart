import 'package:flutter/foundation.dart';

/// Endereços da API e do site. Ajuste na compilação:
/// `flutter run --dart-define=API_URL=https://minha-api/api --dart-define=WEB_URL=https://meu-site`.
abstract final class Config {
  static const _api = String.fromEnvironment('API_URL');
  static const _web = String.fromEnvironment('WEB_URL', defaultValue: 'https://amotif.onrender.com');

  static String get apiUrl {
    if (_api.isNotEmpty) return _api;
    // No emulador Android, "localhost" é o próprio emulador; 10.0.2.2 é a máquina de quem desenvolve.
    final android = !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
    return 'http://${android ? '10.0.2.2' : 'localhost'}:3333/api';
  }

  /// Origem usada nos links de convite, que precisam abrir também para quem não tem o app.
  static String get webUrl => kIsWeb ? Uri.base.origin : _web;
}
