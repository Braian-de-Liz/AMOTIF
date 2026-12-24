import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import 'package:material_ui/material_ui.dart';

import '../core/dominio.dart';
import '../core/tema.dart';

/// Largura a partir da qual a navegação fica no topo, como no site.
bool telaLarga(BuildContext c) => MediaQuery.sizeOf(c).width >= 769;

/// Coluna central com rolagem: a moldura de quase todas as telas.
class PaginaRolavel extends StatelessWidget {
  const PaginaRolavel({super.key, required this.children, this.larguraMax = 1200, this.aoAtualizar});

  final List<Widget> children;
  final double larguraMax;
  final Future<void> Function()? aoAtualizar;

  @override
  Widget build(BuildContext context) {
    final lado = telaLarga(context) ? 24.0 : 16.0;
    final lista = LayoutBuilder(
      builder: (context, c) {
        final margem = ((c.maxWidth - larguraMax) / 2).clamp(lado, double.infinity);
        return SingleChildScrollView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: EdgeInsets.fromLTRB(margem, 24, margem, 40),
          child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
        );
      },
    );
    return aoAtualizar == null ? lista : RefreshIndicator(onRefresh: aoAtualizar!, child: lista);
  }
}

class Cartao extends StatelessWidget {
  const Cartao({super.key, required this.child, this.padding = const EdgeInsets.all(20), this.raio = 14, this.cor});

  final Widget child;
  final EdgeInsets padding;
  final double raio;
  final Color? cor;

  @override
  Widget build(BuildContext context) => DecoratedBox(
        decoration: BoxDecoration(
          color: cor ?? Cores.branco,
          borderRadius: BorderRadius.circular(raio),
          border: Border.all(color: Cores.borda),
          boxShadow: sombraCartao,
        ),
        // Material próprio: as ondas de toque aparecem sobre a cor do cartão.
        child: Material(type: MaterialType.transparency, child: Padding(padding: padding, child: child)),
      );
}

class TituloPagina extends StatelessWidget {
  const TituloPagina(this.titulo, {super.key, this.subtitulo, this.icone, this.corIcone = Cores.musgo});

  final String titulo;
  final String? subtitulo;
  final IconData? icone;
  final Color corIcone;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 24),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            if (icone != null) ...[Icon(icone, size: 26, color: corIcone), const SizedBox(width: 10)],
            Expanded(child: Text(titulo, style: Textos.titulo(28))),
          ]),
          if (subtitulo != null) ...[const SizedBox(height: 4), Text(subtitulo!, style: Textos.medio)],
        ]),
      );
}

/// Foto da pessoa, ou a inicial do nome.
class Avatar extends StatelessWidget {
  const Avatar({super.key, this.url, required this.nome, this.tamanho = 40});

  final String? url;
  final String nome;
  final double tamanho;

  @override
  Widget build(BuildContext context) {
    final inicial = Container(
      color: Cores.musgo,
      alignment: Alignment.center,
      child: Text(
        nome.trim().isEmpty ? '?' : nome.trim().characters.first.toUpperCase(),
        style: TextStyle(color: Cores.branco, fontSize: tamanho * 0.4, fontWeight: FontWeight.w600, height: 1),
      ),
    );
    return ClipOval(
      child: SizedBox.square(
        dimension: tamanho,
        child: switch (url) {
          null || '' => inicial,
          final u when u.startsWith('data:') => _DataUrl(u, inicial),
          final u => Image.network(u,
              fit: BoxFit.cover,
              // Servidores de imagem sem CORS: no navegador, cai para um <img> comum.
              webHtmlElementStrategy: WebHtmlElementStrategy.fallback,
              errorBuilder: (_, _, _) => inicial),
        },
      ),
    );
  }
}

/// Imagem embutida em base64. Guarda os bytes para não decodificar o texto a cada redesenho.
class _DataUrl extends StatefulWidget {
  const _DataUrl(this.url, this.falha);
  final String url;
  final Widget falha;

  @override
  State<_DataUrl> createState() => _DataUrlState();
}

class _DataUrlState extends State<_DataUrl> {
  Uint8List? _bytes;

  void _ler() {
    final i = widget.url.indexOf(';base64,');
    try {
      _bytes = i < 0 ? null : base64Decode(widget.url.substring(i + 8));
    } on FormatException {
      _bytes = null;
    }
  }

  @override
  void initState() {
    super.initState();
    _ler();
  }

  @override
  void didUpdateWidget(_DataUrl antigo) {
    super.didUpdateWidget(antigo);
    if (antigo.url != widget.url) _ler();
  }

  @override
  Widget build(BuildContext context) => _bytes == null
      ? widget.falha
      : Image.memory(_bytes!, fit: BoxFit.cover, gaplessPlayback: true, errorBuilder: (_, _, _) => widget.falha);
}

/// Forma de onda decorativa: a assinatura visual do produto (cards, estados vazios, carregamento).
class OndaArte extends StatefulWidget {
  const OndaArte({super.key, this.barras = 40, this.altura = 48, this.cor = Cores.claro, this.animada = false, this.progresso});

  final int barras;
  final double altura;
  final Color cor;
  final bool animada;

  /// Fração preenchida em verde-musgo (prévia tocando).
  final double? progresso;

  @override
  State<OndaArte> createState() => _OndaArteState();
}

class _OndaArteState extends State<OndaArte> with SingleTickerProviderStateMixin {
  AnimationController? _anim;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final animar = widget.animada && !MediaQuery.disableAnimationsOf(context);
    if (animar && _anim == null) {
      _anim = AnimationController(vsync: this, duration: const Duration(milliseconds: 1400))..repeat();
    }
  }

  @override
  void dispose() {
    _anim?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => ExcludeSemantics(
        child: CustomPaint(
          size: Size(double.infinity, widget.altura),
          painter: _PintorOnda(widget.barras, widget.cor, widget.progresso, _anim),
        ),
      );
}

class _PintorOnda extends CustomPainter {
  _PintorOnda(this.barras, this.cor, this.progresso, this.anim) : super(repaint: anim);

  static const _forma = [
    0.25, 0.4, 0.62, 0.35, 0.8, 0.55, 0.95, 0.5, 0.7, 0.3, 0.85, 0.6, 0.4, 0.75, 0.45, 0.9, 0.35, 0.65, 0.5, 0.3, //
  ];

  final int barras;
  final Color cor;
  final double? progresso;
  final Animation<double>? anim;

  @override
  void paint(Canvas canvas, Size size) {
    final passo = size.width / barras;
    final largura = (passo * 0.6).clamp(1.0, 5.0);
    for (var i = 0; i < barras; i++) {
      var h = _forma[i % _forma.length] * size.height;
      var opacidade = 1.0;
      if (anim case final a?) {
        final fase = (a.value + 1 - (i % 10) * 0.064) % 1;
        final onda = 1 - (fase * 2 - 1).abs();
        h *= 0.55 + 0.45 * onda;
        opacidade = 0.5 + 0.5 * onda;
      }
      final x = i * passo + (passo - largura) / 2;
      final feita = progresso != null && (i + 0.5) / barras <= progresso!;
      canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromLTWH(x, (size.height - h) / 2, largura, h), const Radius.circular(2)),
        Paint()..color = (feita ? Cores.musgo : cor).withValues(alpha: opacidade),
      );
    }
  }

  @override
  bool shouldRepaint(_PintorOnda o) =>
      o.progresso != progresso || o.cor != cor || o.barras != barras || o.anim != anim;
}

class Carregando extends StatelessWidget {
  const Carregando([this.texto = 'Carregando...', Key? key]) : super(key: key);

  final String texto;

  @override
  Widget build(BuildContext context) => Center(
        child: Padding(
          padding: const EdgeInsets.symmetric(vertical: 48, horizontal: 24),
          child: Column(mainAxisSize: MainAxisSize.min, children: [
            const SizedBox(width: 280, child: OndaArte(animada: true, barras: 32)),
            const SizedBox(height: 16),
            Text(texto, style: Textos.medio, textAlign: TextAlign.center),
          ]),
        ),
      );
}

class EstadoVazio extends StatelessWidget {
  const EstadoVazio({super.key, required this.titulo, required this.texto, this.acoes = const []});

  final String titulo;
  final String texto;
  final List<Widget> acoes;

  @override
  Widget build(BuildContext context) => Container(
        width: double.infinity,
        padding: const EdgeInsets.symmetric(vertical: 40, horizontal: 24),
        decoration: BoxDecoration(
            color: Cores.branco, borderRadius: BorderRadius.circular(14), border: Border.all(color: Cores.claro)),
        child: Column(children: [
          const SizedBox(width: 300, child: OndaArte(barras: 36)),
          const SizedBox(height: 16),
          Text(titulo, style: Textos.titulo(20), textAlign: TextAlign.center),
          const SizedBox(height: 6),
          ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Text(texto, style: Textos.medio, textAlign: TextAlign.center)),
          if (acoes.isNotEmpty) ...[
            const SizedBox(height: 18),
            Wrap(spacing: 10, runSpacing: 10, alignment: WrapAlignment.center, children: acoes),
          ],
        ]),
      );
}

enum TomAviso { erro, sucesso, aviso, info }

/// Faixa colorida com uma mensagem (erro de formulário, confirmação, dica).
class Aviso extends StatelessWidget {
  const Aviso(this.texto, {super.key, this.tom = TomAviso.erro, this.acao, this.margem = const EdgeInsets.only(bottom: 14)});

  final String texto;
  final TomAviso tom;
  final Widget? acao;
  final EdgeInsets margem;

  @override
  Widget build(BuildContext context) {
    final (fundo, cor) = switch (tom) {
      TomAviso.erro => (Cores.erroFundo, Cores.erroTexto),
      TomAviso.sucesso => (Cores.sucessoFundo, Cores.sucessoTexto),
      TomAviso.aviso => (Cores.avisoFundo, Cores.avisoTexto),
      TomAviso.info => (Cores.fundo2, Cores.texto2),
    };
    return Semantics(
      liveRegion: true,
      child: Container(
        margin: margem,
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        decoration: BoxDecoration(
            color: fundo, borderRadius: BorderRadius.circular(8), border: Border.all(color: cor.withValues(alpha: 0.2))),
        child: Row(children: [
          Expanded(child: Text(texto, style: TextStyle(color: cor, fontSize: 13, height: 1.45))),
          ?acao,
        ]),
      ),
    );
  }
}

class Etiqueta extends StatelessWidget {
  const Etiqueta(this.texto, {super.key, this.fundo = Cores.fundo2, this.cor = Cores.texto2, this.mono = false, this.redonda = false});

  factory Etiqueta.status(String? status) {
    final (fundo, cor) = switch (status) {
      'EM_GRAVACAO' => (Cores.infoFundo, Cores.infoTexto),
      'EM_MIXAGEM' => (Cores.avisoFundo, Cores.avisoTexto),
      'FINALIZADO' => (Cores.sucessoFundo, Cores.sucessoTexto),
      _ => (Cores.suave, Cores.texto2),
    };
    return Etiqueta(rotuloStatus(status), fundo: fundo, cor: cor);
  }

  factory Etiqueta.papel(String papel, {String prefixo = ''}) {
    final (fundo, cor) = switch (papel) {
      'DONO' => (Cores.musgo, Cores.branco),
      'PRODUTOR' => (const Color(0xFFF5EFE1), const Color(0xFF6B5317)),
      'OUVINTE' => (Cores.fundo2, Cores.texto2),
      _ => (Cores.pastel, Cores.tinta),
    };
    return Etiqueta('$prefixo${rotuloPapel(papel)}', fundo: fundo, cor: cor);
  }

  final String texto;
  final Color fundo;
  final Color cor;
  final bool mono;
  final bool redonda;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
        decoration: BoxDecoration(
            color: fundo,
            borderRadius: BorderRadius.circular(redonda ? 99 : 6),
            border: Border.all(color: cor.withValues(alpha: 0.14))),
        child: Text(texto,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: mono
                ? Textos.mono(12, cor: cor, peso: FontWeight.w500)
                : TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: cor)),
      );
}

/// Campo de texto com o rótulo em cima.
class Campo extends StatelessWidget {
  const Campo({
    super.key,
    required this.rotulo,
    required this.controle,
    this.dica,
    this.erro,
    this.ajuda,
    this.linhas = 1,
    this.max,
    this.teclado,
    this.formatadores,
    this.preenchimento,
    this.aoMudar,
    this.aoEnviar,
    this.foco,
    this.ao,
    this.habilitado = true,
    this.autofoco = false,
    this.margem = const EdgeInsets.only(bottom: 16),
  });

  final String rotulo;
  final TextEditingController controle;
  final String? dica;
  final String? erro;
  final Widget? ajuda;
  final int linhas;
  final int? max;
  final TextInputType? teclado;
  final List<TextInputFormatter>? formatadores;
  final Iterable<String>? preenchimento;
  final ValueChanged<String>? aoMudar;
  final VoidCallback? aoEnviar;
  final FocusNode? foco;

  /// Widget à direita do rótulo.
  final Widget? ao;
  final bool habilitado;
  final bool autofoco;
  final EdgeInsets margem;

  @override
  Widget build(BuildContext context) => Padding(
        padding: margem,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [Expanded(child: ExcludeSemantics(child: Text(rotulo, style: Textos.rotulo))), ?ao]),
          const SizedBox(height: 6),
          Semantics(
            label: rotulo,
            child: TextField(
              controller: controle,
              focusNode: foco,
              enabled: habilitado,
              autofocus: autofoco,
              minLines: linhas,
              maxLines: linhas,
              maxLength: max,
              keyboardType: teclado ?? (linhas > 1 ? TextInputType.multiline : null),
              inputFormatters: formatadores,
              autofillHints: preenchimento,
              textInputAction: aoEnviar == null && linhas == 1 ? TextInputAction.next : null,
              onChanged: aoMudar,
              onSubmitted: aoEnviar == null ? null : (_) => aoEnviar!(),
              style: const TextStyle(fontSize: 14),
              decoration: InputDecoration(hintText: dica, errorText: erro, counterText: '', errorMaxLines: 3),
            ),
          ),
          if (ajuda != null && erro == null) ...[const SizedBox(height: 6), ajuda!],
        ]),
      );
}

class CampoSenha extends StatefulWidget {
  const CampoSenha({
    super.key,
    required this.rotulo,
    required this.controle,
    this.dica = '••••••••',
    this.ajuda,
    this.ao,
    this.aoMudar,
    this.aoEnviar,
    this.nova = false,
    this.autofoco = false,
  });

  final String rotulo;
  final TextEditingController controle;
  final String dica;
  final Widget? ajuda;
  final Widget? ao;
  final ValueChanged<String>? aoMudar;
  final VoidCallback? aoEnviar;
  final bool nova;
  final bool autofoco;

  @override
  State<CampoSenha> createState() => _CampoSenhaState();
}

class _CampoSenhaState extends State<CampoSenha> {
  var _visivel = false;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Row(children: [Expanded(child: ExcludeSemantics(child: Text(widget.rotulo, style: Textos.rotulo))), ?widget.ao]),
          const SizedBox(height: 6),
          Semantics(
            label: widget.rotulo,
            child: TextField(
              controller: widget.controle,
              obscureText: !_visivel,
              autofocus: widget.autofoco,
              autofillHints: [widget.nova ? AutofillHints.newPassword : AutofillHints.password],
              onChanged: widget.aoMudar,
              textInputAction: widget.aoEnviar == null ? TextInputAction.next : null,
              onSubmitted: widget.aoEnviar == null ? null : (_) => widget.aoEnviar!(),
              style: const TextStyle(fontSize: 14),
              decoration: InputDecoration(
                hintText: widget.dica,
                // Fora da ordem do foco: "próximo" no teclado segue para o campo seguinte.
                suffixIcon: ExcludeFocus(
                  child: IconButton(
                    tooltip: _visivel ? 'Ocultar senha' : 'Mostrar senha',
                    icon: Icon(_visivel ? LucideIcons.eyeOff : LucideIcons.eye, size: 18, color: Cores.texto2),
                    onPressed: () => setState(() => _visivel = !_visivel),
                  ),
                ),
              ),
            ),
          ),
          if (widget.ajuda != null) ...[const SizedBox(height: 6), widget.ajuda!],
        ]),
      );
}

/// Lista de escolha com a aparência dos campos de texto.
class Escolha<T> extends StatelessWidget {
  const Escolha({super.key, required this.valor, required this.opcoes, required this.aoMudar, required this.nome, this.compacta = false});

  final T valor;
  final List<(T, String)> opcoes;
  final ValueChanged<T>? aoMudar;

  /// Descrição lida pelo leitor de tela.
  final String nome;
  final bool compacta;

  @override
  Widget build(BuildContext context) => Semantics(
        label: nome,
        child: Container(
          height: compacta ? 36 : 44,
          padding: const EdgeInsets.only(left: 12, right: 6),
          decoration: BoxDecoration(
              color: Cores.branco,
              borderRadius: BorderRadius.circular(8),
              border: Border.all(color: const Color(0x405C7A44))),
          child: DropdownButtonHideUnderline(
            child: DropdownButton<T>(
              value: valor,
              isExpanded: true,
              borderRadius: BorderRadius.circular(10),
              dropdownColor: Cores.branco,
              icon: const Icon(LucideIcons.chevronDown, size: 16, color: Cores.texto2),
              style: const TextStyle(fontFamily: 'PlusJakartaSans', fontSize: 13, color: Cores.tinta),
              onChanged: aoMudar == null ? null : (v) => aoMudar!(v as T),
              items: [
                for (final (v, t) in opcoes)
                  DropdownMenuItem(value: v, child: Text(t, maxLines: 1, overflow: TextOverflow.ellipsis)),
              ],
            ),
          ),
        ),
      );
}

/// Botão principal que mostra o andamento sem mudar de lugar.
class BotaoAcao extends StatelessWidget {
  const BotaoAcao(this.texto, {super.key, required this.aoTocar, this.icone, this.ocupado = false, this.textoOcupado, this.perigo = false, this.expandir = false});

  final String texto;
  final VoidCallback? aoTocar;
  final IconData? icone;
  final bool ocupado;
  final String? textoOcupado;
  final bool perigo;
  final bool expandir;

  @override
  Widget build(BuildContext context) {
    final conteudo = Row(mainAxisSize: MainAxisSize.min, mainAxisAlignment: MainAxisAlignment.center, children: [
      if (ocupado)
        const SizedBox.square(dimension: 15, child: CircularProgressIndicator(strokeWidth: 2, color: Cores.branco))
      else if (icone != null)
        Icon(icone, size: 17),
      if (ocupado || icone != null) const SizedBox(width: 8),
      Flexible(child: Text(ocupado ? textoOcupado ?? texto : texto, overflow: TextOverflow.ellipsis)),
    ]);
    final botao = FilledButton(
      style: perigo ? FilledButton.styleFrom(backgroundColor: Cores.erro, disabledBackgroundColor: const Color(0x8CC62020)) : null,
      onPressed: ocupado ? null : aoTocar,
      child: conteudo,
    );
    return expandir ? SizedBox(width: double.infinity, height: 46, child: botao) : botao;
  }
}

class BotaoIcone extends StatelessWidget {
  const BotaoIcone(this.icone, {super.key, required this.dica, required this.aoTocar, this.cor = Cores.texto2, this.ativo = false, this.tamanho = 36});

  final IconData icone;
  final String dica;
  final VoidCallback? aoTocar;
  final Color cor;
  final bool ativo;
  final double tamanho;

  @override
  Widget build(BuildContext context) => SizedBox.square(
        dimension: tamanho,
        child: IconButton(
          tooltip: dica,
          padding: EdgeInsets.zero,
          isSelected: ativo,
          onPressed: aoTocar,
          style: IconButton.styleFrom(
            backgroundColor: ativo ? Cores.musgo : Cores.branco,
            foregroundColor: ativo ? Cores.branco : cor,
            side: BorderSide(color: ativo ? Cores.musgo : Cores.borda),
            shape: const RoundedRectangleBorder(borderRadius: BorderRadius.all(Radius.circular(8))),
            minimumSize: Size.square(tamanho),
          ),
          icon: Icon(icone, size: 16),
        ),
      );
}

/// Pílula selecionável (filtros, instrumentos, modos de escuta).
class Pilula extends StatelessWidget {
  const Pilula(this.texto, {super.key, required this.ativa, required this.aoTocar, this.icone});

  final String texto;
  final bool ativa;
  final VoidCallback? aoTocar;
  final IconData? icone;

  @override
  Widget build(BuildContext context) {
    final cor = ativa ? Cores.branco : Cores.texto2;
    return Semantics(
      button: true,
      selected: ativa,
      child: Material(
        color: ativa ? Cores.musgo : Cores.branco,
        shape: StadiumBorder(side: BorderSide(color: ativa ? Cores.musgo : const Color(0x335C7A44))),
        child: InkWell(
          customBorder: const StadiumBorder(),
          onTap: aoTocar,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 7),
            child: Row(mainAxisSize: MainAxisSize.min, children: [
              if (icone != null) ...[Icon(icone, size: 13, color: cor), const SizedBox(width: 5)],
              Flexible(
                  child: Text(texto,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: cor))),
            ]),
          ),
        ),
      ),
    );
  }
}

/// Item de menu "⋯" com ícone.
PopupMenuItem<VoidCallback> itemMenu(String texto, IconData icone, VoidCallback acao, {bool perigo = false, bool habilitado = true}) =>
    PopupMenuItem(
      value: acao,
      enabled: habilitado,
      height: 42,
      child: Row(children: [
        Icon(icone, size: 16, color: perigo ? Cores.erro : Cores.texto2),
        const SizedBox(width: 10),
        Flexible(child: Text(texto, style: TextStyle(fontSize: 13, color: perigo ? Cores.erro : Cores.tinta))),
      ]),
    );

class MenuAcoes extends StatelessWidget {
  const MenuAcoes({super.key, required this.itens, this.dica = 'Mais ações', this.tamanho = 36});

  final List<PopupMenuEntry<VoidCallback>> itens;
  final String dica;
  final double tamanho;

  @override
  Widget build(BuildContext context) => PopupMenuButton<VoidCallback>(
        tooltip: dica,
        onSelected: (acao) => acao(),
        itemBuilder: (_) => itens,
        child: Container(
          width: tamanho,
          height: tamanho,
          decoration: BoxDecoration(
              color: Cores.branco, borderRadius: BorderRadius.circular(8), border: Border.all(color: Cores.borda)),
          child: const Icon(LucideIcons.ellipsis, size: 18, color: Cores.tinta),
        ),
      );
}
