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

/// Apresentação à esquerda e formulário à direita; empilhados em telas estreitas.
class MolduraAcesso extends StatelessWidget {
  const MolduraAcesso({super.key, required this.titulo, required this.texto, required this.formulario, this.destaques = const []});

  final String titulo;
  final String texto;
  final List<(IconData, String)> destaques;
  final Widget formulario;

  @override
  Widget build(BuildContext context) => Scaffold(
        body: SafeArea(
          child: LayoutBuilder(builder: (context, c) {
            final larga = c.maxWidth >= 900;
            final hero = ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 440),
              child: Column(mainAxisSize: MainAxisSize.min, children: [
                Image.asset('assets/images/logo.png', width: larga ? 96 : 64, height: larga ? 96 : 64, semanticLabel: 'AMOTIF'),
                SizedBox(height: larga ? 20 : 12),
                Text(titulo, style: Textos.titulo(larga ? 28 : 24), textAlign: TextAlign.center),
                const SizedBox(height: 8),
                Text(texto, style: Textos.medio.copyWith(fontSize: larga ? 15 : 13, height: 1.65), textAlign: TextAlign.center),
                if (larga)
                  for (final (icone, t) in destaques)
                    Container(
                      margin: const EdgeInsets.only(top: 10),
                      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
                      decoration: BoxDecoration(
                          color: Cores.branco,
                          borderRadius: BorderRadius.circular(8),
                          border: Border.all(color: Cores.borda)),
                      child: Row(children: [
                        Icon(icone, size: 16, color: Cores.musgo),
                        const SizedBox(width: 9),
                        Expanded(child: Text(t, style: const TextStyle(fontSize: 13))),
                      ]),
                    ),
              ]),
            );
            final form = ConstrainedBox(constraints: const BoxConstraints(maxWidth: 480), child: formulario);
            return SingleChildScrollView(
              padding: EdgeInsets.symmetric(horizontal: larga ? 48 : 16, vertical: 32),
              child: ConstrainedBox(
                constraints: BoxConstraints(minHeight: c.maxHeight - 64),
                child: larga
                    ? Row(mainAxisAlignment: MainAxisAlignment.center, children: [
                        Flexible(child: hero),
                        const SizedBox(width: 64),
                        Flexible(child: form),
                      ])
                    : Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [Center(child: hero), const SizedBox(height: 28), Center(child: form)]),
              ),
            );
          }),
        ),
      );
}

/// Convite para a outra tela de acesso (login ↔ cadastro).
class RodapeAcesso extends StatelessWidget {
  const RodapeAcesso(this.pergunta, this.acao, this.aoTocar, {super.key});

  final String pergunta, acao;
  final VoidCallback aoTocar;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(top: 24),
        child: Column(children: [
          Text(pergunta, style: Textos.medio),
          const SizedBox(height: 8),
          OutlinedButton(
              style: OutlinedButton.styleFrom(backgroundColor: Cores.fundo2), onPressed: aoTocar, child: Text(acao)),
        ]),
      );
}

class PaginaLogin extends StatefulWidget {
  const PaginaLogin({super.key});

  @override
  State<PaginaLogin> createState() => _PaginaLoginState();
}

class _PaginaLoginState extends State<PaginaLogin> {
  final _email = TextEditingController();
  final _senha = TextEditingController();
  String? _erro;
  var _entrando = false;

  @override
  void dispose() {
    _email.dispose();
    _senha.dispose();
    super.dispose();
  }

  Future<void> _entrar() async {
    if (_entrando) return;
    final email = _email.text.trim();
    final erro = juntarErros([validarEmail(email), validarSenha(_senha.text)]);
    if (erro != null) return setState(() => _erro = erro);
    setState(() {
      _entrando = true;
      _erro = null;
    });
    try {
      // Ao mudar a sessão, o roteador leva ao destino.
      await context.read<Sessao>().entrar(email, _senha.text);
    } on ApiErro catch (e) {
      if (mounted) setState(() => _erro = 'Erro ao fazer login: ${e.mensagem}');
    } finally {
      if (mounted) setState(() => _entrando = false);
    }
  }

  void _esqueci() => abrirJanela<void>(context, (c) {
        final email = _email.text.trim().isEmpty ? 'seu@email.com' : _email.text.trim();
        return Janela(
          titulo: 'Recuperação de Acesso',
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Por segurança, o AMOTIF não armazena sua senha em texto aberto e ainda não envia links de '
                'redefinição por e-mail.'),
            for (final t in [
              'Verifique o gerenciador de senhas do seu dispositivo.',
              'Caso ainda tenha sessão ativa em outro dispositivo, acesse Perfil → Trocar Senha.',
              'Se precisar redefinir manualmente sua conta, entre em contato com a equipe administradora informando '
                  'seu e-mail de cadastro ($email).',
            ])
              Padding(padding: const EdgeInsets.only(top: 10), child: Text('•  $t', style: Textos.medio)),
            const SizedBox(height: 18),
            Align(
                alignment: Alignment.centerRight,
                child: FilledButton(onPressed: () => Navigator.pop(c), child: const Text('Entendi'))),
          ]),
        );
      });

  @override
  Widget build(BuildContext context) => MolduraAcesso(
        titulo: 'Seu estúdio colaborativo',
        texto: 'Grave guias, convide instrumentistas, experimente takes alternativos e finalize músicas junto com '
            'artistas de todo o Brasil.',
        destaques: const [
          (LucideIcons.mic, 'Grave ou envie suas trilhas de onde estiver'),
          (LucideIcons.layers, 'Compare variações (takes) e comente no segundo exato'),
          (LucideIcons.headphones, 'Ouça o mix multipista e exporte o resultado'),
        ],
        formulario: Column(mainAxisSize: MainAxisSize.min, children: [
          Cartao(
            padding: const EdgeInsets.all(28),
            raio: 20,
            child: AutofillGroup(
              child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                Text('Entrar', style: Textos.titulo(26), textAlign: TextAlign.center),
                const SizedBox(height: 20),
                if (_erro != null) Aviso(_erro!),
                Campo(
                    rotulo: 'E-mail',
                    controle: _email,
                    dica: 'seu@email.com',
                    teclado: TextInputType.emailAddress,
                    preenchimento: const [AutofillHints.email],
                    aoEnviar: _entrar),
                CampoSenha(
                  rotulo: 'Senha',
                  controle: _senha,
                  aoEnviar: _entrar,
                  ao: InkWell(
                    // "Próximo" no teclado vai do e-mail para a senha, sem parar aqui.
                    canRequestFocus: false,
                    onTap: _esqueci,
                    child: const Text('Esqueci minha senha',
                        style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: Cores.musgo,
                            decoration: TextDecoration.underline,
                            decorationColor: Cores.musgo)),
                  ),
                ),
                BotaoAcao('Entrar',
                    icone: LucideIcons.logIn,
                    expandir: true,
                    ocupado: _entrando,
                    textoOcupado: 'Entrando...',
                    aoTocar: _entrar),
              ]),
            ),
          ),
          // Preserva o destino (ex.: um convite) para depois do cadastro.
          RodapeAcesso('Não tem uma conta?', 'Cadastrar-se gratuitamente',
              () => context.go(GoRouterState.of(context).uri.replace(path: '/cadastro').toString())),
        ]),
      );
}
