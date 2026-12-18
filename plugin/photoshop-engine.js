/**
 * NeonResize Pro — Motor Não-Destrutivo para Adobe Photoshop (UXP)
 * Prioridade absoluta: ZERO rasterização. Mantém textos, Smart Objects, formas,
 * grupos, máscaras e estilos de camada 100% editáveis.
 */

const photoshop = require("photoshop");
const { app, core, constants } = photoshop;

function getLayerBoundsPx(layer) {
  const b = layer.boundsNoEffects || layer.bounds;
  const left = typeof b.left === "number" ? b.left : b.left?._value || 0;
  const top = typeof b.top === "number" ? b.top : b.top?._value || 0;
  const right = typeof b.right === "number" ? b.right : b.right?._value || 0;
  const bottom = typeof b.bottom === "number" ? b.bottom : b.bottom?._value || 0;
  const width = Math.max(1, right - left);
  const height = Math.max(1, bottom - top);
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

function isLikelyBackground(layer, docW, docH, bounds) {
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
  const coversWidth = bounds.width >= docW * 0.92;
  const coversHeight = bounds.height >= docH * 0.92;
  return coversWidth && coversHeight;
}

function computeSmartTransform(layerMeta, srcW, srcH, dstW, dstH, mode) {
  const containScale = Math.min(dstW / srcW, dstH / srcH);
  const coverScale = Math.max(dstW / srcW, dstH / srcH);

  // Fundo sempre preenche a tela toda para não deixar bordas vazias
  if (mode === "cover" || (mode === "smart" && layerMeta.isBackground)) {
    return {
      scalePercent: coverScale * 100,
      targetCenterX: dstW / 2,
      targetCenterY: dstH / 2,
    };
  }

  if (mode === "contain") {
    const relX = layerMeta.centerX / srcW;
    const relY = layerMeta.centerY / srcH;
    const offsetX = (dstW - srcW * containScale) / 2;
    const offsetY = (dstH - srcH * containScale) / 2;
    return {
      scalePercent: containScale * 100,
      targetCenterX: offsetX + relX * srcW * containScale,
      targetCenterY: offsetY + relY * srcH * containScale,
    };
  }

  // Modo Inteligente Local (smart):
  // Preserva a hierarquia relativa (topo/centro/rodapé e esq/centro/dir) com margens seguras
  const relX = layerMeta.centerX / srcW;
  const relY = layerMeta.centerY / srcH;

  // Escala equilibrada entre contain e a média para não ficar minúsculo em 9:16
  const balancedScale = Math.min(
    containScale * 1.12,
    Math.min((dstW * 0.88) / layerMeta.width, (dstH * 0.88) / layerMeta.height)
  );
  const safeScale = Math.max(0.15, Math.min(balancedScale, coverScale));

  const newW = layerMeta.width * safeScale;
  const newH = layerMeta.height * safeScale;
  const marginX = dstW * 0.06;
  const marginY = dstH * 0.06;

  let targetX = relX * dstW;
  let targetY = relY * dstH;

  // Garante que textos e elementos não sejam cortados fora do canvas
  targetX = Math.max(marginX + newW / 2, Math.min(dstW - marginX - newW / 2, targetX));
  targetY = Math.max(marginY + newH / 2, Math.min(dstH - marginY - newH / 2, targetY));

  return {
    scalePercent: safeScale * 100,
    targetCenterX: targetX,
    targetCenterY: targetY,
  };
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

  // Coleta metadados das camadas de topo (antes de mexer em qualquer coisa)
  const topLayersMeta = [];
  for (const layer of sourceDoc.layers) {
    if (!layer.visible) continue;
    const bounds = getLayerBoundsPx(layer);
    topLayersMeta.push({
      id: layer.id,
      name: layer.name,
      kind: String(layer.kind || "layer"),
      isBackground: isLikelyBackground(layer, srcW, srcH, bounds),
      left: Math.round(bounds.left),
      top: Math.round(bounds.top),
      width: Math.round(bounds.width),
      height: Math.round(bounds.height),
      centerX: Math.round(bounds.centerX),
      centerY: Math.round(bounds.centerY),
    });
  }

  // Se o usuário escolheu Modo IA, calcula o plano de layout ANTES da modal de edição do PS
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

  onProgress(`Aplicando formato ${ratioLabel} (${targetWidth}×${targetHeight})...`);

  await core.executeAsModal(
    async () => {
      let workDoc = sourceDoc;

      if (openInNewTab) {
        const cleanName = sourceDoc.name.replace(/\.[^.]+$/, "");
        workDoc = await sourceDoc.duplicate(`${cleanName} [${ratioLabel.replace(":", "x")}]`);
      }

      // Desbloqueia camada Background padrão se existir (sem rasterizar nada)
      for (const layer of workDoc.layers) {
        if (layer.isBackgroundLayer) {
          layer.isBackgroundLayer = false;
        }
      }

      // Redimensiona apenas o Canvas a partir do centro (não destrói camadas)
      await workDoc.resizeCanvas(targetWidth, targetHeight, constants.AnchorPosition.MIDDLECENTER);

      const offsetX = (targetWidth - srcW) / 2;
      const offsetY = (targetHeight - srcH) / 2;

      // Mapeia camadas duplicadas pela ordem/nome para aplicar transformações não-destrutivas
      const visibleWorkLayers = Array.from(workDoc.layers).filter((l) => l.visible);

      for (let i = 0; i < visibleWorkLayers.length; i++) {
        const layer = visibleWorkLayers[i];
        const meta = topLayersMeta[i];
        if (!meta) continue;

        const wasLocked = layer.allLocked;
        if (wasLocked) layer.allLocked = false;

        try {
          const plan =
            aiPlanMap?.get(meta.id) ||
            computeSmartTransform(meta, srcW, srcH, targetWidth, targetHeight, layoutMode);

          const scalePct = Math.max(10, Math.min(600, Number(plan.scalePercent) || 100));

          // 1. Escala uniforme não-destrutiva (preserva texto editável, Smart Object, vetor, efeitos)
          if (Math.abs(scalePct - 100) > 0.5) {
            await layer.scale(scalePct, scalePct, constants.AnchorPosition.MIDDLECENTER);
          }

          // 2. Recalcula centro real após a escala e translada com precisão
          const currentBounds = getLayerBoundsPx(layer);
          const dx = Math.round(plan.targetCenterX - currentBounds.centerX);
          const dy = Math.round(plan.targetCenterY - currentBounds.centerY);

          if (dx !== 0 || dy !== 0) {
            await layer.translate(dx, dy);
          }
        } catch (layerErr) {
          // Camadas especiais (ex: Adjustment Layer global sem bounds) são mantidas intactas
          console.warn("Camada mantida intacta:", layer.name, layerErr);
        } finally {
          if (wasLocked) layer.allLocked = true;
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
