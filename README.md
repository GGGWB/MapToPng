# MapToPng

一个面向线下场景的地图标注工具：支持批量打点、行政区划范围标注，并将当前地图视图或全量范围导出为 PNG 图片。

## 功能特性

- 地图点击快速打点
- 地址搜索并添加点位
- 行政区划检索与边界范围标注
- 点位显示简要地址标签
- 题目叠加（随导出图片一起保存）
- 支持两种导出模式
  - 保存全部点位/范围为 PNG
  - 按当前视图保存为 PNG
- 批量 JSON 导入 / 导出
- 极简模式 / 完整模式切换
- 本地持久化（`localStorage`）

## 技术栈

- 原生 HTML / CSS / JavaScript
- [Leaflet](https://leafletjs.com/)（地图渲染）
- OpenStreetMap 瓦片
- Nominatim（地理编码 / 反向地理编码 / 行政区边界）
- html2canvas（PNG 导出）

## 本地运行

1. 克隆仓库
2. 直接用浏览器打开 `index.html`

说明：

- 本项目为纯前端静态页面，无需后端服务。
- 地图、地址搜索和行政区划检索依赖外部网络服务。

## 数据格式（批量导入）

导入 JSON 数组，示例：

```json
[
  {
    "name": "A点",
    "lat": 39.9,
    "lng": 116.4,
    "note": "入口",
    "address": "北京市...",
    "shortLabel": "双榆树北里五条"
  }
]
```

可用字段：

- `name` 点位名称
- `lat` 纬度（必填）
- `lng` 经度（必填）
- `note` 备注（可选）
- `address` 完整地址（可选）
- `shortLabel` 地图点短标签（可选）

## 目录结构

```text
.
├── index.html
├── styles.css
├── app.js
└── README.md
```

## 注意事项

- OpenStreetMap / Nominatim 的公开服务通常免费，但存在使用策略与访问频率限制。
- 若用于高并发生产环境，建议切换到商业地图服务或自建服务。

