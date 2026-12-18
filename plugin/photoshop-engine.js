/**
 * NeonResize Pro v1.1.0 — Motor Não-Destrutivo com BatchPlay para Adobe Photoshop (UXP)
 *
 * Por que este motor adapta as camadas FIELMENTE ao original sem rasterizar:
 * 1. Duplica o PSD em nova aba e redimensiona o canvas mantendo todas as camadas intactas.
 * 2. Usa BatchPlay `select` + `transform` (com `scaleStyles: true`) — muito mais confiável
 *    que `layer.scale()` do DOM porque funciona em Grupos inteiros, Textos, Smart Objects,
 *    Vetores, Máscaras e Layer Styles simultaneamente sem rasterizar nada!
 * 3. No modo "Fiel Inteligente" (padrão):
 *    - Identifica a camada de fundo (camada base/background) e aplica escala COVER para
 *      preencher 100% do novo formato sem sobrar faixas vazias.
 *    - Agrupa matematicamente TODAS as camadas de conteúdo (textos, fotos, grupos, logos)
 *      e aplica a MESMA escala proporcional (CONTAIN) + centralização exata, preservando
 *      100% da relação espacial da arte original (título no topo continua no topo, pessoas
 *      no centro continuam no centro, nada é cortado nem desalinhado!).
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

function isLikelyBackground(layer, indexFromTop, totalCount, docW, docH, bounds) {
  if (layer.isBackgroundLayer) return true;
  const lower = (layer.name || "").toLowerCase();
  if (
    lower.includes("background") ||
    lower.includes("fundo") ||
    lower === "bg" ||
    lower.startsWith("bg ") ||
    lower.endsWith(" bg")
  ) {
    return true;
  }
  // Apenas a camada mais de baixo (base) que cobre quase todo o canvas original
  const isBottomLayer = indexFromTop === totalCount - 1;
  if (isBottomLayer && bounds.width >= docW * 0.9 && bounds.height >= docH * 0.9) {
    return true;
  }
  return false;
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

  if (Math.abs(scale - 100) < 0.1 && moveX === 0 && moveY === 0) {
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

  // Coleta metadados das camadas visíveis de topo no documento original
  const visibleSource = Array.from(sourceDoc.layers).filter((l) => l.visible);
  const topLayersMeta = visibleSource.map((layer, idx) => {
    const bounds = getLayerBoundsPx(layer);
    return {
      index: idx,
      id: layer.id,
      name: layer.name,
      kind: String(layer.kind || "layer"),
      isAdjustment: isAdjustmentOrFillKind(layer),
      isBackground: isLikelyBackground(layer, idx, visibleSource.length, srcW, srcH, bounds),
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

  onProgress(`Adaptando camadas para ${ratioLabel} (${targetWidth}×${targetHeight})...`);

  await core.executeAsModal(
    async () => {
      let workDoc = sourceDoc;

      if (openInNewTab) {
        const cleanName = sourceDoc.name.replace(/\.[^.]+$/, "");
        workDoc = await sourceDoc.duplicate(`${cleanName} [${ratioLabel.replace(":", "x")}]`);
      }

      // Desbloqueia camada Background padrão se existir (não rasteriza nada)
      for (const layer of workDoc.layers) {
        if (layer.isBackgroundLayer) {
          layer.isBackgroundLayer = false;
        }
      }

      // Redimensiona apenas o Canvas a partir do centro
      await workDoc.resizeCanvas(targetWidth, targetHeight, constants.AnchorPosition.MIDDLECENTER);

      const visibleWork = Array.from(workDoc.layers).filter((l) => l.visible);
      const containScale = Math.min(targetWidth / srcW, targetHeight / srcH);
      const coverScale = Math.max(targetWidth / srcW, targetHeight / srcH);

      // MODO 1: IA (camada por camada com BatchPlay)
      if (layoutMode === "ai" && aiPlanMap) {
        for (let i = 0; i < visibleWork.length; i++) {
          const layer = visibleWork[i];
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

      // MODO 2: 100% PROPORCIONAL (CONTAIN) ou PREENCHER TUDO (COVER)
      // Transforma TODAS as camadas juntas como um bloco único para manter 100% fiel ao original!
      if (layoutMode === "contain" || layoutMode === "cover") {
        const scale = layoutMode === "cover" ? coverScale : containScale;
        const transformable = [];
        const lockedRestore = [];

        for (let i = 0; i < visibleWork.length; i++) {
          const layer = visibleWork[i];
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

      // MODO 3 (PADRÃO): FIEL INTELIGENTE
      // - Camadas de fundo cobrem 100% do novo canvas (COVER) sem deixar borda vazia
      // - Todas as camadas de conteúdo (textos, fotos, logos, grupos) são transformadas
      //   JUNTAS proporcionalmente (CONTAIN) mantendo a composição 100% fiel ao original,
      //   sem cortar títulos no topo nem desalinhar elementos!
      const bgLayers = [];
      const contentLayers = [];
      const lockedRestore = [];

      for (let i = 0; i < visibleWork.length; i++) {
        const layer = visibleWork[i];
        const meta = topLayersMeta[i];
        if (!meta || meta.isAdjustment) continue;

        if (layer.allLocked) {
          layer.allLocked = false;
          lockedRestore.push(layer);
        }

        if (meta.isBackground) {
          bgLayers.push(layer);
        } else {
          contentLayers.push(layer);
        }
      }

      try {
        // 1. Adapta fundo com COVER (preenche 100% sem bordas vazias)
        if (bgLayers.length > 0) {
          await selectLayerIds(bgLayers.map((l) => l.id));
          await transformSelectedLayers({
            scalePercent: coverScale * 100,
            dx: 0,
            dy: 0,
          });
        }

        // 2. Adapta todo o conteúdo em conjunto com CONTAIN (fiel ao layout original, zero corte!)
        if (contentLayers.length > 0) {
          // Escala levemente confortável (96% do contain para garantir respiro nas bordas)
          const safeContain = containScale * 0.98;
          await selectLayerIds(contentLayers.map((l) => l.id));
          await transformSelectedLayers({
            scalePercent: safeContain * 100,
            dx: 0,
            dy: 0,
          });

          // Centraliza o bloco de conteúdo se tiver saído fora dos limites do novo canvas
          let minL = Infinity;
          let minT = Infinity;
          let maxR = -Infinity;
          let maxB = -Infinity;

          for (const l of contentLayers) {
            const b = getLayerBoundsPx(l);
            if (b.width === 0 || b.height === 0) continue;
            // Ignora camadas gigantes (ex: glow/vinheta maior que o canvas)
            if (b.width > targetWidth * 1.4 && b.height > targetHeight * 1.4) continue;
            if (b.left < minL) minL = b.left;
            if (b.top < minT) minT = b.top;
            if (b.right > maxR) maxR = b.right;
            if (b.bottom > maxB) maxB = b.bottom;
          }

          if (isFinite(minL) && isFinite(minT)) {
            const margin = Math.round(Math.min(targetWidth, targetHeight) * 0.03);
            let fixX = 0;
            let fixY = 0;

            if (minT < margin) fixY = margin - minT;
            else if (maxB > targetHeight - margin) fixY = targetHeight - margin - maxB;

            if (minL < margin) fixX = margin - minL;
            else if (maxR > targetWidth - margin) fixX = targetWidth - margin - maxR;

            if (Math.abs(fixX) > 2 || Math.abs(fixY) > 2) {
              await selectLayerIds(contentLayers.map((l) => l.id));
              await transformSelectedLayers({
                scalePercent: 100,
                dx: fixX,
                dy: fixY,
              });
            }
          }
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
