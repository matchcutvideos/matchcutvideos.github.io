// Which ball finders the page offers, first one is the default. For a public page: ['rf'] (RF is Apache 2.0; YOLO is AGPL-3.0).
export const FINDERS = ['rf'];
// Big files cut into pieces for GitHub (made by publish.py). Empty: the files are whole.
export const PIECES = {'models/rf-full.onnx': 12, 'models/rf-half.onnx': 7, 'vendor/ort/ort-wasm-simd-threaded.asyncify.wasm': 4};
