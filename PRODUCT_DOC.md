# 衣搭 (YiDa) - 产品需求文档与迭代日志

> 最后更新：2026-05-27

---

## 一、产品概述

### 1.1 产品定位

**衣搭**是一款基于 AI 的智能穿搭推荐微信小程序，帮助用户管理个人衣橱，根据不同场景自动生成穿搭效果图，让每天穿衣不再纠结。

### 1.2 目标用户

- 18-35 岁注重穿搭的年轻用户
- 日常穿衣选择困难、不会搭配的用户
- 希望衣橱管理更有条理的用户

### 1.3 核心价值

| 能力 | 描述 |
|------|------|
| 智能识别 | 拍照自动识别服装单品，提取品类/颜色/季节/风格标签 |
| 电商白底图 | 每件衣物自动生成电商级平面平铺白底商品图 |
| AI 搭配推荐 | 根据场景描述 + 用户衣橱，智能匹配并生成穿搭效果图 |
| OOTD 日历 | 记录每日穿搭，日历视图回顾穿搭历史 |
| 用户数据隔离 | 每位用户衣橱、OOTD、推荐数据互不干扰 |

---

## 二、功能架构

### 2.1 页面结构

```
衣搭小程序
├── 今日（首页）- Tinder 式穿搭卡片滑动选择
├── 衣橱 - 6 大品类管理，1:1 电商缩略图
├── 日历 - OOTD 日历记录
├── 我的 - 个人中心与统计
├── 拍照录入 - 多单品识别 + 白底图生成
└── 穿搭详情 - 推荐方案完整展示
```

### 2.2 TabBar 导航

| Tab | 图标 | 页面 | 功能 |
|-----|------|------|------|
| 今日 | Sparkles | pages/index | 场景选择 + 穿搭卡片滑动 |
| 衣橱 | Shirt | pages/wardrobe | 品类筛选 + 衣物管理 |
| 日历 | Calendar | pages/calendar | OOTD 日历视图 |
| 我的 | User | pages/profile | 个人统计与设置 |

### 2.3 核心功能详述

#### 功能一：拍照录入（多单品识别）

**流程**：
1. 用户拍照/选择图片 → 上传到 TOS 对象存储
2. AI 识别图中**所有独立服饰单品**（非单件）
3. 每件单品生成独立编辑卡片（名称/品类/颜色/季节/风格标签）
4. 批量生成电商平面平铺白底商品图
5. 批量保存到衣橱

**AI 能力**：
- 识别模型：`doubao-seed-2-0-lite-260215`（豆包大模型）
- 白底图模型：`doubao-seedream-4-5-251128`（豆包图像生成）
- 支持一张照片识别多件衣物（如 T恤+短裤→分别识别→分别生成白底图→分别创建记录）

#### 功能二：Tinder 式穿搭推荐

**流程**：
1. 用户选择场景标签（约会/通勤/休闲/运动/商务/聚会）或自由描述
2. AI 从用户衣橱中匹配 3 套穿搭方案
3. 每套方案用豆包图像生成模型合成穿搭效果图
4. 首页展示 Tinder 式卡片堆叠：
   - **右滑** → 喜欢该穿搭 → 自动保存为今日 OOTD
   - **左滑** → 跳过，查看下一套
5. 底部快捷按钮：X（跳过）/ Heart（喜欢）

**AI 能力**：
- 搭配推理：`doubao-seed-2-0-lite-260215`
- 效果图生成：`doubao-seedream-4-5-251128`，3 张图并行生成
- 图片尺寸：1024×1024

#### 功能三：衣橱管理

- 6 大品类 Tab 切换：全部/上装/下装/外套/鞋履/配饰
- 1:1 正方形缩略图（电商风格），弧形圆角
- 缩略图只展示图片 + 名称，简洁干净
- 支持删除衣物

#### 功能四：OOTD 日历

- 日历视图展示每日穿搭记录
- 保存穿搭时自动记录场景描述
- 月份切换浏览历史穿搭

#### 功能五：用户数据隔离

- 微信小程序环境：`wx.login()` 获取 code → 后端换取 openid → 用户身份
- H5/开发环境：自动生成 device_id 作为用户标识
- 所有数据（衣橱/OOTD/推荐）按 user_id 隔离
- 请求 Header 自动携带 `X-User-Id`

---

## 三、技术架构

### 3.1 技术栈

| 层级 | 技术 | 说明 |
|------|------|------|
| 前端框架 | Taro 4 + React | 跨端：微信小程序/抖音小程序/H5 |
| UI 组件 | shadcn/ui (Taro版) | `@/components/ui/*` 通用组件库 |
| 样式 | Tailwind CSS 4 + weapp-tailwindcss | 跨端原子化样式 |
| 图标 | lucide-react-taro | Lucide 图标的 Taro 适配版 |
| 后端框架 | NestJS | Controller/Service/Module 架构 |
| 数据库 | Supabase (PostgreSQL) | RLS 行级安全策略 |
| 对象存储 | TOS (通过 coze-coding-dev-sdk S3Storage) | 图片/视频持久化 |
| AI 大模型 | doubao-seed-2-0-lite-260215 | 文本识别/搭配推理 |
| AI 图像 | doubao-seedream-4-5-251128 | 白底图/穿搭效果图生成 |
| 包管理 | pnpm | monorepo 统一管理 |

### 3.2 数据库设计

#### users - 用户表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | UUID (PK) | 用户唯一标识 |
| openid | VARCHAR(128) | 微信 openid（唯一） |
| device_id | VARCHAR(128) | 设备标识（H5降级，唯一） |
| nickname | VARCHAR(100) | 昵称 |
| avatar_url | TEXT | 头像 URL |
| created_at | TIMESTAMPTZ | 创建时间 |

#### clothes - 衣物表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER (PK) | 自增主键 |
| name | VARCHAR | 衣物名称 |
| category | VARCHAR | 品类（上装/下装/外套/鞋履/配饰） |
| image_url | TEXT | 原图 TOS URL |
| image_key | VARCHAR | TOS 存储 key |
| color_tags | JSONB | 颜色标签数组 |
| season_tags | JSONB | 季节标签数组 |
| style_tags | JSONB | 风格标签数组 |
| brand | VARCHAR | 品牌 |
| user_id | UUID (FK) | 所属用户 |
| created_at | TIMESTAMPTZ | 创建时间 |

#### ootd_records - OOTD 记录表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER (PK) | 自增主键 |
| date | VARCHAR | 日期（YYYY-MM-DD） |
| scene | VARCHAR | 场景描述 |
| clothes_ids | JSONB | 衣物 ID 数组 |
| outfit_data | JSONB | 穿搭数据 |
| recommendation_id | INTEGER | 关联推荐 ID |
| user_id | UUID (FK) | 所属用户 |
| created_at | TIMESTAMPTZ | 创建时间 |

#### recommendations - 推荐记录表

| 字段 | 类型 | 说明 |
|------|------|------|
| id | INTEGER (PK) | 自增主键 |
| scene | VARCHAR | 场景标签 |
| scene_type | VARCHAR | 场景类型 |
| scene_text | TEXT | 场景自由描述 |
| clothes_ids | JSONB | 匹配衣物 ID |
| outfit_data | JSONB | 穿搭方案数据 |
| overall_reason | TEXT | 搭配理由 |
| tips | TEXT | 穿搭建议 |
| user_id | UUID (FK) | 所属用户 |
| created_at | TIMESTAMPTZ | 创建时间 |

### 3.3 API 接口

#### 认证模块 `/api/auth`

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/auth/login | 登录（微信 code 或 device_id） |

#### 衣物模块 `/api/clothes`

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/clothes/upload | 上传图片到 TOS |
| POST | /api/clothes/recognize | AI 多单品识别 |
| POST | /api/clothes/product-image | 生成单件白底商品图 |
| POST | /api/clothes/batch | 批量创建衣物 |
| POST | /api/clothes | 创建单件衣物 |
| GET | /api/clothes | 查询衣物列表（按品类过滤） |
| GET | /api/clothes/count | 查询衣物数量 |
| GET | /api/clothes/stats | 查询统计信息 |
| DELETE | /api/clothes/:id | 删除衣物 |

#### 推荐模块 `/api/recommend`

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | /api/recommend/cards | 生成穿搭方案卡片（含效果图） |

#### OOTD 模块 `/api/ootd`

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | /api/ootd/today | 查询今日 OOTD |
| POST | /api/ootd | 创建 OOTD 记录 |
| GET | /api/ootd/list | 查询月份 OOTD 列表 |

**所有接口需在 Header 中携带 `X-User-Id` 实现用户数据隔离。**

---

## 四、设计规范

### 4.1 品牌调性

- **风格**：温暖、时尚、亲和
- **主色**：橙色 `#F97316`（Tailwind: `bg-orange-500`）
- **辅色**：中性灰系列
- **圆角**：统一使用弧形圆角

### 4.2 组件原则

- 通用 UI 组件优先使用 `@/components/ui/*`
- 禁止用 View/Text 手搓按钮/输入框/弹窗等通用组件
- 图标使用 `lucide-react-taro`，通过 `color/size` 属性控制样式

### 4.3 跨端兼容

- Taro 原生 Text 垂直排列需添加 `block`
- Input/Textarea 需 View 包裹，样式放 View 上
- Fixed + Flex 布局需使用 inline style
- 图片上传 H5 端需使用原生 `<input type="file">` + fetch 绕过 SW 拦截
- 平台检测用 `Taro.getEnv()` 直接判断，禁止 useState + useEffect

---

## 五、迭代日志

### v1.0 — 基础框架搭建

**需求**：根据产品 PRD 创建小程序基础架构

**实现**：
- Taro 项目初始化，4 个 TabBar 页面（今日/衣橱/日历/我的）
- Supabase 数据库建表（clothes/ootd_records/recommendations/outfit_feedback）
- 后端 NestJS 模块搭建（clothes/recommend/ootd）
- AI 衣物识别（单件模式）
- AI 搭配推荐（纯文字方案）
- OOTD 日历记录

---

### v1.1 — 白底商品图生成

**需求**：上传的服装照片需通过 AI 生成电商白底商品图，让衣橱展示更整洁专业

**实现**：
- 后端新增 `generateProductImage` 方法
- 使用 `ImageGenerationClient`（doubao-seedream-4-5-251128）生成白底图
- Prompt 设计：top-down flat-lay view, garment laid flat on pure white background, no person/mannequin, e-commerce product photography
- 前端拍照页面集成白底图生成按钮

**Bug 修复**：
- LLM 返回数组格式 `[{...}]` 导致 JSON 解析失败 → 增强解析逻辑，自动检测数组/单对象/markdown代码块
- React state 时序问题（setState 后立即使用旧值）→ 改用即时变量传递参数

---

### v1.2 — 多单品识别

**需求**：单张照片识别所有独立服饰单品，分别生成平面白底图，自动标注品类，批量创建衣橱记录

**实现**：
- `recognizeClothes` 改为返回 `ClothesItem[]` 数组
- Prompt 重新设计：识别图中所有独立服饰单品
- 新增 `POST /api/clothes/batch` 批量创建接口
- 前端拍照页面重写：多件衣物独立编辑卡片 + 批量操作按钮
- 每件可单独重新生成白底图

**Bug 修复**：
- H5 端上传被 Service Worker 拦截 → H5 改用原生 `<input type="file">` + 手动 FormData + fetch

---

### v1.3 — 小程序端 Network 响应解析修复

**需求**：小程序端上传后 AI 识别始终显示失败

**根因**：`Network.request` 返回 `{ statusCode, data, header }`，后端 JSON body 在 `res.data` 中，但 camera 页面错误地写了 `res.code`（应为 `res.data.code`）

**修复**：
- `recognizeAllItems`：`res.code` → `resData.code`，`res.data` → `resData.data`
- `generateProductImage`：`res.code` → `resData.code`，`res.data.url` → `resData.data.url`
- `doSaveAll`：`res.code` → `resData.code`，`res.data?.created` → `resData.data?.created`

---

### v1.4 — 衣橱缩略图优化

**需求**：缩略图改为 1:1 正方形比例，更像电商页面；去掉颜色/季节标签，只保留名称

**实现**：
- 使用 `paddingBottom: 100%` 撑出等宽等高正方形容器（`aspect-ratio` 在小程序不支持）
- 图片绝对定位 + `mode="aspectFill"` 铺满
- 移除缩略图中的颜色标签和季节标签

---

### v1.5 — Tinder 式穿搭卡片推荐（重大升级）

**需求**：首页改为场景描述 → AI 生成穿搭效果图 → Tinder 左右滑动卡片选择 → 右滑自动保存 OOTD

**实现**：
- **后端**：`POST /api/recommend/cards` 新接口
  - LLM 根据场景 + 用户衣橱选出 3 套搭配方案
  - 每套方案用 `ImageGenerationClient` 生成穿搭效果图
  - 3 张图并行生成，上传 TOS 持久化
- **前端首页重写**：
  - 6 个预设场景标签 + 自由描述输入框
  - Tinder 式卡片堆叠（当前卡 + 下一张缩放预览）
  - 触摸拖拽交互：超过阈值触发喜欢/跳过，回弹动画
  - 右滑 → 自动保存为今日 OOTD
  - 底部快捷按钮：X（跳过）/ Heart（喜欢）
  - 使用 `Taro.getSystemInfoSync().windowWidth` 替代 `window.innerWidth` 兼容小程序

**迭代优化**：
- 图像模型从不存在的 `doubao-seedream-3-0-t2i-250415` 恢复为 SDK 默认的 `doubao-seedream-4-5-251128`
- 卡片堆叠遮挡修复：当前卡片 absolute 定位完全覆盖下一张

---

### v1.6 — 用户数据隔离

**需求**：每个用户的衣橱、OOTD、推荐数据互不干扰

**实现**：
- **数据库**：
  - 新增 `users` 表（id/uuid, openid, device_id, nickname, avatar_url）
  - clothes/ootd_records/recommendations 三个表新增 `user_id` 字段
  - 所有表启用 RLS + service_role 全访问策略
- **后端 Auth 模块（新建）**：
  - `POST /api/auth/login` — 支持微信 code 登录 + device_id 降级
  - 同一 device_id 重复登录返回相同 user_id
- **后端 Service 改造**：
  - ClothesService/OotdService/RecommendService 所有查询按 user_id 过滤
  - Controller 从 `@Headers('x-user-id')` 提取 user_id 传入 Service
- **前端**：
  - app.tsx 启动时自动 ensureLogin()，先尝试 Taro.login()，降级 device_id
  - Network 模块所有请求自动携带 `X-User-Id` Header
  - camera 页面 H5 fetch 上传也携带 `X-User-Id`

---

## 六、已知问题与待优化

| 项目 | 状态 | 说明 |
|------|------|------|
| 穿搭效果图生成耗时 | 待优化 | 3 张图并行生成约需 60-90 秒，可考虑前端进度提示 |
| 旧数据 user_id 为空 | 待处理 | 上线前需清理测试数据或关联到管理员账号 |
| 微信 openid 登录 | 待配置 | 需在环境变量配置 WECHAT_APPID 和 WECHAT_APP_SECRET |
| 穿搭效果图人物准确性 | 待优化 | AI 生成的穿搭效果图中人物与用户无关，后续可考虑参考图生成 |
