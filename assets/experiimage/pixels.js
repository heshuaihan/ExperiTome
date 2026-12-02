/* SPDX-License-Identifier: MIT */
(() => {
  'use strict';
  const maxPixels = 16 * 1024 * 1024;
  function dimensions(width, height) {
    if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 || width * height > maxPixels)
      throw Error('图幅需在 1 至 16,777,216 像素内。请从原图导出目标平面或已记录坐标的裁剪图。');
  }
  function decodeTiff(buffer) {
    const v = new DataView(buffer);
    if (v.byteLength < 8) throw Error('TIFF 文件不完整。');
    const bom = v.getUint16(0);
    if (bom !== 0x4949 && bom !== 0x4d4d) throw Error('未识别 TIFF 字节序。');
    const le = bom === 0x4949;
    const u16 = offset => v.getUint16(offset, le);
    const u32 = offset => v.getUint32(offset, le);
    if (u16(2) !== 42) throw Error('仅支持经典 TIFF。BigTIFF 请先导出单个灰度平面。');
    const ifd = u32(4);
    if (ifd < 8 || ifd + 2 > v.byteLength) throw Error('TIFF 目录损坏。');
    const count = u16(ifd);
    const end = ifd + 2 + count * 12;
    if (end + 4 > v.byteLength) throw Error('TIFF 标签目录不完整。');
    const tags = new Map();
    for (let p = ifd + 2; p < end; p += 12) tags.set(u16(p), p);
    if (u32(end) || tags.has(330)) throw Error('这是多页或含子图的 TIFF。请先按通道、Z 和时间导出单个平面。');
    if (tags.has(322) || tags.has(324)) throw Error('暂不支持分块 TIFF，请另存为按条带组织的未压缩灰度 TIFF。');
    function field(tag, fallback) {
      const p = tags.get(tag);
      if (p === undefined) return fallback;
      const type = u16(p + 2), n = u32(p + 4);
      const size = {1:1, 2:1, 3:2, 4:4}[type];
      if (!size || !n || n > maxPixels) throw Error('TIFF 标签使用了不支持的数据类型或长度。');
      const offset = size * n <= 4 ? p + 8 : u32(p + 8);
      if (offset + n * size > v.byteLength) throw Error('TIFF 标签超出文件范围。');
      if (type === 2) return new TextDecoder().decode(new Uint8Array(buffer, offset, n));
      const read = type === 3 ? u16 : type === 4 ? u32 : i => v.getUint8(i);
      return Array.from({length:n}, (_, i) => read(offset + i * size));
    }
    const description = field(270, '');
    if (typeof description !== 'string' || /(?:^|\n)images=(?:[2-9]|\d{2,})\b/i.test(description) ||
        /\bSize[ZCT]=["'](?:[2-9]|\d{2,})["']/i.test(description))
      throw Error('文件描述中含多层、多通道或多时间点。请先导出单个灰度平面。');
    const scalar = (tag, fallback) => {
      const values = field(tag, [fallback]);
      if (!Array.isArray(values) || values.length !== 1) throw Error('仅支持单通道灰度 TIFF。');
      return values[0];
    };
    const width = scalar(256), height = scalar(257);
    dimensions(width, height);
    const bits = scalar(258, 1), photo = scalar(262);
    if (scalar(259, 1) !== 1 || scalar(317, 1) !== 1) throw Error('TIFF 含压缩或预测编码。请另存为未压缩 8/16 位单通道 TIFF。');
    if (scalar(266, 1) !== 1) throw Error('此 TIFF 使用非常规位序。请另存为标准位序的灰度 TIFF。');
    if (![0,1].includes(photo) || scalar(277, 1) !== 1 || scalar(339, 1) !== 1 || ![8,16].includes(bits))
      throw Error('仅支持 8/16 位无符号整数、单通道灰度 TIFF。');
    if (scalar(274, 1) !== 1) throw Error('TIFF 含方向变换。请导出左上为原点的单个平面。');
    const rows = scalar(278, height), offsets = field(273, []), lengths = field(279, []);
    if (!Number.isInteger(rows) || rows < 1 || !Array.isArray(offsets) || offsets.length !== Math.ceil(height / rows) || offsets.length !== lengths.length)
      throw Error('TIFF 条带索引与图幅不匹配。');
    const pixels = bits === 16 ? new Uint16Array(width * height) : new Uint8Array(width * height);
    let target = 0;
    for (let s = 0; s < offsets.length; s++) {
      const n = Math.min(rows, height - s * rows) * width;
      const bytes = n * bits / 8, start = offsets[s];
      if (lengths[s] < bytes || start + lengths[s] > v.byteLength) throw Error('TIFF 像素条带不完整。');
      if (bits === 8) pixels.set(new Uint8Array(buffer, start, n), target);
      else for (let i = 0; i < n; i++) pixels[target+i] = u16(start + 2*i);
      target += n;
    }
    return {width, height, bits, pixels, invert:photo === 0, source:'TIFF 原始灰度'};
  }

  function roiValid(roi, width, height) {
    return roi && [roi.x, roi.y, roi.w, roi.h].every(Number.isInteger) &&
      roi.x >= 0 && roi.y >= 0 && roi.w > 0 && roi.h > 0 && roi.x + roi.w <= width && roi.y + roi.h <= height;
  }
  function measure(image, roi, channel) {
    if (!roiValid(roi, image.width, image.height)) throw Error('ROI 超出图像范围。');
    const component = {R:0, G:1, B:2}[channel];
    if (!image.pixels && component === undefined) throw Error('请选择 RGB 测量通道。');
    let n = 0, sum = 0, min = Infinity, max = -Infinity;
    for (let y = roi.y; y < roi.y + roi.h; y++) {
      for (let x = roi.x; x < roi.x + roi.w; x++) {
        const i = y * image.width + x;
        if (!image.pixels && image.rgba[4*i+3] !== 255) continue;
        const value = image.pixels ? image.pixels[i] : image.rgba[4*i+component];
        n++; sum += value; min = Math.min(min, value); max = Math.max(max, value);
      }
    }
    return {n, mean:n ? sum/n : null, min:n ? min : null, max:n ? max : null, sum:n ? sum : null};
  }
  function synthetic(index) {
    const width = 320, height = 160;
    const pixels = new Uint16Array(width * height).fill(100);
    for (let x=0; x<width; x++) {
      const y = Math.floor(80 + 13 * Math.sin(x/43 + index/2));
      for (let dy=-2; dy<=2; dy++) pixels[(y+dy)*width+x] = 480;
    }
    for (let spot=0; spot<=index; spot++) {
      const x = 85 + spot*55, y = Math.floor(80 + 13*Math.sin(x/43 + index/2));
      for (let dy=-4; dy<=4; dy++) for (let dx=-4; dx<=4; dx++)
        if (dx*dx+dy*dy <= 16) pixels[(y+dy)*width+x+dx] = 3300;
    }
    // Upper-left 2 x 2 calibration area: 0, 1000, 2000, 3000.
    pixels[0]=0; pixels[1]=1000; pixels[width]=2000; pixels[width+1]=3000;
    return {width,height,bits:16,pixels,invert:false,source:'合成 16 位灰度'};
  }
  function csv(rows) {
    const escape = v => {
      let s = v == null ? '' : String(v);
      if (typeof v === 'string' && /^[\s]*[=+@-]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g,'""') + '"';
    };
    return '\ufeff' + rows.map(row=>row.map(escape).join(',')).join('\r\n') + '\r\n';
  }
  const api = {dimensions,decodeTiff,roiValid,measure,synthetic,csv};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else window.ExperiImagePixels = api;
})();
