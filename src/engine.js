import * as THREE from 'three/webgpu';
// Ask for WebGPU patiently (the first request can fail while the browser starts its GPU process), then fall back to WebGL 2.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function createRenderer({ canvas, forceGL = false, power = 'high-performance', samples = 4 }) {
  let device = null, info = {}, why = '';
  if (!forceGL && navigator.gpu) {
    for (let n = 0; n < 5 && !device; n++) {
      for (const opt of [{ powerPreference: power }, {}]) { try { const a = await navigator.gpu.requestAdapter(opt); if (!a) { why = 'no adapter'; continue; } const i = a.info || {}; if (i.isFallbackAdapter || a.isFallbackAdapter) { why = 'software only'; continue; }
        const want = ['core-features-and-limits', 'float32-filterable', 'timestamp-query', 'texture-compression-bc', 'rg11b10ufloat-renderable', 'depth32float-stencil8', 'depth-clip-control', 'bgra8unorm-storage'].filter((f) => a.features.has(f));
        device = await a.requestDevice({ requiredFeatures: want, requiredLimits: { maxTextureDimension2D: Math.min(8192, a.limits.maxTextureDimension2D) } }); info = { vendor: i.vendor || '', arch: i.architecture || '', name: i.description || i.device || '' }; break; } catch (e) { why = String(e); } }
      if (!device) await sleep(60 + n * 140);
    }
  }
  const params = { canvas, antialias: samples > 0, samples, alpha: false, reversedDepthBuffer: true, powerPreference: power };
  if (device) params.device = device; else params.forceWebGL = true;
  const r = new THREE.WebGPURenderer(params); await r.init();
  const gpu = r.backend.isWebGPUBackend === true; if (!gpu) { const gl = r.backend.gl, e = gl.getExtension('WEBGL_debug_renderer_info'); info = { vendor: 'webgl', arch: '', name: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : '' }; }
  r.toneMapping = THREE.NoToneMapping; r.outputColorSpace = THREE.SRGBColorSpace; r.shadowMap.enabled = false; r.setClearColor(0x000000, 1);
  return { renderer: r, backend: gpu ? 'WebGPU' : 'WebGL 2', info, why, reversed: r.reversedDepthBuffer === true };
}
