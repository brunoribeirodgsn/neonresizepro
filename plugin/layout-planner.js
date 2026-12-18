/**
 * NeonResize Pro — Layout Planner (estilo SmartResize)
 *
 * Lógica pura (sem Photoshop) para poder ser testada no Node e usada no plugin UXP.
 *
 * Regras:
 * 1. Fundos (camadas que cobrem a tela, cor sólida, "bg"/"fundo") -> escala COVER centralizada.
 * 2. Conteúdo (textos, logos, fotos, grupos) -> MESMA escala para todos (mantém hierarquia),
 *    e cada elemento é reposicionado preservando a PROPORÇÃO DAS DISTÂNCIAS às bordas:
 *      - encostado na esquerda continua na esquerda, centralizado continua centralizado...
 *      - elementos que "sangram" para fora da arte continuam sangrando na mesma borda.
 *    Com a escala base (contain) isso é matematicamente livre de sobreposições.
 * 3. "Boost" inteligente: tenta aumentar os elementos (até cover) enquanto nenhum elemento
 *    novo se sobrepõe a outro e nada que estava dentro da arte sai dela.
 */
(function () {
  const TOL = 2;

  function boxesOverlap(a, b, tol) {
    const t = tol === undefined ? TOL : tol;
    return (
      a.left < b.left + b.width - t &&
      b.left < a.left + a.width - t &&
      a.top < b.top + b.height - t &&
      b.top < a.top + a.height - t
    );
  }

  function insideCanvas(b, w, h, tol) {
    const t = tol === undefined ? TOL : tol;
    return b.left >= -t && b.top >= -t && b.left + b.width <= w + t && b.top + b.height <= h + t;
  }

  function mapAxis(start, size, srcLen, dstLen, s) {
    const newSize = size * s;
    const l = start;
    const r = srcLen - (start + size);

    // Maior que a arte nos dois lados -> mantém centro relativo
    if (l < -TOL && r < -TOL) {
      const c = dstLen / 2 + (start + size / 2 - srcLen / 2) * s;
      return c - newSize / 2;
    }
    // Sangra pela borda inicial -> continua ancorado nela
    if (l < -TOL) return l * s;
    // Sangra pela borda final -> continua ancorado nela
    if (r < -TOL) return dstLen + -r * s - newSize;

    const L = Math.max(0, l);
    const R = Math.max(0, r);
    const g = L + R <= 0 ? 0.5 : L / (L + R);
    return (dstLen - newSize) * g;
  }

  function backgroundTarget(box, srcW, srcH, dstW, dstH) {
    const cover = Math.max(dstW / srcW, dstH / srcH);
    const cx = dstW / 2 + (box.left + box.width / 2 - srcW / 2) * cover;
    const cy = dstH / 2 + (box.top + box.height / 2 - srcH / 2) * cover;
    return {
      scale: cover,
      left: cx - (box.width * cover) / 2,
      top: cy - (box.height * cover) / 2,
      width: box.width * cover,
      height: box.height * cover,
    };
  }

  function contentTarget(box, srcW, srcH, dstW, dstH, s) {
    return {
      scale: s,
      left: mapAxis(box.left, box.width, srcW, dstW, s),
      top: mapAxis(box.top, box.height, srcH, dstH, s),
      width: box.width * s,
      height: box.height * s,
    };
  }

  /**
   * @param {object} p
   * @param {number} p.srcW
   * @param {number} p.srcH
   * @param {number} p.dstW
   * @param {number} p.dstH
   * @param {Array<{key:string, box:{left:number,top:number,width:number,height:number}, isBackground:boolean, visible?:boolean}>} p.units
   * @param {number} [p.maxBoost=1.5]
   */
  function planLayout(p) {
    const { srcW, srcH, dstW, dstH, units } = p;
    const maxBoostCfg = typeof p.maxBoost === "number" ? p.maxBoost : 1.5;

    const contain = Math.min(dstW / srcW, dstH / srcH);
    const cover = Math.max(dstW / srcW, dstH / srcH);

    const targets = {};
    for (const u of units) {
      if (u.isBackground) targets[u.key] = backgroundTarget(u.box, srcW, srcH, dstW, dstH);
    }

    const content = units.filter((u) => !u.isBackground && u.box.width > 0 && u.box.height > 0);
    const checkable = content.filter((u) => u.visible !== false);

    const originallyInside = checkable.filter((u) => insideCanvas(u.box, srcW, srcH));
    const freePairs = [];
    for (let i = 0; i < checkable.length; i++) {
      for (let j = i + 1; j < checkable.length; j++) {
        if (!boxesOverlap(checkable[i].box, checkable[j].box)) {
          freePairs.push([checkable[i], checkable[j]]);
        }
      }
    }

    function compute(s) {
      const map = {};
      for (const u of content) map[u.key] = contentTarget(u.box, srcW, srcH, dstW, dstH, s);
      return map;
    }

    function isValid(map) {
      for (const u of originallyInside) {
        if (!insideCanvas(map[u.key], dstW, dstH)) return false;
      }
      for (const [a, b] of freePairs) {
        if (boxesOverlap(map[a.key], map[b.key])) return false;
      }
      return true;
    }

    const upper = Math.max(1, Math.min(maxBoostCfg, cover / contain));
    let chosenBoost = 1;
    let chosen = compute(contain);

    for (let b = upper; b > 1.0001; b -= 0.02) {
      const candidate = compute(contain * b);
      if (isValid(candidate)) {
        chosenBoost = b;
        chosen = candidate;
        break;
      }
    }

    Object.assign(targets, chosen);

    return {
      contain,
      cover,
      boost: chosenBoost,
      scale: contain * chosenBoost,
      targets,
      valid: isValid(chosen),
    };
  }

  const api = { planLayout, mapAxis, boxesOverlap, insideCanvas, backgroundTarget, contentTarget };

  if (typeof window !== "undefined") window.NeonLayoutPlanner = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})();
