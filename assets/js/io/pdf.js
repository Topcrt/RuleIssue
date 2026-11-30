/* =========================================================
   pdf.js —— 尽力而为的 PDF 文字提取（零依赖）
   只处理带文本层的 PDF：解压 FlateDecode 流，提取 Tj / TJ 字符串。
   扫描件、特殊子集字体会提取失败，此时提示用户改为粘贴文字。
   ========================================================= */
(function () {
  "use strict";

  var PM = (window.PM = window.PM || {});

  var MAX_BYTES = 20 * 1024 * 1024;

  function toLatin1(bytes) {
    var out = "";
    var CHUNK = 0x8000;
    for (var i = 0; i < bytes.length; i += CHUNK) {
      out += String.fromCharCode.apply(null, bytes.subarray(i, i + CHUNK));
    }
    return out;
  }

  function fromLatin1(str) {
    var bytes = new Uint8Array(str.length);
    for (var i = 0; i < str.length; i++) bytes[i] = str.charCodeAt(i) & 0xff;
    return bytes;
  }

  async function inflateZlib(bytes) {
    if (typeof DecompressionStream === "undefined") return null;
    try {
      var ds = new DecompressionStream("deflate");
      var stream = new Blob([bytes]).stream().pipeThrough(ds);
      return new Uint8Array(await new Response(stream).arrayBuffer());
    } catch (e) {
      return null;
    }
  }

  /* PDF 字符串转义 */
  function decodePdfString(raw) {
    var out = "";
    for (var i = 0; i < raw.length; i++) {
      var c = raw[i];
      if (c !== "\\") { out += c; continue; }
      i++;
      if (i >= raw.length) break;
      var n = raw[i];
      if (n === "n") out += "\n";
      else if (n === "r") out += "\r";
      else if (n === "t") out += "\t";
      else if (n === "b") out += "\b";
      else if (n === "f") out += "\f";
      else if (n === "(" || n === ")" || n === "\\") out += n;
      else if (/[0-7]/.test(n)) {
        var oct = n;
        for (var k = 0; k < 2 && i + 1 < raw.length && /[0-7]/.test(raw[i + 1]); k++) {
          i++;
          oct += raw[i];
        }
        out += String.fromCharCode(parseInt(oct, 8));
      } else if (n === "\n") { /* 续行 */ }
      else out += n;
    }
    return out;
  }

  function decodeHexString(hex) {
    var clean = hex.replace(/\s+/g, "");
    if (clean.length % 2) clean += "0";
    var bytes = [];
    for (var i = 0; i < clean.length; i += 2) {
      bytes.push(parseInt(clean.substr(i, 2), 16));
    }
    if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
      var s = "";
      for (var j = 2; j + 1 < bytes.length; j += 2) {
        s += String.fromCharCode((bytes[j] << 8) | bytes[j + 1]);
      }
      return s;
    }
    return bytes.map(function (b) { return String.fromCharCode(b); }).join("");
  }

  function cleanText(s) {
    return s
      .replace(/\u0000/g, "")
      .replace(/[\u0001-\u0008\u000b\u000c\u000e-\u001f]/g, "")
      .replace(/\uFFFD/g, "")
      .replace(/[ \t]{2,}/g, " ")
      .replace(/\n{3,}/g, "\n\n");
  }

  function extractFromContent(content) {
    var chunks = [];
    var m;

    /* (string) Tj */
    var tj = /\(((?:\\.|[^\\)])*)\)\s*Tj/g;
    while ((m = tj.exec(content)) !== null) {
      chunks.push(decodePdfString(m[1]));
    }

    /* [ (a) -1 (b) ] TJ */
    var tja = /\[((?:[^\[\]\\]|\\.)*)\]\s*TJ/g;
    while ((m = tja.exec(content)) !== null) {
      var inner = m[1];
      var part;
      var strRe = /\(((?:\\.|[^\\)])*)\)|<([0-9a-fA-F\s]+)>/g;
      while ((part = strRe.exec(inner)) !== null) {
        if (part[1] !== undefined) chunks.push(decodePdfString(part[1]));
        else if (part[2] !== undefined) chunks.push(decodeHexString(part[2]));
      }
    }

    /* <hex> Tj */
    var hexTj = /<([0-9a-fA-F\s]{2,})>\s*Tj/g;
    while ((m = hexTj.exec(content)) !== null) {
      chunks.push(decodeHexString(m[1]));
    }

    return chunks.join(" ");
  }

  async function extract(buffer) {
    if (buffer.byteLength > MAX_BYTES) {
      throw new Error("PDF 太大（超过 20 MB），请只截取题目部分或直接粘贴文字。");
    }

    var bytes = new Uint8Array(buffer);
    var latin = toLatin1(bytes);
    var texts = [];
    var re = /stream\r?\n?/g;
    var m;
    var guard = 0;

    while ((m = re.exec(latin)) !== null && guard < 400) {
      guard++;
      var start = m.index + m[0].length;
      var end = latin.indexOf("endstream", start);
      if (end < 0) break;
      var rawStr = latin.slice(start, end);
      var rawBytes = fromLatin1(rawStr);

      var zlib = await inflateZlib(rawBytes);
      var content;

      if (zlib) {
        content = toLatin1(zlib);
      } else {
        content = rawStr;
      }

      if (/\bTj\b|\bTJ\b/.test(content)) {
        var t = extractFromContent(content);
        if (t && t.trim()) texts.push(t);
      }
      re.lastIndex = end + 9;
    }

    var text = cleanText(texts.join("\n\n"));
    var readable = (text.match(/[\u4e00-\u9fa5A-Za-z0-9]/g) || []).length;

    if (readable < 8) {
      throw new Error("没能从这个 PDF 里读出文字（可能是扫描件或使用了特殊字体）。请直接粘贴题目文字。");
    }
    return text;
  }

  PM.Pdf = { extract: extract };
})();
