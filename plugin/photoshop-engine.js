/**
 * NeonResize Pro v1.3.0 — Motor Profissional Não-Destrutivo (resizeImage + resizeCanvas + Extensão Inteligente)
 *
 * Por que este motor é 100% fiel e nunca corta títulos nem desalinha camadas:
 * - `workDoc.resizeImage(w, h)` no Photoshop NÃO rasteriza nenhuma camada: textos continuam textos
 *   editáveis (fonte ajustada proporcionalmente), Smart Objects continuam Smart Objects, vetores,
 *   grupos, máscaras, clipping masks e Layer Styles permanecem 100% intactos!
 * - No modo "Fiel Inteligente":
 *   1. Calcula a escala exata (CONTAIN) para que TODA a arte (logo no topo, título, datas, pessoas)
 *      caiba 100% dentro do novo formato sem cortar nada.
 *   2. Cria uma camada separada e editável de Extensão de Fundo ("NeonResize — Extensão de Fundo")
 *      com as cores e luzes da própria cena para preencher as sobras (topo/base ou laterais) sem
 *      deixar faixas brancas ou transparentes.
 *   3. Camadas puras de fundo (bg/fundo/solid/gradient/ruído) são expandidas para 100% do canvas.
 */

const photoshop = require("photoshop");
const { app, core, action, constants } = photoshop;

function numVal(v) {
  if (typeof v === "number") return v;
  if (v && typeof v._value === "number") return v._value;
  return 0;
}

function getLayerBoundsPx(layer) {
  const b = layer.boundsNoEffects || layer.bounds;
  const left = numVal(b.left);
  const top = numVal(b.top);
  const right = numVal(b.right);
  const bottom = numVal(b.bottom);
  const width = Math.max(0, right - left);
  const height = Math.max(0, bottom - top);
  return {
    left,
    top,
    right,
    bottom,
    width,
    height,
    centerX: left + width / 2,
    centerY: top + height / 2,
  };
}

function isPureBackgroundLayer(layer) {
  if (layer.isBackgroundLayer) return true;
  const lower = (layer.name || "").toLowerCase();
  const kind = String(layer.kind || "").toLowerCase();
  if (kind.includes("solidcolor") || kind.includes("gradientfill") || kind.includes("patternfill")) {
    return true;
  }
  return (
    lower === "background" ||
    lower === "fundo" ||
    lower === "bg" ||
    lower.startsWith("bg ") ||
    lower.endsWith(" bg") ||
    lower.includes("ruido") ||
    lower.includes("ruído") ||
    lower.includes("grain") ||
    lower.includes("noise")
  );
}

async function selectSingleLayer(layerId) {
  await action.batchPlay(
    [
      {
        _obj: "select",
        _target: [{ _ref: "layer", _id: layerId }],
        makeVisible: false,
      },
    ],
    {}
  );
}

async function transformActiveLayer({ scalePercent, dx = 0, dy = 0 }) {
  const scale = Math.max(5, Math.min(800, Number(scalePercent) || 100));
  const moveX = Math.round(dx || 0);
  const moveY = Math.round(dy || 0);
  if (Math.abs(scale - 100) < 0.05 && moveX === 0 && moveY === 0) return;

  await action.batchPlay(
    [
      {
        _obj: "transform",
        _target: [{ _ref: "layer", _enum: "ordinal", _value: "targetEnum" }],
        freeTransformCenterState: {
          _enum: "quadCenterState",
          _value: "QCSAverage",
        },
        offset: {
          _obj: "offset",
          horizontal: { _unit: "pixelsUnit", _value: moveX },
          vertical: { _unit: "pixelsUnit", _value: moveY },
        },
        width: { _unit: "percentUnit", _value: scale },
        height: { _unit: "percentUnit", _value: scale },
        linked: true,
        scaleStyles: true,
        interfaceIconFrameDimmed: {
          _enum: "interpolationType",
          _value: "bicubicAutomatic",
        },
      },
    ],
    {}
  );
}

async function createOptionalBackdropLayer(workDoc) {
  try {
    const topLayer = workDoc.layers[0];
    if (topLayer) {
      await selectSingleLayer(topLayer.id);
    }

    await action.batchPlay(
      [
        { _obj: "make", _target: [{ _ref: "layer" }] },
        { _obj: "mergeVisible", duplicate: true },
      ],
      {}
    );

    const backdrop = workDoc.activeLayers?.[0];
    if (!backdrop) return null;

    backdrop.name = "NeonResize — Extensão de Fundo";

    await action.batchPlay(
      [
        {
          _obj: "move",
          _target: [{ _ref: "layer", _enum: "ordinal", _value: "targetEnum" }],
          to: { _ref: "layer", _enum: "ordinal", _value: "back" },
        },
      ],
      {}
    );

    return backdrop;
  } catch (err) {
    console.warn("Extensão de fundo ignorada:", err);
    return null;
  }
}

async function resizeActiveDocument({
  ratioLabel,
  targetWidth,
  targetHeight,
  openInNewTab = true,
  layoutMode = "smart",
  aiConfig = null,
  onProgress = () => {},
}) {
  if (!app.activeDocument) {
    throw new Error("Abra um arquivo PSD em camadas no Photoshop antes de redimensionar.");
  }

  const sourceDoc = app.activeDocument;
  const srcW = sourceDoc.width;
  const srcH = sourceDoc.height;

  const visibleSource = Array.from(sourceDoc.layers).filter((l) => l.visible);
  const topLayersMeta = visibleSource.map((layer, idx) => {
    const bounds = getLayerBoundsPx(layer);
    return {
      index: idx,
      id: layer.id,
      name: layer.name,
      kind: String(layer.kind || "layer"),
      isPureBg: isPureBackgroundLayer(layer),
      left: Math.round(bounds.left),
      top: Math.round(bounds.top),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
      centerX: Math.round(bounds.centerX),
      centerY: Math.round(bounds.centerY),
    };
  });

  // Se o Modo IA estiver ativo, pede o plano de layout antes de abrir a modal
  let aiPlanMap = null;
  if (layoutMode === "ai") {
    onProgress("Consultando IA para organizar as camadas sem rasterizar...");
    const transforms = await window.NeonAILayout.requestAILayoutPlan({
      provider: aiConfig?.provider || "openai",
      apiKey: aiConfig?.apiKey || "",
      sourceWidth: srcW,
      sourceHeight: srcH,
      targetWidth,
      targetHeight,
      layers: topLayersMeta,
    });
    aiPlanMap = new Map(transforms.map((t) => [Number(t.id), t]));
  }

  onProgress(`Adaptando arte para ${ratioLabel} (${targetWidth}×${targetHeight})...`);

  await core.executeAsModal(
    async () => {
      let workDoc = sourceDoc;

      if (openInNewTab) {
        const cleanName = sourceDoc.name.replace(/\.[^.]+$/, "");
        workDoc = await sourceDoc.duplicate(`${cleanName} [${ratioLabel.replace(":", "x")}]`);
      }

      // Desbloqueia Background padrão sem rasterizar nada
      for (const layer of workDoc.layers) {
        if (layer.isBackgroundLayer) {
          layer.isBackgroundLayer = false;
        }
      }

      const containScale = Math.min(targetWidth / srcW, targetHeight / srcH);
      const coverScale = Math.max(targetWidth / srcW, targetHeight / srcH);
      const aspectChanged = Math.abs(srcW / srcH - targetWidth / targetHeight) > 0.02;

      // MODO IA (reposiciona camada por camada usando o plano da IA)
      if (layoutMode === "ai" && aiPlanMap) {
        const visibleWork = Array.from(workDoc.layers).filter((l) => l.visible);
        await workDoc.resizeCanvas(targetWidth, targetHeight, constants.AnchorPosition.MIDDLECENTER);

        for (let i = 0; i < visibleWork.length; i++) {
          const layer = visibleWork[i];
          const meta = topLayersMeta[i];
          if (!meta) continue;
          const plan = aiPlanMap.get(meta.id);
          if (!plan) continue;

          const wasLocked = layer.allLocked;
          if (wasLocked) layer.allLocked = false;
          try {
            const cur = getLayerBoundsPx(layer);
            if (cur.width === 0 || cur.height === 0) continue;
            await selectSingleLayer(layer.id);
            await transformActiveLayer({
              scalePercent: Number(plan.scalePercent) || containScale * 100,
              dx: plan.targetCenterX - cur.centerX,
              dy: plan.targetCenterY - cur.centerY,
            });
          } catch (err) {
            console.warn("Camada preservada:", layer.name, err);
          } finally {
            if (wasLocked) layer.allLocked = true;
          }
        }
        return;
      }

      // MODO PREENCHER TUDO (COVER) — escala tudo proporcionalmente para preencher 100% sem sobras
      if (layoutMode === "cover") {
        const coverW = Math.max(1, Math.round(srcW * coverScale));
        const coverH = Math.max(1, Math.round(srcH * coverScale));
        await workDoc.resizeImage(coverW, coverH);
        await workDoc.resizeCanvas(targetWidth, targetHeight, constants.AnchorPosition.MIDDLECENTER);
        return;
      }

      // MODO 100% PROPORCIONAL (CONTAIN) — encaixa 100% da arte sem nenhum corte
      if (layoutMode === "contain") {
        const fitW = Math.max(1, Math.round(srcW * containScale));
        const fitH = Math.max(1, Math.round(srcH * containScale));
        await workDoc.resizeImage(fitW, fitH);
        await workDoc.resizeCanvas(targetWidth, targetHeight, constants.AnchorPosition.MIDDLECENTER);
        return;
      }

      // MODO FIEL INTELIGENTE (PADRÃO):
      // 1. Cria a camada editável de Extensão de Fundo antes do resize (captura a cena exata)
      let backdropLayer = null;
      if (aspectChanged) {
        backdropLayer = await createOptionalBackdropLayer(workDoc);
      }

      // 2. Redimensiona TODA a arte proporcionalmente (CONTAIN) com resizeImage:
      //    - ZERO rasterização! Textos, vetores, grupos, efeitos e Smart Objects 100% intactos
      //    - ZERO corte de título, logo ou rosto!
      const fitW = Math.max(1, Math.round(srcW * containScale));
      const fitH = Math.max(1, Math.round(srcH * containScale));
      await workDoc.resizeImage(fitW, fitH);

      // 3. Expande o Canvas para o tamanho destino exato (ex: 1080x1350)
      await workDoc.resizeCanvas(targetWidth, targetHeight, constants.AnchorPosition.MIDDLECENTER);

      // 4. Expande a camada de Extensão de Fundo + eventuais camadas puras de fundo (bg/solid/ruído)
      //    para preencher 100% do canvas destino sem faixas brancas ou transparentes!
      const fillRatio = Math.max(targetWidth / fitW, targetHeight / fitH);

      if (backdropLayer && fillRatio > 1.01) {
        try {
          await selectSingleLayer(backdropLayer.id);
          await transformActiveLayer({ scalePercent: fillRatio * 108 });
          await action.batchPlay(
            [
              {
                _obj: "gaussianBlur",
                radius: { _unit: "pixelsUnit", _value: 38 },
              },
            ],
            {}
          );
        } catch (err) {
          console.warn("Extensão de fundo não escalada:", err);
        }
      }

      if (fillRatio > 1.01) {
        for (const layer of workDoc.layers) {
          if (backdropLayer && layer.id === backdropLayer.id) continue;
          if (!layer.visible || !isPureBackgroundLayer(layer)) continue;

          const wasLocked = layer.allLocked;
          if (wasLocked) layer.allLocked = false;
          try {
            await selectSingleLayer(layer.id);
            await transformActiveLayer({ scalePercent: fillRatio * 102 });
          } catch (err) {
            console.warn("Camada bg preservada:", layer.name, err);
          } finally {
            if (wasLocked) layer.allLocked = true;
          }
        }
      }
    },
    { commandName: `NeonResize Pro (${ratioLabel})` }
  );

  return {
    ratioLabel,
    targetWidth,
    targetHeight,
    layersCount: topLayersMeta.length,
  };
}

window.NeonPSEngine = { resizeActiveDocument };
