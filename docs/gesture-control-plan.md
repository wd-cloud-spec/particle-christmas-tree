# 摄像头手势控制方案（粒子圣诞树）

> 调研时间：2026-12-04。数据来自 GitHub / npm 公开接口与官方文档；npm 周下载量仅作相对热度参考。
> 照片卡片场景的进一步设计见：[photo-gallery-scene-plan.md](photo-gallery-scene-plan.md)。

## 一、结论先行

**推荐方案：Google MediaPipe Tasks Vision 的 Gesture Recognizer + 手部 Landmark 自定义规则。**

- 一个模型同时返回 **21 个手部关键点** 和 **8 种内置手势**，不用再叠加第二套模型。
- 内置手势足够覆盖核心玩法：✊ 握拳、🖐 张开手掌、✌ 比耶；捏合、滑动、手掌位置用关键点自己算。
- 2026-12 数据：MediaPipe 主仓库 **38,006 stars**，`@mediapipe/tasks-vision` **约 910 万次/周下载**，最近一次发布 2026-12-03，Apache-2.0，维护非常活跃。
- 浏览器端走 WASM + WebGL/GPU，Chrome/Edge/Safari/Firefox 都可；模型可自托管。
- 抖音上这类“手势控制圣诞树”的爆款，常见实现就是 Three.js + MediaPipe Hands / Tasks Vision；我们沿用同一路线，只是把交互和视觉做得更完整。
- 我们现有 Three.js 粒子树只需增加一个 `uScatter` 变形状态，不需要换渲染方案。

**关键约束**：手势版需要加载约 8.4 MB 的模型和若干 MB 的 WASM，且摄像头需要 `localhost` 或 HTTPS。因此建议**保留现有可双击的离线单文件版本**，手势版作为独立的本地/线上入口，两者共用场景代码。

## 二、主流方案对比

按「GitHub 星数 + npm 周下载量 + 最近维护时间 + 是否内置手势」综合排序：

| 方案 | 定位 | 热度（2026-12） | 内置手势 | 优点 | 局限 |
| --- | --- | --- | --- | --- | --- |
| **MediaPipe Gesture Recognizer** (`@mediapipe/tasks-vision`) | Google 官方任务 API | 38,006 stars；约 910 万/周；2026-12 活跃 | 8 种（拳头/张开/点赞/踩/比耶/指上/ILoveYou/None） | 官方维护、模型小、WASM 跨浏览器、同时给 landmarks、可自托管、Apache-2.0 | WASM/模型需额外资源；内置手势固定；需自己加捏合/滑动规则 |
| **TensorFlow.js hand-pose-detection** | TFJS 官方手部关键点 | 14,816 stars（tfjs-models）；约 8.9k/周；2025-03 更新 | 无（只给 21 个关键点） | 与 TFJS 生态一致；`MediaPipeHands` / `tfjs` 两种 runtime；可多手 | 需要自己写手势分类；包体与初始化更重；维护节奏慢于 MediaPipe |
| **ml5.js handPose** | 面向教学/原型的封装 | 6,583 stars；约 7.3k/周；npm 1.5.0（2026-12） | 无 | API 最简单，几行代码出关键点；适合快速原型 | 底层仍依赖 TFJS/MediaPipe；可调参数和性能控制较少；生产项目偏重 |
| **@vladmandic/human** | 人脸/身体/手/手势一体化 | 3,405 stars；约 10.1 万/周；2025-08 更新 | 有（内置手势识别） | 一个库覆盖 face/body/hand/gesture；适合多模态 | 模型与配置更重；手部场景不如 MediaPipe 聚焦；默认加载内容多 |
| **fingerpose** | 关键点之上的手势定义 DSL | 512 stars；约 1.6k/周；2023 后基本停更 | 自定义 | 用关键点定义手势很直观 | 依赖旧版 TFJS handpose；维护停滞；不建议作为核心依赖 |
| **handtrack.js** | 早期手部检测 | 2,930 stars；约 179/周；2022 后停更 | 无（只有检测框） | 老项目/教学常见 | 只有 bounding box，没有 21 点；不适合精细手势 |
| **@svenflow/micro-handpose** | WebGPU 手部关键点新秀 | 27 stars；约 74/周；2026-10 | 无 | 轻量、WebGPU 快、零依赖 | 太新、仅 WebGPU、无手势分类；不建议当前选型 |
| **open-source-hands** | MediaPipe 之上的手势引擎 | 226 stars；2026-11 | 20 种姿态 + 滑动等 | 事件化手势、含平滑/迟滞；思路可借鉴 | 非常新，生态和长期维护待观察 |

**为什么没有选 Handsfree.js / 商业 SDK**：Handsfree.js 是早期封装层，npm 约 803 次/周，最后更新停在 2022 年；Banuba、8th Wall、Zappar 等商业方案更成熟但授权成本高、集成重，个人项目没必要。

**不要用旧版 `@mediapipe/hands`**：它仍有约 2.5 万次/周下载，但接口是上一代方案；`@mediapipe/tasks-vision` 是官方继任者，模型、API、维护状态都更好。

## 三、推荐交互设计

### v1（建议先做）

| 手势 | 场景动作 | 类型 |
| --- | --- | --- |
| 🖐 `Open_Palm` | 粒子从星云聚合为圣诞树；辉光增强 | 离散 |
| ✊ `Closed_Fist` | 圣诞树散开成缓慢旋转的星云 | 离散 |
| 👌 拇指 + 食指捏合 | 推拉镜头（捏得越紧越近），夹取树顶微光 | 连续 |
| ✌ `Victory` | 在手掌屏幕位置放烟花；双手比耶放两朵 | 离散 |
| 手掌左右移动 | 树缓慢旋转，松手回正或保持 | 连续 |

**刻意不做**：点赞开关音乐、指上调色等。v1 手势越少越稳；音乐继续用按钮，避免误触。

### v2（可选）

- 双手张开/合拢：控制整棵树缩放或粒子密度。
- 双手握拳：粒子爆炸重组。
- `Pointing_Up` 保持 0.8s：聚焦树顶/切换配色。
- 滑动（swipe）：切换视角或主题。

## 四、技术架构

```text
摄像头 video
   │  640×480, 15–20fps
   ▼
MediaPipe GestureRecognizer（WASM + GPU）
   │  landmarks[21] + worldLandmarks + handedness + gestures + score
   ▼
GestureEngine
   │  关键点平滑、捏合判定、手势稳定、冷却、丢失处理
   ▼
Bindings
   ├─ tree.setScatter(0/1) / 树旋转
   ├─ camera dolly（捏合）
   ├─ fireworks.fire(screenX, screenY)
   └─ 音乐/UI（v2）
```

### 建议文件结构

```text
src/
├─ main.js                 # 现有场景入口（离线版）
├─ gesture-main.js         # 手势版入口，复用场景
├─ scene.js                # 从 main.js 抽出的 createScene()
├─ gesture/
│  ├─ camera.js            # getUserMedia、video、启停、错误处理
│  ├─ tracker.js           # MediaPipe 初始化与节流推理
│  ├─ engine.js            # 手势稳定、捏合、滑动、平滑
│  ├─ bindings.js          # 手势 → 场景动作
│  └─ overlay.js           # 摄像头预览 + 手部骨架 + 状态 HUD
public/mediapipe/
├─ wasm/                   # 从 @mediapipe/tasks-vision 复制
└─ models/gesture_recognizer.task   # 8.37 MB, float16
gesture.html               # 手势版页面
vite.config.js             # 离线单文件构建
vite.config.gesture.js     # 手势版普通构建
scripts/fetch-mediapipe-assets.mjs
```

### 初始化关键代码路径

```js
import { FilesetResolver, GestureRecognizer } from '@mediapipe/tasks-vision';

const vision = await FilesetResolver.forVisionTasks('/mediapipe/wasm');
const recognizer = await GestureRecognizer.createFromOptions(vision, {
  baseOptions: {
    modelAssetPath: '/mediapipe/models/gesture_recognizer.task',
    delegate: 'GPU',
  },
  runningMode: 'VIDEO',
  numHands: 1,
});

// 在 video 新帧到达时调用，不要把同一帧重复送进去
const result = recognizer.recognizeForVideo(video, performance.now());
// result.gestures[0][0].categoryName / .score
// result.landmarks[0][i] = { x, y, z }，x/y 为 0–1 归一化坐标
```

### 手势稳定性（很关键）

- 手势类别需连续 3 帧一致、置信度 ≥ 0.6 才触发；触发后冷却 800ms。
- 捏合比值：`dist(拇指尖 4, 食指尖 8) / dist(手腕 0, 中指根 9)`；进入 `< 0.35`，退出 `> 0.5`，形成迟滞。
- 手掌中心取 landmarks `0/5/9/13/17` 的平均；前摄画面要镜像，左右手 handedness 也会被镜像。
- 对所有连续量做 One Euro 滤波或指数平滑，避免树抖动。
- 手丢失超过 400ms：释放捏合/旋转，但**保持当前树的状态**，不要突然重置。
- 手势阈值全部放在配置对象里，方便调试。

### 场景改造

**树的状态变形**：
- 给每颗粒子增加 `aScatter` 属性（随机球壳位置），着色器新增 `uScatter`（0=树，1=散开）。
- 顶点位置在 `position` 与 `aScatter` 之间混合，配一点切向旋转/上浮，散开像星云而不是爆炸碎片。
- `tree.setScatter(target)` 用阻尼/弹簧在 0.8–1.2s 内过渡；CPU 每帧只改一个 uniform。
- 散开时降低粒子闪烁频率、提高星云旋转；聚合时恢复树形和辉光。

**捏合缩放**：
- 捏合比值映射到相机到目标的距离（14–34），平滑阻尼；不要直接改相机 FOV，避免透视变形。
- 捏合时给树顶/最近粒子一个高亮反馈，让用户知道“抓到了”。

**烟花**：
- 复用现有 `fireAt(clientX, clientY)`；把手掌中心归一化坐标换算成屏幕坐标即可。
- 双手检测到时，两次 `fireworks.fire` 错开 100ms。

**旋转**：
- 手掌 x 映射到树的 `rotation.y`（约 ±0.35 rad），带死区和平滑；检测到手时暂停自动旋转，手离开后恢复。

## 五、资源与构建方案

### 这是本次最大的约束

MediaPipe 需要：
- `gesture_recognizer.task`：**8.37 MB**（float16）。
- WASM 运行时：npm 包解压后约 31.4 MB（包含多平台变体），浏览器实际按需加载其中一部分。
- 摄像头：`getUserMedia` 要求 **HTTPS 或 localhost**；`file://` 在部分浏览器上行为不一致。

因此：

- **不要**把手势版硬塞进现有 589 KB 的单文件 HTML。把 8 MB 模型 + WASM 转 base64 内联会变得巨大且脆弱，`FilesetResolver` 的加载路径也不适合这种玩法。
- **保留现有 `christmas-tree.html`** 作为无摄像头、可双击分享的离线版。
- **手势版作为独立入口**，通过本地服务器或 HTTPS 访问：
  - `npm run dev` → 开发手势版
  - `npm run preview:gesture` → 本地预览构建产物
  - `npm run build:gesture` → `dist-gesture/`，可部署到 Vercel/Netlify/Cloudflare Pages 等 HTTPS 环境
  - `npm run build:offline` → 继续生成单文件 `christmas-tree.html`

资源本地化：
- 原型阶段可以先用 CDN 跑通（`FilesetResolver.forVisionTasks('https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm')` + 官方模型 URL）；正式版建议自托管，避免网络依赖。
- 把 `node_modules/@mediapipe/tasks-vision/wasm/` 复制到 `public/mediapipe/wasm/`。
- 模型从 Google 官方存储下载到 `public/mediapipe/models/`，或写一个 `scripts/fetch-mediapipe-assets.mjs` 自动拉取。
- 模型只在用户点击“开启手势”后加载，首屏不付出 8 MB 代价；加载时显示进度/提示。
- 模型与 WASM 都是 Apache-2.0；保留模型卡与许可证说明。

## 六、交互与隐私设计

- 默认关闭摄像头；右下角新增「手势」按钮。
- 首次点击弹出说明：
  - “画面只在本地处理，不会上传”
  - 手势图例：✊ 散开 / 🖐 聚树 / 👌 缩放 / ✌ 烟花
  - 「开启摄像头」与「取消」
- 开启后左下角显示 160×120 镜像预览 + 手部骨架 + 当前手势/置信度（可折叠）。
- 摄像头权限被拒、无设备、非安全上下文、模型加载失败，都要有明确提示，并自动回到鼠标模式。
- 关闭手势模式时立即 `track()` 停止并释放摄像头；页面隐藏时暂停推理。
- 鼠标/触摸始终可用，手势只是增强，不是唯一入口。

## 七、性能策略

- v1：`numHands: 1`、输入 640×480、推理 15–20fps；渲染仍 60fps。
- 优先 `video.requestVideoFrameCallback`，没有则用 rAF + 时间戳节流；同一帧不重复推理。
- `delegate: 'GPU'`，失败回退 CPU；低端设备降低输入到 480×360 或把推理降到 10fps。
- 推理与渲染解耦：手势结果只更新几个目标值（`uScatter`、相机距离、旋转角），不在回调里做重活。
- 若主线程仍被推理阻塞，v2 再把 MediaPipe 放进 Web Worker（通过 `VideoFrame`/`ImageBitmap` 传帧），v1 不提前复杂化。
- 关闭摄像头后必须停止推理循环、清理 video srcObject，避免后台耗电。

## 八、分阶段实施

| 阶段 | 内容 | 预计 |
| --- | --- | --- |
| 1. Spike | 安装依赖、准备模型/WASM、摄像头预览 + 骨架 + 手势置信度 HUD | 0.5 天 |
| 2. 手势引擎 | 捏合、手掌位置、类别稳定/冷却/丢失处理；合成关键点单测 | 1 天 |
| 3. 场景绑定 | `uScatter` 散开/聚合、捏合缩放、手掌旋转、烟花 | 1 天 |
| 4. UI/构建 | 开启/关闭、权限错误、隐私提示、双入口构建 | 1 天 |
| 5. 调优验收 | 真机光照/距离/双手测试、性能与浏览器兼容 | 0.5–1 天 |

## 九、验证与验收

- **单元测试**：用合成 landmarks 测捏合、松手、类别抖动、冷却；不依赖摄像头。
- **手动测试**：Chrome/Edge/Safari；开灯/背光/暗光；手掌远近；单手/双手；权限拒绝；摄像头被占用。
- **自动化**：Visual smoke 继续跑离线版；手势版用 fake media stream 做“能启动、无报错、能释放摄像头”的基础检查，手势准确率仍需真人测试。
- **性能**：推理耗时、页面 FPS、CPU/GPU 占用；关闭后无残留循环。
- **隐私**：断网后手势版仍能工作（自托管资源）；确认没有帧数据外发。
- **验收标准**：
  1. 五指张开能稳定聚合为树，握拳能稳定散开；
  2. 捏合能平滑缩放，不抖动；
  3. 比耶能在手掌位置放烟花；
  4. 手丢失/权限拒绝/模型失败都有降级，不白屏；
  5. 鼠标版 `christmas-tree.html` 仍可离线双击使用。

## 十、主要风险

| 风险 | 规避 |
| --- | --- |
| 光照、肤色、遮挡导致识别不稳 | 置信度阈值、3 帧稳定、迟滞、调试 HUD、鼠标兜底 |
| 手势误触 | 显式开启、冷却、双手势才做重要操作、点赞类不做 |
| 推理卡顿 | 限帧、降分辨率、GPU/CPU 回退、v2 Worker |
| 模型/WASM 首载慢 | 点击后再加载、进度提示、缓存头、自托管 |
| 摄像头权限/HTTPS | localhost 开发；线上必须 HTTPS；错误提示 |
| 单文件与摄像头冲突 | 双入口构建，保留离线单文件 |
| Safari/iOS 兼容 | 真机测试；`playsInline`、`muted`；GPU 失败回退 |
| 版本漂移 | 固定 `@mediapipe/tasks-vision` 版本并锁定模型 URL |

## 十一、需要你确认的决策

1. **是否保留离线单文件版？** 建议保留：鼠标版继续双击可看，手势版单独本地/线上运行。
2. **优先桌面还是移动？** 建议 v1 桌面优先；手机前摄手势操作体验有限，v2 再适配。
3. **v1 手势集合**：🖐 聚树、✊ 散开、👌 缩放、✌ 烟花 + 手掌旋转，是否够？
4. **双手势**（开合缩放、双拳爆炸）放 v2 是否可以？
5. **使用场景**：只在本机 `npm run dev` 玩，还是需要部署到 HTTPS 分享给别人？

## 十二、参考资料

- [MediaPipe Gesture Recognizer 官方文档](https://developers.google.com/edge/mediapipe/solutions/vision/gesture_recognizer)
- [MediaPipe Hand Landmarker 官方文档](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker)
- [MediaPipe GitHub（38k stars）](https://github.com/google-ai-edge/mediapipe)
- [@mediapipe/tasks-vision npm](https://www.npmjs.com/package/@mediapipe/tasks-vision)
- [TensorFlow.js hand-pose-detection](https://github.com/tensorflow/tfjs-models/tree/master/hand-pose-detection)
- [ml5.js handPose 文档](https://docs.ml5js.org/#/reference/handpose)
- [@vladmandic/human（含 Gesture Recognition）](https://github.com/vladmandic/human)
- [fingerpose（自定义手势 DSL）](https://github.com/andypotato/fingerpose)
- [MDN getUserMedia / 安全上下文](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getUserMedia)
