/*  Valle del Mezquital — colocar los gráficos en After Effects
    Uso: deja este archivo en la misma carpeta que
         Graficos_Valle_Mezquital.mp4  y  Graficos_Valle_Mezquital_matte.mp4
    y en After Effects: Archivo › Scripts › Ejecutar archivo de script…

    Qué hace:
    - Busca la composición «composición video valle mezquital» (o usa la que tengas abierta).
    - Importa los dos videos y los pone arriba del video base, alineados con él.
      Los dos videos duran lo mismo que la línea final (6:20.96): cada gráfico ya está en su segundo
      y en negro (transparente) durante los testimonios.
    - Usa el matte como transparencia exacta (Ajustar mate + Quitar mate de color).
    - Pone debajo un fondo negro que solo aparece mientras hay gráfico. Su intensidad se cambia en
      «MG · Control» › «Fondo (%)» (80 por defecto). En el cierre el fondo es negro total.
*/
(function () {
    var NAME = 'Graficos_Valle_Mezquital';
    var FINAL = 380.96, FADE = 0.5;
    // [inicio, fin, cortes por testimonio] en segundos de la línea final
    var SEQ = [[1.9, 50.6], [64.0, 79.7], [87.6, 136.1], [146.7, 168.1], [172.3, 201.3, [181.2, 187.5]],
        [202.4, 229.4], [250.4, 285.6, [255.7, 268.6]], [312.4, 329.6], [372.5, 380.96]];
    var CIERRE = 372.5;

    function norm(s) {
        s = s.toLowerCase(); var a = 'áéíóúüñ', b = 'aeiouun';
        for (var i = 0; i < a.length; i++) s = s.split(a.charAt(i)).join(b.charAt(i));
        return s;
    }
    function findComp() {
        var alt = null;
        for (var i = 1; i <= app.project.numItems; i++) {
            var it = app.project.item(i); if (!(it instanceof CompItem)) continue;
            var n = norm(it.name);
            if (n.indexOf('composicion video valle mezquital') >= 0) return it;
            if (!alt && n.indexOf('mezquital') >= 0) alt = it;
        }
        if (alt) return alt;
        var ac = app.project.activeItem; return (ac && ac instanceof CompItem) ? ac : null;
    }
    function baseVideo(comp) {
        var found = null;
        for (var i = 1; i <= comp.numLayers; i++) {
            var L = comp.layer(i);
            if (L instanceof AVLayer && L.hasVideo && L.source instanceof FootageItem && Math.abs(L.source.duration - FINAL) < 3) found = L;
        }
        return found;
    }

    var comp = findComp();
    if (!comp) { alert('Abre la composición «composición video valle mezquital» y vuelve a ejecutar el script.'); return; }
    var dir = File($.fileName).parent;
    var fillF = new File(dir.fsName + '/' + NAME + '.mp4'), matteF = new File(dir.fsName + '/' + NAME + '_matte.mp4');
    if (!fillF.exists) {
        fillF = File.openDialog('Elige ' + NAME + '.mp4'); if (!fillF) return;
        matteF = new File(fillF.parent.fsName + '/' + NAME + '_matte.mp4');
    }

    app.beginUndoGroup('Gráficos Valle del Mezquital');
    var base = baseVideo(comp), t0 = base ? base.startTime : 0;
    var bin = app.project.items.addFolder('Gráficos Valle del Mezquital');

    // background control
    var ctl = comp.layers.addNull(comp.duration); ctl.name = 'MG · Control'; ctl.enabled = false;
    var sl = ctl.property('ADBE Effect Parade').addProperty('ADBE Slider Control'); sl.name = 'Fondo (%)'; sl.property(1).setValue(80);

    // black background, only while there is a graphic
    var bg = comp.layers.addSolid([0, 0, 0], 'MG · Fondo negro', comp.width, comp.height, comp.pixelAspect, Math.max(comp.duration, t0 + FINAL));
    bg.startTime = 0;
    var op = bg.property('ADBE Transform Group').property('ADBE Opacity');
    var keys = []; // [time, value, outHold]
    for (var s = 0; s < SEQ.length; s++) {
        var a = t0 + SEQ[s][0], b = t0 + SEQ[s][1], c = SEQ[s][2];
        keys.push([a, 0, false]);
        keys.push([a + FADE, 100, !!c]);
        if (c) { keys.push([t0 + c[0], 0, true]); keys.push([t0 + c[1], 100, false]); }
        keys.push([b - FADE, 100, false]);
        keys.push([b, 0, false]);
    }
    for (var k = 0; k < keys.length; k++) op.setValueAtTime(keys[k][0], keys[k][1]);
    for (var k2 = 0; k2 < keys.length; k2++) {
        if (keys[k2][2]) { var idx = op.nearestKeyIndex(keys[k2][0]); op.setInterpolationTypeAtKey(idx, op.keyInInterpolationType(idx), KeyframeInterpolationType.HOLD); }
    }
    op.expression = 'var f = thisComp.layer("MG · Control").effect("Fondo (%)")("Slider") / 100;\n' +
        'time >= ' + (t0 + CIERRE) + ' ? value : value * f;';

    // graphics
    var fillItem = app.project.importFile(new ImportOptions(fillF)); fillItem.parentFolder = bin;
    var matte = null;
    if (matteF.exists) {
        var mItem = app.project.importFile(new ImportOptions(matteF)); mItem.parentFolder = bin;
        matte = comp.layers.add(mItem); matte.name = 'MG · Matte'; matte.startTime = t0; matte.enabled = false;
    }
    var fill = comp.layers.add(fillItem); fill.name = 'MG · Gráficos'; fill.startTime = t0;
    // order (top → bottom): control, graphics, matte, background, base video
    bg.moveToBeginning(); if (matte) matte.moveToBeginning(); fill.moveToBeginning(); ctl.moveToBeginning();
    if (matte) {
        var fx = fill.property('ADBE Effect Parade');
        var sm = fx.addProperty('ADBE Set Matte3');
        sm.property(1).setValue(matte.index);  // tomar mate de la capa
        sm.property(2).setValue(5);            // usar para mate: luminancia
        fx.addProperty('ADBE Remove Color Matting');
    } else {
        fill.blendingMode = BlendingMode.SCREEN;
    }
    app.endUndoGroup();

    alert('Listo: gráficos colocados en «' + comp.name + '»' +
        (base ? '\nalineados con «' + base.name + '» (inicio ' + t0.toFixed(2) + ' s)' : '\ndesde 0:00 (no identifiqué el video base)') +
        (matte ? '' : '\n\nNo encontré el archivo _matte: usé el modo Trama.') +
        '\n\nIntensidad del fondo negro: «MG · Control» › Fondo (%).');
})();
