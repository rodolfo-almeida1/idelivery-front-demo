/**
 * pdf-parse v2 usa pdfjs-dist, que espera APIs de browser (DOMMatrix, Path2D, etc.).
 * No Node.js elas não existem por padrão — isso gerava "DOMMatrix is not defined".
 * Chame antes de importar/usar `pdf-parse` em rotas API.
 */
export function ensurePdfjsNodePolyfills(): void {
  if (typeof globalThis.DOMMatrix !== 'undefined') return

  /** Evita conflito com tipos do lib.dom em `globalThis`. */
  const w = globalThis as unknown as Record<string, unknown>

  class DOMMatrixReadOnlyPoly {
    a = 1
    b = 0
    c = 0
    d = 1
    e = 0
    f = 0
    m41 = 0
    m42 = 0
    m43 = 0
    m44 = 1
    is2D = true
    isIdentity = true
    constructor(init?: string | number[]) {
      if (Array.isArray(init) && init.length >= 6) {
        this.a = Number(init[0]) || 1
        this.b = Number(init[1]) || 0
        this.c = Number(init[2]) || 0
        this.d = Number(init[3]) || 1
        this.e = Number(init[4]) || 0
        this.f = Number(init[5]) || 0
      }
    }
    multiply() {
      return new DOMMatrixReadOnlyPoly()
    }
    translate() {
      return new DOMMatrixReadOnlyPoly()
    }
    scale() {
      return new DOMMatrixReadOnlyPoly()
    }
    rotate() {
      return new DOMMatrixReadOnlyPoly()
    }
    invert() {
      return new DOMMatrixReadOnlyPoly()
    }
    toString() {
      return `matrix(${this.a},${this.b},${this.c},${this.d},${this.e},${this.f})`
    }
  }

  class DOMMatrixPoly extends DOMMatrixReadOnlyPoly {
    multiplySelf() {
      return this
    }
    preMultiplySelf() {
      return this
    }
    translateSelf() {
      return this
    }
    scaleSelf() {
      return this
    }
    rotateSelf() {
      return this
    }
    invertSelf() {
      return this
    }
  }

  w.DOMMatrixReadOnly = DOMMatrixReadOnlyPoly
  w.DOMMatrix = DOMMatrixPoly

  if (typeof globalThis.DOMPoint === 'undefined') {
    w.DOMPoint = class DOMPointPoly {
      x = 0
      y = 0
      z = 0
      w = 1
      constructor(x = 0, y = 0, z = 0, w = 1) {
        this.x = x
        this.y = y
        this.z = z
        this.w = w
      }
    } as unknown as typeof DOMPoint
  }

  if (typeof globalThis.Path2D === 'undefined') {
    w.Path2D = class Path2DPoly {
      constructor(..._args: unknown[]) {}
      addPath() {}
      closePath() {}
      moveTo() {}
      lineTo() {}
      bezierCurveTo() {}
      quadraticCurveTo() {}
      arc() {}
      arcTo() {}
      ellipse() {}
      rect() {}
    } as unknown as typeof Path2D
  }
}
