/**
 * NeonResize Pro v1.4.0 — Motor estilo SmartResize (100% não-destrutivo)
 *
 * Fluxo:
 * 1. Duplica o PSD (original intacto).
 * 2. Lê cada camada/grupo de topo (entra em grupos que cobrem a tela inteira) e junta
 *    camadas com Clipping Mask à sua camada base (movem juntas).
 * 3. O Layout Planner calcula para cada elemento: escala única + nova posição preservando
 *    as distâncias proporcionais às bordas (sem sobreposições, sem cortar nada).
 * 4. Redimensiona o canvas e aplica transform (BatchPlay, com scaleStyles) camada por camada.
 *    Textos continuam textos, Smart Objects continuam Smart Objects, efeitos escalam junto.
 */

const photoshop = require("photoshop");
const { app, core, action, constants } = photoshop;

const ADJ_RE =
  /adjustment|curves|levels|brightness|exposure|vibrance|huesaturation|colorbalance|blackandwhite|photofilter|channelmixer|colorlookup|selectivecolor|gradientmap|invert|posterize|threshold/;
const FILL_RE = /solidcolor|gradientfill|patternfill/;
const BG_NAME_RE = /(^|[\s_\-.])(bg|fundo|background|textura|texture|ruido|ruído|grain|noise)([\s_\-.\d]|$)/i;

function numVal(v) {
  if (typeof v === "number") return v;
  if (v && typeof v._value === "number") return v._value;
  return 0;
}

function boundsOf(layer) {
  const b = layer.boundsNoEffects || layer.bounds;
  const left = numVal(b.left);
  const top = numVal(b.top);
  const right = numVal(b.right);
  const bottom = numVal(b.bottom);
  return { left, top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

const kindOf = (layer) => String(layer.kind || "").toLowerCase();
const isAdjustment = (layer) => ADJ_RE.test(kindOf(layer));
const isGroup = (layer) => kindOf(layer).includes("group");

/**
 * Converte a árvore de camadas em "unidades" de layout.
 * A ordem é determinística (mesma em documentos duplicados).
 */
function collectUnits(layerList, srcW, srcH, out, depth) {
  let current = null;
  for (let i = layerList.length - 1; i >= 0; i--) {
    const layer = layerList[i];
    if (isAdjustment(layer)) continue;

    const box = boundsOf(layer);

    if (layer.isClippingMask && current) {
      current.layers.push(layer);
      continue;
    }
    if (box.width < 1 || box.height < 1) {
      current = null;
      continue;
    }

    const coversCanvas = box.width >= srcW * 0.9 && box.height >= srcH * 0.9;

    // Grupo que ocupa a tela inteira -> entra nele e trata cada filho separadamente
    if (isGroup(layer) && coversCanvas && depth < 4 && layer.layers && layer.layers.length > 1) {
      collectUnits(layer.layers, srcW, srcH, out, depth + 1);
      current = null;
      continue;
    }

    const kind = kindOf(layer);
    const big = box.width >= srcW * 0.6 && box.height >= srcH * 0.6;
    const isBackground =
      !!layer.isBackgroundLayer ||
      coversCanvas ||
      (big && (FILL_RE.test(kind) || BG_NAME_RE.test(layer.name || "")));

    current = {
      key: String(out.length),
      base: layer,
      layers: [layer],
      box,
      isBackground,
      visible: layer.visible,
      name: layer.name,
      kind,
    };
    out.push(current);
  }
  return out;
}

async function selectLayer(id) {
  await action.batchPlay(
    [{ _obj: "select", _target: [{ _ref: "layer", _id: id }], makeVisible: false }],
    {}
  );
}

async function scaleActiveFromTopLeft(pct) {
  await action.batchPlay(
    [
      {
        _obj: "transform",
        _target: [{ _ref: "layer", _enum: "ordinal", _value: "targetEnum" }],
        freeTransformCenterState: { _enum: "quadCenterState", _value: "QCSCorner0" },
        width: { _unit: "percentUnit", _value: pct },
        height: { _unit: "percentUnit", _value: pct },
        linked: true,
        scaleStyles: true,
        interfaceIconFrameDimmed: { _enum: "interpolationType", _value: "bicubicAutomatic" },
      },
    ],
    {}
  );
}

async function moveActiveBy(dx, dy) {
  await action.batchPlay(
    [
      {
        _obj: "move",
        _target: [{ _ref: "layer", _enum: "ordinal", _value: "targetEnum" }],
        to: {
          _obj: "offset",
          horizontal: { _unit: "pixelsUnit", _value: dx },
          vertical: { _unit: "pixelsUnit", _value: dy },
        },
      },
    ],
    {}
  );
}

async function withEditable(layer, fn) {
  const wasLocked = !!layer.allLocked;
  const wasVisible = !!layer.visible;
  try {
    if (wasLocked) layer.allLocked = false;
    if (!wasVisible) layer.visible = true;
    await fn();
  } finally {
    try {
      if (!wasVisible) layer.visible = false;
      if (wasLocked) layer.allLocked = true;
    } catch (e) {
      /* ignora */
    }
  }
}

async function applyUnit(unit, target, errors) {
  const s = target.scale;
  const curBase = boundsOf(unit.base);

  // Calcula destino de todos os membros ANTES de transformar (base + clipping masks)
  const plans = unit.layers.map((m) => {
    const cur = boundsOf(m);
    return {
      m,
      cur,
      desiredLeft: target.left + (cur.left - curBase.left) * s,
      desiredTop: target.top + (cur.top - curBase.top) * s,
    };
  });

  for (const p of plans) {
    if (p.cur.width < 1 || p.cur.height < 1) continue;
    try {
      await withEditable(p.m, async () => {
        await selectLayer(p.m.id);
        if (Math.abs(s - 1) > 0.0005) {
          await scaleActiveFromTopLeft(s * 100);
        }
        const nb = boundsOf(p.m);
        const dx = Math.round(p.desiredLeft - nb.left);
        const dy = Math.round(p.desiredTop - nb.top);
        if (dx !== 0 || dy !== 0) {
          await moveActiveBy(dx, dy);
        }
      });
    } catch (err) {
      errors.push(`${p.m.name}: ${err && err.message ? err.message : err}`);
    }
  }
}

function summarizeUnits(units) {
  return units.map((u, i) => ({
    index: i,
    name: u.name,
    kind: u.kind,
    isBackgroundGuess: u.isBackground,
    left: Math.round(u.box.left),
    top: Math.round(u.box.top),
    width: Math.round(u.box.width),
    height: Math.round(u.box.height),
  }));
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
  const Planner = window.NeonLayoutPlanner;
  if (!Planner) throw new Error("Layout Planner não carregado. Reinstale o plugin.");

  const sourceDoc = app.activeDocument;
  const srcW = sourceDoc.width;
  const srcH = sourceDoc.height;

  // Leitura (fora da modal) para a IA, se necessário
  let aiHints = null;
  if (layoutMode === "ai") {
    onProgress("IA analisando as camadas (modo seguro, sem bagunçar o layout)...");
    const preview = collectUnits(sourceDoc.layers, srcW, srcH, [], 0);
    aiHints = await window.NeonAILayout.requestAIHints({
      provider: aiConfig?.provider || "openai",
      apiKey: aiConfig?.apiKey || "",
      sourceWidth: srcW,
      sourceHeight: srcH,
      targetWidth,
      targetHeight,
      units: summarizeUnits(preview),
    });
  }

  onProgress(`Adaptando camadas para ${ratioLabel} (${targetWidth}×${targetHeight})...`);

  const errors = [];
  let planInfo = null;
  let unitCount = 0;

  await core.executeAsModal(
    async () => {
      let workDoc = sourceDoc;
      if (openInNewTab) {
        const cleanName = sourceDoc.name.replace(/\.[^.]+$/, "");
        workDoc = await sourceDoc.duplicate(`${cleanName} [${ratioLabel.replace(":", "x")}]`);
      }

      // Background travado -> camada normal (não rasteriza nada)
      for (const layer of workDoc.layers) {
        if (layer.isBackgroundLayer) layer.isBackgroundLayer = false;
      }

      const units = collectUnits(workDoc.layers, srcW, srcH, [], 0);
      unitCount = units.length;

      // Ajustes da IA: só classificação de fundo + limite de ampliação (sempre com checagem de colisão)
      let maxBoost = 1.5;
      if (aiHints) {
        if (Array.isArray(aiHints.backgrounds)) {
          const bgSet = new Set(aiHints.backgrounds.map(Number));
          units.forEach((u, i) => {
            const big = u.box.width >= srcW * 0.5 && u.box.height >= srcH * 0.5;
            // IA só pode marcar como fundo camadas grandes; nunca desfaz a detecção automática
            if (bgSet.has(i) && big) u.isBackground = true;
          });
        }
        if (typeof aiHints.maxBoost === "number") {
          maxBoost = Math.max(1, Math.min(1.5, aiHints.maxBoost));
        }
      }

      if (layoutMode === "contain") {
        // 100% Proporcional: mesma lógica, sem ampliar nada
        maxBoost = 1;
      } else if (layoutMode === "cover") {
        // Preencher Tudo: a composição inteira escala junta até cobrir a tela
        units.forEach((u) => (u.isBackground = true));
      }

      const plan = Planner.planLayout({
        srcW,
        srcH,
        dstW: targetWidth,
        dstH: targetHeight,
        units: units.map((u) => ({ key: u.key, box: u.box, isBackground: u.isBackground, visible: u.visible })),
        maxBoost,
      });
      planInfo = plan;

      await workDoc.resizeCanvas(targetWidth, targetHeight, constants.AnchorPosition.MIDDLECENTER);

      // Fundos primeiro, depois conteúdo
      const ordered = units.filter((u) => u.isBackground).concat(units.filter((u) => !u.isBackground));
      let done = 0;
      for (const unit of ordered) {
        const target = plan.targets[unit.key];
        if (!target) continue;
        await applyUnit(unit, target, errors);
        done++;
        if (done % 5 === 0) onProgress(`Adaptando camadas... ${done}/${ordered.length}`);
      }
    },
    { commandName: `NeonResize Pro (${ratioLabel})` }
  );

  if (errors.length) console.warn("NeonResize — camadas preservadas sem transformar:", errors);

  return {
    ratioLabel,
    targetWidth,
    targetHeight,
    layersCount: unitCount,
    scalePercent: planInfo ? Math.round(planInfo.scale * 100) : 100,
    skipped: errors.length,
  };
}

window.NeonPSEngine = { resizeActiveDocument, collectUnits };
