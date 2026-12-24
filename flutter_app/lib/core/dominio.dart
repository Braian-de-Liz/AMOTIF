/// Rótulos e regras do domínio, iguais às do backend (`backend/src/lib/permissoes.ts`).
/// Quem decide é sempre a API; aqui as permissões só escondem botões.
library;

typedef Opcao = ({String valor, String rotulo});

const statusProjeto = <Opcao>[
  (valor: 'IDEIA', rotulo: 'Ideia'),
  (valor: 'EM_GRAVACAO', rotulo: 'Em gravação'),
  (valor: 'EM_MIXAGEM', rotulo: 'Em mixagem'),
  (valor: 'FINALIZADO', rotulo: 'Finalizado'),
];

const papeis = <({String valor, String rotulo, String descricao})>[
  (valor: 'MUSICO', rotulo: 'Músico', descricao: 'Envia camadas'),
  (valor: 'PRODUTOR', rotulo: 'Produtor', descricao: 'Envia e aprova camadas'),
  (valor: 'OUVINTE', rotulo: 'Ouvinte', descricao: 'Só escuta e comenta'),
];

const statusSugestao = <Opcao>[
  (valor: 'ABERTA', rotulo: 'Aberta'),
  (valor: 'EM_ANDAMENTO', rotulo: 'Em Andamento'),
  (valor: 'RESOLVIDA', rotulo: 'Resolvida'),
];

const generos = <Opcao>[
  (valor: 'ROCK', rotulo: 'Rock'),
  (valor: 'POP', rotulo: 'Pop'),
  (valor: 'JAZZ', rotulo: 'Jazz'),
  (valor: 'BLUES', rotulo: 'Blues'),
  (valor: 'FORRO', rotulo: 'Forró'),
  (valor: 'METAL', rotulo: 'Metal'),
  (valor: 'HIP_HOP', rotulo: 'Hip Hop'),
  (valor: 'ELECTRONIC', rotulo: 'Eletrônica'),
  (valor: 'CLASSICAL', rotulo: 'Clássica'),
  (valor: 'LO_FI', rotulo: 'Lo-Fi'),
  (valor: 'INDIE', rotulo: 'Indie'),
  (valor: 'SERTANEJO', rotulo: 'Sertanejo'),
  (valor: 'SAMBA', rotulo: 'Samba'),
  (valor: 'MPB', rotulo: 'MPB'),
  (valor: 'COUNTRY', rotulo: 'Country'),
  (valor: 'FUNK', rotulo: 'Funk'),
  (valor: 'SOUNDTRACK', rotulo: 'Trilha Sonora'),
  (valor: 'REGGAE', rotulo: 'Reggae'),
];

const instrumentosFeed = ['Baixo', 'Guitarra', 'Violão', 'Bateria', 'Teclado', 'Vocal', 'Percussão', 'Sopros'];
const instrumentosSugeridos = [...instrumentosFeed, 'Sintetizador', 'Cordas'];

String _rotulo(List<Opcao> opcoes, String? valor, String padrao) =>
    opcoes.where((o) => o.valor == valor).firstOrNull?.rotulo ?? padrao;

String rotuloStatus(String? status) => _rotulo(statusProjeto, status, 'Ideia');
String rotuloGenero(String? genero) =>
    genero == null || genero.isEmpty ? '' : _rotulo(generos, genero, genero.replaceAll('_', ' '));
String rotuloPapel(String? papel) =>
    papel == 'DONO' ? 'Dono' : papeis.where((p) => p.valor == papel).firstOrNull?.rotulo ?? '';

bool podeEnviarCamada(String? papel) => const {'DONO', 'PRODUTOR', 'MUSICO'}.contains(papel);
bool podeAprovarCamada(String? papel) => const {'DONO', 'PRODUTOR'}.contains(papel);
bool podeComentar(String? papel) => const {'DONO', 'PRODUTOR', 'MUSICO', 'OUVINTE'}.contains(papel);
