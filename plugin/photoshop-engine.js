/**
 * NeonResize Pro v1.2.0 — Motor Não-Destrutivo com BatchPlay + Extensão Inteligente de Fundo
 *
 * Resolve 100% do problema de adaptação de proporções (ex: 1:1 -> 4:5, 9:16, 16:9):
 * 1. ZERO rasterização das camadas originais (textos, Smart Objects, grupos, efeitos e máscaras intactos).
 * 2. No modo "Fiel Inteligente":
 *    - Mantém TODA a composição original inteira (100% de largura/altura sem cortar rostos nem títulos).
 *    - Se sobrar espaço nas bordas (topo/rodapé ou laterais) por mudança de proporção, cria
 *      automaticamente UMA camada separada e editável no fundo ("NeonResize — Extensão de Fundo")
 *      baseada na própria arte (escalada em COVER + desfoque suave) para continuar as cores e luzes
 *      da cena sem faixas brancas nem quadriculado transparente!
 *    - E se o PSD já tiver camadas puras de fundo (bg/fundo/solid/grain), expande elas em COVER.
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

function isAdjustmentOrFillKind(layer) {
  const k = String(layer.kind || "").toLowerCase();
  return (
    k.includes("adjustment") ||
    k.includes("curves") ||
    k.includes("levels") ||
    k.includes("brightness") ||
    k.includes("exposure") ||
    k.includes("vibrance") ||
    k.includes("huesaturation") ||
    k.includes("colorbalance") ||
    k.includes("blackandwhite") ||
    k.includes("photofilter") ||
    k.includes("channelmixer") ||
    k.includes("colorlookup") ||
    k.includes("selectivecolor") ||
    k.includes("gradientmap")
  );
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

async function selectLayerIds(layerIds) {
  if (!layerIds.length) return;
  await action.batchPlay(
    [
      {
        _obj: "select",
        _target: layerIds.map((id) => ({ _ref: "layer", _id: id })),
        makeVisible: false,
      },
    ],
    {}
  );
}

async function transformSelectedLayers({ scalePercent, dx, dy }) {
  const scale = Math.max(5, Math.min(800, Number(scalePercent) || 100));
  const moveX = Math.round(dx || 0);
  const moveY = Math.round(dy || 0);

  if (Math.abs(scale - 100) < 0.05 && moveX === 0 && moveY === 0) {
    return;
  }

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

/**
 * Cria uma camada separada e editável no fundo ("NeonResize — Extensão de Fundo")
 * usando uma cópia da cena original (antes de mudar o canvas), ampliada em COVER + blur suave.
 * Nunca toca nem rasteriza nenhuma das camadas originais!
 */
async function createSmartBackdropExtension(workDoc, coverScale) {
  try {
    // 1. Cria uma camada mesclada temporária só para servir de extensão de cor/iluminação atrás da arte
    await action.batchPlay(
      [
        {
          _obj: "make",
          _target: [{ _ref: "layer" }],
          using: { _obj: "layer", name: "NeonResize — Extensão de Fundo" },
        },
        {
          _obj: "mergeVisible",
          duplicate: true,
        },
      ],
      {}
    );

    const backdropLayer = workDoc.activeLayers?.[0];
    if (!backdropLayer) return null;

    backdropLayer.name = "NeonResize — Extensão de Fundo";

    // Move para o fundo de todas as camadas (atrás da arte original)
    const bottomLayer = workDoc.layers[workDoc.layers.length - 1];
    if (bottomLayer && bottomLayer.id !== backdropLayer.id) {
      backdropLayer.move(bottomLayer, constants.ElementPlacement.PLACEAFTER);
    }

    // Expande para cobrir 100% do novo formato + leve sobra (106%) e aplica desfoque suave
    await selectLayerIds([backdropLayer.id]);
    await transformSelectedLayers({
      scalePercent: coverScale * 106,
      dx: 0,
      dy: 0,
    });

    await action.batchPlay(
      [
        {
          _obj: "gaussianBlur",
          radius: { _unit: "pixelsUnit", _value: 36 },
        },
      ],
      {}
    );

    return backdropLayer;
  } catch (err) {
    console.warn("Extensão de fundo opcional não aplicada:", err);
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
      isAdjustment: isAdjustmentOrFillKind(layer),
      isPureBg: isPureBackgroundLayer(layer),
      left: Math.round(bounds.left),
      top: Math.round(bounds.top),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
      centerX: Math.round(bounds.centerX),
      centerY: Math.round(bounds.centerY),
    };
  });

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
      const aspectChanged = Math.abs(srcW / srcH - targetWidth / targetHeight) > 0.03;

      // Lista das camadas originais visíveis antes de criar qualquer extensão de fundo
      const originalVisibleWork = Array.from(workDoc.layers).filter((l) => l.visible);

      // No modo Fiel Inteligente, se a proporção mudou, cria a extensão suave de fundo
      // ANTES de expandir o canvas (capturando a cena exata original)
      let backdropLayer = null;
      if (layoutMode === "smart" && aspectChanged) {
        // Redimensiona canvas depois de gerar a cópia da cena
        await action.batchPlay(
          [
            {
              _obj: "make",
              _target: [{ _ref: "layer" }],
              using: { _obj: "layer", name: "NeonResize — Extensão de Fundo" },
            },
            {
              _obj: "mergeVisible",
              duplicate: true,
            },
          ],
          {}
        );
        backdropLayer = workDoc.activeLayers?.[0] || null;
        if (backdropLayer) {
          backdropLayer.name = "NeonResize — Extensão de Fundo";
          const bottomLayer = workDoc.layers[workDoc.layers.length - 1];
          if (bottomLayer && bottomLayer.id !== backdropLayer.id) {
            backdropLayer.move(bottomLayer, constants.ElementPlacement.PLACEAFTER);
          }
        }
      }

      // Agora redimensiona o Canvas para o tamanho destino a partir do centro
      await workDoc.resizeCanvas(targetWidth, targetHeight, constants.AnchorPosition.MIDDLECENTER);

      // Aplica escala COVER + desfoque suave na camada de extensão de fundo (se criada)
      if (backdropLayer) {
        try {
          await selectLayerIds([backdropLayer.id]);
          await transformSelectedLayers({
            scalePercent: coverScale * 108,
            dx: 0,
            dy: 0,
          });
          await action.batchPlay(
            [
              {
                _obj: "gaussianBlur",
                radius: { _unit: "pixelsUnit", _value: 40 },
              },
            ],
            {}
          );
        } catch (bgErr) {
          console.warn("Falha leve na extensão de fundo:", bgErr);
        }
      }

      // MODO IA (camada por camada)
      if (layoutMode === "ai" && aiPlanMap) {
        for (let i = 0; i < originalVisibleWork.length; i++) {
          const layer = originalVisibleWork[i];
          const meta = topLayersMeta[i];
          if (!meta || meta.isAdjustment) continue;

          const wasLocked = layer.allLocked;
          if (wasLocked) layer.allLocked = false;

          try {
            const plan = aiPlanMap.get(meta.id);
            if (!plan) continue;
            const cur = getLayerBoundsPx(layer);
            if (cur.width === 0 || cur.height === 0) continue;

            await selectLayerIds([layer.id]);
            await transformSelectedLayers({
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

      // MODO COVER ou CONTAIN (todas as camadas originais juntas)
      if (layoutMode === "cover" || layoutMode === "contain") {
        const scale = layoutMode === "cover" ? coverScale : containScale;
        const transformable = [];
        const lockedRestore = [];

        for (let i = 0; i < originalVisibleWork.length; i++) {
          const layer = originalVisibleWork[i];
          const meta = topLayersMeta[i];
          if (meta?.isAdjustment) continue;
          if (layer.allLocked) {
            layer.allLocked = false;
            lockedRestore.push(layer);
          }
          transformable.push(layer);
        }

        try {
          if (transformable.length > 0) {
            await selectLayerIds(transformable.map((l) => l.id));
            await transformSelectedLayers({
              scalePercent: scale * 100,
              dx: 0,
              dy: 0,
            });
          }
        } finally {
          for (const l of lockedRestore) l.allLocked = true;
        }
        return;
      }

      // MODO FIEL INTELIGENTE (padrão):
      // - Camadas puras de fundo/ruído/cor sólida -> COVER (100% da tela)
      // - Todas as camadas da arte original -> CONTAIN 100% exato (encosta perfeitamente nas bordas sem cortar ninguém!)
      // - A extensão suave atrás garante zero faixas brancas ou transparentes!
      const pureBgLayers = [];
      const artLayers = [];
      const lockedRestore = [];

      for (let i = 0; i < originalVisibleWork.length; i++) {
        const layer = originalVisibleWork[i];
        const meta = topLayersMeta[i];
        if (!meta || meta.isAdjustment) continue;

        if (layer.allLocked) {
          layer.allLocked = false;
          lockedRestore.push(layer);
        }

        if (meta.isPureBg) {
          pureBgLayers.push(layer);
        } else {
          artLayers.push(layer);
        }
      }

      try {
        if (pureBgLayers.length > 0) {
          await selectLayerIds(pureBgLayers.map((l) => l.id));
          await transformSelectedLayers({
            scalePercent: coverScale * 100,
            dx: 0,
            dy: 0,
          });
        }

        if (artLayers.length > 0) {
          await selectLayerIds(artLayers.map((l) => l.id));
          await transformSelectedLayers({
            scalePercent: containScale * 100,
            dx: 0,
            dy: 0,
          });
        }
      } finally {
        for (const l of lockedRestore) l.allLocked = true;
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
