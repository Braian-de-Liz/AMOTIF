import 'dart:async';
import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/foundation.dart';
import 'package:image/image.dart' as img;
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/api.dart';
import '../core/dominio.dart';
import '../core/sessao.dart';
import '../core/tema.dart';
import '../core/validacao.dart';
import '../widgets/comuns.dart';
import '../widgets/dialogos.dart';
import '../widgets/pessoas.dart';

class EditorBio extends StatefulWidget {
  const EditorBio({super.key});

  @override
  State<EditorBio> createState() => _EditorBioState();
}

class _EditorBioState extends State<EditorBio> {
  final _bio = TextEditingController();
  var _editando = false;
  var _salvando = false;
  String? _erro;

  @override
  void dispose() {
    _bio.dispose();
    super.dispose();
  }

  Future<void> _salvar() async {
    final sessao = context.read<Sessao>();
    final bio = _bio.text.trim().isEmpty ? null : _bio.text.trim();
    setState(() {
      _salvando = true;
      _erro = null;
    });
    try {
      await sessao.api.patch('/usuario_bio/${sessao.id}', {'bio': bio});
      if (sessao.usuario case final u?) sessao.atualizar(u.copiar(bio: () => bio));
      _editando = false;
    } on ApiErro catch (e) {
      _erro = mensagemDeErro(e, semRede: 'Erro de conexão.');
    }
    if (mounted) setState(() => _salvando = false);
  }

  @override
  Widget build(BuildContext context) {
    final bio = context.select((Sessao s) => s.usuario?.bio);
    if (!_editando) {
      return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(child: Text(bio ?? 'Nenhuma bio ainda.', style: Textos.medio)),
        TextButton(
            onPressed: () => setState(() {
                  _bio.text = bio ?? '';
                  _editando = true;
                }),
            child: const Text('Editar Bio')),
      ]);
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Campo(
          rotulo: 'Bio',
          controle: _bio,
          linhas: 4,
          max: 500,
          dica: 'Conte um pouco sobre você como músico...',
          aoMudar: (_) => setState(() {}),
          margem: const EdgeInsets.only(bottom: 8)),
      if (_erro != null) Aviso(_erro!),
      Row(children: [
        Expanded(child: Text('${_bio.text.length}/500', style: Textos.mono(12))),
        TextButton(onPressed: _salvando ? null : () => setState(() => _editando = false), child: const Text('Cancelar')),
        const SizedBox(width: 6),
        BotaoAcao('Salvar', ocupado: _salvando, textoOcupado: 'Salvando...', aoTocar: _salvar),
      ]),
    ]);
  }
}

class EditorInstrumentos extends StatefulWidget {
  const EditorInstrumentos({super.key});

  @override
  State<EditorInstrumentos> createState() => _EditorInstrumentosState();
}

class _EditorInstrumentosState extends State<EditorInstrumentos> {
  final _novo = TextEditingController();
  var _escolhidos = <String>[];
  var _editando = false;
  var _salvando = false;
  String? _erro;

  @override
  void dispose() {
    _novo.dispose();
    super.dispose();
  }

  bool _tem(String nome) => _escolhidos.any((i) => i.toLowerCase() == nome.toLowerCase());

  /// Acrescenta e devolve a mensagem de erro, se não puder.
  String? _acrescentar(String nome) {
    if (_tem(nome)) return 'Este instrumento já foi adicionado.';
    if (_escolhidos.length >= 10) return 'Máximo de 10 instrumentos.';
    _escolhidos = [..._escolhidos, nome];
    return null;
  }

  void _alternar(String nome) => setState(() {
        if (_tem(nome)) {
          _escolhidos = _escolhidos.where((i) => i.toLowerCase() != nome.toLowerCase()).toList();
          _erro = null;
        } else {
          _erro = _acrescentar(nome);
        }
      });

  void _adicionar() {
    final nome = _novo.text.trim();
    if (nome.isEmpty) return;
    setState(() {
      _erro = _acrescentar(nome);
      if (_erro == null) _novo.clear();
    });
  }

  Future<void> _salvar() async {
    // Quem digitou e foi direto em "Salvar" não perde o que escreveu.
    final pendente = _novo.text.trim();
    _erro = pendente.isNotEmpty && !_tem(pendente) ? _acrescentar(pendente) : null;
    _erro ??= validarInstrumentos(_escolhidos);
    if (_erro != null) return setState(() {});
    final sessao = context.read<Sessao>();
    setState(() => _salvando = true);
    try {
      await sessao.api.patch('/usuario/${sessao.id}/instrumentos', {'instrumentos': _escolhidos});
      if (sessao.usuario case final u?) sessao.atualizar(u.copiar(instrumentos: _escolhidos));
      _novo.clear();
      _editando = false;
      avisar.sucesso('Instrumentos atualizados!');
    } on ApiErro catch (e) {
      _erro = mensagemDeErro(e, semRede: 'Erro de conexão.');
    }
    if (mounted) setState(() => _salvando = false);
  }

  @override
  Widget build(BuildContext context) {
    final atuais = context.select((Sessao s) => s.usuario?.instrumentos) ?? const [];
    if (!_editando) {
      return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Expanded(
            child: atuais.isEmpty
                ? const Text(
                    'Nenhum instrumento cadastrado. Adicione o que você toca para aparecer nas buscas!',
                    style: Textos.medio)
                : Padding(padding: const EdgeInsets.only(top: 6), child: EtiquetasInstrumentos(atuais))),
        TextButton(
            onPressed: () => setState(() {
                  _escolhidos = [...atuais];
                  _erro = null;
                  _editando = true;
                }),
            child: const Text('Editar Instrumentos')),
      ]);
    }
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      const Text('Toque para marcar ou desmarcar:', style: Textos.pequeno),
      const SizedBox(height: 8),
      Wrap(spacing: 6, runSpacing: 6, children: [
        for (final i in {...instrumentosSugeridos, ..._escolhidos.where((e) => !instrumentosSugeridos.any((s) => s.toLowerCase() == e.toLowerCase()))})
          Pilula(i, ativa: _tem(i), icone: _tem(i) ? LucideIcons.x : LucideIcons.plus, aoTocar: () => _alternar(i)),
      ]),
      const SizedBox(height: 12),
      Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
        Expanded(
            child: Campo(
                rotulo: 'Outro instrumento',
                controle: _novo,
                max: 50,
                dica: 'Ex.: Cavaquinho, Violino...',
                aoMudar: (_) => setState(() {}),
                aoEnviar: _adicionar,
                margem: EdgeInsets.zero)),
        const SizedBox(width: 8),
        OutlinedButton(onPressed: _novo.text.trim().isEmpty ? null : _adicionar, child: const Text('Adicionar')),
      ]),
      const SizedBox(height: 12),
      if (_erro != null) Aviso(_erro!),
      Row(children: [
        Expanded(child: Text('${_escolhidos.length}/10 instrumentos', style: Textos.mono(12))),
        TextButton(
            onPressed: _salvando
                ? null
                : () => setState(() {
                      _novo.clear();
                      _editando = false;
                    }),
            child: const Text('Cancelar')),
        const SizedBox(width: 6),
        BotaoAcao('Salvar', ocupado: _salvando, textoOcupado: 'Salvando...', aoTocar: _salvar),
      ]),
    ]);
  }
}

class JanelaTrocarSenha extends StatefulWidget {
  const JanelaTrocarSenha({super.key});

  @override
  State<JanelaTrocarSenha> createState() => _JanelaTrocarSenhaState();
}

class _JanelaTrocarSenhaState extends State<JanelaTrocarSenha> {
  final _atual = TextEditingController();
  final _nova = TextEditingController();
  final _confirma = TextEditingController();
  var _salvando = false;
  String? _erro;

  @override
  void dispose() {
    for (final c in [_atual, _nova, _confirma]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _salvar() async {
    if (_salvando) return;
    final erro = juntarErros([
      validarSenha(_atual.text, nome: 'Senha'),
      validarSenha(_nova.text, nome: 'Nova senha', max: 87),
      if (_nova.text != _confirma.text) 'As senhas não conferem',
    ]);
    if (erro != null) return setState(() => _erro = erro);
    setState(() {
      _salvando = true;
      _erro = null;
    });
    try {
      await context.read<Api>().patch('/forgot/password', {'senha': _atual.text, 'nova_senha': _nova.text});
      avisar.sucesso('Senha alterada com sucesso!');
      if (mounted) Navigator.pop(context);
    } on ApiErro catch (e) {
      if (mounted) {
        setState(() {
          _salvando = false;
          _erro = mensagemDeErro(e, semRede: 'Erro de conexão.');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Janela(
        titulo: 'Trocar Senha',
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (_erro != null) Aviso(_erro!),
          CampoSenha(rotulo: 'Senha Atual', controle: _atual, dica: 'Digite sua senha atual'),
          CampoSenha(rotulo: 'Nova Senha', controle: _nova, nova: true, dica: 'Digite a nova senha'),
          CampoSenha(
              rotulo: 'Confirmar Nova Senha',
              controle: _confirma,
              nova: true,
              dica: 'Confirme a nova senha',
              aoEnviar: _salvar),
          AcoesJanela(
              ocupado: _salvando,
              confirmar: BotaoAcao('Trocar Senha', ocupado: _salvando, textoOcupado: 'Salvando...', aoTocar: _salvar)),
        ]),
      );
}

/// Recorta o quadrado central e reduz para 192 px, em JPEG embutido (data URL).
/// Null se os bytes não forem uma imagem.
String? reduzirAvatar(Uint8List bytes) {
  final original = img.decodeImage(bytes);
  if (original == null) return null;
  final quadrado = img.copyResizeCropSquare(img.bakeOrientation(original), size: 192, interpolation: img.Interpolation.average);
  // JPEG não tem transparência: sem um fundo, o que é transparente sairia preto.
  final fundo = img.Image(width: 192, height: 192)..clear(img.ColorRgb8(255, 255, 255));
  final jpeg = img.encodeJpg(img.compositeImage(fundo, quadrado), quality: 85);
  return 'data:image/jpeg;base64,${base64Encode(jpeg)}';
}

class JanelaAvatar extends StatefulWidget {
  const JanelaAvatar({super.key});

  @override
  State<JanelaAvatar> createState() => _JanelaAvatarState();
}

class _JanelaAvatarState extends State<JanelaAvatar> {
  late String? _url = context.read<Sessao>().usuario?.avatar;
  final _link = TextEditingController();
  var _ocupado = false;
  String? _erro;

  @override
  void dispose() {
    _link.dispose();
    super.dispose();
  }

  Future<void> _escolher() async {
    final arquivo = await FilePicker.pickFile(type: FileType.image);
    if (arquivo == null) return;
    setState(() {
      _ocupado = true;
      _erro = null;
    });
    try {
      final bytes = await arquivo.readAsBytes();
      if (bytes.length > 8 * 1024 * 1024) throw const FormatException('A imagem deve ter no máximo 8 MB.');
      final url = await compute(reduzirAvatar, bytes);
      if (url == null) throw const FormatException('Selecione um arquivo de imagem (JPG, PNG ou WebP).');
      _url = url;
      _link.clear();
    } catch (e) {
      _erro = mensagemDeErro(e, padrao: 'Não foi possível ler a imagem selecionada.');
    }
    if (mounted) setState(() => _ocupado = false);
  }

  void _usarLink() {
    final uri = Uri.tryParse(_link.text.trim());
    setState(() {
      if (uri == null || !uri.hasAuthority || !const {'http', 'https'}.contains(uri.scheme)) {
        _erro = 'Use um endereço iniciando com https://';
      } else {
        _erro = null;
        _url = uri.toString();
      }
    });
  }

  Future<void> _salvar() async {
    final sessao = context.read<Sessao>();
    final url = _url;
    setState(() {
      _ocupado = true;
      _erro = null;
    });
    try {
      await sessao.api.patch('/usuario/${sessao.id}/avatar', {'avatar_url': url});
      if (sessao.usuario case final u?) sessao.atualizar(u.copiar(avatar: () => url));
      avisar.sucesso(url == null ? 'Foto de perfil removida.' : 'Foto de perfil atualizada!');
      if (mounted) Navigator.pop(context);
    } on ApiErro catch (e) {
      if (mounted) {
        setState(() {
          _ocupado = false;
          _erro = mensagemDeErro(e, semRede: 'Erro de conexão ao salvar foto.');
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) => Janela(
        titulo: 'Foto de Perfil',
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          if (_erro != null) Aviso(_erro!),
          Center(child: Avatar(url: _url, nome: context.read<Sessao>().usuario?.nome ?? '', tamanho: 112)),
          const SizedBox(height: 16),
          Wrap(alignment: WrapAlignment.center, spacing: 10, runSpacing: 8, children: [
            FilledButton.icon(
                onPressed: _ocupado ? null : _escolher,
                icon: const Icon(LucideIcons.upload, size: 15),
                label: const Text('Escolher imagem do dispositivo')),
            if (_url != null)
              OutlinedButton.icon(
                  style: OutlinedButton.styleFrom(foregroundColor: Cores.erro),
                  onPressed: _ocupado ? null : () => setState(() => _url = null),
                  icon: const Icon(LucideIcons.trash2, size: 15),
                  label: const Text('Remover')),
          ]),
          const SizedBox(height: 20),
          Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
            Expanded(
                child: Campo(
                    rotulo: 'Ou cole o link público de uma imagem (opcional)',
                    controle: _link,
                    teclado: TextInputType.url,
                    dica: 'https://exemplo.com/minha-foto.jpg',
                    aoMudar: (_) => setState(() {}),
                    aoEnviar: _usarLink,
                    margem: EdgeInsets.zero)),
            const SizedBox(width: 8),
            OutlinedButton(
                onPressed: _link.text.trim().isEmpty ? null : _usarLink, child: const Text('Pré-visualizar')),
          ]),
          const SizedBox(height: 16),
          AcoesJanela(
              ocupado: _ocupado,
              confirmar: BotaoAcao('Salvar Foto',
                  icone: LucideIcons.camera, ocupado: _ocupado, textoOcupado: 'Aguarde...', aoTocar: _salvar)),
        ]),
      );
}
