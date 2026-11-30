/* =========================================================
   docx.js —— 读取 .docx（本质是 zip）并抽出正文
   只用浏览器内置的 DecompressionStream，不引入第三方库
   ========================================================= */
(function () {
  "use strict";

  var PM = (window.PM = window.PM || {});

  function u16(dv, off) { return dv.getUint16(off, true); }
  function u32(dv, off) { return dv.getUint32(off, true); }

  function findEOCD(dv) {
    var max = Math.min(dv.byteLength, 65557);
    for (var i = dv.byteLength - 22; i >= dv.byteLength - max && i >= 0; i--) {
      if (dv.getUint32(i, true) === 0x06054b50) return i;
    }
    return -1;
  }

  function decodeName(bytes) {
    try {
      return new TextDecoder("utf-8").decode(bytes);
    } catch (e) {
      var s = "";
      for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
      return s;
    }
  }

  async function inflateRaw(bytes) {
    if (typeof DecompressionStream === "undefined") {
      throw new Error("当前浏览器不支持解压（需要 Chrome/Edge 103+ 或新版 Safari）。");
    }
    var ds = new DecompressionStream("deflate-raw");
    var stream = new Blob([bytes]).stream().pipeThrough(ds);
    var buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function readZip(buffer) {
    var bytes = new Uint8Array(buffer);
    var dv = new DataView(buffer);
    var eocd = findEOCD(dv);
    if (eocd < 0) throw new Error("不是有效的 docx 文件（找不到 zip 结尾）。");

    var count = u16(dv, eocd + 10);
    var cdOff = u32(dv, eocd + 16);
    var entries = {};
    var p = cdOff;

    for (var i = 0; i < count; i++) {
      if (u32(dv, p) !== 0x02014b50) break;
      var method = u16(dv, p + 10);
      var compSize = u32(dv, p + 20);
      var nameLen = u16(dv, p + 28);
      var extraLen = u16(dv, p + 30);
      var commentLen = u16(dv, p + 32);
      var localOff = u32(dv, p + 42);
      var name = decodeName(bytes.subarray(p + 46, p + 46 + nameLen));

      var lNameLen = u16(dv, localOff + 26);
      var lExtraLen = u16(dv, localOff + 28);
      var dataStart = localOff + 30 + lNameLen + lExtraLen;
      entries[name] = { method: method, start: dataStart, size: compSize };

      p += 46 + nameLen + extraLen + commentLen;
    }
    return entries;
  }

  function decodeEntities(s) {
    return s
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/&quot;/g, '"')
      .replace(/&apos;/g, "'")
      .replace(/&#x([0-9a-fA-F]+);/g, function (_, h) {
        return String.fromCodePoint(parseInt(h, 16));
      })
      .replace(/&#(\d+);/g, function (_, n) {
        return String.fromCodePoint(parseInt(n, 10));
      })
      .replace(/&amp;/g, "&");
  }

  function xmlToText(xml) {
    var s = xml
      .replace(/<w:tab\/>/g, "\t")
      .replace(/<w:br\/>/g, "\n")
      .replace(/<\/w:p>/g, "\n")
      .replace(/<[^>]+>/g, "");
    s = decodeEntities(s);
    s = s.replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n");
    return s.trim();
  }

  async function extract(buffer) {
    var entries = await readZip(buffer);
    var entry = entries["word/document.xml"];
    if (!entry) throw new Error("docx 里没有找到正文（word/document.xml）。");

    var bytes = new Uint8Array(buffer);
    var raw = bytes.subarray(entry.start, entry.start + entry.size);
    var data = entry.method === 0 ? raw : await inflateRaw(raw);

    var xml = new TextDecoder("utf-8").decode(data);
    var text = xmlToText(xml);
    if (!text) throw new Error("这个 docx 里没有可读的文字。");
    return text;
  }

  PM.Docx = { extract: extract };
})();
