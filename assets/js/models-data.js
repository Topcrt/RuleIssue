/* =========================================================
   模型数据 —— 这是唯一需要改的内容文件
   加一个模型：复制一段 { ... }，改里面的字段即可，保存后刷新页面。
   ========================================================= */

window.SITE_MODELS = [
  {
    id: "pendulum",
    no: "M-01",
    title: "单摆与简谐振动",
    category: "力学",
    status: "live",              // live 可运行 | wip 制作中 | planned 计划中
    summary: "待补充：一句话说明这个模型演示什么现象、能调哪些参数。",
    tags: ["待补充", "周期"],
    accent: "#35e6d0",           // 卡片封面的主色
    cover: "",                   // 有图片时填 "assets/img/xxx.jpg"，没有就留空
    href: "#demo"                // 先指向演示区，以后改成模型详情页
  },
  {
    id: "induction",
    no: "M-02",
    title: "电磁感应线圈",
    category: "电磁",
    status: "wip",
    summary: "待补充：这句话会显示在卡片上，建议 40 字以内。",
    tags: ["待补充"],
    accent: "#7c6bff",
    cover: "",
    href: "#demo"
  },
  {
    id: "heat-plate",
    no: "M-03",
    title: "热传导平板",
    category: "热学",
    status: "planned",
    summary: "待补充：一句话说明模型演示什么。",
    tags: ["待补充", "温度场"],
    accent: "#ffb454",
    cover: "",
    href: "#demo"
  },
  {
    id: "refraction",
    no: "M-04",
    title: "光的折射与全反射",
    category: "光学",
    status: "live",
    summary: "待补充：一句话说明模型演示什么。",
    tags: ["待补充", "临界角"],
    accent: "#4dc3ff",
    cover: "",
    href: "#demo"
  },
  {
    id: "bernoulli",
    no: "M-05",
    title: "伯努利悬浮球",
    category: "其他",
    status: "wip",
    summary: "待补充：一句话说明模型演示什么。",
    tags: ["流体", "待补充"],
    accent: "#43e08a",
    cover: "",
    href: "#demo"
  },
  {
    id: "gears",
    no: "M-06",
    title: "齿轮传动机构",
    category: "力学",
    status: "planned",
    summary: "待补充：一句话说明模型演示什么。",
    tags: ["待补充", "传动比"],
    accent: "#ff7ab8",
    cover: "",
    href: "#demo"
  }
];
