CREATE TABLE `api_keys` (
	`id` int AUTO_INCREMENT NOT NULL,
	`brand_id` int NOT NULL,
	`kind` varchar(6) NOT NULL,
	`hash` varchar(64) NOT NULL,
	`display` varchar(60) NOT NULL,
	`last_used_at` datetime,
	`created_at` datetime NOT NULL,
	CONSTRAINT `api_keys_id` PRIMARY KEY(`id`),
	CONSTRAINT `keys_hash` UNIQUE(`hash`)
);
--> statement-breakpoint
CREATE TABLE `brands` (
	`id` int AUTO_INCREMENT NOT NULL,
	`owner_id` int NOT NULL,
	`name` varchar(80) NOT NULL,
	`slug` varchar(80) NOT NULL,
	`website` varchar(255),
	`status` varchar(12) NOT NULL DEFAULT 'pending',
	`in_wardrobe` boolean NOT NULL DEFAULT true,
	`domains` json NOT NULL,
	`size_chart` json NOT NULL,
	`plan` varchar(12) NOT NULL DEFAULT 'trial',
	`billing` varchar(12) NOT NULL DEFAULT 'trial',
	`period_start` datetime NOT NULL,
	`period_end` datetime NOT NULL,
	`subscription_id` varchar(60),
	`created_at` datetime NOT NULL,
	CONSTRAINT `brands_id` PRIMARY KEY(`id`),
	CONSTRAINT `brands_slug` UNIQUE(`slug`),
	CONSTRAINT `brands_owner` UNIQUE(`owner_id`)
);
--> statement-breakpoint
CREATE TABLE `clicks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`brand_id` int NOT NULL,
	`garment_id` int NOT NULL,
	`created_at` datetime NOT NULL,
	CONSTRAINT `clicks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `garments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`public_id` varchar(32) NOT NULL,
	`brand_id` int NOT NULL,
	`sku` varchar(100),
	`title` varchar(200) NOT NULL,
	`category` varchar(8) NOT NULL,
	`tags` varchar(300) NOT NULL DEFAULT '',
	`price` int,
	`product_url` varchar(500),
	`image` varchar(60) NOT NULL,
	`status` varchar(8) NOT NULL DEFAULT 'active',
	`created_at` datetime NOT NULL,
	CONSTRAINT `garments_id` PRIMARY KEY(`id`),
	CONSTRAINT `garments_public` UNIQUE(`public_id`),
	CONSTRAINT `garments_sku` UNIQUE(`brand_id`,`sku`)
);
--> statement-breakpoint
CREATE TABLE `photos` (
	`id` int AUTO_INCREMENT NOT NULL,
	`public_id` varchar(32) NOT NULL,
	`user_id` int NOT NULL,
	`file` varchar(60) NOT NULL,
	`photo_check` json NOT NULL,
	`created_at` datetime NOT NULL,
	CONSTRAINT `photos_id` PRIMARY KEY(`id`),
	CONSTRAINT `photos_public` UNIQUE(`public_id`)
);
--> statement-breakpoint
CREATE TABLE `password_resets` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`token_hash` varchar(64) NOT NULL,
	`expires_at` datetime NOT NULL,
	CONSTRAINT `password_resets_id` PRIMARY KEY(`id`),
	CONSTRAINT `resets_token` UNIQUE(`token_hash`)
);
--> statement-breakpoint
CREATE TABLE `tryons` (
	`id` int AUTO_INCREMENT NOT NULL,
	`public_id` varchar(32) NOT NULL,
	`brand_id` int NOT NULL,
	`garment_id` int NOT NULL,
	`source` varchar(8) NOT NULL,
	`user_id` int,
	`guest_id` varchar(32),
	`photo_id` int,
	`base_id` int,
	`ip` varchar(64),
	`status` varchar(12) NOT NULL DEFAULT 'processing',
	`result` varchar(60),
	`error` text,
	`saved` boolean NOT NULL DEFAULT false,
	`demo` boolean NOT NULL DEFAULT false,
	`created_at` datetime NOT NULL,
	CONSTRAINT `tryons_id` PRIMARY KEY(`id`),
	CONSTRAINT `tryons_public` UNIQUE(`public_id`)
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(190) NOT NULL,
	`password` varchar(100) NOT NULL,
	`name` varchar(80) NOT NULL,
	`is_admin` boolean NOT NULL DEFAULT false,
	`session_version` int NOT NULL DEFAULT 1,
	`consent_at` datetime,
	`measurements` json,
	`created_at` datetime NOT NULL,
	CONSTRAINT `users_id` PRIMARY KEY(`id`),
	CONSTRAINT `users_email` UNIQUE(`email`)
);
--> statement-breakpoint
CREATE INDEX `keys_brand` ON `api_keys` (`brand_id`);--> statement-breakpoint
CREATE INDEX `clicks_brand` ON `clicks` (`brand_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `garments_status` ON `garments` (`status`,`brand_id`);--> statement-breakpoint
CREATE INDEX `photos_user` ON `photos` (`user_id`);--> statement-breakpoint
CREATE INDEX `tryons_brand` ON `tryons` (`brand_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `tryons_user` ON `tryons` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `tryons_guest` ON `tryons` (`guest_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `tryons_created` ON `tryons` (`created_at`);