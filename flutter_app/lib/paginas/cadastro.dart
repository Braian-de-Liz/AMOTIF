import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';
import 'package:provider/provider.dart';

import '../core/api.dart';
import '../core/sessao.dart';
import '../core/tema.dart';
import '../core/validacao.dart';
import '../widgets/comuns.dart';
import '../widgets/dialogos.dart';
import 'login.dart';

class PaginaCadastro extends StatefulWidget {
  const PaginaCadastro({super.key});

  @override
  State<PaginaCadastro> createState() => _PaginaCadastroState();
}

class _PaginaCadastroState extends State<PaginaCadastro> {
  final _nome = TextEditingController();
  final _email = TextEditingController();
  final _senha = TextEditingController();
  final _cpf = TextEditingController();
  late final _focos = {for (final c in [_nome, _email, _cpf]) c: FocusNode()..addListener(() => _aoFocar(c))};
  final _visitados = <TextEditingController>{};
  String? _erro;
  var _criando = false;

  void _aoFocar(TextEditingController c) {
    // Só reclama de um campo depois que a pessoa saiu dele.
    if (!_focos[c]!.hasFocus && mounted) setState(() => _visitados.add(c));
  }

  @override
  void dispose() {
    for (final f in _focos.values) {
      f.dispose();
    }
    for (final c in [_nome, _email, _senha, _cpf]) {
      c.dispose();
    }
    super.dispose();
  }

  String? _erroDe(TextEditingController c, String? Function(String) validar, String mensagem) =>
      _visitados.contains(c) && c.text.trim().isNotEmpty && validar(c.text.trim()) != null ? mensagem : null;

  Future<void> _cadastrar() async {
    if (_criando) return;
    final nome = _nome.text.trim(), email = _email.text.trim();
    final erro = juntarErros([
      validarNome(nome),
      validarEmail(email),
      validarSenha(_senha.text, max: 87),
      validarCpf(_cpf.text),
    ]);
    if (erro != null) return setState(() => _erro = erro);
    setState(() {
      _criando = true;
      _erro = null;
    });
    final sessao = context.read<Sessao>();
    try {
      await sessao.api.publico('POST', '/usuario',
          {'nome_completo': nome, 'email': email, 'senha': _senha.text, 'cpf': apenasDigitos(_cpf.text)});
    } on ApiErro catch (e) {
      if (mounted) {
        setState(() {
          _criando = false;
          _erro = e.semConexao ? e.mensagem : 'Erro ao cadastrar: ${e.mensagem}';
        });
      }
      return;
    }
    try {
      await sessao.entrar(email, _senha.text);
    } on ApiErro catch (_) {
      // A conta existe; só a entrada automática falhou.
      avisar.sucesso('Conta criada com sucesso! Entre com seu e-mail e senha.');
      if (mounted) _irParaLogin();
    }
  }

  void _irParaLogin() => context.go(GoRouterState.of(context).uri.replace(path: '/').toString());

  @override
  Widget build(BuildContext context) {
    final senhaOk = _senha.text.length >= 8;
    return MolduraAcesso(
      titulo: 'Junte-se à comunidade',
      texto: 'Crie sua conta gratuita e comece a gravar, trocar ideias e construir músicas com artistas de todo o Brasil.',
      formulario: Column(mainAxisSize: MainAxisSize.min, children: [
        Cartao(
          padding: const EdgeInsets.all(28),
          raio: 20,
          child: AutofillGroup(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text('Criar Conta', style: Textos.titulo(26), textAlign: TextAlign.center),
              const SizedBox(height: 20),
              if (_erro != null) Aviso(_erro!),
              Campo(
                  rotulo: 'Nome Completo',
                  controle: _nome,
                  foco: _focos[_nome],
                  dica: 'Seu nome artístico ou completo',
                  preenchimento: const [AutofillHints.name],
                  aoMudar: (_) => setState(() {}),
                  erro: _erroDe(_nome, validarNome, 'Informe pelo menos 6 caracteres.')),
              Campo(
                  rotulo: 'E-mail',
                  controle: _email,
                  foco: _focos[_email],
                  dica: 'seu@email.com',
                  teclado: TextInputType.emailAddress,
                  preenchimento: const [AutofillHints.email],
                  aoMudar: (_) => setState(() {}),
                  erro: _erroDe(_email, validarEmail, 'Informe um e-mail válido.')),
              CampoSenha(
                rotulo: 'Senha',
                controle: _senha,
                nova: true,
                dica: 'Mínimo de 8 caracteres',
                aoMudar: (_) => setState(() {}),
                ajuda: Row(children: [
                  if (senhaOk) const Icon(LucideIcons.check, size: 13, color: Cores.sucesso),
                  if (senhaOk) const SizedBox(width: 4),
                  Text(senhaOk ? 'Comprimento mínimo atingido' : 'Use pelo menos 8 caracteres',
                      style: Textos.pequeno.copyWith(color: senhaOk ? Cores.sucessoTexto : null)),
                ]),
              ),
              Campo(
                rotulo: 'CPF',
                controle: _cpf,
                foco: _focos[_cpf],
                dica: '000.000.000-00',
                teclado: TextInputType.number,
                formatadores: [_MascaraCpf()],
                aoMudar: (_) => setState(() {}),
                aoEnviar: _cadastrar,
                erro: _erroDe(_cpf, validarCpf, 'CPF inválido. Confira os 11 dígitos.'),
                ajuda: const Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Padding(
                      padding: EdgeInsets.only(top: 2), child: Icon(LucideIcons.shieldCheck, size: 13, color: Cores.musgo)),
                  SizedBox(width: 5),
                  Expanded(
                      child: Text(
                          'Criptografado apenas para evitar contas duplicadas. Nunca fica visível no seu perfil.',
                          style: Textos.pequeno)),
                ]),
              ),
              BotaoAcao('Criar conta e entrar',
                  icone: LucideIcons.userPlus,
                  expandir: true,
                  ocupado: _criando,
                  textoOcupado: 'Criando sua conta...',
                  aoTocar: _cadastrar),
            ]),
          ),
        ),
        RodapeAcesso('Já tem uma conta?', 'Entrar', _irParaLogin),
      ]),
    );
  }
}

class _MascaraCpf extends TextInputFormatter {
  @override
  TextEditingValue formatEditUpdate(TextEditingValue antigo, TextEditingValue novo) {
    final texto = mascararCpf(novo.text);
    // O cursor fica depois da mesma quantidade de dígitos, mesmo ao editar no meio.
    final fim = novo.selection.end.clamp(0, novo.text.length);
    final digitos = apenasDigitos(novo.text.substring(0, fim)).length;
    var pos = 0, vistos = 0;
    while (pos < texto.length && vistos < digitos) {
      if (RegExp(r'\d').hasMatch(texto[pos])) vistos++;
      pos++;
    }
    return TextEditingValue(text: texto, selection: TextSelection.collapsed(offset: pos));
  }
}
