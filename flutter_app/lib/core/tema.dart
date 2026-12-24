import 'package:material_ui/material_ui.dart';

/// Cores do design system v2 (frontend/amotif-design-system-v2.md).
abstract final class Cores {
  static const pastel = Color(0xFFDCE8D9);
  static const claro = Color(0xFFB8D0B0);
  static const medio = Color(0xFF7A9F6A);
  static const musgo = Color(0xFF5C7A44);
  static const musgoHover = Color(0xFF506B3A);
  static const tinta = Color(0xFF1F2B1A);

  /// Latão: só favoritos e loop.
  static const latao = Color(0xFF8A6A14);

  static const fundo = Color(0xFFF7F8F5);
  static const fundo2 = Color(0xFFEEF1EA);
  static const branco = Color(0xFFFFFFFF);
  static const suave = Color(0xFFE9EDE7);
  static const texto2 = Color(0xFF55684C);
  static const dica = Color(0xFF62755A);
  static const borda = Color(0x245C7A44);

  static const erro = Color(0xFFC62020);
  static const erroFundo = Color(0xFFFEF2F2);
  static const erroTexto = Color(0xFF991B1B);
  static const sucesso = Color(0xFF16A34A);
  static const sucessoFundo = Color(0xFFF0FDF4);
  static const sucessoTexto = Color(0xFF166534);
  static const aviso = Color(0xFFD97706);
  static const avisoFundo = Color(0xFFFEF3C7);
  static const avisoTexto = Color(0xFF92400E);
  static const infoFundo = Color(0xFFEFF6FF);
  static const infoTexto = Color(0xFF1E40AF);
  static const curtir = Color(0xFFEF4444);

  /// Uma cor por faixa do estúdio; a primeira é a guia.
  static const faixas = [
    Color(0xFF5C7A44),
    Color(0xFFB8912F),
    Color(0xFF7A9F6A),
    Color(0xFF8C6D1F),
    Color(0xFF3F5A2C),
    Color(0xFF9A8A4A),
    Color(0xFF4D6B5A),
    Color(0xFFA3782B),
  ];
}

const sombraCartao = [
  BoxShadow(color: Color(0x0F5C7A44), blurRadius: 8, offset: Offset(0, 2)),
  BoxShadow(color: Color(0x0D000000), blurRadius: 18, offset: Offset(0, 6)),
];

/// Estilos de texto fora do padrão do tema: títulos em Fraunces e dados técnicos em mono.
abstract final class Textos {
  static TextStyle titulo(double tamanho, {Color cor = Cores.tinta}) =>
      TextStyle(fontFamily: 'Fraunces', fontWeight: FontWeight.w600, fontSize: tamanho, height: 1.2, color: cor);

  static TextStyle mono(double tamanho, {Color cor = Cores.texto2, FontWeight peso = FontWeight.w400}) =>
      TextStyle(fontFamily: 'JetBrainsMono', fontSize: tamanho, color: cor, fontWeight: peso);

  static const pequeno = TextStyle(fontSize: 12, color: Cores.texto2);
  static const medio = TextStyle(fontSize: 13, color: Cores.texto2, height: 1.5);
  static const rotulo = TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: Cores.tinta);
}

ThemeData criarTema() {
  const raio = BorderRadius.all(Radius.circular(8));
  OutlineInputBorder contorno(Color cor, [double largura = 1]) =>
      OutlineInputBorder(borderRadius: raio, borderSide: BorderSide(color: cor, width: largura));
  const forma = RoundedRectangleBorder(borderRadius: raio);
  const textoBotao = TextStyle(fontFamily: 'PlusJakartaSans', fontSize: 13, fontWeight: FontWeight.w600);

  final base = ThemeData(
    fontFamily: 'PlusJakartaSans',
    scaffoldBackgroundColor: Cores.fundo,
    colorScheme: const ColorScheme.light(
      primary: Cores.musgo,
      onPrimary: Cores.branco,
      secondary: Cores.medio,
      surface: Cores.branco,
      onSurface: Cores.tinta,
      onSurfaceVariant: Cores.texto2,
      error: Cores.erro,
      outline: Cores.medio,
      outlineVariant: Cores.borda,
    ),
  );
  return base.copyWith(
    textTheme: base.textTheme
        .copyWith(
          bodyMedium: const TextStyle(fontSize: 14, height: 1.5),
          bodyLarge: const TextStyle(fontSize: 15, height: 1.5),
        )
        .apply(fontFamily: 'PlusJakartaSans', bodyColor: Cores.tinta, displayColor: Cores.tinta),
    dividerTheme: const DividerThemeData(color: Cores.borda, space: 1, thickness: 1),
    inputDecorationTheme: InputDecorationTheme(
      isDense: true,
      filled: true,
      fillColor: Cores.branco,
      hoverColor: Colors.transparent,
      hintStyle: const TextStyle(color: Cores.dica, fontSize: 14, fontWeight: FontWeight.w400),
      contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      border: contorno(const Color(0x405C7A44)),
      enabledBorder: contorno(const Color(0x405C7A44)),
      focusedBorder: contorno(Cores.musgo, 1.6),
      errorBorder: contorno(Cores.erro),
      focusedErrorBorder: contorno(Cores.erro, 1.6),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        shape: forma,
        textStyle: textoBotao,
        minimumSize: const Size(0, 42),
        padding: const EdgeInsets.symmetric(horizontal: 18),
        disabledBackgroundColor: const Color(0x8C5C7A44),
        disabledForegroundColor: Cores.branco,
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        shape: forma,
        textStyle: textoBotao,
        foregroundColor: Cores.tinta,
        backgroundColor: Cores.branco,
        side: const BorderSide(color: Color(0x335C7A44)),
        minimumSize: const Size(0, 42),
        padding: const EdgeInsets.symmetric(horizontal: 16),
      ),
    ),
    textButtonTheme: TextButtonThemeData(
        style: TextButton.styleFrom(shape: forma, textStyle: textoBotao, foregroundColor: Cores.musgo)),
    sliderTheme: const SliderThemeData(
      trackHeight: 3,
      activeTrackColor: Cores.musgo,
      inactiveTrackColor: Cores.suave,
      thumbColor: Cores.musgo,
      overlayShape: RoundSliderOverlayShape(overlayRadius: 14),
      thumbShape: RoundSliderThumbShape(enabledThumbRadius: 7),
    ),
    popupMenuTheme: const PopupMenuThemeData(
      color: Cores.branco,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.all(Radius.circular(10)), side: BorderSide(color: Cores.borda)),
    ),
    tooltipTheme: const TooltipThemeData(
      waitDuration: Duration(milliseconds: 500),
      decoration: BoxDecoration(color: Cores.tinta, borderRadius: BorderRadius.all(Radius.circular(6))),
    ),
  );
}
