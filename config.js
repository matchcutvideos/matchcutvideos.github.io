// Which ball finders this copy offers. MatchCut Web (laptop copy) has both; the public GitHub copy offers RF only.
export const FINDERS = ['rf'];
// Files over 10 MB are cut into this many pieces in the public copy: {'path': pieces}
export const PIECES = {'models/rf2-half.onnx': 7, 'models/rf2-full.onnx': 12, 'vendor/ort/ort-wasm-simd-threaded.asyncify.wasm': 4};
// SPL logo and the league's "of the week" cards
export const BRAND = true;
