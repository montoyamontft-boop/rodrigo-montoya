/*  Valle del Mezquital — colocar motion graphics
    After Effects: Archivo › Scripts › Ejecutar archivo de script…  (o arrastrar este .jsx a AE)

    1. Busca la composición «composición video valle mezquital» (o usa la composición activa).
    2. Pide la carpeta con los archivos MG_<id>_fill.mp4 / MG_<id>_matte.mp4 (o MG_<id>.mov ProRes 4444).
    3. Importa y coloca cada secuencia en su tiempo exacto de la línea final (sección «Motion graphics»).
       Si el video base no empieza en 0, todo se desplaza con él.
    4. Debajo de cada gráfico pone un fondo negro cuya opacidad se controla con un solo deslizador
       («MG · Control» › «Fondo (%)», 80 por defecto).
    5. Durante los testimonios 2 (03:01.2–03:07.5) y 7 (04:15.7–04:28.6) el gráfico se oculta con
       fotogramas clave de retención en Opacidad; si se quiere ver encima del testimonio, borrar esas claves.
*/
(function () {
    var SEQ = [
        { id: 's1', a: 1.9, b: 50.6, name: '1 · La cuenca cerrada y la salida al norte' },
        { id: 's2', a: 64.0, b: 79.7, name: '2 · El riego y la cosecha que regresa' },
        { id: 's3', a: 87.6, b: 136.1, name: '3 · El expediente' },
        { id: 's4', a: 146.7, b: 168.1, name: '4 · Tula, 2021' },
        { id: 's5', a: 172.3, b: 201.3, name: '5 · Las dos funciones y Atotonilco', cuts: [[181.2, 187.5]] },
        { id: 's6', a: 202.4, b: 229.4, name: '6 · Lo que no se ve' },
        { id: 's7', a: 250.4, b: 285.6, name: '7 · El ciclo', cuts: [[255.7, 268.6]] },
        { id: 's8', a: 312.4, b: 329.6, name: '8 · La zona metropolitana' },
        { id: 's9_cierre', a: 372.5, b: 380.96, name: 'Cierre · Valle del Mezquital, Hidalgo. 2026.', scrim: 100 }
    ];
    var FINAL_DURATION = 380.96;   // duración de la línea final (VO + testimonios)
    var FADE = 0.5;                // fundido del fondo negro

    function norm(s) {
        s = s.toLowerCase();
        var from = 'áéíóúüñ', to = 'aeiouun';
        for (var i = 0; i < from.length; i++) s = s.split(from.charAt(i)).join(to.charAt(i));
        return s.replace(/\s+/g, ' ');
    }
    function findComp() {
        var best = null;
        for (var i = 1; i <= app.project.numItems; i++) {
            var it = app.project.item(i);
            if (!(it instanceof CompItem)) continue;
            var n = norm(it.name);
            if (n.indexOf('composicion video valle mezquital') >= 0) return it;
            if (!best && n.indexOf('valle') >= 0 && n.indexOf('mezquital') >= 0) best = it;
        }
        if (best) return best;
        var ac = app.project.activeItem;
        return (ac && ac instanceof CompItem) ? ac : null;
    }
    function baseOffset(comp) {
        // the base video: the longest video footage layer whose source lasts ~6:21
        var off = 0, found = null;
        for (var i = 1; i <= comp.numLayers; i++) {
            var L = comp.layer(i);
            if (!(L instanceof AVLayer) || !L.hasVideo || !L.source || !(L.source instanceof FootageItem)) continue;
            if (Math.abs(L.source.duration - FINAL_DURATION) < 3) { found = L; off = L.startTime; }
        }
        return { offset: off, layer: found };
    }
    function fileIn(folder, name) { var f = new File(folder.fsName + '/' + name); return f.exists ? f : null; }
    function importFile(f, bin) {
        var it = app.project.importFile(new ImportOptions(f));
        it.parentFolder = bin;
        return it;
    }
    function holdKeys(prop, keys) {
        for (var i = 0; i < keys.length; i++) prop.setValueAtTime(keys[i][0], keys[i][1]);
        for (var k = 1; k <= prop.numKeys; k++) {
            if (keys[k - 1][2]) prop.setInterpolationTypeAtKey(k, KeyframeInterpolationType.HOLD, KeyframeInterpolationType.HOLD);
        }
    }

    var comp = findComp();
    if (!comp) { alert('No encontré la composición «composición video valle mezquital». Ábrela (que quede activa) y vuelve a ejecutar el script.'); return; }
    var here = File($.fileName).parent;
    var folder = (fileIn(here, 'MG_s1_fill.mp4') || fileIn(here, 'MG_s1.mov')) ? here : Folder.selectDialog('Carpeta con los archivos MG_… (motion graphics)');
    if (!folder) return;

    app.beginUndoGroup('Colocar motion graphics · Valle del Mezquital');
    var base = baseOffset(comp);
    var bin = app.project.items.addFolder('Motion graphics · Valle del Mezquital');

    // one control for every black background
    var ctl = comp.layers.addNull(comp.duration);
    ctl.name = 'MG · Control'; ctl.enabled = false; ctl.moveToBeginning();
    var sl = ctl.property('ADBE Effect Parade').addProperty('ADBE Slider Control');
    sl.name = 'Fondo (%)'; sl.property(1).setValue(80);

    var report = [], missing = [];
    for (var s = 0; s < SEQ.length; s++) {
        var q = SEQ[s], t0 = base.offset + q.a, t1 = base.offset + q.b;
        var fillF = fileIn(folder, 'MG_' + q.id + '_fill.mp4'), matteF = fileIn(folder, 'MG_' + q.id + '_matte.mp4');
        var proF = fileIn(folder, 'MG_' + q.id + '.mov');
        if (!fillF && !proF) { missing.push(q.id); continue; }

        // black background under the graphic (fades in and out; its level follows «Fondo (%)»)
        var bg = comp.layers.addSolid([0, 0, 0], 'MG fondo · ' + q.name, comp.width, comp.height, comp.pixelAspect, q.b - q.a);
        bg.startTime = t0; bg.moveToBeginning();
        var bo = bg.property('ADBE Transform Group').property('ADBE Opacity');
        var bk = [[t0, 0], [t0 + FADE, 100], [t1 - FADE, 100], [t1, 0]];
        bo.setValuesAtTimes([bk[0][0], bk[1][0], bk[2][0], bk[3][0]], [0, 100, 100, 0]);
        bo.expression = q.scrim ? 'value' : 'value * thisComp.layer("MG · Control").effect("Fondo (%)")("Slider") / 100';
        if (q.scrim) bo.expression = 'value * ' + (q.scrim / 100);

        var fill, matte = null;
        if (proF) {
            fill = comp.layers.add(importFile(proF, bin));
        } else {
            fill = comp.layers.add(importFile(fillF, bin));
            if (matteF) {
                matte = comp.layers.add(importFile(matteF, bin));
                matte.name = 'MG matte · ' + q.id; matte.enabled = false; matte.startTime = t0; matte.moveToBeginning();
            }
        }
        fill.name = 'MG · ' + q.name; fill.startTime = t0; fill.moveToBeginning();
        if (matte) {
            // exact alpha: luminance of the matte → alpha, then un-premultiply against black
            var fx = fill.property('ADBE Effect Parade');
            var sm = fx.addProperty('ADBE Set Matte3');
            sm.property(1).setValue(matte.index);   // Take Matte From Layer
            sm.property(2).setValue(5);             // Use For Matte: Luminance
            fx.addProperty('ADBE Remove Color Matting');
        } else if (!proF) {
            fill.blendingMode = BlendingMode.SCREEN;
        }
        // hide during the testimonies
        if (q.cuts) {
            for (var c = 0; c < q.cuts.length; c++) {
                var ca = base.offset + q.cuts[c][0], cb = base.offset + q.cuts[c][1];
                holdKeys(fill.property('ADBE Transform Group').property('ADBE Opacity'), [[t0, 100, 1], [ca, 0, 1], [cb, 100, 1]]);
                bo.setValueAtTime(ca, 0); bo.setValueAtTime(cb, 100);
                for (var k = 1; k <= bo.numKeys; k++) {
                    var kt = bo.keyTime(k);
                    if (Math.abs(kt - ca) < 1e-3 || Math.abs(kt - cb) < 1e-3) bo.setInterpolationTypeAtKey(k, KeyframeInterpolationType.HOLD, KeyframeInterpolationType.HOLD);
                }
                // the key just before the cut must hold too, so the background drops to 0 at once
                var kb = 0;
                for (var k2 = 1; k2 <= bo.numKeys; k2++) if (bo.keyTime(k2) < ca - 1e-3) kb = k2;
                if (kb) bo.setInterpolationTypeAtKey(kb, bo.keyInInterpolationType(kb), KeyframeInterpolationType.HOLD);
            }
        }
        var mk = new MarkerValue(q.name);
        comp.markerProperty.setValueAtTime(t0, mk);
        report.push(q.id + '  ' + t0.toFixed(2) + ' s');
    }
    ctl.moveToBeginning();
    app.endUndoGroup();

    alert('Motion graphics colocados en «' + comp.name + '»\n' +
        (base.layer ? 'Video base: «' + base.layer.name + '» (inicio ' + base.offset.toFixed(2) + ' s)\n' : 'No identifiqué el video base; tiempos desde 0 s.\n') +
        report.join('\n') + (missing.length ? '\n\nFaltan archivos: ' + missing.join(', ') : '') +
        '\n\nOpacidad del fondo negro: «MG · Control» › Fondo (%).');
})();
