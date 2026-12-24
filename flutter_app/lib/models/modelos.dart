import '../core/api.dart';

String? _texto(Object? v) => v is String && v.isNotEmpty ? v : null;
int _int(Object? v, [int padrao = 0]) => v is num ? v.round() : padrao;
double _double(Object? v, [double padrao = 0]) => v is num ? v.toDouble() : padrao;

List<T> lista<T>(Object? v, T Function(Json) criar) =>
    v is List ? [for (final item in v) if (item is Json) criar(item)] : [];

/// Pessoa resumida, como vem em autores, colaboradores e seguidores.
class Pessoa {
  const Pessoa({required this.id, required this.nome, this.avatar, this.bio});

  factory Pessoa.fromJson(Json j) =>
      Pessoa(id: _texto(j['id']) ?? '', nome: _texto(j['nome_completo']) ?? '', avatar: _texto(j['avatar_url']), bio: _texto(j['bio']));

  static Pessoa? talvez(Object? j) => j is Json ? Pessoa.fromJson(j) : null;

  final String id;
  final String nome;
  final String? avatar;
  final String? bio;
}

class Usuario {
  const Usuario({
    required this.id,
    required this.nome,
    this.avatar,
    this.bio,
    this.instrumentos = const [],
    this.seguindo = false,
    this.totalSeguidores = 0,
    this.totalSeguindo = 0,
    this.totalProjetos = 0,
  });

  factory Usuario.fromJson(Json j) {
    final c = j['_count'] is Json ? j['_count'] as Json : const <String, dynamic>{};
    return Usuario(
      id: j['id'] as String,
      nome: _texto(j['nome_completo']) ?? '',
      avatar: _texto(j['avatar_url']),
      bio: _texto(j['bio']),
      instrumentos: [for (final i in (j['instrumentos'] as List? ?? const [])) '$i'],
      seguindo: j['isFollowing'] == true,
      totalSeguidores: _int(c['seguidores']),
      totalSeguindo: _int(c['seguindo']),
      totalProjetos: _int(c['projetos']),
    );
  }

  final String id;
  final String nome;
  final String? avatar;
  final String? bio;
  final List<String> instrumentos;
  final bool seguindo;
  final int totalSeguidores;
  final int totalSeguindo;
  final int totalProjetos;

  /// Os campos anuláveis vêm em função para dar para apagá-los (`avatar: () => null`).
  Usuario copiar({String? Function()? avatar, String? Function()? bio, List<String>? instrumentos}) => Usuario(
        id: id,
        nome: nome,
        avatar: avatar == null ? this.avatar : avatar(),
        bio: bio == null ? this.bio : bio(),
        instrumentos: instrumentos ?? this.instrumentos,
        seguindo: seguindo,
        totalSeguidores: totalSeguidores,
        totalSeguindo: totalSeguindo,
        totalProjetos: totalProjetos,
      );
}

class Versao {
  const Versao({required this.id, required this.numero, this.mensagem, this.criadaEm});

  factory Versao.fromJson(Json j) => Versao(
        id: j['id'] as String,
        numero: _int(j['numero'] ?? j['versionNumber'], 1),
        mensagem: _texto(j['mensagem']),
        criadaEm: _texto(j['criadaEm'] ?? j['createdAt']),
      );

  final String id;
  final int numero;
  final String? mensagem;
  final String? criadaEm;
}

class Camada {
  const Camada({
    required this.id,
    required this.nome,
    required this.instrumento,
    required this.audioUrl,
    required this.delayMs,
    required this.volume,
    required this.aprovada,
    this.bpmOriginal,
    this.transposicao = 0,
    this.autor,
    this.versaoAtual,
    this.totalVersoes = 0,
  });

  factory Camada.fromJson(Json j) => Camada(
        id: j['id'] as String,
        nome: _texto(j['nome_trilha'] ?? j['nome']) ?? 'Camada',
        instrumento: _texto(j['instrumento_tag']) ?? '',
        audioUrl: _texto(j['audio_url']) ?? '',
        delayMs: _int(j['delay_offset']),
        volume: _double(j['volume_padrao'], 1).clamp(0, 1).toDouble(),
        bpmOriginal: j['bpm_original'] == null ? null : _int(j['bpm_original']),
        transposicao: _int(j['transposicao_semitons']),
        aprovada: j['esta_aprovada'] == true,
        autor: Pessoa.talvez(j['autor']),
        versaoAtual: j['versaoAtual'] is Json ? Versao.fromJson(j['versaoAtual'] as Json) : null,
        totalVersoes: _int(j['totalVersoes']),
      );

  final String id;
  final String nome;
  final String instrumento;
  final String audioUrl;
  final int delayMs;
  final double volume;

  /// BPM em que a camada foi gravada; null = mesmo do projeto.
  final int? bpmOriginal;
  final int transposicao;
  final bool aprovada;
  final Pessoa? autor;
  final Versao? versaoAtual;
  final int totalVersoes;
}

class Projeto {
  const Projeto({
    required this.id,
    required this.titulo,
    required this.bpm,
    this.genero,
    this.escala,
    this.descricao,
    this.status,
    this.meuPapel,
    this.audioGuia,
    this.autor,
    this.camadas = const [],
    this.curtido = false,
    this.favorito = false,
    this.totalCurtidas = 0,
    this.totalCamadas = 0,
    this.resumido = true,
    this.informaCurtidas = false,
  });

  factory Projeto.fromJson(Json j) {
    final c = j['_count'] is Json ? j['_count'] as Json : const <String, dynamic>{};
    return Projeto(
      id: j['id'] as String,
      titulo: _texto(j['titulo']) ?? 'Sem título',
      bpm: _int(j['bpm'], 120),
      genero: _texto(j['genero']),
      escala: _texto(j['escala']),
      descricao: _texto(j['descricao']),
      status: _texto(j['status']),
      meuPapel: _texto(j['meu_papel']),
      audioGuia: _texto(j['audio_guia']),
      autor: Pessoa.talvez(j['autor']),
      camadas: lista(j['camadas'], Camada.fromJson),
      curtido: j['userHasLiked'] == true,
      favorito: j['userHasFavorited'] == true,
      totalCurtidas: _int(c['likes']),
      totalCamadas: _int(c['camadas']),
      resumido: j['_count'] is! Json,
      informaCurtidas: c.containsKey('likes'),
    );
  }

  final String id;
  final String titulo;
  final int bpm;
  final String? genero;
  final String? escala;
  final String? descricao;
  final String? status;

  /// Papel de quem está vendo; null se não participa do projeto.
  final String? meuPapel;
  final String? audioGuia;
  final Pessoa? autor;
  final List<Camada> camadas;
  final bool curtido;
  final bool favorito;
  final int totalCurtidas;
  final int totalCamadas;

  /// A lista de projetos de uma pessoa vem sem autor, curtidas nem contagens.
  final bool resumido;

  /// Os favoritos vêm sem as curtidas.
  final bool informaCurtidas;
}

class VersaoCamada {
  const VersaoCamada({
    required this.id,
    required this.numero,
    required this.audioUrl,
    required this.nomeTrilha,
    required this.instrumento,
    required this.delayMs,
    required this.volume,
    this.bpmOriginal,
    this.transposicao = 0,
    this.mensagem,
    this.tag,
    this.criadaEm,
    this.autor,
  });

  factory VersaoCamada.fromJson(Json j) => VersaoCamada(
        id: j['id'] as String,
        numero: _int(j['versionNumber'], 1),
        audioUrl: _texto(j['audio_url']) ?? '',
        nomeTrilha: _texto(j['nome_trilha']) ?? '',
        instrumento: _texto(j['instrumento_tag']) ?? '',
        delayMs: _int(j['delay_offset']),
        volume: _double(j['volume_padrao'], 1),
        bpmOriginal: j['bpm_original'] == null ? null : _int(j['bpm_original']),
        transposicao: _int(j['transposicao_semitons']),
        mensagem: _texto(j['mensagem']),
        tag: _texto(j['tag']),
        criadaEm: _texto(j['createdAt']),
        autor: Pessoa.talvez(j['autor']),
      );

  final String id;
  final int numero;
  final String audioUrl;
  final String nomeTrilha;
  final String instrumento;
  final int delayMs;
  final double volume;
  final int? bpmOriginal;
  final int transposicao;
  final String? mensagem;
  final String? tag;
  final String? criadaEm;
  final Pessoa? autor;
}

/// Variação (take alternativo) de uma camada: "branch" na API.
class Variacao {
  const Variacao({
    required this.id,
    required this.nome,
    required this.principal,
    required this.base,
    required this.ponta,
    this.autor,
    this.criadaEm,
  });

  factory Variacao.fromJson(Json j) => Variacao(
        id: j['id'] as String,
        nome: _texto(j['nome']) ?? '',
        principal: j['isMain'] == true,
        base: Versao.fromJson(j['baseVersion'] as Json),
        ponta: Versao.fromJson(j['headVersion'] as Json),
        autor: Pessoa.talvez(j['createdBy']),
        criadaEm: _texto(j['createdAt']),
      );

  final String id;
  final String nome;
  final bool principal;
  final Versao base;
  final Versao ponta;
  final Pessoa? autor;
  final String? criadaEm;
}

class Comentario {
  const Comentario({
    required this.id,
    required this.segundos,
    required this.texto,
    required this.resolvido,
    required this.autor,
    required this.criadoEm,
    this.versaoNumero,
  });

  factory Comentario.fromJson(Json j) => Comentario(
        id: j['id'] as String,
        segundos: _double(j['segundos']),
        texto: _texto(j['texto']) ?? '',
        resolvido: j['resolvido'] == true,
        autor: Pessoa.talvez(j['autor']) ?? const Pessoa(id: '', nome: 'Anônimo'),
        criadoEm: _texto(j['createdAt']) ?? '',
        versaoNumero: j['versaoNumero'] == null ? null : _int(j['versaoNumero']),
      );

  final String id;
  final double segundos;
  final String texto;
  final bool resolvido;
  final Pessoa autor;
  final String criadoEm;
  final int? versaoNumero;

  static int porPosicao(Comentario a, Comentario b) {
    final c = a.segundos.compareTo(b.segundos);
    return c != 0 ? c : a.criadoEm.compareTo(b.criadoEm);
  }
}

class Notificacao {
  const Notificacao({
    required this.id,
    required this.tipo,
    required this.lida,
    required this.mensagem,
    this.criadaEm,
    this.atorId,
    this.projetoId,
    this.origem,
  });

  factory Notificacao.fromJson(Json j) => Notificacao(
        id: j['id'] as String,
        tipo: _texto(j['tipo']) ?? '',
        lida: j['lida'] == true,
        mensagem: _texto(j['mensagem']) ?? '',
        criadaEm: _texto(j['createdAt'] ?? j['criado_em']),
        atorId: _texto(j['actorId']),
        projetoId: _texto(j['projetoId']),
        origem: Pessoa.talvez(j['origem']),
      );

  final String id;
  final String tipo;
  final bool lida;
  final String mensagem;
  final String? criadaEm;
  final String? atorId;
  final String? projetoId;
  final Pessoa? origem;

  Notificacao comoLida() => Notificacao(
      id: id, tipo: tipo, lida: true, mensagem: mensagem, criadaEm: criadaEm, atorId: atorId, projetoId: projetoId, origem: origem);

  /// Tela aberta ao tocar na notificação.
  String? get destino {
    if (tipo == 'INVITE_RECEIVED') return '/convites';
    if (projetoId != null) return '/studio/$projetoId';
    if (atorId != null) return '/usuario/$atorId';
    return null;
  }
}

class Convite {
  const Convite({
    required this.id,
    required this.projetoId,
    required this.token,
    required this.cargo,
    this.projetoTitulo,
    this.papel,
    this.remetenteId,
    this.remetenteNome,
    this.mensagem,
    this.expiraEm,
  });

  factory Convite.fromJson(Json j) => Convite(
        id: j['id'] as String,
        projetoId: _texto(j['projetoId']) ?? '',
        token: _texto(j['token_convite']) ?? '',
        cargo: _texto(j['cargo']) ?? '',
        projetoTitulo: _texto(j['projetoTitulo']),
        papel: _texto(j['papel']),
        remetenteId: _texto(j['remetenteId']),
        remetenteNome: _texto(j['remetenteNome']),
        mensagem: _texto(j['mensagem']),
        expiraEm: _texto(j['expira_em']),
      );

  final String id;
  final String projetoId;
  final String token;
  final String cargo;
  final String? projetoTitulo;
  final String? papel;
  final String? remetenteId;
  final String? remetenteNome;
  final String? mensagem;
  final String? expiraEm;
}

class Colaborador {
  const Colaborador({required this.usuario, required this.papel, this.cargo});

  factory Colaborador.fromJson(Json j) => Colaborador(
        usuario: Pessoa.talvez(j['usuario']) ?? const Pessoa(id: '', nome: ''),
        papel: _texto(j['papel']) ?? 'MUSICO',
        cargo: _texto(j['cargo']),
      );

  final Pessoa usuario;
  final String papel;
  final String? cargo;
}

class LinkConvite {
  const LinkConvite(
      {required this.id, required this.token, required this.cargo, required this.usos, required this.maxUsos, this.papel, this.expiraEm});

  factory LinkConvite.fromJson(Json j) => LinkConvite(
        id: j['id'] as String,
        token: _texto(j['token']) ?? '',
        cargo: _texto(j['cargo']) ?? '',
        papel: _texto(j['papel']),
        usos: _int(j['usos']),
        maxUsos: _int(j['max_usos'], 1),
        expiraEm: _texto(j['expira_em']),
      );

  final String id;
  final String token;
  final String cargo;
  final String? papel;
  final int usos;
  final int maxUsos;
  final String? expiraEm;
}

class Recado {
  const Recado({required this.id, required this.conteudo, this.autor, this.criadoEm});

  factory Recado.fromJson(Json j) => Recado(
      id: j['id'] as String,
      conteudo: _texto(j['conteudo']) ?? '',
      autor: Pessoa.talvez(j['autor']),
      criadoEm: _texto(j['criado_em'] ?? j['createdAt']));

  final String id;
  final String conteudo;
  final Pessoa? autor;
  final String? criadoEm;
}

class Sugestao {
  const Sugestao(
      {required this.id, required this.titulo, required this.descricao, required this.status, this.autor, this.criadaEm});

  factory Sugestao.fromJson(Json j) => Sugestao(
      id: j['id'] as String,
      titulo: _texto(j['titulo']) ?? '',
      descricao: _texto(j['descricao']) ?? '',
      status: _texto(j['status']) ?? 'ABERTA',
      autor: Pessoa.talvez(j['autor']),
      criadaEm: _texto(j['criado_em'] ?? j['createdAt']));

  final String id;
  final String titulo;
  final String descricao;
  final String status;
  final Pessoa? autor;
  final String? criadaEm;
}
