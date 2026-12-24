import 'package:flutter/foundation.dart';

import '../core/api.dart';
import '../models/modelos.dart';
import 'arquivos.dart';
import 'edicao.dart';
import 'pcm.dart';
import 'reproducao.dart';

enum FormatoMix { wav, m4a }

Pcm _mixar(List<FaixaMix> faixas) => mixar(faixas);

/// Junta a guia e as camadas aprovadas, com o volume, o delay e a velocidade salvos de cada uma.
Future<Uint8List> exportarMix(Api api, Projeto projeto, FormatoMix formato) async {
  final faixas = await Future.wait<FaixaMix>([
    if (projeto.audioGuia case final url?)
      baixarPcm(api, url, rotulo: 'Áudio guia').then((pcm) => (pcm: pcm, delayMs: 0.0, volume: 1.0, velocidade: 1.0)),
    for (final c in projeto.camadas.where((c) => c.aprovada))
      baixarPcm(api, c.audioUrl, rotulo: c.nome).then((pcm) => (
            pcm: pcm,
            delayMs: c.delayMs.toDouble(),
            volume: c.volume,
            velocidade: velocidadeDaCamada(projeto.bpm, c.bpmOriginal),
          )),
  ]);
  final mix = await compute(_mixar, faixas);
  return formato == FormatoMix.m4a ? codificarM4a(mix) : codificarWav(mix);
}
