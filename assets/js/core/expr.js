/* =========================================================
   expr.js —— 安全表达式解析（不用 eval / Function）
   支持：数字、x、pi、e、+ - * / ^、括号、常用函数
   ========================================================= */
(function () {
  "use strict";

  var PM = (window.PM = window.PM || {});

  var FUNCS = {
    sin: Math.sin, cos: Math.cos, tan: Math.tan,
    asin: Math.asin, acos: Math.acos, atan: Math.atan,
    sqrt: Math.sqrt, ln: Math.log, log: function (v) { return Math.log10(v); },
    exp: Math.exp, abs: Math.abs, floor: Math.floor, ceil: Math.ceil,
    round: Math.round, sign: Math.sign
  };

  var CONSTS = { pi: Math.PI, e: Math.E };

  var PREC = { "u-": 4, "^": 5, "*": 3, "/": 3, "+": 2, "-": 2 };
  var RIGHT = { "^": true, "u-": true };

  function tokenize(src) {
    var s = String(src || "")
      .replace(/[（]/g, "(")
      .replace(/[）]/g, ")")
      .replace(/[×·]/g, "*")
      .replace(/[÷]/g, "/")
      .replace(/[−–—]/g, "-")
      .replace(/[π]/g, "pi")
      .replace(/\s+/g, "");

    /* 隐式乘法：2x、3(x+1)、x(x+1)、(x+1)(x-1) */
    s = s.replace(/(\d)([a-zA-Z(])/g, "$1*$2");
    s = s.replace(/([xe])(\()/g, "$1*(");
    s = s.replace(/(\))(\()/g, "$1*$2");
    s = s.replace(/(\))(\d)/g, "$1*$2");
    s = s.replace(/(\))([a-zA-Z])/g, "$1*$2");

    var tokens = [];
    var i = 0;
    while (i < s.length) {
      var ch = s[i];

      if (/[0-9.]/.test(ch)) {
        var start = i;
        while (i < s.length && /[0-9.]/.test(s[i])) i++;
        var num = s.slice(start, i);
        if ((num.match(/\./g) || []).length > 1) throw new Error("数字格式错误: " + num);
        tokens.push({ type: "num", value: parseFloat(num) });
        continue;
      }

      if (/[a-zA-Z]/.test(ch)) {
        var s2 = i;
        while (i < s.length && /[a-zA-Z]/.test(s[i])) i++;
        var word = s.slice(s2, i).toLowerCase();
        tokens.push({ type: "name", value: word });
        continue;
      }

      if ("+-*/^()".indexOf(ch) >= 0) {
        tokens.push({ type: "op", value: ch });
        i++;
        continue;
      }

      throw new Error("不支持的字符: " + ch);
    }
    return tokens;
  }

  function toRPN(tokens) {
    var output = [];
    var stack = [];
    var prev = null;

    function isValueEnd(tk) {
      return tk && (tk.type === "num" || tk.type === "name" ||
        (tk.type === "op" && tk.value === ")"));
    }

    for (var k = 0; k < tokens.length; k++) {
      var tk = tokens[k];

      if (tk.type === "num") {
        output.push({ type: "num", value: tk.value });
      } else if (tk.type === "name") {
        if (FUNCS[tk.value]) {
          stack.push({ type: "func", value: tk.value });
        } else if (tk.value === "x") {
          output.push({ type: "var" });
        } else if (CONSTS[tk.value] !== undefined) {
          output.push({ type: "num", value: CONSTS[tk.value] });
        } else {
          throw new Error("未知符号: " + tk.value);
        }
      } else if (tk.value === "(") {
        stack.push({ type: "paren", value: "(" });
      } else if (tk.value === ")") {
        var found = false;
        while (stack.length) {
          var top = stack[stack.length - 1];
          if (top.type === "paren") { stack.pop(); found = true; break; }
          output.push(stack.pop());
        }
        if (!found) throw new Error("括号不匹配");
        if (stack.length && stack[stack.length - 1].type === "func") {
          output.push(stack.pop());
        }
      } else {
        /* 运算符；判断一元负号 */
        var op = tk.value;
        if ((op === "-" || op === "+") && !isValueEnd(prev)) {
          if (op === "+") { prev = tk; continue; }
          /* 前缀负号直接压栈：不弹出已有运算符，
             这样 2^-3 得到 2^(-3)，而 -2^2 仍是 -(2^2) */
          stack.push({ type: "op", value: "u-" });
          prev = tk;
          continue;
        }
        while (stack.length) {
          var t = stack[stack.length - 1];
          if (t.type === "func") { output.push(stack.pop()); continue; }
          if (t.type !== "op") break;
          var pTop = PREC[t.value];
          var pCur = PREC[op];
          if (RIGHT[op] ? pTop > pCur : pTop >= pCur) {
            output.push(stack.pop());
          } else break;
        }
        stack.push({ type: "op", value: op });
      }
      prev = tk;
    }

    while (stack.length) {
      var left = stack.pop();
      if (left.type === "paren") throw new Error("括号不匹配");
      output.push(left);
    }
    return output;
  }

  function evaluate(rpn, x) {
    var st = [];
    for (var k = 0; k < rpn.length; k++) {
      var tk = rpn[k];
      if (tk.type === "num") { st.push(tk.value); continue; }
      if (tk.type === "var") { st.push(x); continue; }
      if (tk.type === "func") {
        var a = st.pop();
        if (a === undefined) throw new Error("缺少参数");
        st.push(FUNCS[tk.value](a));
        continue;
      }
      if (tk.value === "u-") {
        var u = st.pop();
        st.push(-u);
        continue;
      }
      var b = st.pop(), c = st.pop();
      if (c === undefined || b === undefined) throw new Error("表达式不完整");
      switch (tk.value) {
        case "+": st.push(c + b); break;
        case "-": st.push(c - b); break;
        case "*": st.push(c * b); break;
        case "/": st.push(c / b); break;
        case "^": st.push(Math.pow(c, b)); break;
        default: throw new Error("未知运算符 " + tk.value);
      }
    }
    if (st.length !== 1) throw new Error("表达式不完整");
    return st[0];
  }

  function compile(src) {
    try {
      var tokens = tokenize(src);
      var rpn = toRPN(tokens);
      /* 试算一次，尽早暴露错误 */
      evaluate(rpn, 1);
      return {
        ok: true,
        src: String(src),
        eval: function (x) {
          var v = evaluate(rpn, x);
          if (!isFinite(v)) throw new Error("在该点无定义");
          return v;
        }
      };
    } catch (err) {
      return { ok: false, src: String(src), error: err.message };
    }
  }

  PM.Expr = { compile: compile, funcs: FUNCS };
})();
