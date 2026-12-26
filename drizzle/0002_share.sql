CREATE TABLE `likes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`user_id` int NOT NULL,
	`garment_id` int NOT NULL,
	`created_at` datetime NOT NULL,
	CONSTRAINT `likes_id` PRIMARY KEY(`id`),
	CONSTRAINT `likes_one` UNIQUE(`user_id`,`garment_id`)
);
--> statement-breakpoint
ALTER TABLE `clicks` ADD `source` varchar(8) DEFAULT 'wardrobe' NOT NULL;--> statement-breakpoint
ALTER TABLE `tryons` ADD `share_id` varchar(20);--> statement-breakpoint
ALTER TABLE `tryons` ADD `share_views` int DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `tryons` ADD CONSTRAINT `tryons_share` UNIQUE(`share_id`);--> statement-breakpoint
CREATE INDEX `likes_garment` ON `likes` (`garment_id`);