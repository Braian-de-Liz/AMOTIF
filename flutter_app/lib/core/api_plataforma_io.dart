import 'package:cookie_jar/cookie_jar.dart';
import 'package:dio/dio.dart';
import 'package:dio_cookie_manager/dio_cookie_manager.dart';
import 'package:path_provider/path_provider.dart';

/// Fora do navegador, os cookies da sessão ficam na pasta privada do app.
Future<void> prepararSessao(Dio dio) async {
  final pasta = await getApplicationSupportDirectory();
  final jar = PersistCookieJar(storage: FileStorage('${pasta.path}/cookies/'));
  dio.interceptors.add(CookieManager(jar));
}
