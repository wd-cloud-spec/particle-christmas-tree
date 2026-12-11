# 粒子圣诞树 · Particle Christmas Tree

一棵由发光粒子汇聚而成的圣诞树，使用 **Three.js + WebGL** 实现。深色星空、分层飘雪、Bloom 辉光、点击烟花，以及用 **Web Audio 实时合成**的轻柔铃声。

最终可构建成**一个可双击离线打开的单文件 HTML**——不需要服务器、CDN，也不依赖任何外部图片或音频。

![粒子圣诞树主界面](docs/images/hero.png)

## 亮点

- **约 2.2 万颗粒子**组成 5 臂螺旋圆锥树，自下而上汇聚、渐显
- 深松绿 + 香槟金 + 少量深红的发光粒子，树顶以微光收束
- 星空缓慢旋转，雪花分三层飘落
- 自动缓慢旋转；鼠标 / 触摸拖拽环视，滚轮 / 双指缩放
- 点击空白处放彩色粒子烟花，拖拽不会误触
- 顶部 `Merry Christmas` 支持 URL 参数显示收件人名字
- 右下角可开关音乐与自动旋转；音乐由 Web Audio 程序化生成
- 低端设备自动降级粒子数、DPR 与 Bloom 强度
- 内置无头浏览器冒烟测试，收集控制台错误与失败请求

![狐狸伙伴](docs/images/fox.png)

## 快速开始

需要 Node.js `^20.19.0` 或 `>=22.12.0`。

```bash
npm install
npm run dev
```

打开 <http://127.0.0.1:5173/>。

## 构建单文件

```bash
npm run build
```

构建完成后，项目根目录会生成 `christmas-tree.html`。**双击即可离线打开**，也可以直接发给别人。

> 仓库内已附带一份构建产物 `christmas-tree.html`，不想装 Node 也可以直接打开体验。

## 交互与自定义

| 操作 | 效果 |
| --- | --- |
| 拖拽 / 单指滑动 | 环视场景 |
| 滚轮 / 双指捏合 | 缩放 |
| 点击空白处 | 放烟花 |
| 右下角「音乐」 | 开启 / 关闭程序化铃声 |
| 右下角「自动旋转」 | 暂停 / 继续自动旋转 |

在文件后追加 `?name=` 参数即可显示名字：

```text
christmas-tree.html?name=小美
```

名字会以衬线斜体显示在标题下方，最长 40 个字符，通过 `textContent` 写入，不存在 HTML 注入。

## 可调参数

| 想调整的内容 | 位置 |
| --- | --- |
| 粒子数量、星空/雪花数量、Bloom 强度 | `src/main.js` 顶部的 `quality` 对象 |
| 树高、底半径、配色、螺旋臂数、粒子尺寸 | `src/tree.js` |
| 星空与飘雪 | `src/snow.js` |
| 烟花数量、寿命、颜色 | `src/fireworks.js` |
| 音乐音阶、和弦、速度 | `src/audio.js` |
| 字体、标题、控制条样式 | `src/style.css` |

降低 `quality.tree` 可以明显提升低端设备帧率；关闭 `bloom`（`composer` 链路）可进一步降级，但发光质感会变弱。

## 目录结构

```text
.
├── index.html                 # Vite 入口
├── src/
│   ├── main.js                # 场景、相机、质量分级、交互
│   ├── tree.js                # 粒子树着色器与几何
│   ├── snow.js                # 星空与飘雪
│   ├── fireworks.js           # 对象池烟花
│   ├── audio.js               # Web Audio 程序化音乐
│   ├── fox.js                 # 狐狸伙伴
│   └── assets/fox.glb
├── scripts/
│   ├── copy-build.mjs         # 构建产物复制
│   ├── smoke.mjs              # 无头截图 + 控制台错误检查
│   └── model-preview.mjs      # 模型预览截图
├── docs/                      # 手势控制 / 照片场景设计方案
├── christmas-tree.html        # 已构建的单文件版本
└── screenshots/               # 本地冒烟截图（不入库）
```

## 实现要点

- Three.js `ShaderMaterial` 粒子着色器：汇聚使用二次贝塞尔路径，逐粒 `aDelay` 实现自下而上；CPU 每帧只更新 `uTime / uProgress / uReveal` 等 uniform
- `EffectComposer` + `UnrealBloomPass` + `OutputPass` 处理辉光、色调映射与 sRGB 输出
- 雪花与星空均在顶点着色器中循环 / 闪烁，避免每帧重写大量顶点
- 烟花使用对象池，动画全部在顶点着色器完成，发射时只更新 origin / birth uniform
- 音乐首次点击后才创建 `AudioContext`，符合浏览器自动播放策略；关闭时清理调度器并 suspend
- 尊重 `prefers-reduced-motion`：关闭自动旋转并直接呈现最终树形
- 无外部图片、字体、音频或 CDN 依赖；构建产物为自包含 HTML

## 冒烟测试（可选）

使用本机 Edge / Chrome 做无头截图，并收集控制台错误和失败请求：

```bash
npm run smoke
```

也可以传入开发服务器地址：

```bash
npm run smoke -- http://127.0.0.1:5173/
```

截图会保存到 `screenshots/`（桌面端、移动端）。如果浏览器不在默认路径，可设置 `EDGE_PATH` 环境变量。

## 设计文档

- [手势控制方案](docs/gesture-control-plan.md)：MediaPipe Gesture Recognizer 选型与 8 种手势映射
- [照片卡片场景方案](docs/photo-gallery-scene-plan.md)：围绕树的双层记忆光环、照片轨道与手势语法

## 说明

视觉方向参考了短视频平台上流行的 3D 粒子圣诞树作品（深色背景、深绿 / 香槟金、发光粒子），代码为从零实现的原创版本，没有复制原作者的仓库代码。系统衬线字体在不同设备上会略有差异。

本项目为个人 AI 辅助开发（vibe coding）练习作品，欢迎交流。

祝圣诞快乐。
