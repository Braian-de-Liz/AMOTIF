import 'package:dio/browser.dart';
import 'package:dio/dio.dart';

/// No navegador, os cookies httpOnly são dele; só é preciso pedir que os envie.
Future<void> prepararSessao(Dio dio) async {
  dio.httpClientAdapter = BrowserHttpClientAdapter(withCredentials: true);
}
