/**
 * NeonResize Pro v1.2.1 — Motor Não-Destrutivo com BatchPlay 100% compatível (PS 2024–2027)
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

/**
 * Seleciona 1 ou várias camadas com 100% de compatibilidade via BatchPlay
 * (seleciona a 1ª normal e adiciona as demais com addToSelection).
 */
async function selectLayerIds(layerIds) {
  if (!layerIds || layerIds.length === 0) return;

  const commands = [
    {
      _obj: "select",
      _target: [{ _ref: "layer", _id: layerIds[0] }],
      makeVisible: false,
    },
  ];

  for (let i = 1; i < layerIds.length; i++) {
    commands.push({
      _obj: "select",
      _target: [{ _ref: "layer", _id: layerIds[i] }],
      selectionModifier: {
        _enum: "selectionModifierType",
        _value: "addToSelection",
      },
      makeVisible: false,
    });
  }

  await action.batchPlay(commands, {});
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

async function createOptionalBackdropLayer(workDoc) {
  try {
    // Seleciona a camada do topo para garantir que a nova camada seja criada fora de grupos
    const topLayer = workDoc.layers[0];
    if (topLayer) {
      await selectLayerIds([topLayer.id]);
    }

    // Cria camada nova no topo + Stamp Visible (Ctrl+Shift+Alt+E) sem tocar nas originais
    await action.batchPlay(
      [
        {
          _obj: "make",
          _target: [{ _ref: "layer" }],
        },
        {
          _obj: "mergeVisible",
          duplicate: true,
        },
      ],
      {}
    );

    const backdrop = workDoc.activeLayers?.[0];
    if (!backdrop) return null;

    backdrop.name = "NeonResize — Extensão de Fundo";

    // Move para trás de todas as camadas via BatchPlay (nunca falha)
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

      // Guarda referências das camadas originais visíveis
      const originalVisibleWork = Array.from(workDoc.layers).filter((l) => l.visible);

      // No modo Fiel Inteligente, cria a extensão de fundo (cópia editável no fundo) ANTES de mudar o canvas
      let backdropLayer = null;
      if (layoutMode === "smart" && aspectChanged) {
        backdropLayer = await createOptionalBackdropLayer(workDoc);
      }

      // Redimensiona apenas o Canvas a partir do centro
      await workDoc.resizeCanvas(targetWidth, targetHeight, constants.AnchorPosition.MIDDLECENTER);

      // Expande + desfoca suavemente a extensão de fundo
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
          console.warn("Blur na extensão de fundo ignorado:", bgErr);
        }
      }

      // MODO IA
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

      // MODO COVER ou CONTAIN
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

      // MODO FIEL INTELIGENTE (padrão)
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
