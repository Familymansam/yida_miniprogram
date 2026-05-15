import { pgTable, serial, varchar, timestamp, integer, jsonb, index, boolean, text } from "drizzle-orm/pg-core"


export const healthCheck = pgTable("health_check", {
	id: serial().notNull(),
	updatedAt: timestamp("updated_at", { withTimezone: true, mode: 'string' }).defaultNow(),
});

// 衣物表
export const clothes = pgTable(
	"clothes",
	{
		id: serial().primaryKey(),
		name: varchar("name", { length: 100 }).notNull().default("未命名"), // 衣物名称
		image_url: text("image_url"), // 图片访问URL（签名URL，动态生成）
		image_key: varchar("image_key", { length: 500 }).notNull().default(""), // TOS对象存储key
		category: varchar("category", { length: 20 }).notNull(), // top/bottom/outerwear/shoes/bag/accessory
		color_tags: jsonb("color_tags").$type<string[]>().default([]), // 颜色标签 [黑,白,灰,红...]
		season_tags: jsonb("season_tags").$type<string[]>().default([]), // 季节标签 [春,夏,秋,冬,四季]
		style_tags: jsonb("style_tags").$type<string[]>().default([]), // 风格标签 [休闲,正式,运动...]
		brand: varchar("brand", { length: 100 }).default(""), // 品牌
		created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [
		index("clothes_category_idx").on(table.category),
		index("clothes_created_at_idx").on(table.created_at),
	]
);

// OOTD记录表
export const ootdRecords = pgTable(
	"ootd_records",
	{
		id: serial().primaryKey(),
		date: varchar("date", { length: 10 }).notNull(), // YYYY-MM-DD格式
		scene: varchar("scene", { length: 50 }), // 场景标签
		clothes_ids: jsonb("clothes_ids").$type<number[]>().default([]), // 搭配的衣物ID数组
		outfit_data: jsonb("outfit_data").$type<Array<{ id: number; name: string; category: string; image_url: string; reason?: string }>>().default([]), // 搭配的衣物详细信息
		recommendation_id: integer("recommendation_id"), // 关联推荐记录
		created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [
		index("ootd_date_idx").on(table.date),
		index("ootd_recommendation_id_idx").on(table.recommendation_id),
	]
);

// 推荐记录表
export const recommendations = pgTable(
	"recommendations",
	{
		id: serial().primaryKey(),
		scene: varchar("scene", { length: 50 }).notNull(), // 场景: 通勤/约会/休闲/运动/聚会/面试/自定义
		scene_type: varchar("scene_type", { length: 20 }).notNull().default("tag"), // tag或text
		scene_text: text("scene_text").default(""), // 自定义场景文字描述
		clothes_ids: jsonb("clothes_ids").$type<number[]>().default([]), // 推荐的衣物ID数组
		outfit_data: jsonb("outfit_data").$type<Array<{ id: number; name: string; category: string; image_url: string; reason: string }>>().default([]), // 推荐的衣物详细信息
		overall_reason: text("overall_reason").default(""), // 整体搭配说明
		tips: text("tips").default(""), // 穿搭小贴士
		created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [
		index("recommendations_scene_idx").on(table.scene),
		index("recommendations_created_at_idx").on(table.created_at),
	]
);

// 搭配反馈表
export const outfitFeedback = pgTable(
	"outfit_feedback",
	{
		id: serial().primaryKey(),
		recommendation_id: integer("recommendation_id").notNull().references(() => recommendations.id),
		liked: boolean("liked").notNull(), // true=喜欢, false=不喜欢
		created_at: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
	},
	(table) => [
		index("outfit_feedback_recommendation_id_idx").on(table.recommendation_id),
	]
);
