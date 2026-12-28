// Cho Metro đóng gói mô hình .onnx như một asset (xem src/lib/mo-hinh-goc.ts).
const { getDefaultConfig } = require('expo/metro-config');

const config = getDefaultConfig(__dirname);
config.resolver.assetExts.push('onnx');

module.exports = config;
