# AMOTIF em Flutter

Versão Flutter do frontend, para Android, iOS, web, Linux, macOS e Windows. Usa a mesma API do
`backend/` e convive com o `frontend/` em React, que continua igual.

## Rodar

Precisa do Flutter 3.50 ou mais novo e do backend em `http://localhost:3333`.

```bash
cd flutter_app
flutter pub get

flutter run -d chrome --web-port 5173   # web: a API só aceita esta origem em desenvolvimento
flutter run -d linux                    # ou macos, windows
flutter run                             # celular ou emulador conectado
```

O emulador Android já aponta para a máquina de desenvolvimento (`10.0.2.2`). Para outro endereço,
como em um celular de verdade:

```bash
flutter run --dart-define=API_URL=http://192.168.0.10:3333/api
flutter build apk --dart-define=API_URL=https://sua-api/api --dart-define=WEB_URL=https://seu-site
```

`WEB_URL` é o site usado nos links de convite. Em release, Android e iOS exigem API com HTTPS.
Na web publicada, a origem do site precisa estar em `CORS_ORIGINS` no backend.

No Linux, o app usa `parecord` e `pactl` (PulseAudio) para gravar e `ffmpeg` para abrir
áudios que não sejam WAV de 44,1 kHz.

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

## Diferenças em relação ao site em React

- O mix sai em WAV em todas as plataformas e em M4A no lugar do MP3, onde o sistema tem codificador
  (na web, só WAV).
- As gravações são enviadas em WAV, ou em M4A quando passariam de 40 MB.
- Links `amotif://convite/TOKEN` abrem o app instalado; links `https` continuam abrindo o site.
