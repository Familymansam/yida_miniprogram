# 衣搭 - 服装搭配小程序设计指南

## 品牌定位
**衣搭** — 帮你从衣柜里2秒找到今天穿什么。极简决策型穿搭工具，面向通勤/日常场景的年轻人。

## 配色方案
- **主色**: `#F97316` (活力橙) → `bg-orange-500`, `text-orange-500`
- **辅色**: `#1E293B` (深灰蓝) → `bg-slate-800`, `text-slate-800`
- **背景**: `#FFF7ED` (暖白) → `bg-orange-50`
- **卡片**: `#FFFFFF` → `bg-white`
- **文字主色**: `#1E293B` → `text-slate-800`
- **文字辅色**: `#64748B` → `text-slate-500`
- **成功/喜欢**: `#22C55E` → `bg-green-500`
- **拒绝/不喜欢**: `#EF4444` → `bg-red-500`
- **边框**: `#E2E8F0` → `border-slate-200`

## 字体规范
- H1: `text-2xl font-bold`
- H2: `text-xl font-semibold`
- H3: `text-lg font-semibold`
- Body: `text-base`
- Caption: `text-sm text-slate-500`

## 间距系统
- 页面边距: `px-4`
- 卡片内边距: `p-4`
- 组件间距: `gap-3` / `gap-4`
- 列表项间距: `mb-3`

## 容器样式
- 卡片圆角: `rounded-2xl`
- 按钮圆角: `rounded-xl`
- 输入框圆角: `rounded-xl`
- 阴影: `shadow-sm`

## 组件使用原则
通用UI组件优先使用 `@/components/ui/*`：
- 按钮 → `Button`
- 输入框 → `Input` / `Textarea`（View包裹）
- 卡片 → `Card`
- 标签 → `Badge`
- 分段切换 → `Tabs`
- 弹窗 → `Dialog`
- 提示 → `Toast` / `Sonner`
- 加载态 → `Skeleton`
- 日历 → `Calendar`

## 导航结构
TabBar 4个页面：
1. **首页** (pages/index/index) — 今日穿搭推荐 + 场景选择
2. **衣橱** (pages/wardrobe/index) — 品类Tab浏览衣物
3. **日历** (pages/calendar/index) — OOTD日历
4. **我的** (pages/profile/index) — 个人设置

其他页面：
- pages/camera/index — 拍照录入
- pages/outfit/index — 搭配推荐详情(滑动选搭)

主色选中: `#F97316`，未选中: `#999999`

## 状态展示
- 空状态：居中图标+提示文案
- 加载态：Skeleton骨架屏
- 错误态：轻提示Toast

## 小程序约束
- 图片资源走TOS对象存储
- TabBar图标本地PNG
- 主包≤2MB
