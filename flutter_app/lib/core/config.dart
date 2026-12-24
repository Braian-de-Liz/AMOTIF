/// Endereços da API e do site. Ajuste na compilação:
/// `flutter run --dart-define=API_URL=https://minha-api/api --dart-define=WEB_URL=https://meu-site`.
abstract final class Config {
  /// No emulador, "localhost" é o próprio emulador; 10.0.2.2 é a máquina de quem desenvolve.
  static const apiUrl = String.fromEnvironment('API_URL', defaultValue: 'http://10.0.2.2:3333/api');

  /// Site usado nos links de convite, que precisam abrir também para quem não tem o app.
  static const webUrl = String.fromEnvironment('WEB_URL', defaultValue: 'https://amotif-music.onrender.com');
}
