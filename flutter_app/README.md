# AMOTIF para Android

App Android do AMOTIF, em Flutter. Usa a mesma API do `backend/` e convive com o `frontend/` em
React, que continua igual. Funciona a partir do Android 7.

## Rodar

Precisa do Flutter 3.50 ou mais novo, do SDK do Android e do backend na porta 3333.

```bash
cd flutter_app
flutter pub get
flutter run
```

No emulador, o app já encontra o backend da sua máquina (`10.0.2.2`). Em um celular de verdade,
na mesma rede, informe o IP dela:

```bash
flutter run --dart-define=API_URL=http://192.168.0.10:3333/api
```

## Gerar o APK

```bash
flutter build apk --split-per-abi \
  --dart-define=API_URL=https://sua-api/api \
  --dart-define=WEB_URL=https://seu-site
```

Em release a API precisa ser HTTPS. `WEB_URL` é o site usado nos links de convite.

Sem mais nada, o APK sai assinado com a chave de debug: instala, mas a Play Store não aceita. Para
publicar, crie `android/key.properties` (já ignorado pelo Git):

```properties
storeFile=/caminho/para/chave.jks
storePassword=...
keyAlias=...
keyPassword=...
```

## Testes

```bash
flutter analyze
flutter test    # a primeira vez demora: compila o motor de áudio
```

## Organização

| Pasta | O que tem |
| --- | --- |
| `lib/audio` | Motor multipista, gravação, metrônomo, edição, detecção de BPM, mixagem |
| `lib/core` | API, sessão, tema, validações |
| `lib/estudio` | Estúdio, gravador, editor, criação de projeto e camadas |
| `lib/paginas` | Login, cadastro, feed, perfis, convites, favoritos |
| `lib/widgets` | Componentes compartilhados |

## Diferenças em relação ao site

- O mix sai em M4A ou WAV, no lugar do MP3.
- As gravações são enviadas em WAV, ou em M4A quando passariam de 40 MB.
- Ao gravar, a tela não apaga; se o app sair da tela, a gravação é pausada.
- Links `amotif://convite/TOKEN` abrem o app; links `https` continuam abrindo o site.
