import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:http_parser/http_parser.dart';

import 'api_plataforma_io.dart' if (dart.library.js_interop) 'api_plataforma_web.dart';
import 'config.dart';

typedef Json = Map<String, dynamic>;

/// Erro já com a mensagem pronta para mostrar (a API responde `{mensagem}`).
class ApiErro implements Exception {
  const ApiErro(this.mensagem, {this.status});

  final String mensagem;

  /// Código HTTP, ou null quando nem houve resposta (sem rede).
  final int? status;

  bool get semConexao => status == null;

  @override
  String toString() => mensagem;
}

/// Mensagem amigável para qualquer erro; `semRede` substitui o texto quando não houve resposta.
String mensagemDeErro(Object erro, {String? padrao, String? semRede}) {
  if (erro is ApiErro) return erro.semConexao && semRede != null ? semRede : erro.mensagem;
  if (erro is FormatException) return erro.message;
  return padrao ?? 'Algo deu errado. Tente novamente.';
}

/// Cliente da API. A sessão vive em cookies httpOnly: no navegador quem os guarda é ele próprio;
/// nas demais plataformas, um cookie jar persistente.
class Api {
  Api({Dio? dio})
      : dio = dio ??
            Dio(BaseOptions(
              connectTimeout: const Duration(seconds: 30),
              // Status de erro viram ApiErro aqui embaixo, com a mensagem do servidor.
              validateStatus: (_) => true,
            ));

  final Dio dio;

  /// Chamado quando a sessão acabou de vez (o refresh também falhou).
  VoidCallback? aoExpirar;

  Future<bool>? _renovacao;

  Future<void> iniciar() => prepararSessao(dio);

  Future<Json> get(String caminho, {Map<String, String>? query, CancelToken? cancelar}) =>
      _enviar('GET', caminho, query: query, cancelar: cancelar);
  Future<Json> post(String caminho, [Object? corpo]) => _enviar('POST', caminho, corpo: corpo);
  Future<Json> put(String caminho, Object corpo) => _enviar('PUT', caminho, corpo: corpo);
  Future<Json> patch(String caminho, [Object? corpo]) => _enviar('PATCH', caminho, corpo: corpo);
  Future<Json> delete(String caminho, [Object? corpo]) => _enviar('DELETE', caminho, corpo: corpo);

  /// Requisição que não depende de sessão (login, cadastro): um 401 aqui é "credencial inválida".
  Future<Json> publico(String metodo, String caminho, [Object? corpo]) =>
      _enviar(metodo, caminho, corpo: corpo, renovar: false);

  Future<Json> _enviar(
    String metodo,
    String caminho, {
    Object? corpo,
    Map<String, String>? query,
    CancelToken? cancelar,
    bool renovar = true,
    ProgressCallback? progresso,
  }) async {
    Future<Response<dynamic>> requisitar() => dio.request<dynamic>(
          '${Config.apiUrl}$caminho',
          data: corpo is FormData Function() ? corpo() : corpo,
          queryParameters: query,
          cancelToken: cancelar,
          onSendProgress: progresso,
          options: Options(
            method: metodo,
            // Só declara JSON quando há corpo: o Fastify recusa Content-Type JSON com corpo vazio.
            contentType: corpo is Json ? Headers.jsonContentType : null,
          ),
        );

    try {
      var resposta = await requisitar();
      if (resposta.statusCode == 401 && renovar) {
        if (!await _renovarSessao()) {
          aoExpirar?.call();
          throw const ApiErro('Sessão expirada', status: 401);
        }
        resposta = await requisitar();
      }
      return _ler(resposta);
    } on DioException catch (e) {
      if (e.type == DioExceptionType.cancel) rethrow;
      throw const ApiErro('Erro de conexão com o servidor.');
    }
  }

  Json _ler(Response<dynamic> resposta) {
    final status = resposta.statusCode ?? 0;
    final dados = resposta.data;
    if (status >= 200 && status < 300) return dados is Json ? dados : const {};
    final mensagem = dados is Json ? dados['mensagem'] : null;
    throw ApiErro(mensagem is String && mensagem.isNotEmpty ? mensagem : 'Erro $status', status: status);
  }

  /// Uma renovação por vez: requisições simultâneas com 401 esperam a mesma.
  Future<bool> _renovarSessao() => _renovacao ??= () async {
        try {
          final r = await dio.post<dynamic>('${Config.apiUrl}/usuario/refresh');
          if (r.statusCode == 409) {
            // Outra aba ou requisição já renovou: basta esperar o cookie novo chegar.
            await Future<void>.delayed(const Duration(milliseconds: 300));
            return true;
          }
          return (r.statusCode ?? 500) < 300;
        } on DioException {
          return false;
        } finally {
          _renovacao = null;
        }
      }();

  // ---------- upload de áudio ----------

  static const maxUpload = 40 * 1024 * 1024;

  static String? erroDeTamanho(int bytes) {
    if (bytes <= maxUpload) return null;
    final mb = (bytes / (1024 * 1024)).toStringAsFixed(1).replaceAll('.', ',');
    return 'Arquivo muito grande: ${mb}MB. O máximo permitido é 40MB.';
  }

  /// Envia o áudio e devolve a URL. Acima do limite, recusa sem fazer requisição.
  Future<String> enviarAudio(Uint8List bytes, String nome, {void Function(double)? progresso}) async {
    final erro = erroDeTamanho(bytes.length);
    if (erro != null) throw ApiErro(erro, status: 413);

    // O FormData só pode ser lido uma vez; a função recria o corpo se for preciso repetir após o refresh.
    FormData corpo() => FormData.fromMap({
          'audio': MultipartFile.fromBytes(bytes, filename: nome, contentType: MediaType.parse(mimeDeAudio(nome))),
        });
    final r = await _enviar('POST', '/upload',
        corpo: corpo, progresso: (feito, total) => progresso?.call(total > 0 ? feito / total : 0));
    return r['fileUrl'] as String;
  }

  /// Baixa um arquivo público (URL assinada), sem mandar os cookies da sessão.
  Future<Uint8List> baixar(String url) async {
    try {
      final r = await Dio().get<List<int>>(url, options: Options(responseType: ResponseType.bytes));
      return Uint8List.fromList(r.data!);
    } on DioException catch (e) {
      final status = e.response?.statusCode;
      throw ApiErro(status == null ? 'Falha de rede ao baixar áudio' : 'Falha ao baixar áudio ($status)',
          status: status);
    }
  }
}

String mimeDeAudio(String nome) => switch (nome.split('.').last.toLowerCase()) {
      'mp3' => 'audio/mpeg',
      'ogg' || 'oga' || 'opus' => 'audio/ogg',
      'flac' => 'audio/flac',
      'aac' => 'audio/aac',
      'm4a' || 'mp4' => 'audio/mp4',
      _ => 'audio/wav',
    };
