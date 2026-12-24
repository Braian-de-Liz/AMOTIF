import 'dart:convert';

/// Data curta em pt-BR (dd/mm/aaaa), no fuso de quem usa.
String dataCurta(String? iso) {
  final d = iso == null ? null : DateTime.tryParse(iso)?.toLocal();
  if (d == null) return '';
  String dois(int n) => n.toString().padLeft(2, '0');
  return '${dois(d.day)}/${dois(d.month)}/${d.year}';
}

String dataHora(String? iso) {
  final d = iso == null ? null : DateTime.tryParse(iso)?.toLocal();
  if (d == null) return '';
  String dois(int n) => n.toString().padLeft(2, '0');
  return '${dataCurta(iso)} ${dois(d.hour)}:${dois(d.minute)}';
}

String tempoAtras(String? iso, {DateTime? agora}) {
  final d = iso == null ? null : DateTime.tryParse(iso);
  if (d == null) return '';
  final dif = (agora ?? DateTime.now()).difference(d);
  if (dif.inMinutes < 1) return 'agora';
  if (dif.inHours < 1) return '${dif.inMinutes}min';
  if (dif.inDays < 1) return '${dif.inHours}h';
  return '${dif.inDays}d';
}

const _acentos = 'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ';
const _semAcento = 'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN';

/// Nome de arquivo simples: sem acentos e com `_` no lugar de espaços e símbolos.
String nomeDeArquivo(String texto, {String padrao = 'audio'}) {
  final saida = StringBuffer();
  for (final r in texto.trim().runes) {
    final c = String.fromCharCode(r);
    final i = _acentos.indexOf(c);
    saida.write(i >= 0 ? _semAcento[i] : c);
  }
  final limpo = saida.toString().replaceAll(RegExp(r'[^A-Za-z0-9._-]+'), '_').replaceAll(RegExp(r'^_+|_+$'), '');
  return limpo.isEmpty ? padrao : limpo;
}

/// Bytes de uma imagem em data URL (`data:image/...;base64,...`), ou null se não for uma.
List<int>? bytesDeDataUrl(String url) {
  final i = url.indexOf(';base64,');
  if (!url.startsWith('data:') || i < 0) return null;
  try {
    return base64Decode(url.substring(i + 8));
  } on FormatException {
    return null;
  }
}
