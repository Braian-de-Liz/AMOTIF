/// Validações dos formulários, com as mesmas mensagens do frontend web.
/// Cada função devolve a mensagem de erro, ou null se o valor serve.
library;

final _email = RegExp(r"^[A-Za-z0-9_+\-']+(\.[A-Za-z0-9_+\-']+)*@([A-Za-z0-9]([A-Za-z0-9\-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$");

String? validarEmail(String v) => _email.hasMatch(v) ? null : 'Email inválido';

String? validarSenha(String v, {String nome = 'A senha', int? max}) {
  if (v.length < 8) return '$nome deve ter pelo menos 8 caracteres';
  if (max != null && v.length > max) return '$nome deve ter no máximo $max caracteres';
  return null;
}

String? validarNome(String v) {
  if (v.length < 6) return 'Nome deve ter pelo menos 6 caracteres';
  if (v.length > 87) return 'Nome deve ter no máximo 87 caracteres';
  return null;
}

String apenasDigitos(String v) => v.replaceAll(RegExp(r'\D'), '');

String? validarCpf(String v) {
  final d = apenasDigitos(v).split('').map(int.parse).toList();
  if (d.length != 11 || d.toSet().length == 1) return 'CPF inválido';
  for (final n in [9, 10]) {
    var soma = 0;
    for (var i = 0; i < n; i++) {
      soma += d[i] * (n + 1 - i);
    }
    if ((soma * 10) % 11 % 10 != d[n]) return 'CPF inválido';
  }
  return null;
}

String mascararCpf(String v) {
  final d = apenasDigitos(v);
  final n = d.length > 11 ? 11 : d.length;
  final saida = StringBuffer();
  for (var i = 0; i < n; i++) {
    if (i == 3 || i == 6) saida.write('.');
    if (i == 9) saida.write('-');
    saida.write(d[i]);
  }
  return saida.toString();
}

String? validarTitulo(String v) => v.trim().length < 2 ? 'Título deve ter pelo menos 2 caracteres' : null;

String? validarBpm(String v) {
  final n = num.tryParse(v.trim());
  if (n == null || n != n.roundToDouble()) return 'BPM deve ser um número inteiro';
  if (n < 40) return 'BPM mínimo 40';
  if (n > 300) return 'BPM máximo 300';
  return null;
}

String? validarTrilha(String v) =>
    v.trim().length < 3 ? 'Nome da trilha deve ter pelo menos 3 caracteres' : null;
String? validarInstrumento(String v) =>
    v.trim().length < 2 ? 'Instrumento deve ter pelo menos 2 caracteres' : null;
String? validarTag(String v) => v.length > 50 ? 'Tag deve ter no máximo 50 caracteres' : null;

String? validarInstrumentos(List<String> v) {
  if (v.isEmpty) return 'Adicione pelo menos um instrumento';
  if (v.length > 10) return 'Máximo 10 instrumentos';
  return null;
}

String? validarCargo(String v) {
  final t = v.trim();
  if (t.length > 30) return 'A função pode ter no máximo 30 caracteres';
  if (t.length == 1) return 'A função precisa de ao menos 2 caracteres';
  return null;
}

String? validarSugestao(String titulo, String descricao) => juntarErros([
      if (titulo.length < 3) 'Título deve ter pelo menos 3 caracteres',
      if (titulo.length > 100) 'Título deve ter no máximo 100 caracteres',
      if (descricao.isEmpty) 'Descrição é obrigatória',
      if (descricao.length > 2000) 'Descrição deve ter no máximo 2000 caracteres',
    ]);

/// Junta várias mensagens numa só; null se não houver nenhuma.
String? juntarErros(Iterable<String?> erros) {
  final lista = erros.nonNulls.toList();
  return lista.isEmpty ? null : lista.join('. ');
}

const _prefixosSeguros = ['/convite/', '/studio/', '/usuario/', '/usuario', '/favoritos', '/convites', '/novo-studio'];

/// Destino depois do login: só rotas internas conhecidas, para um link malicioso não levar a outro lugar.
String destinoSeguro(String? de) {
  if (de == null || !de.startsWith('/') || de.startsWith('//')) return '/home';
  if (de == '/convite' || de == '/convite/') return '/home';
  final ok = _prefixosSeguros.any((p) => p.endsWith('/') ? de.startsWith(p) : de == p || de.startsWith('$p?'));
  return ok ? de : '/home';
}
