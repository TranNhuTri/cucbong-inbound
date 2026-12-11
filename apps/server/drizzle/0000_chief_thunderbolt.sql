CREATE TABLE `order_lines` (
	`line_id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`position` integer NOT NULL,
	`product_id` text NOT NULL,
	`name` text NOT NULL,
	`variant` text NOT NULL,
	`unit_price_fen` integer NOT NULL,
	`line_total_fen` integer NOT NULL,
	`quantity` integer NOT NULL,
	`image_url` text NOT NULL,
	`name_vi` text,
	`variant_vi` text
);
--> statement-breakpoint
CREATE TABLE `orders` (
	`order_id` text PRIMARY KEY NOT NULL,
	`seller_name` text,
	`created_at` text NOT NULL,
	`paid_at` text NOT NULL,
	`tracking_number` text,
	`shipping_fee_fen` integer NOT NULL,
	`discount_fen` integer NOT NULL,
	`total_paid_fen` integer NOT NULL,
	`unreadable_fields_json` text DEFAULT '[]' NOT NULL,
	`exchange_rate` real,
	`warehouse_fee_vnd` integer,
	`weight_grams` integer,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `products` (
	`product_id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`unit` text NOT NULL,
	`min_quantity` integer NOT NULL,
	`attributes_json` text NOT NULL,
	`price_tiers_json` text NOT NULL,
	`images_json` text NOT NULL,
	`category_ids_json` text NOT NULL,
	`snapshot_status` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `raw_payloads` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`type` text NOT NULL,
	`external_id` text NOT NULL,
	`raw_json` text NOT NULL,
	`page_url` text NOT NULL,
	`received_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `raw_payloads_type_external_id` ON `raw_payloads` (`type`,`external_id`);--> statement-breakpoint
CREATE TABLE `settings` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
