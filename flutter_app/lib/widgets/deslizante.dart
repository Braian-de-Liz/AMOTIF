import 'package:material_ui/material_ui.dart';

/// Slider que não atrapalha leitores de tela na web.
///
/// O indicador de valor do Slider vive no Overlay da página e deixa ali um nó de acessibilidade
/// vazio, do tamanho da tela, por cima de todos os botões. Aqui ele fica num Overlay próprio, fora
/// da árvore de acessibilidade, e o controle descreve a si mesmo.
class Deslizante extends StatelessWidget {
  const Deslizante({
    super.key,
    required this.valor,
    required this.aoMudar,
    required this.nome,
    this.min = 0,
    this.max = 1,
    this.divisoes,
    this.texto,
    this.aoTerminar,
  });

  final double valor, min, max;
  final int? divisoes;
  final String nome;
  final String Function(double)? texto;
  final ValueChanged<double>? aoMudar;
  final ValueChanged<double>? aoTerminar;

  @override
  Widget build(BuildContext context) {
    final passo = divisoes == null ? (max - min) / 20 : (max - min) / divisoes!;
    final ligado = aoMudar != null;
    String ler(double v) => texto?.call(v) ?? '${((v - min) / (max - min) * 100).round()}%';
    double somar(double d) => (valor + d).clamp(min, max);
    void mudar(double d) {
      aoMudar!(somar(d));
      aoTerminar?.call(somar(d));
    }

    return Semantics(
      container: true,
      slider: true,
      enabled: ligado,
      label: nome,
      value: ler(valor),
      increasedValue: ligado ? ler(somar(passo)) : null,
      decreasedValue: ligado ? ler(somar(-passo)) : null,
      onIncrease: ligado ? () => mudar(passo) : null,
      onDecrease: ligado ? () => mudar(-passo) : null,
      child: ExcludeSemantics(
        child: SizedBox(
          height: 40,
          child: Overlay.wrap(
            clipBehavior: Clip.none,
            child: Slider(
                value: valor,
                min: min,
                max: max,
                divisions: divisoes,
                showValueIndicator: ShowValueIndicator.never,
                onChanged: aoMudar,
                onChangeEnd: aoTerminar),
          ),
        ),
      ),
    );
  }
}
